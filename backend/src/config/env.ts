import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Charge backend/.env en priorité (sans écraser les variables déjà injectées)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('*'),
  SQLITE_PATH: z.string().default('./data/auth.sqlite'),

  INFOBIP_BASE_URL: z
    .string()
    .min(1, 'INFOBIP_BASE_URL est requis')
    .transform((val) => val.replace(/^https?:\/\//i, '').replace(/\/+$/, '')),
  INFOBIP_API_KEY: z.string().min(1, 'INFOBIP_API_KEY est requis'),
  INFOBIP_SENDER: z.string().min(1).default('InfoSMS'),

  OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(60),
  OTP_MAX_SENDS_PER_HOUR: z.coerce.number().int().positive().default(5),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET doit contenir au moins 16 caractères'),
  JWT_EXPIRES_IN: z.string().default('7d'),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): EnvConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuration environnement invalide: ${formatted}`);
  }
  return parsed.data;
}

export const env: EnvConfig = loadEnv();
