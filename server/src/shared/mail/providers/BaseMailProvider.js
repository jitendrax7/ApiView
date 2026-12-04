/**
 * BaseMailProvider defines the contract for all mail transport providers.
 * Subclasses must implement the send method.
 */
export default class BaseMailProvider {
    /**
     * Send an email message.
     * @param {Object} payload
     * @param {string|string[]} payload.to - Recipient email address(es)
     * @param {string} payload.subject - Email subject
     * @param {string} payload.html - Rendered HTML content
     * @returns {Promise<Object>}
     */
    async send({ to, subject, html }) {
        throw new Error("Method not implemented");
    }
}
