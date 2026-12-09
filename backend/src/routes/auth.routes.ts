import { Router } from 'express';
import { createAuthController, type OtpService } from '../controllers/auth.controller';
import { otpGlobalRateLimiter } from '../middlewares/rateLimiter';
import { validateBody } from '../middlewares/validate';
import { otpRequestSchema, otpVerifySchema } from '../schemas/auth.schema';

export function createAuthRouter(otpService: OtpService): Router {
  const router = Router();
  const controller = createAuthController(otpService);

  router.use('/otp', otpGlobalRateLimiter);
  router.post('/otp/request', validateBody(otpRequestSchema), controller.requestOtp);
  router.post('/otp/resend', validateBody(otpRequestSchema), controller.resendOtp);
  router.post('/otp/dev-code', validateBody(otpRequestSchema), controller.getDevOtp);
  router.post('/otp/verify', validateBody(otpVerifySchema), controller.verifyOtp);

  return router;
}
