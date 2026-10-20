import { BaseRepository } from './BaseRepository.js';

const MAX_LIMIT = 1000;
const QUERY_TIMEOUT_MS = 30000;

export class MetricsRepository extends BaseRepository {
    constructor({ logger: l, postgres: pg } = {}) {
        super({ logger: l });
        if (!this.postgres) {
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

    

    _query(sql, params=[], client=this.postgres){
        const target = client || this.postgres;

        if(!target || typeof target.query !== 'function'){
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