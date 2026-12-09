import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import crypto from 'node:crypto';
import { cleanupOldOtps, type DatabaseInstance } from '../db/database';
import { AppError } from '../utils/errors';
import { normalizeCameroonMobile } from '../utils/phone';
import type { SendSmsFn } from './infobip.service';

export interface OtpServiceConfig {
  otpTtlSeconds: number;
  otpMaxAttempts: number;
  otpResendCooldownSeconds: number;
  otpMaxSendsPerDay: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  nodeEnv?: 'development' | 'test' | 'production';
  devOtpTestPhone?: string;
  devOtpTestCode?: string;
}

export interface OtpServiceDeps {
  db: DatabaseInstance;
  sendSms: SendSmsFn;
  config: OtpServiceConfig;
  now?: () => number;
}

interface OtpRow {
  id: number;
  phone: string;
  otp_hash: string;
  expires_at: number;
  attempts: number;
  created_at: number;
  ip: string | null;
  sent_ok: number;
  consumed_at: number | null;
  invalidated_at: number | null;
}

interface UserRow {
  id: number;
  phone: string;
  created_at: number;
}

export interface VerifyOtpResult {
  token: string;
  user: {
    id: number;
    phone: string;
    createdAt: number;
  };
}

const BCRYPT_ROUNDS = 10;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function createOtpService({
  db,
  sendSms,
  config,
  now = () => Date.now(),
}: OtpServiceDeps) {
  const devOtpPhone =
    config.nodeEnv === 'development' && config.devOtpTestPhone && config.devOtpTestCode
      ? normalizeCameroonMobile(config.devOtpTestPhone)
      : null;
  const devOtpCode = devOtpPhone ? config.devOtpTestCode : null;

  const findLatestSentStmt = db.prepare<[string], OtpRow>(`
    SELECT * FROM otp_codes
    WHERE phone = ? AND sent_ok = 1
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `);

  const countPhoneDayStmt = db.prepare<[string, number], { count: number }>(`
    SELECT COUNT(*) AS count FROM otp_codes
    WHERE phone = ? AND sent_ok = 1 AND created_at >= ?
  `);

  const countIpDayStmt = db.prepare<[string, number], { count: number }>(`
    SELECT COUNT(*) AS count FROM otp_codes
    WHERE ip = ? AND sent_ok = 1 AND created_at >= ?
  `);

  const invalidateActiveForPhoneStmt = db.prepare<[number, string]>(`
    UPDATE otp_codes
    SET invalidated_at = ?
    WHERE phone = ? AND consumed_at IS NULL AND invalidated_at IS NULL
  `);

  const insertOtpStmt = db.prepare<[string, string, number, number, string | null]>(`
    INSERT INTO otp_codes (phone, otp_hash, expires_at, attempts, created_at, ip, sent_ok)
    VALUES (?, ?, ?, 0, ?, ?, 0)
  `);

  const markSentOkStmt = db.prepare<[number]>(`
    UPDATE otp_codes SET sent_ok = 1 WHERE id = ?
  `);

  const markSendFailedStmt = db.prepare<[number, number]>(`
    UPDATE otp_codes SET invalidated_at = ? WHERE id = ?
  `);

  const findLatestActiveStmt = db.prepare<[string], OtpRow>(`
    SELECT * FROM otp_codes
    WHERE phone = ?
      AND sent_ok = 1
      AND consumed_at IS NULL
      AND invalidated_at IS NULL
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `);

  const incrementAttemptsStmt = db.prepare<[number, number | null, number]>(`
    UPDATE otp_codes
    SET attempts = ?, invalidated_at = COALESCE(?, invalidated_at)
    WHERE id = ?
  `);

  const consumeOtpStmt = db.prepare<[number, number]>(`
    UPDATE otp_codes
    SET consumed_at = ?
    WHERE id = ? AND consumed_at IS NULL AND invalidated_at IS NULL
  `);

  const insertUserIfMissingStmt = db.prepare<[string, number]>(`
    INSERT INTO users (phone, created_at)
    VALUES (?, ?)
    ON CONFLICT(phone) DO NOTHING
  `);

  const findUserByPhoneStmt = db.prepare<[string], UserRow>(`
    SELECT id, phone, created_at FROM users WHERE phone = ?
  `);

  async function requestOtp(rawPhone: string, ip?: string): Promise<void> {
    const phone = normalizeCameroonMobile(rawPhone);
    const currentNow = now();

    cleanupOldOtps(db, currentNow);

    // 1. Cooldown entre deux demandes pour le même numéro
    const latestSent = findLatestSentStmt.get(phone);
    if (latestSent) {
      const elapsedMs = currentNow - latestSent.created_at;
      const cooldownMs = config.otpResendCooldownSeconds * 1000;
      if (elapsedMs < cooldownMs) {
        const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
        throw new AppError(
          429,
          `Veuillez patienter ${retryAfterSeconds}s avant de demander un nouveau code.`,
          retryAfterSeconds
        );
      }
    }

    // 2. Limite quotidienne (3 codes max par numéro, protection anti-abus par IP)
    const dayWindowStart = currentNow - ONE_DAY_MS;
    const phoneCount = countPhoneDayStmt.get(phone, dayWindowStart)?.count ?? 0;
    if (phoneCount >= config.otpMaxSendsPerDay) {
      throw new AppError(
        429,
        `Vous avez atteint la limite de ${config.otpMaxSendsPerDay} codes OTP pour ce numéro. Veuillez attendre quelques temps avant de réessayer.`
      );
    }

    const normalizedIp = ip?.trim() || null;
    if (normalizedIp) {
      const maxIpSends = Math.max(config.otpMaxSendsPerDay * 4, 12);
      const ipCount = countIpDayStmt.get(normalizedIp, dayWindowStart)?.count ?? 0;
      if (ipCount >= maxIpSends) {
        throw new AppError(
          429,
          'Limite de demandes atteinte depuis cette connexion. Veuillez attendre quelques temps avant de réessayer.'
        );
      }
    }

    // 3. Génération sécurisée d'un OTP à 6 chiffres + hash bcrypt
    const isDevTestPhone = phone === devOtpPhone;
    let otpCode: string;
    if (isDevTestPhone && devOtpCode) {
      otpCode = devOtpCode;
    } else {
      do {
        otpCode = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
      } while (latestSent && (await bcrypt.compare(otpCode, latestSent.otp_hash)));
    }

    const otpHash = await bcrypt.hash(otpCode, BCRYPT_ROUNDS);
    const expiresAt = currentNow + config.otpTtlSeconds * 1000;
    const ttlMinutes = Math.max(1, Math.round(config.otpTtlSeconds / 60));

    // 4. Invalider les anciens OTP actifs et enregistrer le nouveau hash
    const recordId = db.transaction(() => {
      invalidateActiveForPhoneStmt.run(currentNow, phone);
      const info = insertOtpStmt.run(phone, otpHash, expiresAt, currentNow, normalizedIp);
      return Number(info.lastInsertRowid);
    })();

    if (isDevTestPhone) {
      markSentOkStmt.run(recordId);
      return;
    }

    // 5. Envoi du SMS via Infobip (jamais de log de l'OTP)
    const smsText = `Votre code de vérification est : ${otpCode}. Il expire dans ${ttlMinutes} minutes.`;
    try {
      await sendSms(phone, smsText);
      markSentOkStmt.run(recordId);
    } catch (error) {
      markSendFailedStmt.run(currentNow, recordId);
      throw error;
    }
  }

  async function verifyOtp(rawPhone: string, code: string): Promise<VerifyOtpResult> {
    const phone = normalizeCameroonMobile(rawPhone);
    const currentNow = now();

    cleanupOldOtps(db, currentNow);

    const activeOtp = findLatestActiveStmt.get(phone);
    if (!activeOtp) {
      throw new AppError(400, 'Code invalide ou expiré.');
    }

    if (activeOtp.expires_at <= currentNow) {
      markSendFailedStmt.run(currentNow, activeOtp.id);
      throw new AppError(400, 'Code invalide ou expiré.');
    }

    if (activeOtp.attempts >= config.otpMaxAttempts) {
      markSendFailedStmt.run(currentNow, activeOtp.id);
      throw new AppError(400, 'Code invalide ou expiré.');
    }

    const isMatch = await bcrypt.compare(code, activeOtp.otp_hash);
    if (!isMatch) {
      const nextAttempts = activeOtp.attempts + 1;
      const shouldInvalidate = nextAttempts >= config.otpMaxAttempts ? currentNow : null;
      incrementAttemptsStmt.run(nextAttempts, shouldInvalidate, activeOtp.id);
      throw new AppError(400, 'Code invalide ou expiré.');
    }

    const user = db.transaction(() => {
      const consumeResult = consumeOtpStmt.run(currentNow, activeOtp.id);
      if (consumeResult.changes !== 1) {
        throw new AppError(400, 'Code invalide ou expiré.');
      }

      insertUserIfMissingStmt.run(phone, currentNow);
      const found = findUserByPhoneStmt.get(phone);
      if (!found) {
        throw new AppError(500, 'Erreur interne lors de la création du compte.');
      }
      return found;
    })();

    const signOptions: SignOptions = {
      expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
    };
    const token = jwt.sign(
      { sub: String(user.id), phone: user.phone },
      config.jwtSecret,
      signOptions
    );

    return {
      token,
      user: {
        id: user.id,
        phone: user.phone,
        createdAt: user.created_at,
      },
    };
  }

  async function getDevOtp(rawPhone: string): Promise<string | null> {
    if (!devOtpPhone || !devOtpCode) return null;

    const phone = normalizeCameroonMobile(rawPhone);
    if (phone !== devOtpPhone) return null;

    const currentNow = now();
    cleanupOldOtps(db, currentNow);
    const activeOtp = findLatestActiveStmt.get(phone);
    if (
      !activeOtp ||
      activeOtp.expires_at <= currentNow ||
      activeOtp.attempts >= config.otpMaxAttempts
    ) {
      return null;
    }

    return devOtpCode;
  }

  return { requestOtp, verifyOtp, getDevOtp };
}
