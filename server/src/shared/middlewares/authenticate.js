import config from "../config/index.js";
import ResponseFormatter from "../utils/responceFormatter.js";
import jwt from "jsonwebtoken";
import logger from "../config/logger.js";

/**
 * Shared authentication helper supporting both verified-only and pre-verification routes.
 * @param {Request} req
 * @param {Response} res
 * @param {Function} next
 * @param {{ requireVerified: boolean }} options
 */
const authenticateWithOptions = async (req, res, next, { requireVerified }) => {
    try {
        let token = null;

        if (req.cookies && req.cookies.authToken) {
            token = req.cookies.authToken;
        }

        if (!token) {
            return res.status(401).json(
                ResponseFormatter.error("Unauthorized access. Token is missing.", 401)
            );
        }

        const decoded = jwt.verify(token, config.jwt.secret);
        const { userId, email, username, role, clientId, isVerified } = decoded;

        if (requireVerified && !isVerified) {
            return res.status(403).json(
                ResponseFormatter.error("User not verified", 403)
            );
        }

        req.user = {
            userId,
            email,
            username,
            role,
            clientId,
            isVerified,
        };

        next();
    } catch (error) {
        logger.error("Authentication error:", {
            error: error.message,
            path: req.path,
        });

        if (error.name === "TokenExpiredError") {
            return res.status(401).json(
                ResponseFormatter.error("Unauthorized access. Token has expired.", 401)
            );
        }

        return res.status(401).json(
            ResponseFormatter.error("Unauthorized access. Invalid token.", 401)
        );
    }
};

/**
 * Middleware to authenticate requests using JWT and require a verified account.
 */
const authenticate = (req, res, next) =>
    authenticateWithOptions(req, res, next, { requireVerified: true });

/**
 * Middleware to authenticate logged-in users even before account verification completes.
 */
export const authenticateAllowUnverified = (req, res, next) =>
    authenticateWithOptions(req, res, next, { requireVerified: false });

export default authenticate;
