import BaseRepository from "./BaseRepository.js";
import User from "../../../shared/models/Users.js";
import logger from "../../../shared/config/logger.js";


class MongoUserRepository  extends BaseRepository{
    constructor(){
        super(User);
    }

    async create(userData){
        try {
            let data = {...userData};
            if(data.role === 'super_admin' && !data.permissions){
                data.permissions = {
                    canCreateApiKeys: true,
                    canManageUsers: true,
                    canExportData :true,
                    canViewAnalytics:true
                };
                data.isVerified = true; // Super admin is verified by default
            }

            const user = new this.model(data);
            await user.save();
            logger.info('User created ', { username: user.username});
            return user;
        } catch (error) {
            logger.error('Error creating user ', error);
            throw error;
        }
    }

    async findById(userId){
        try {
            const user = await this.model.findById(userId);
            return user;
        } catch (error) {
            logger.error('Error finding user by id ', error);
            throw error;
        }
    }

    async findByUsername(username){
        try {
            const user = await this.model.findOne({ username });
            return user;
        } catch (error) {
            logger.error('Error finding user by username ', error);
            throw error;
        }
    }

    async findByEmail(email){
        try {
            const user = await this.model.findOne({ email });
            return user;
        } catch (error) {
            logger.error('Error finding user by email ', error);
            throw error;
        }
    }

    async findAll(){
        try {
            const user = await this.model.find({isActive:true}).select('-password');
            return user;
        } catch (error) {
            logger.error('Error finding all users ', error);
            throw error;
        }
    }

    
    /**
     * Updates the email verification status of a user.
     * @param {string} userId - The ID of the user.
     * @param {boolean} [isVerified=true] - New verification status.
     * @returns {Promise<Object|null>} - Returns the updated user document if found.
     */
    async updateVerificationStatus(userId, isVerified = true) {
        try {
            const user = await this.model.findByIdAndUpdate(
                userId,
                { $set: { isVerified } },
                { new: true }
            );
            return user;
        } catch (error) {
            logger.error("Error updating user verification status", error);
            throw error;
        }
    }
}


export default new MongoUserRepository();