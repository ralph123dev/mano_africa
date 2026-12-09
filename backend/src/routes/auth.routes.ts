import { Router } from 'express';
import { createAuthController, type OtpService } from '../controllers/auth.controller';
import { requireAuth } from '../middlewares/auth';
import { otpGlobalRateLimiter } from '../middlewares/rateLimiter';
import { validateBody } from '../middlewares/validate';
import { loginSchema, otpRequestSchema, otpVerifySchema, registrationSchema } from '../schemas/auth.schema';

export function createAuthRouter(otpService: OtpService, jwtSecret: string): Router {
  const router = Router();
  const controller = createAuthController(otpService);

  router.use('/otp', otpGlobalRateLimiter);
  router.post('/otp/request', validateBody(otpRequestSchema), controller.requestOtp);
  router.post('/otp/resend', validateBody(otpRequestSchema), controller.resendOtp);
  router.post('/otp/dev-code', validateBody(otpRequestSchema), controller.getDevOtp);
  router.post('/otp/verify', validateBody(otpVerifySchema), controller.verifyOtp);
  router.post('/register', requireAuth(jwtSecret), validateBody(registrationSchema), controller.completeRegistration);
  router.post('/login', validateBody(loginSchema), controller.login);

  return router;
}
