import { AuthController } from "../controller/authController.js";
import { AuthService } from "../service/authService.js";
import { OtpService } from "../service/OtpService.js";
import MongoUserRepository from "../repository/UserRepository.js";
import mailService from "../../../shared/mail/index.js";
import redisClient from "../../../shared/config/redis.js";


class Container {
    static init(){
        const repositories ={
            userRepository:  MongoUserRepository
        }

        const services = {
            authService: new AuthService(repositories.userRepository),
            mailService: mailService,
            otpService: new OtpService(redisClient)
        }

        const controller = {
            authController: new AuthController(services.authService, services.mailService, services.otpService)
        }

        return {
            repositories,
            services,
            controller
        }
    }
}


const initialized = Container.init();

export {Container};

export default initialized;