import type { NextFunction, Request, Response } from 'express';

export interface OtpService {
  requestOtp(rawPhone: string, ip?: string): Promise<void>;
  getDevOtp(rawPhone: string): Promise<string | null>;
  verifyOtp(
    rawPhone: string,
    code: string
  ): Promise<{
    token: string;
    user: { id: number; phone: string; createdAt: number };
  }>;
}

export function createAuthController(otpService: OtpService) {
  async function requestOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { phone } = req.body as { phone: string };
      await otpService.requestOtp(phone, req.ip);

      res.status(200).json({
        success: true,
        message: 'Si le numéro est valide, un code a été envoyé.',
      });
    } catch (error) {
      next(error);
    }
  }

  async function resendOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
    return requestOtp(req, res, next);
  }

  async function verifyOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { phone, code } = req.body as { phone: string; code: string };
      const result = await otpService.verifyOtp(phone, code);

      res.status(200).json({
        success: true,
        token: result.token,
        user: result.user,
      });
    } catch (error) {
      next(error);
    }
  }

  async function getDevOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { phone } = req.body as { phone: string };
      const code = await otpService.getDevOtp(phone);
      res.status(200).json({ success: true, code });
    } catch (error) {
      next(error);
    }
  }

  return { requestOtp, resendOtp, getDevOtp, verifyOtp };
}
