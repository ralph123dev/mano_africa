import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import path from 'node:path';
import type { DatabaseInstance } from './db/database';
import { createAuthRouter } from './routes/auth.routes';
import { createExpertRouter } from './routes/expert.routes';
import { createExpertService } from './services/expert.service';
import { createInfobipService, type SendSmsFn } from './services/infobip.service';
import { createOtpService } from './services/otp.service';
import { AppError } from './utils/errors';

export interface AppConfig {
  corsOrigin: string;
  infobipBaseUrl: string;
  infobipApiKey: string;
  infobipSender: string;
  otpTtlSeconds: number;
  otpMaxAttempts: number;
  otpResendCooldownSeconds: number;
  otpMaxSendsPerDay: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  nodeEnv?: 'development' | 'test' | 'production';
  otpSmsEnabled?: boolean;
  devOtpTestPhone?: string;
  devOtpTestCode?: string;
  devOtpAutoOtp?: boolean;
}

export interface CreateAppOptions {
  db: DatabaseInstance;
  config: AppConfig;
  sendSmsOverride?: SendSmsFn;
  now?: () => number;
  uploadsDir?: string;
}

export function createApp({
  db,
  config,
  sendSmsOverride,
  now,
  uploadsDir,
}: CreateAppOptions) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());

  const allowedOrigins = config.corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins.includes('*') ? true : allowedOrigins,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '16kb' }));

  const infobipService = createInfobipService({
    baseUrl: config.infobipBaseUrl,
    apiKey: config.infobipApiKey,
    sender: config.infobipSender,
  });

  const otpService = createOtpService({
    db,
    sendSms: sendSmsOverride ?? infobipService.sendSms,
    config: {
      otpTtlSeconds: config.otpTtlSeconds,
      otpMaxAttempts: config.otpMaxAttempts,
      otpResendCooldownSeconds: config.otpResendCooldownSeconds,
      otpMaxSendsPerDay: config.otpMaxSendsPerDay,
      jwtSecret: config.jwtSecret,
      jwtExpiresIn: config.jwtExpiresIn,
      nodeEnv: config.nodeEnv,
      otpSmsEnabled: config.otpSmsEnabled,
      devOtpTestPhone: config.devOtpTestPhone,
      devOtpTestCode: config.devOtpTestCode,
      devOtpAutoOtp: config.devOtpAutoOtp,
    },
    now,
  });

  const expertService = createExpertService({ db, now });
  const resolvedUploadsDir =
    uploadsDir ?? path.resolve(__dirname, '../uploads/experts');

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/auth', createAuthRouter(otpService, config.jwtSecret));
  app.use(
    '/expert',
    createExpertRouter(expertService, config.jwtSecret, resolvedUploadsDir)
  );

  app.use((_req, res) => {
    res.status(404).json({ success: false, message: 'Route introuvable.' });
  });

  // Middleware global de gestion d'erreurs (aucune fuite de stack, secret ou OTP)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      if (err.retryAfterSeconds !== undefined) {
        res.setHeader('Retry-After', String(err.retryAfterSeconds));
      }
      res.status(err.statusCode).json({
        success: false,
        message: err.message,
        ...(err.retryAfterSeconds !== undefined
          ? { retryAfterSeconds: err.retryAfterSeconds }
          : {}),
      });
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        success: false,
        message: 'Corps JSON invalide.',
      });
      return;
    }

    console.error('[Server] Erreur inattendue:', err instanceof Error ? err.message : 'Unknown');
    res.status(500).json({
      success: false,
      message: 'Une erreur interne est survenue.',
    });
  });

  return app;
}
