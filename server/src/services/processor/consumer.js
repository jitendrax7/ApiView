import {z} from 'zod';
import rabbitmq from '../../shared/config/rabbitmq.js';
import mongodb from '../../shared/config/mongodb.js';
import postgres from '../../shared/config/postgres.js';
import config from '../../shared/config/index.js';
import logger from '../../shared/config/logger.js';

import processorController from './Dependencies/dependencies.js'; 
import { EVENT_TYPES } from '../../shared/events/eventContracts.js'
import { RetryStrategy , isRetryable } from '../../shared/events/producer/RetryStrategy.js';
import { CircuitBreaker } from '../../shared/events/producer/CircuitBreaker.js';

import { type } from 'os';

const messageSchema = z.object({
    type: z.enum([EVENT_TYPES.API_HIT]),
    data: z.record(z.string(), z.unknown()),
    messageId: z.string().optional(),
    timestamp: z.union([z.string(), z.number()]).optional(),
});

class EventConsumer {
    constructor({ processorService, rabbitmq, mongodb, postgres, logger, config, retryStrategy, circuitBreaker }) {
        this._processorService = processorService;
        this._rabbitmq = rabbitmq;
        this._mongodb = mongodb;
        this._postgres = postgres;
        this._logger = logger;
        this._config = config;
        this._retryStrategy = retryStrategy;
        this._circuitBreaker = circuitBreaker;

        this.isRunning = false;
        this.channel = null;
        this._stats = {
            processed: 0,
            failed: 0,
            retried: 0,
            dlqRouted: 0,
            lastProcessedAt: null,
        };
        this._processedIds = new Set();
        this._poisonMessages = new Map();
    }

    async start() {
        try {
            await this._connectDatabase();
            this.channel = await this._rabbitmq.connect();
            const prefetch = this._config.consumer?.prefetch || 10;
            
            this.channel.prefetch(prefetch);

            this.channel.on('error', (err)=>{
                this._logger.error('Consumer channel error: ', err);
                this._circuitBreaker.onFailure();
            });

            this.channel.on('close',()=>{
                this._logger.warn('Consumer channel closed unexpectedly');
                if(this.isRunning) this._reconnect();
            });
            
            this._logger.info(`Start consuming messages from queue: ${this._config.rabbitmq.queue}`);
            this.isRunning = true;

            await this.channel.consume(
                this._config.rabbitmq.queue,
                async (msg) => {
                    if(msg!== null) this._handleMessage(msg);
                },
                { noAck: false , consumerTag: `consumer-${Date.now()}` }
            );
        } catch (error) {
            this._logger.error('Error during reconnection: ', error);
            await this._cleanup();
            throw error;
        }
    }

    async _cleanup(){
        try {
            this.isRunning = false;
            if(this.channel){
                await this.channel.close();
                this.channel = null;
            }
        } catch (error) {
            this._logger.error('Error during cleanup: ', error);
        }
    }

    async _connectDatabase() {
        const maxRetries = 5;
        let retries = 0;

        while(retries < maxRetries) {
            try {
                this._logger.info(`Attempting to connect to databases. Attempt ${retries + 1} of ${maxRetries}`);

                await Promise.all([
                    this._mongodb.connect(),
                    this._postgres.testConnection()
                ]);

                this._logger.info('Successfully connected to all databases');
                return;
            } catch (error) {
                retries++;
                this._logger.error(`Database connection attempt ${retries} failed:`, error);

                if(retries >= maxRetries) {
                    throw new Error('Failed to connect to databases after multiple attempts');
                }
                this._logger.info(`Retrying database connection in ${5000 * retries}ms...`);

                await new Promise(resolve => setTimeout(resolve, 5000 * retries)); // Exponential backoff   
            }
        }
    }

