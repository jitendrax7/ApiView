import { BaseRepository } from './BaseRepository.js';

const MAX_LIMIT = 1000;
const QUERY_TIMEOUT_MS = 30000;

export class MetricsRepository extends BaseRepository {
    constructor({ logger: l, postgres: pg } = {}) {
        super({ logger: l });
        if (!pg) {
            throw new Error('MetricsRepository requires a postgres instance');
        }
        this.postgres = pg;
    }

    async upsertEndpointMetrics(metricsData) {
        try {
            const {
                clientId,
                endpoint,
                serviceName,
                method,
                totalHits,
                errorHits,
                avgLatency,
                minLatency,
                maxLatency,
                timeBucket,
            } = metricsData;

            const query = `
                INSERT INTO endpoint_metrics (
                client_id,
                service_name,
                endpoint,
                method,
                total_hits,
                error_hits,
                avg_latency,
                min_latency,
                max_latency,
                time_bucket
            ) VALUES ( $1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (client_id, service_name, endpoint, method, time_bucket) DO UPDATE SET
                total_hits = endpoint_metrics.total_hits + EXCLUDED.total_hits,
                error_hits = endpoint_metrics.error_hits + EXCLUDED.error_hits,
                avg_latency = (
                    (endpoint_metrics.avg_latency * endpoint_metrics.total_hits) +
                    (EXCLUDED.avg_latency * EXCLUDED.total_hits)
                ) / (endpoint_metrics.total_hits + EXCLUDED.total_hits),
                min_latency = LEAST(endpoint_metrics.min_latency, EXCLUDED.min_latency),
                max_latency = GREATEST(endpoint_metrics.max_latency, EXCLUDED.max_latency),
                updated_at = CURRENT_TIMESTAMP
        `;

            await this._query(query, [
                clientId,
                serviceName,
                endpoint,
                method,
                totalHits,
                errorHits,
                avgLatency,
                minLatency,
                maxLatency,
                timeBucket
            ]);
        } catch (error) {
            this.logger.error('MetricsRepository: Error upserting endpoint metrics', error);
            throw error;
        }
    }

    async getMetrics(filter = {}) {
        try {
            const { clientId, serviceName, endpoint, startTime, endTime, limit = 100, offset = 0 } = filter;
            const safeLimit = Math.min(Math.max(1, limit), MAX_LIMIT);
            const safeoffset = Math.max(0, offset);

            let query = `
                SELECT
                    service_name,
                    endpoint,
                    method,
                    SUM(total_hits) AS total_hits,
                    SUM(error_hits) AS error_hits,
                    SUM(avg_latency * total_hits) / NULLIF(SUM(total_hits), 0) AS avg_latency,
                    MIN(min_latency) AS min_latency,
                    MAX(max_latency) AS max_latency,
                    time_bucket
                FROM endpoint_metrics
            `;

            const params = [];
            const paramsIndex = 1;

            let whereConditions = [];

            if (clientId != null) {
                whereConditions.push(`client_id = $${paramsIndex}`);
                params.push(clientId);
                paramsIndex++;
            }
            if (serviceName != null) {
                whereConditions.push(`service_name = $${paramsIndex}`);
                params.push(serviceName);
                paramsIndex++;
            }
            if (endpoint != null) {
                whereConditions.push(`endpoint = $${paramsIndex}`);
                params.push(endpoint);
                paramsIndex++;
            }
            if (startTime != null) {
                whereConditions.push(`time_bucket >= $${paramsIndex}`);
                params.push(startTime);
                paramsIndex++;
            }
            if (endTime != null) {
                whereConditions.push(`time_bucket <= $${paramsIndex}`);
                params.push(endTime);
                paramsIndex++;
            }

            if (whereConditions.length > 0) {
                query += ' WHERE ' + whereConditions.join(' AND ');
            }

            query += `
                GROUP BY service_name, endpoint, method, time_bucket
                ORDER BY time_bucket DESC
                LIMIT $${paramsIndex} OFFSET $${paramsIndex + 1}
            `;

            params.push(safeLimit, safeoffset);
            const result = await this._query(query, params);
            return result.rows;
        } catch (error) {
            this.logger.error('Error in getMetrics :', error);
            throw error;
        }
    }

    async getTopEndpoints(clientId, limit =10 , startTime = null){
        try {
            const safeLimit = Math.min(Math.max(1, limit), MAX_LIMIT);
            let query = `
                SELECT
                    service_name,
                    endpoint,
                    method,
                    SUM(total_hits) AS total_hits,
                    SUM(error_hits) AS error_hits,
                    SUM(avg_latency * total_hits) / NULLIF(SUM(total_hits), 0) AS avg_latency
                FROM endpoint_metrics
            `;

            const params = [];
            let paramsIndex = 1;

            if(clientId != null) {
                query += ` WHERE client_id = $${paramsIndex}`;
                params.push(clientId);
                paramsIndex++;
            }
            if(startTime != null) {
                query += params.length > 0 ? ` AND time_bucket >= $${paramsIndex}` : ` WHERE time_bucket >= $${paramsIndex}`;
                params.push(startTime);
                paramsIndex++;
            }
            query += `
                GROUP BY service_name, endpoint, method
                ORDER BY total_hits DESC
                LIMIT $${paramsIndex}
            `;
            params.push(safeLimit);

            const result = await this._query(query, params);
            return result.rows;
        } catch (error) {
            this.logger.error('Error in getTopEndpoints :', error);
            throw error;
        }
    }

    async getOverallStats(clientId, startTime = null, endTime = null) {
        try {
            let query = `
                SELECT
                    SUM(total_hits) AS total_hits,
                    SUM(error_hits) AS error_hits,
                    SUM(avg_latency * total_hits) / NULLIF(SUM(total_hits), 0) AS avg_latency,
                    COUNT(DISTINCT endpoint) AS unique_endpoints,
                    COUNT(DISTINCT service_name) AS unique_services
                FROM endpoint_metrics
            `;

            const params = [];
            let paramsIndex = 1;

            if(clientId != null) {
                query += ` WHERE client_id = $${paramsIndex}`;
                params.push(clientId);
                paramsIndex++;
            }
            if(startTime != null) {
                query += params.length > 0 ? ` AND time_bucket >= $${paramsIndex}` : ` WHERE time_bucket >= $${paramsIndex}`;
                params.push(startTime);
                paramsIndex++;
            }
            if(endTime != null) {
                query += params.length > 0 ? ` AND time_bucket <= $${paramsIndex}` : ` WHERE time_bucket <= $${paramsIndex}`;
                params.push(endTime);
                paramsIndex++;
            }

            const result = await this._query(query, params);
            return result.rows[0] || {};
        } catch (error) {
            this.logger.error('Error in getOverallStats :', error);
            throw error;
        }
    }

    _query(sql, params = [], client = this.postgres) {
        const target = client || this.postgres;

        if (!target || typeof target.query !== 'function') {
            const err = new Error('[MetricsRepository] postgres client not configured or invalid');
            this.logger.error('DB query error : Postgres client not configured or invalid');
            throw err;
        }
        return target.query({
            text: sql,
            values: params,
            statement_timeout: QUERY_TIMEOUT_MS
        });
    }

}