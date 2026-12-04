import crypto from "node:crypto";
import config from "../../../shared/config/index.js";
import logger from "../../../shared/config/logger.js";
import { OTP_PURPOSES, isValidOtpPurpose } from "../../../shared/constants/otp.js";
import AppError from "../../../shared/utils/AppError.js";

/**
 * OtpService manages secure OTP generation, HMAC-SHA256 storage,
 * attempt rate-limiting, and verification backed by Redis.
 */
export class OtpService {
    /**
     * @param {Object} redis - RedisConnection manager or Redis client instance
     * @param {Object} [options] - Optional overrides for OTP settings
     * @param {string} [options.hmacSecret] - Secret key for HMAC-SHA256 hashing
     * @param {number} [options.ttlSeconds] - OTP expiration in seconds (default: 300)
     * @param {number} [options.maxAttempts] - Maximum verification attempts (default: 5)
     * @param {number} [options.otpLength] - Number of digits in generated OTP (default: 6)
     */
    constructor(redis, options = {}) {
        if (!redis) {
            throw new Error("Redis client is required");
        }

        this.redis = redis;
        this.hmacSecret = options.hmacSecret || config.otp.hmacSecret;
        this.ttlSeconds = options.ttlSeconds ?? config.otp.ttlSeconds ?? 300;
        this.maxAttempts = options.maxAttempts ?? config.otp.maxAttempts ?? 5;
        this.otpLength = options.otpLength ?? config.otp.length ?? 6;

        if (!this.hmacSecret) {
            throw new Error("OTP HMAC secret is required");
        }
    }

    /**
     * Resolve the underlying Redis client whether a connection manager or raw client was injected.
     * @returns {Promise<Object>}
     */
    async _getClient() {
        if (typeof this.redis.getClient === "function") {
            return await this.redis.getClient();
        }
        return this.redis;
    }

    /**
     * Normalize and validate email and purpose scope.
     * @param {string} email
     * @param {string} purpose
     * @returns {{ email: string, purpose: string }}
     */
    _normalizeScope(email, purpose = OTP_PURPOSES.ACCOUNT_VERIFY) {
        const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
        if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            throw new AppError("Valid email is required", 400);
        }

        const normalizedPurpose = typeof purpose === "string" ? purpose.trim().toLowerCase() : "";
        if (!normalizedPurpose || !isValidOtpPurpose(normalizedPurpose)) {
            throw new AppError("Invalid OTP purpose", 400);
        }

