import Redis from "ioredis";
import config from "./index.js";
import logger from "./logger.js";

/**
 * Redis client manager/connector
 */
class RedisConnection {
    constructor() {
        this.client = null;
        this.isConnecting = false;
    }

    /**
     * Create a configured ioredis client instance
     * @returns {Redis}
     */
    _createClient() {
        const commonOptions = {
            lazyConnect: true,
            maxRetriesPerRequest: 3,
        };

        const client = config.redis.url
            ? new Redis(config.redis.url, commonOptions)
            : new Redis({
                  host: config.redis.host,
                  port: config.redis.port,
                  password: config.redis.password,
                  db: config.redis.db,
                  ...commonOptions,
              });

        client.on("connect", () => {
            logger.info("Redis socket connected");
        });

        client.on("ready", () => {
            logger.info("Redis client ready");
        });

        client.on("error", (err) => {
            logger.error("Redis connection error:", err);
        });

        client.on("close", () => {
            logger.warn("Redis connection closed");
        });

        client.on("end", () => {
            logger.warn("Redis connection ended");
            this.client = null;
        });

        return client;
    }

    /**
     * Connect to Redis
     * @returns {Promise<Redis>}
     */
    async connect() {
        if (this.client && ["connecting", "connect", "ready"].includes(this.client.status)) {
            return this.client;
        }

        if (this.isConnecting) {
            await new Promise((resolve) => {
                const checkInterval = setInterval(() => {
                    if (!this.isConnecting) {
                        clearInterval(checkInterval);
                        resolve();
                    }
                }, 100);
            });
            return this.client;
        }

        try {
            this.isConnecting = true;
            this.client = this._createClient();
            await this.client.connect();
            logger.info("Redis connected successfully", {
                host: config.redis.host,
                port: config.redis.port,
                db: config.redis.db,
            });
            return this.client;
        } catch (error) {
            logger.error("Failed to connect to Redis:", error);
            if (this.client) {
                this.client.disconnect(false);
                this.client = null;
            }
            throw error;
        } finally {
            this.isConnecting = false;
        }
    }

    /**
     * Get the active Redis client, connecting lazily if needed
     * @returns {Promise<Redis>}
     */
    async getClient() {
        if (!this.client || ["wait", "end"].includes(this.client.status)) {
            return await this.connect();
        }
        return this.client;
    }

    /**
     * Get current Redis connection status
     * @returns {string}
     */
    getStatus() {
        return this.client ? this.client.status : "disconnected";
    }

    /**
     * Gracefully close the Redis connection
     */
    async disconnect() {
        try {
            if (this.client) {
                await this.client.quit();
                this.client = null;
                logger.info("Redis disconnected");
            }
        } catch (error) {
            logger.error("Failed to disconnect from Redis:", error);
            throw error;
        }
    }

    /**
     * Alias for disconnect
     */
    async close() {
        return this.disconnect();
    }
}

export { RedisConnection };
export default new RedisConnection();
