import {BaseRepository} from "./BaseRepository.js";

export class ApiHitRepository extends BaseRepository {
    constructor({ model, logger:l }={}) {
        super({ logger: l });
        if (!this.model) {
            throw new Error('ApiHitRepository requires a model');
        }
        this.model = model;
    }

    async save(eventData) {
        try {
            const doc = new this.model(eventData);
            await doc.save();

            this.logger.info('ApiHitRepository: API hit saved successfully', {
                eventId: eventData.eventId,
            });
        } catch (error) {
            if(error && error.code === 11000) {
                this.logger.warn('ApiHitRepository: Duplicate API hit detected', {
                    eventId: eventData.eventId
                });
                return null; // Duplicate entry, ignore
            }
            this.logger.error('ApiHitRepository: Error saving API hit', error);
            throw error;
        }
    }

    async find(filter= {}, options = {}) {
        try {
            const {limit = 100, skip = 0, sort = { createdAt: -1 }} = options;
            const hits = await this.model.find(filter).sort(sort).limit(limit).skip(skip).lean();
            return hits;
        } catch (error) {
            this.logger.error('ApiHitRepository: Error finding API hits', error);
            throw error;
        }
    }

    async count(filter = {}) {
        try {
            const count = await this.model.countDocuments(filter);
            return count;
        } catch (error) {
            this.logger.error('ApiHitRepository: Error counting API hits', error);
            throw error;
        }
    }

    async deleteOldHits(cutoffDate) {
        try {
            const result = await this.model.deleteMany({ createdAt: { $lt: cutoffDate } });
            this.logger.info('ApiHitRepository: Old API hits deleted', {
                deletedCount: result.deletedCount,
                cutoffDate: cutoffDate,
            });
            return result.deletedCount;
        } catch (error) {
            this.logger.error('ApiHitRepository: Error deleting old API hits', error);
            throw error;
        }
    }


}