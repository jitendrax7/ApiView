import { Resend } from "resend";
import config from "./index.js";
import logger from "./logger.js";

/**
 * Resend client manager/connector
 */
class ResendConnection {
    constructor() {
        this.client = null;
    }

    /**
     * Initialize and return the Resend client
     * @returns {Resend}
     */
    connect() {
        try {
            if (this.client) {
                logger.info("Resend client already initialized");
                return this.client;
            }

            if (!config.resend?.Apikey) {
                throw new Error("Resend API key is required");
            }

            this.client = new Resend(config.resend.Apikey);
            logger.info("Resend client initialized successfully");

            return this.client;
        } catch (error) {
            logger.error("Failed to initialize Resend client:", error);
            throw error;
        }
    }

    /**
     * Get the active Resend client, initializing it if needed
     * @returns {Resend}
     */
    getClient() {
        if (!this.client) {
            return this.connect();
        }
        return this.client;
    }

    /**
     * Get connection status
     * @returns {"connected" | "disconnected"}
     */
    getStatus() {
        return this.client ? "connected" : "disconnected";
    }

    /**
     * Reset the active Resend client
     */
    disconnect() {
        if (this.client) {
            this.client = null;
            logger.info("Resend client disconnected");
        }
    }
}

export { ResendConnection };
export default new ResendConnection();
