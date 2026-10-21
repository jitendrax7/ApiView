import logger from '../../../shared/config/logger.js';


export class ProcessorService {
    constructor({ metricsRepository, apiHitRepository }) {
        if (!metricsRepository || !apiHitRepository) {
            throw new Error('ProcessorService requires both metricsRepository and apiHitRepository');
        }
        this.metricsRepository = metricsRepository;
        this.apiHitRepository = apiHitRepository;
    };

    getTimeBucket(timestamp, interval='hour') {
        const date = new Date(timestamp);

        switch (interval) {
            case 'hour':
                date.setMinutes(0, 0, 0);
                break;
            case 'day':
                date.setHours(0, 0, 0, 0);
                break;
            case 'minute':
                date.setSeconds(0, 0);
                break;
            default:
                date.setMinutes(0, 0, 0); // Default to hour if unknown interval
        }
        return date;
    };

    async processEvent(eventData) {
        let rawEventSaved = false;
        try {
           
            logger.info('ProcessorService: Processing event', {
                eventId: eventData.eventId,
                clientId: eventData.clientId,
                endpoint: eventData.endpoint,
                method: eventData.method,
                serviceName: eventData.serviceName,
               });

               // STEP 1: Save the raw event data to MongoDB
               // if its not success then enter operation fail 
               await this.apiHitRepository.save(eventData);
               rawEventSaved = true;
               logger.info('ProcessorService: Raw event data saved successfully', {eventId: eventData.eventId});

               // STEP 2: Upsert the metrics in PostgreSQL
               // if this is fail then we can still continue because we have raw data in mongo db and we can process it later
               await this._updateMetricsWithFailback(eventData);

               logger.info('ProcessorService: Metrics updated successfully', {eventId: eventData.eventId});

        } catch (error) {
            if(!rawEventSaved) {
                logger.error('ProcessorService: Failed to save raw event data', {error, eventId: eventData.eventId});
                throw error; 
            }
            logger.error('ProcessorService: Failed to update metrics', {error, eventId: eventData.eventId});
        }
    }

    async _updateMetricsWithFailback(eventData) {
        try {
            const timeBucket = this.getTimeBucket(eventData.timestamp, 'hour');
            const metricsData = {
                clientId: eventData.clientId.toString(),
                serviceName: eventData.serviceName,
                endpoint: eventData.endpoint,
                method: eventData.method,
                totalHits: 1,
                errorHits: eventData.statusCode >= 400 ? 1 : 0,
                avgLatency: eventData.latencyMs,
                minLatency: eventData.latencyMs,
                maxLatency: eventData.latencyMs,
                timeBucket
            };

            await this.metricsRepository.upsertEndpointMetrics(metricsData);
            logger.info('ProcessorService: Metrics updated successfully', {eventId: eventData.eventId});
        } catch (error) {
            logger.error('ProcessorService: Failed to update metrics', {error, eventId: eventData.eventId});
            throw error; // Rethrow to be caught in processEvent
        }
    }

    async cleanupOldEvents(daysToKeep = 30) {
        try {
            let cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
            const deletedCount = await this.apiHitRepository.deleteOldHits(cutoffDate);
            logger.info('ProcessorService: Old events cleanup completed', {deletedCount, cutoffDate});
        } catch (error) {
            logger.error('ProcessorService: Failed to cleanup old events', {error});
            throw error;
        }
    }
}