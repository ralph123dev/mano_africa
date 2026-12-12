import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

// Charge backend/.env en priorité (sans écraser les variables déjà injectées)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const booleanFlag = (defaultValue: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(defaultValue)
    .transform((val) => val === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    CORS_ORIGIN: z.string().default('*'),
    SQLITE_PATH: z.string().default('./data/auth.sqlite'),

    // Mettre OTP_SMS_ENABLED=true en production lorsque l'API Infobip payante est activée
    OTP_SMS_ENABLED: booleanFlag('false'),

    INFOBIP_BASE_URL: z
      .string()
      .trim()
      .default('')
      .transform((val) => val.replace(/^https?:\/\//i, '').replace(/\/+$/, '')),
    INFOBIP_API_KEY: z.string().trim().default(''),
    INFOBIP_SENDER: z.string().trim().min(1).default('InfoSMS'),

    OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
    OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(60),
    OTP_MAX_SENDS_PER_DAY: z.coerce.number().int().positive().default(9),
    OTP_DEV_TEST_PHONE: z.string().trim().default(''),
    OTP_DEV_TEST_CODE: z.string().trim().default(''),
    OTP_DEV_AUTO_OTP: booleanFlag('true'),

    JWT_SECRET: z.string().min(16, 'JWT_SECRET doit contenir au moins 16 caractères'),
    JWT_EXPIRES_IN: z.string().default('7d'),
  })
  .superRefine((values, context) => {
    if (values.OTP_SMS_ENABLED) {
      if (!values.INFOBIP_BASE_URL) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['INFOBIP_BASE_URL'],
          message: 'INFOBIP_BASE_URL est requis quand OTP_SMS_ENABLED=true.',
        });
      }
      if (!values.INFOBIP_API_KEY) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['INFOBIP_API_KEY'],
          message: 'INFOBIP_API_KEY est requis quand OTP_SMS_ENABLED=true.',
        });
      }
    }

    const hasTestPhone = values.OTP_DEV_TEST_PHONE.length > 0;
    const hasTestCode = values.OTP_DEV_TEST_CODE.length > 0;

    if (hasTestPhone !== hasTestCode) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OTP_DEV_TEST_PHONE'],
        message: 'OTP_DEV_TEST_PHONE et OTP_DEV_TEST_CODE doivent être configurés ensemble.',
      });
    }

    if (hasTestCode && !/^\d{6}$/.test(values.OTP_DEV_TEST_CODE)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OTP_DEV_TEST_CODE'],
        message: 'OTP_DEV_TEST_CODE doit contenir exactement 6 chiffres.',
      });
    }

    if (hasTestPhone && values.NODE_ENV !== 'development') {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OTP_DEV_TEST_PHONE'],
        message: 'Les OTP de test sont autorisés uniquement en développement.',
      });
    }

    if (values.NODE_ENV === 'production' && !values.OTP_SMS_ENABLED) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OTP_SMS_ENABLED'],
        message: 'OTP_SMS_ENABLED doit être true en production.',
      });
    }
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
