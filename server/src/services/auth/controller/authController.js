import config from "../../../shared/config/index.js";
import { APPLICATION_ROLES } from "../../../shared/constants/roles.js";
import { OTP_PURPOSES } from "../../../shared/constants/otp.js";
import AppError from "../../../shared/utils/AppError.js";
import ResponseFormatter from "../../../shared/utils/responceFormatter.js";

export class AuthController {
    constructor(authService, MailService ,otpService) {
        if(!authService) {
            throw new Error('AuthService is required for AuthController');
        }
        if(!MailService) {
            throw new Error('MailService is required for AuthController');
        }
        if(!otpService) {
            throw new Error('otpService is required for AuthController');
        }
        this.authService = authService;
        this.mailService = MailService;
        this.otpService = otpService;
    }

    async onboardSuperAdmin(req, res, next) {
        try {
            const { username, email, password} = req.body;

            const superAdminData = {
                username,
                email,
                password,
                role: APPLICATION_ROLES.SUPER_ADMIN
            };

            const {token, user} = await this.authService.onboardSuperAdmin(superAdminData);

            res.cookie("authToken", token, {
                httpOnly: config.cookie.httpOnly,
                secure: config.cookie.secure,
                maxAge: config.cookie.expiresIn
            });

            res.status(201).json(ResponseFormatter.success(user,"Super admin created successfully",201 ));
        } catch (error) {
            next(error);
        }
    }

    async register(req, res, next) {
        try {
            const { username, email, password, role } = req.body;
            const userData = {
                username,
                email,
                password,
                role : role || APPLICATION_ROLES.CLIENT_VIEWER
            };

            const { token, user } = await this.authService.register(userData);

            res.cookie("authToken", token, {
                httpOnly: config.cookie.httpOnly,
                secure: config.cookie.secure,
                maxAge: config.cookie.expiresIn
            });

            res.status(201).json(ResponseFormatter.success(user, "User created successfully", 201));

        } catch (error) {
            next(error);
        }
    }

    async login(req, res, next) {
        try {
            const { username, password } = req.body;
            const { token, user } = await this.authService.login(username, password);

            res.cookie("authToken", token, {
                httpOnly: config.cookie.httpOnly,
                secure: config.cookie.secure,
                maxAge: config.cookie.expiresIn
            });

            res.status(200).json(ResponseFormatter.success(user, "User Login successful", 200));

            await this.mailService.loginAlert({
                "username":user.username,
                "email": user.email,
                "ipAddress":req.ip,
                "userAgent":req.headers['user-agent'] 
            });
        } catch (error) {
            next(error);
        }
    }

    async getProfile(req, res, next) {
        try {
            const userId = req.user.userId;
            const result = await this.authService.getProfile(userId);
            res.status(200).json(ResponseFormatter.success(result, "User profile fetched successfully", 200));
        } catch (error) {
            next(error);
        }
    }

    
    /**
     * Resolves and validates the logged-in unverified target user for account OTP operations.
     * @param {Request} req
     * @returns {Promise<Object>}
     */
    async _resolveUnverifiedTarget(req) {
        if (!req.user?.userId) {
            throw new AppError("Unauthorized access", 401);
        }
        if (req.user.isVerified) {
            throw new AppError("Account is already verified", 400);
        }

        const user = await this.authService.getVerificationTarget(req.user.userId);
        const requestedEmail = req.body?.email ? String(req.body.email).trim().toLowerCase() : null;

        if (requestedEmail && requestedEmail !== String(user.email).toLowerCase()) {
            throw new AppError("Email does not match the authenticated user", 403);
        }

        return user;
    }

    /**
     * Generates and sends an account verification OTP to the logged-in user's email.
     * @param {Request} req - The request object containing authenticated user info.
     * @param {Response} res - The response object used to send the response.
     * @param {Function} next - The next middleware function in the request-response cycle.
     */
    async generateAccountVerifyOtp(req, res, next) {
        try {
            const user = await this._resolveUnverifiedTarget(req);
            const { otp, email: normalizedEmail, purpose, expiresIn } = await this.otpService.generateOtp(
                user.email,
                OTP_PURPOSES.ACCOUNT_VERIFY
            );

            await this.mailService.otpSend({
                to: normalizedEmail,
                otp,
                username: user.username || normalizedEmail.split("@")[0],
                expiresIn,
            });

            res.status(200).json(
                ResponseFormatter.success(
                    { email: normalizedEmail, purpose, expiresIn },
                    "Account verification OTP sent successfully",
                    200
                )
            );
        } catch (error) {
            next(error);
        }
    }

    /**
     * Verifies an account verification OTP for the logged-in user and marks the account verified.
     * @param {Request} req - The request object containing authenticated user info and otp.
     * @param {Response} res - The response object used to send the response.
     * @param {Function} next - The next middleware function in the request-response cycle.
     */
    async verifyAccountOtp(req, res, next) {
        try {
            const user = await this._resolveUnverifiedTarget(req);
            const { otp } = req.body;

            await this.otpService.verifyOtp(
                user.email,
                otp,
                OTP_PURPOSES.ACCOUNT_VERIFY
            );

            const { user: verifiedUser, token } = await this.authService.markAccountVerified(req.user.userId);

            res.cookie("authToken", token, {
                httpOnly: config.cookie.httpOnly,
                secure: config.cookie.secure,
                maxAge: config.cookie.expiresIn,
            });

            res.status(200).json(
                ResponseFormatter.success(
                    {
                        user: verifiedUser,
                        verified: true,
                        email: verifiedUser.email,
                        purpose: OTP_PURPOSES.ACCOUNT_VERIFY,
                    },
                    "Account verified successfully",
                    200
                )
            );
        } catch (error) {
            next(error);
        }
    }

    async logout(req, res, next) {
        try {
            res.clearCookie("authToken");
            res.status(200).json(ResponseFormatter.success({}, "User logged out successfully", 200));
        } catch (error) {
            next(error);
        }
    }

}