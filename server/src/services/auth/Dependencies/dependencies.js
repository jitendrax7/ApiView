import { AuthController } from "../controller/authController.js";
import { AuthService } from "../service/authService.js";
import MongoUserRepository from "../repository/UserRepository.js";
import mailService from "../../../shared/mail/index.js";

class Container {
    static init(){
        const repositories ={
            userRepository:  MongoUserRepository
        }

        const services = {
            authService: new AuthService(repositories.userRepository),
            mailService: mailService
        }

        const controller = {
            authController: new AuthController(services.authService, services.mailService)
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