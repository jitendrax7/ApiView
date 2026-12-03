import ResponseFormatter from "../../../shared/utils/responceFormatter.js";


export class AnalyticsController {
    constructor({analyticsService: analyticsSvc, authService: authSvc, clientRepository: clientRepo} = {}) {
        if(!analyticsSvc || !authSvc || !clientRepo){
            throw new Error('AnalyticsController requires analyticsService, authService, and clientRepository instances');
        }
        this.analyticsService = analyticsSvc;
        this.authService = authSvc;
        this.clientRepository = clientRepo;
    
    }

    async getStats(req, res, next) {
        try {
            const {startTime, endTime} = req.query;
            const clientId = req.user.clientId;

            const isAdmin = await this.ensureCanViewAnalytics(req);
            const finalClientId = await this.resolveFinalClientId(req, isAdmin);

            const timeRange = this.validateTimeRange(startTime, endTime);

            const stats = await this.analyticsService.getOverallStats(finalClientId , timeRange);
            res.status(200).json(ResponseFormatter.success(stats, "Analytics stats retrieved successfully", 200));
        } catch (error) {
            next(error);
        }
    }

    validateTimeRange(startTime, endTime){
        const parseValue = v =>{
            if(v==undefined || v === null || v==="") return null;
            if(/^\d+$/.test(String(v))) return Number(v);
            const parsed = Date.parse(String(v));
            return Number.isNaN(parsed) ? null : parsed;
        }

        const start  = parseValue(startTime);
        const end = parseValue(endTime);
        
        if((startTime && Number.isNaN(start)) || (endTime && Number.isNaN(end))){
            throw new AppError('Invalid time format. Please provide a valid timestamp or date string.', 400);
        }

        if((start !== null && end !== null) && start > end){
            throw new AppError('Invalid time range: startTime cannot be greater than endTime', 400);
        }

        return {startTime: start, endTime: end};
    }

    async ensureCanViewAnalytics(req) {
        if(!req.user || !req.user.clientId) {
            throw new AppError('Authentication required', 401);
        }

        const isSuperAdmin = await this.authService.checkSuperAdminPermission(req.user.userId);
        if(isSuperAdmin) {
            return true;
        }

        const profile = await this.authService.getProfile(req.user.userId);

        if(!profile || !profile.permissions || !profile.permissions.canViewAnalytics) {
            throw new AppError('You do not have permission to view analytics', 403);
        }

        return false;

    }

    async resolveFinalClientId(req, isAdmin) {
        const quertClientId = req.query.clientId;
        const userClientId = req.user?.clientId;

        if(isAdmin) {
            if(quertClientId) {
                if(!this.isValidObjectId(quertClientId)) {
                    throw new AppError('Invalid clientId format', 400);
                }
                const clientId = await this.clientRepository.findById(quertClientId);
                if(!clientId) {
                    throw new AppError('Client not found', 404);
                }
                return quertClientId;
            }
            return null;
        }

        if(!userClientId) {
            throw new AppError('Access denied - User does not have an associated clientId', 403);
        }

        if(!this.isValidObjectId(userClientId)) {
            throw new AppError('Invalid user clientId format', 400);
        }

        const client = await this.clientRepository.findById(userClientId);
        if(!client) {
            throw new AppError('Client not found', 404);
        }

        return userClientId;
    }

    isValidObjectId(id) {
        const objectIdPattern = /^[0-9a-fA-F]{24}$/;
        return typeof id === 'string' && objectIdPattern.test(id);
    }

    async getDashboard(req, res, next) {
        try {
            const { startTime, endTime } = req.query;
            const clientId = req.user.clientId;

            const isSuperAdmin = await this.ensureCanViewAnalytics(req);
            const finalClientId = await this.resolveFinalClientId(req, isSuperAdmin);
            const timeRange = this.validateTimeRange(startTime, endTime);

            const result = await Promise.allSettled([
                this.analyticsService.getOverallStats(finalClientId, timeRange),
                this.analyticsService.getTopEndpoints(finalClientId, { limit: 5, startTime: timeRange.startTime }),
                this.analyticsService.getTimeSeries(finalClientId, { ...timeRange, limit: 24 }),
            ]);

            const [stats, topEndpoints, recentTimeSeries] = result.map((item) => item.status === "fulfilled" ? item.value : null)

            const dashboard = {
                stats,
                topEndpoints,
                recentActitivy: recentTimeSeries
            }

            res.status(200).json(
                ResponseFormatter.success(dashboard, "Dashboard data retrieved successfully", 200)
            )
        } catch (error) {
            next(error)
        }
    }
}