        return { email: normalizedEmail, purpose: normalizedPurpose };
    }

    /**
     * Build scoped Redis keys for OTP hash and attempt counter.
     * @param {string} email
     * @param {string} purpose
     * @returns {{ otpKey: string, attemptsKey: string }}
     */
    _getKeys(email, purpose) {
        return {
            otpKey: `otp:${purpose}:${email}`,
            attemptsKey: `otp:attempts:${purpose}:${email}`,
        };
    }

    /**
     * Compute an HMAC-SHA256 digest bound to email, purpose, and OTP.
     * @param {string} email
     * @param {string} purpose
     * @param {string} otp
     * @returns {string}
     */
    _hashOtp(email, purpose, otp) {
        return crypto
            .createHmac("sha256", this.hmacSecret)
            .update(`${email}:${purpose}:${otp}`)
            .digest("hex");
    }

    /**
     * Constant-time comparison of two hex-encoded HMAC digests.
     * @param {string} expectedHex
     * @param {string} actualHex
     * @returns {boolean}
     */
    _hashesMatch(expectedHex, actualHex) {
        const expectedBuf = Buffer.from(expectedHex, "hex");
        const actualBuf = Buffer.from(actualHex, "hex");

        if (expectedBuf.length === 0 || expectedBuf.length !== actualBuf.length) {
            return false;
        }

        return crypto.timingSafeEqual(expectedBuf, actualBuf);
    }

    /**
     * Generate a cryptographically random numeric OTP, store its HMAC hash in Redis
     * with a 5-minute TTL, and reset any previous attempt counter.
     * @param {string} email - Target user email
     * @param {string} [purpose=OTP_PURPOSES.ACCOUNT_VERIFY] - OTP purpose
     * @returns {Promise<{ otp: string, email: string, purpose: string, expiresIn: number }>}
     */
    async generateOtp(email, purpose = OTP_PURPOSES.ACCOUNT_VERIFY) {
        const scope = this._normalizeScope(email, purpose);
        const { otpKey, attemptsKey } = this._getKeys(scope.email, scope.purpose);

        const maxExclusive = 10 ** this.otpLength;
        const otp = String(crypto.randomInt(0, maxExclusive)).padStart(this.otpLength, "0");
        const otpHash = this._hashOtp(scope.email, scope.purpose, otp);

        const client = await this._getClient();
        await client.del(attemptsKey);
        await client.set(otpKey, otpHash, "EX", this.ttlSeconds);

        logger.info("OTP generated and stored", {
            email: scope.email,
            purpose: scope.purpose,
            expiresIn: this.ttlSeconds,
        });

        return {
            otp,
            email: scope.email,
            purpose: scope.purpose,
            expiresIn: this.ttlSeconds,
        };
    }

    /**
     * Verify an OTP for a given email and purpose.
     * Enforces a maximum of 5 verification attempts and invalidates the OTP on success
     * or once attempts are exhausted.
     * @param {string} email - Target user email
     * @param {string} otp - Plaintext OTP supplied by the user
     * @param {string} [purpose=OTP_PURPOSES.ACCOUNT_VERIFY] - OTP purpose
     * @returns {Promise<{ verified: boolean, email: string, purpose: string }>}
     */
    async verifyOtp(email, otp, purpose = OTP_PURPOSES.ACCOUNT_VERIFY) {
        const scope = this._normalizeScope(email, purpose);
        const normalizedOtp = String(otp ?? "").trim();

        if (!normalizedOtp) {
            throw new AppError("OTP is required", 400);
        }

        const { otpKey, attemptsKey } = this._getKeys(scope.email, scope.purpose);
        const client = await this._getClient();

        const storedHash = await client.get(otpKey);
        if (!storedHash) {
            throw new AppError("OTP expired or not found", 400);
        }

        const attempts = await client.incr(attemptsKey);
        if (attempts === 1) {
            const remainingTtl = await client.ttl(otpKey);
            await client.expire(attemptsKey, remainingTtl > 0 ? remainingTtl : this.ttlSeconds);
        }

        if (attempts > this.maxAttempts) {
            await client.del(otpKey, attemptsKey);
            throw new AppError("Maximum OTP verification attempts exceeded", 429);
        }

        const candidateHash = this._hashOtp(scope.email, scope.purpose, normalizedOtp);
        const isMatch = this._hashesMatch(storedHash, candidateHash);

        if (!isMatch) {
            if (attempts >= this.maxAttempts) {
                await client.del(otpKey, attemptsKey);
                logger.warn("OTP invalidated after maximum failed attempts", {
                    email: scope.email,
                    purpose: scope.purpose,
                });
                throw new AppError("Maximum OTP verification attempts exceeded", 429);
            }

            logger.warn("Invalid OTP attempt", {
                email: scope.email,
                purpose: scope.purpose,
                attemptsRemaining: this.maxAttempts - attempts,
            });
            throw new AppError("Invalid OTP", 400);
        }

        await client.del(otpKey, attemptsKey);

        logger.info("OTP verified successfully", {
            email: scope.email,
            purpose: scope.purpose,
        });

        return {
            verified: true,
            email: scope.email,
            purpose: scope.purpose,
        };
    }

    /**
     * Manually invalidate an active OTP and its attempt counter.
     * @param {string} email
     * @param {string} [purpose=OTP_PURPOSES.ACCOUNT_VERIFY]
     * @returns {Promise<void>}
     */
    async invalidateOtp(email, purpose = OTP_PURPOSES.ACCOUNT_VERIFY) {
        const scope = this._normalizeScope(email, purpose);
        const { otpKey, attemptsKey } = this._getKeys(scope.email, scope.purpose);
        const client = await this._getClient();
        await client.del(otpKey, attemptsKey);
    }
}

export { OTP_PURPOSES };
export default OtpService;
