import type { NextFunction, Request, Response } from 'express';

export interface OtpService {
  requestOtp(rawPhone: string, ip?: string): Promise<{ autoCode: string | null }>;
  getDevOtp(rawPhone: string): Promise<string | null>;
  verifyOtp(
    rawPhone: string,
    code: string
  ): Promise<{
    token: string;
    user: { id: number; phone: string; createdAt: number };
  }>;
  completeRegistration(
    userId: number,
    details: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      city: string;
      district: string;
      language: 'fr' | 'en';
    }
  ): Promise<{ user: Record<string, unknown> }>;
  login(email: string, password: string): Promise<{
    token: string;
    user: Record<string, unknown>;
  }>;
}

export function createAuthController(otpService: OtpService) {
  async function requestOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { phone } = req.body as { phone: string };
      const { autoCode } = await otpService.requestOtp(phone, req.ip);

      res.status(200).json({
        success: true,
        message: 'Si le numéro est valide, un code a été envoyé.',
        ...(autoCode ? { autoCode } : {}),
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

  async function completeRegistration(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const result = await otpService.completeRegistration(
        res.locals.userId as number,
        req.body
      );
      res.status(200).json({ success: true, user: result.user });
    } catch (error) {
      next(error);
    }
  }

  async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password } = req.body as { email: string; password: string };
      const result = await otpService.login(email, password);
      res.status(200).json({ success: true, ...result });
    } catch (error) {
      next(error);
    }
  }

  return { requestOtp, resendOtp, getDevOtp, verifyOtp, completeRegistration, login };
}
