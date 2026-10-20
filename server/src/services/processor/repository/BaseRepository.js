

/**
 * BaseRepository class is an abstract class that defines the interface for a repository.
 * It provides methods for saving, finding, counting, and deleting old hits.
 * Subclasses should implement these methods to provide specific functionality.
 */
export class BaseRepository {
    constructor({ logger:l= console } = {}) {
        this.logger = l;
    }

    async save(){
       throw new Error('Method not implemented');
    } 

    async find(){
        throw new Error('Method not implemented');
    }

    async count(){
        throw new Error('Method not implemented');
    }

    async deleteOldHits(){
        throw new Error('Method not implemented');
    }
}