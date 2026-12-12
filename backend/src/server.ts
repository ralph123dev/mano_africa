import { createApp } from './app';
import { env } from './config/env';
import { cleanupOldOtps, createDatabase } from './db/database';

const db = createDatabase(env.SQLITE_PATH);

const app = createApp({
  db,
  config: {
    corsOrigin: env.CORS_ORIGIN,
    infobipBaseUrl: env.INFOBIP_BASE_URL,
    infobipApiKey: env.INFOBIP_API_KEY,
    infobipSender: env.INFOBIP_SENDER,
    otpTtlSeconds: env.OTP_TTL_SECONDS,
    otpMaxAttempts: env.OTP_MAX_ATTEMPTS,
    otpResendCooldownSeconds: env.OTP_RESEND_COOLDOWN_SECONDS,
    otpMaxSendsPerDay: env.OTP_MAX_SENDS_PER_DAY,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN,
    nodeEnv: env.NODE_ENV,
    otpSmsEnabled: env.OTP_SMS_ENABLED,
    devOtpTestPhone: env.OTP_DEV_TEST_PHONE,
    devOtpTestCode: env.OTP_DEV_TEST_CODE,
    devOtpAutoOtp: env.OTP_DEV_AUTO_OTP,
  },
});

// Nettoyage périodique des OTP expirés/consommés toutes les 15 minutes
const cleanupInterval = setInterval(() => {
  try {
    cleanupOldOtps(db);
  } catch (error) {
    console.error(
      '[Cleanup] Erreur nettoyage OTP:',
      error instanceof Error ? error.message : 'Unknown'
    );
  }
}, 15 * 60 * 1000);
cleanupInterval.unref();

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`[Auth API] Serveur démarré sur http://0.0.0.0:${env.PORT}`);
});

function shutdown() {
  clearInterval(cleanupInterval);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
