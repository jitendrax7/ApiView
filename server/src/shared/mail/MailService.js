import logger from "../config/logger.js";

/**
 * MailService coordinates template rendering and email delivery through an injected mail provider.
 */
export class MailService {
    /**
     * @param {Object} deps
     * @param {Object} deps.mailProvider - Mail provider implementing send({ to, subject, html })
     * @param {Object} deps.templates - Map of template generator functions
     */
    constructor({ mailProvider, templates }) {
        if (!mailProvider) {
            throw new Error("MailProvider is required");
        }
        if (!templates) {
            throw new Error("Templates are required");
        }

        this.mailProvider = mailProvider;
        this.templates = templates;
    }

    /**
     * Render a named template and send it via the configured mail provider.
     * @param {string} templateName - Key in this.templates
     * @param {Object} payload - Recipient and template variables
     * @returns {Promise<Object>}
     */
    async _sendWithTemplate(templateName, { to, ...templateData }) {
        if (!to) {
            throw new Error("Recipient email (to) is required");
        }

        const templateFn = this.templates[templateName];
        if (typeof templateFn !== "function") {
            throw new Error(`Mail template "${templateName}" is not configured`);
        }

        const { subject, html } = templateFn(templateData);

        try {
            return await this.mailProvider.send({ to, subject, html });
        } catch (error) {
            logger.error(`Failed to send "${templateName}" email`, {
                to,
                error: error.message,
            });
            throw error;
        }
    }

    /**
     * Send a login alert notification email.
     * @param {Object} payload
     * @param {string} [payload.to] - Recipient email address (falls back to payload.email)
     * @param {string} [payload.email] - User email shown in the alert
     * @param {string} [payload.username] - Username of the logged-in user
     * @param {string} [payload.loginTime] - Timestamp of the login
     * @param {string} [payload.ipAddress] - Client IP address
     * @param {string} [payload.userAgent] - Client User-Agent
     * @returns {Promise<Object>}
     */
    async loginAlert(payload = {}) {
        const to = payload.to || payload.email;
        return this._sendWithTemplate("loginAlert", {
            ...payload,
            to,
            email: payload.email || to,
        });
    }

    /**
     * Send an OTP verification email.
     * @param {Object} payload
     * @param {string} payload.to - Recipient email address
     * @param {string} payload.otp - One-time passcode
     * @param {string} [payload.username] - Recipient username
     * @param {string|number} [payload.expiresIn] - Expiration duration
     * @returns {Promise<Object>}
     */
    async otpSend(payload = {}) {
        return this._sendWithTemplate("otp", payload);
    }

    
    /**
     * Send an account creation notification email to a newly provisioned client user.
     * @param {Object} payload
     * @param {string} [payload.to] - Recipient email address (falls back to payload.email)
     * @param {string} [payload.email] - User email address
     * @param {string} payload.username - Created username
     * @param {string} payload.password - Initial plaintext password
     * @param {string} payload.clientId - Client organization ID
     * @param {string} payload.role - Assigned user role
     * @param {string} payload.userId - Created user ID
     * @returns {Promise<Object>}
     */
    async sendClientUserCreated(payload = {}) {
        const to = payload.to || payload.email;
        return this._sendWithTemplate("clientUserWelcome", {
            ...payload,
            to,
            email: payload.email || to,
        });
    }
}

export default MailService;