    async _reconnect() {
        try {
            await new Promise(resolve => setTimeout(resolve, 5000)); // Wait before reconnecting
            this.channel = await this._rabbitmq.connect();
            const prefetch = this._config.consumer?.prefetch || 10;
            this.channel.prefetch(prefetch);

            this.channel.on('error', (err)=>{
                this._logger.error('Consumer channel error: ', err);
                this._circuitBreaker.onFailure();
            });

            this.channel.on('close',()=>{
                this._logger.warn('Consumer channel closed unexpectedly');
                if(this.isRunning) this._reconnect();
            });

            await this.channel.consume(
                this._config.rabbitmq.queue,
                async (msg) => {
                    if(msg!== null) this._handleMessage(msg);
                },
                { noAck: false , consumerTag: `consumer-${Date.now()}` }
            );
        } catch (error) {
            this._logger.error('Error during reconnection: ', error);
            this._logger.info('Retrying reconnection in 5 seconds...');
            if(this.isRunning){
                setTimeout(() => this._reconnect(), 5000); // Retry after delay
            }
        }
    }

    async _handleMessage(msg) {
        if(!this._circuitBreaker.allowRequest()) {
            this._logger.warn('Circuit breaker is open. Rejecting message processing.');
            this.channel.nack(msg, false, true);
            return;
        }

        const startTime = Date.now();
        let messageData = null;

        try {
            messageData = this._parseMessage(msg);
            // console.log('Received message: ', messageData);

            if(this._processedIds.has(messageData.messageId)) {
                this._logger.debug('Duplicate message skipped: ', {messageId:messageData.messageId});
                this.channel.ack(msg);
                return;
            }

            await this._processMessage(messageData);

            this.channel.ack(msg);
            this._circuitBreaker.onSuccess();
            this._stats.processed++;
            this._stats.lastProcessedAt = new Date();
            this._processedIds.add(messageData.messageId);
            
            if(this._processedIds.size > 100_00) {
                const first = this._processedIds.values().next().value;
                this._processedIds.delete(first);
            };

            this._poisonMessages.delete(messageData.type);  
        } catch (error) {
            await this._handleProcessingError(msg, messageData, error , startTime);
        }

    }

    _parseMessage(msg) {
        try {
            const content = msg.content.toString();

            const messageData = JSON.parse(content);
        
            const parsed = messageSchema.safeParse(messageData);
            // console.log('Parsed message: ', parsed);
            if(!parsed.success) throw new Error('Message validation failed');
            return {
                ...parsed.data,
                messageId: msg.properties.messageId || messageData.messageId || 'unknown',
                retryCount: parseInt(msg.properties.headers['x-retry-count'] || 0, 10),
            }
        } catch (error) {
            throw new Error(`Failed to parse or validate message: ${error.message}`);
        }
    }

    async _processMessage(messageData){
        switch(messageData.type) {
            case EVENT_TYPES.API_HIT:
                await this._processorService.processEvent(messageData.data);
                break;
            default:
                throw new Error(`Unsupported event type: ${messageData.type}`);
        }
    }

    async _handleProcessingError(msg, messageData, error, startTime) {
        const messageId = messageData?.messageId || msg.properties?.messageId || 'unknown';
        const retryCount = messageData?.retryCount || 0;

        this._circuitBreaker.onFailure();
        this._stats.failed++;

        const eventType = messageData?.type || 'unknown';
        const poisonCount = (this._poisonMessages.get(eventType) || 0 )+1;
        this._poisonMessages.set(eventType, poisonCount);
        if(poisonCount > 10) {
            this._logger.error('Poison message detected. Routing to DLQ.', {messageId, eventType, poisonCount});
        };

        if(!isRetryable(error) || !this._retryStrategy.shouldRetry(retryCount)) {
            await this._sendToDLQ(msg,error, retryCount>= this._retryStrategy.maxRetries? 'MAX_RETRIES_EXCEEDED':'NON_RETRYABLE_ERROR');
            return ;
        }

        await this._retryMessage(msg, retryCount);
    }

