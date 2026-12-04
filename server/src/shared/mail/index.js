import config from "../config/index.js";
import resendClient from "../config/resend.js";
import ResendProvider from "./providers/ResendProvider.js";
import templates from "./templates/index.js";
import MailService from "./MailService.js";

/**
 * Dependency Injection Container for the Mail module.
 * Initializes the mail provider, templates, and exports a ready-to-use MailService instance.
 */
class MailContainer {
    /**
     * Initialize mail dependencies and return the configured MailService instance.
     * @returns {MailService}
     */
    static init() {
        const mailProvider = new ResendProvider({
            resendClient,
            resendConfig: config.resend,
        });

        return new MailService({
            mailProvider,
            templates,
        });
    }
}

const mailService = MailContainer.init();

export { MailContainer, MailService, ResendProvider };
export default mailService;
