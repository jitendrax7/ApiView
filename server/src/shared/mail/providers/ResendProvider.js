import BaseMailProvider from "./BaseMailProvider.js";
import logger from "../../config/logger.js";

/**
 * ResendProvider implements BaseMailProvider using the Resend client and config.resend.
 */
export class ResendProvider extends BaseMailProvider {
    /**
     * @param {Object} deps
     * @param {Object} deps.resendClient - Resend connection manager or Resend SDK instance
     * @param {Object} deps.resendConfig - config.resend object from shared/config/index.js
     */
    constructor({ resendClient, resendConfig }) {
        super();

        if (!resendClient) {
            throw new Error("Resend client is required");
        }
        if (!resendConfig) {
            throw new Error("Resend config is required");
        }

        this.resendClient = resendClient;
        this.resendConfig = resendConfig;
    }

    /**
     * Send an email through the Resend client.
     * @param {Object} mailData
     * @param {string|string[]} mailData.to - Recipient email address(es)
     * @param {string} mailData.subject - Email subject
     * @param {string} mailData.html - HTML email body
     * @returns {Promise<Object>}
     */
    async send({ to, subject, html }) {
        if (!to) {
            throw new Error("Recipient email (to) is required");
        }
        if (!subject) {
            throw new Error("Email subject is required");
        }
        if (!html) {
            throw new Error("Email html content is required");
        }

        try {
            const client = typeof this.resendClient.getClient === "function"
                ? this.resendClient.getClient()
                : this.resendClient;

            const from = this.resendConfig.from || "onboarding@resend.dev";

            const { data, error } = await client.emails.send({
                from,
                to,
                subject,
                html,
            });

            if (error) {
                throw new Error(error.message || "Failed to send email via Resend");
            }

            logger.info("Email sent successfully via Resend", {
                to,
                subject,
                emailId: data?.id,
            });

            return data;
        } catch (error) {
            logger.error("Error sending email via ResendProvider:", error);
            throw error;
        }
    }
}

export default ResendProvider;