    async _sendToDLQ(msg, error, reason) {
        try {
            const dlqName = `${this._config.rabbitmq.queue}.dlq`;
            this.channel.sendToQueue(dlqName, msg.content, {
                ...msg.properties,
                persistent: true,
                headers: {
                    ...msg.properties.headers,
                    'x-dlq-reason': reason,
                    'x-dlq-error': error.message,
                    'x-dlq-timestamp': new Date(),
                    'x-original-queue': this._config.rabbitmq.queue,
                }
            });

            this.channel.ack(msg);
            this._stats.dlqRouted++;
        } catch (error) {
            this._logger.error('Failed to route message to DLQ: ', error);
            this.channel.nack(msg, false, true);
        }
    }

    async _retryMessage(msg, retryCount) {
        const delay = this._retryStrategy.delay(retryCount);

        const retryHeaders = {
            ...msg.properties.headers,
            'x-retry-count': retryCount + 1,
            'x-retry-timestamp': new Date(),
            'x-retry-delay': delay,
            'x-original-queue': this._config.rabbitmq.queue,
        };

        setTimeout(() => {
            try {
                this.channel.sendToQueue(this._config.rabbitmq.queue, msg.content, {
                    ...msg.properties,
                    headers: retryHeaders
                });
                this._logger.info(`Message retried after ${delay}ms`, {
                    messageId: msg.properties.messageId,
                    retryCount: retryCount + 1,
                    delay
                });
            } catch (error) {
                this._logger.error('Failed to retry message: ', error);
                this._sendToDLQ(msg, error, 'RETRY_FAILED');
            }
        }, delay);

        this.channel.ack(msg);
        this._stats.retried++;
    };

    async stop(){
        try {
            await this._cleanup();
            await Promise.all([
                this._mongodb.disconnect(),
                this._postgres.close(),
                this._rabbitmq.close()
            ]);
            this._logger.info('EventConsumer stopped gracefully');
        } catch (error) {
            this._logger.error('Error during EventConsumer shutdown: ', error);
        }
    }

}


const retryStrategy = new RetryStrategy({
    maxRetries: config.rabbitmq.retryAttempts || 3,
    baseDelayMs: config.rabbitmq.retryDelay || 200,
    maxDelayMs: 30_000,
    jitterFactor: 0.3,
});

const circuitBreaker = new CircuitBreaker({
    failureThreshold: 5,
    coolddownMs: 30_000,
    halfOpenMaxAttempts: 3,
    logger: logger
});

const consumer = new EventConsumer({
    processorService: processorController.services.processorService,
    rabbitmq,
    mongodb,
    postgres,
    logger,
    config,
    retryStrategy,
    circuitBreaker
});



async function startConsumerWithRetry() {
    const startupRetry = new RetryStrategy({
        maxRetries: 5,
        baseDelayMs: 5000,
        maxDelayMs: 10_000,
        jitterFactor: 0.3,
    });
    let attempt = 0;
    while (startupRetry.shouldRetry(attempt) || attempt === 0) {
        try {
            logger.info(`Starting EventConsumer. Attempt ${attempt + 1}`);
            await consumer.start();
            logger.info('EventConsumer started successfully');
            return; // Exit the loop if successful
        } catch (error) {
            attempt++;
            if (!startupRetry.shouldRetry(attempt)) {
                logger.error('Failed to start EventConsumer after maximum attempts. Exiting...', error);
                process.exit(1);
            }
            await startupRetry.wait(attempt-1);
        }
    }
}

process.on('SIGINT', async () => {
    logger.info('SIGINT received. Shutting down EventConsumer...');
    await consumer.stop();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    logger.info('SIGTERM received. Shutting down EventConsumer...');
    await consumer.stop();
    process.exit(0);
});

process.on('uncaughtException', async (err) => {
    logger.error('Uncaught Exception: ', err);
    await consumer.stop();
    process.exit(1);
});

process.on('unhandledRejection', async (reason, promise) => {
    logger.error('Unhandled Rejection at: ', promise, 'reason: ', reason);
    await consumer.stop();
    process.exit(1);
});

startConsumerWithRetry();

export default consumer;