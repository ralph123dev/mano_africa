import jwt from 'jsonwebtoken';
import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db/database';
import { createInfobipService } from '../src/services/infobip.service';
import { normalizeCameroonMobile } from '../src/utils/phone';

const BASE_CONFIG = {
  corsOrigin: '*',
  infobipBaseUrl: 'test.api.infobip.com',
  infobipApiKey: 'test-secret-key',
  infobipSender: 'InfoSMS',
  otpTtlSeconds: 300,
  otpMaxAttempts: 5,
  otpResendCooldownSeconds: 60,
  otpMaxSendsPerDay: 9,
  jwtSecret: 'super-secret-jwt-key-for-tests-1234',
  jwtExpiresIn: '7d',
};

async function startTestServer(options: {
  now?: () => number;
  sendSmsOverride?: (to: string, text: string) => Promise<void>;
  config?: {
    nodeEnv?: 'development' | 'test' | 'production';
    otpSmsEnabled?: boolean;
    devOtpTestPhone?: string;
    devOtpTestCode?: string;
    devOtpAutoOtp?: boolean;
  };
}) {
  const db = createDatabase(':memory:');
  const capturedSms: Array<{ to: string; text: string }> = [];

  const app = createApp({
    db,
    config: { ...BASE_CONFIG, ...options.config },
    now: options.now,
    sendSmsOverride:
      options.sendSmsOverride ??
      (async (to, text) => {
        capturedSms.push({ to, text });
      }),
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  return {
    db,
    baseUrl,
    capturedSms,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      db.close();
    },
  };
}

async function postJson(baseUrl: string, path: string, body: unknown, token?: string) {
  const testIp = `192.0.2.${(Number(new URL(baseUrl).port) % 253) + 1}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Forwarded-For': testIp,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as Record<string, unknown>;
  return { status: response.status, json };
}

function extractOtp(smsText: string): string {
  const match = smsText.match(/\b(\d{6})\b/);
  assert(match, 'SMS should contain 6-digit OTP');
  return match[1];
}

describe('OTP Auth Backend (Cameroun + Infobip)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  it('normalizes Cameroon mobile numbers and rejects non-Cameroon or landline numbers', async () => {
    const ctx = await startTestServer({});
    cleanups.push(ctx.close);

    // Non-Cameroon (+225) rejected
    const ivorian = await postJson(ctx.baseUrl, '/auth/otp/request', {
      phone: '+2250123456789',
    });
    assert.equal(ivorian.status, 400);
    assert.equal(ivorian.json.success, false);

    // Cameroon landline (+237222222222) rejected
    const landline = await postJson(ctx.baseUrl, '/auth/otp/request', {
      phone: '+237222222222',
    });
    assert.equal(landline.status, 400);
    assert.equal(landline.json.success, false);

    for (const prefix of ['620', '621']) {
      assert.throws(
        () => normalizeCameroonMobile(`+237${prefix}123456`),
        /620 ou 621/
      );
    }

    // Valid Cameroon mobile formatted locally ("6 90 12 34 56") accepted & normalized
    const valid = await postJson(ctx.baseUrl, '/auth/otp/request', {
      phone: '6 90 12 34 56',
    });
    assert.equal(valid.status, 200);
    assert.equal(valid.json.success, true);
    assert.equal(ctx.capturedSms.length, 1);
    assert.equal(ctx.capturedSms[0].to, '+237690123456');
  });

  it('stores only hashed OTP, verifies once, issues JWT, and blocks reuse', async () => {
    let fakeNow = 1_700_000_000_000;
    const ctx = await startTestServer({ now: () => fakeNow });
    cleanups.push(ctx.close);

    const reqRes = await postJson(ctx.baseUrl, '/auth/otp/request', {
      phone: '+237677123456',
    });
    assert.equal(reqRes.status, 200);
    assert.equal(reqRes.json.message, 'Si le numéro est valide, un code a été envoyé.');
    assert.equal('code' in reqRes.json, false);

    const otp = extractOtp(ctx.capturedSms[0].text);
    const dbRow = ctx.db
      .prepare('SELECT phone, otp_hash FROM otp_codes WHERE phone = ?')
      .get('+237677123456') as { phone: string; otp_hash: string };

    assert.equal(dbRow.phone, '+237677123456');
    assert.notEqual(dbRow.otp_hash, otp);
    assert.equal(dbRow.otp_hash.startsWith('$2'), true);

    const verifyRes = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '677123456',
      code: otp,
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.json.success, true);
    assert.equal(typeof verifyRes.json.token, 'string');

    const decoded = jwt.verify(verifyRes.json.token as string, BASE_CONFIG.jwtSecret) as {
      phone: string;
    };
    assert.equal(decoded.phone, '+237677123456');

    // Second use of same OTP must fail
    const reuseRes = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '+237677123456',
      code: otp,
    });
    assert.equal(reuseRes.status, 400);
    assert.equal(reuseRes.json.success, false);
    assert.equal(reuseRes.json.message, 'Code invalide ou expiré.');
  });

  it('registers profile credentials and authenticates by email and password', async () => {
    const ctx = await startTestServer({
      config: {
        nodeEnv: 'development',
        devOtpTestPhone: '+237677123456',
        devOtpTestCode: '123456',
      },
    });
    cleanups.push(ctx.close);

    await postJson(ctx.baseUrl, '/auth/otp/request', { phone: '+237677123456' });
    const verified = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '+237677123456',
      code: '123456',
    });
    assert.equal(verified.status, 200);
    const token = verified.json.token as string;

    const details = {
      email: 'Aicha@example.com',
      password: 'mot-de-passe-solide',
      firstName: 'Aïcha',
      lastName: 'Tchamba',
      city: 'Douala',
      district: 'Bonapriso',
      language: 'fr',
    };
    const registered = await postJson(ctx.baseUrl, '/auth/register', details, token);
    assert.equal(registered.status, 200);
    assert.equal(registered.json.success, true);
    assert.equal((registered.json.user as Record<string, unknown>).email, 'aicha@example.com');

    const stored = ctx.db
      .prepare('SELECT password_hash FROM users WHERE phone = ?')
      .get('+237677123456') as { password_hash: string };
    assert.notEqual(stored.password_hash, details.password);
    assert.equal(stored.password_hash.startsWith('$2'), true);

    const loggedIn = await postJson(ctx.baseUrl, '/auth/login', {
      email: 'AICHA@example.com',
      password: details.password,
    });
    assert.equal(loggedIn.status, 200);
    assert.equal(typeof loggedIn.json.token, 'string');
    assert.equal((loggedIn.json.user as Record<string, unknown>).firstName, 'Aïcha');

    const wrongPassword = await postJson(ctx.baseUrl, '/auth/login', {
      email: details.email,
      password: 'incorrect',
    });
    assert.equal(wrongPassword.status, 401);
    assert.equal(wrongPassword.json.message, 'Email ou mot de passe incorrect.');
  });

  it('rejects duplicate email addresses during registration', async () => {
    const ctx = await startTestServer({});
    cleanups.push(ctx.close);

    await postJson(ctx.baseUrl, '/auth/otp/request', { phone: '+237677123456' });
    const verified = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '+237677123456',
      code: extractOtp(ctx.capturedSms[0].text),
    });
    const firstToken = verified.json.token as string;
    const details = {
      email: 'duplicate@example.com',
      password: 'mot-de-passe-solide',
      firstName: 'Aïcha',
      lastName: 'Tchamba',
      city: 'Douala',
      district: 'Bonapriso',
      language: 'fr',
    };
    assert.equal((await postJson(ctx.baseUrl, '/auth/register', details, firstToken)).status, 200);

    await postJson(ctx.baseUrl, '/auth/otp/request', { phone: '+237677123457' });
    const secondVerified = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '+237677123457',
      code: extractOtp(ctx.capturedSms[1].text),
    });
    const duplicate = await postJson(
      ctx.baseUrl,
      '/auth/register',
      details,
      secondVerified.json.token as string
    );
    assert.equal(duplicate.status, 409);
  });

  it('auto-fills and verifies OTP for any development phone, but not in production', async () => {
    const ctx = await startTestServer({
      config: {
        nodeEnv: 'development',
        devOtpTestPhone: '+237677123456',
        devOtpTestCode: '123456',
        devOtpAutoOtp: true,
      },
    });
    cleanups.push(ctx.close);

    await postJson(ctx.baseUrl, '/auth/otp/request', { phone: '+237677123456' });
    const devCode = await postJson(ctx.baseUrl, '/auth/otp/dev-code', {
      phone: '+237677123456',
    });
    assert.equal(devCode.status, 200);
    assert.equal(devCode.json.code, '123456');

    await postJson(ctx.baseUrl, '/auth/otp/request', { phone: '+237677123457' });
    const otherPhoneCode = await postJson(ctx.baseUrl, '/auth/otp/dev-code', {
      phone: '+237677123457',
    });
    assert.equal(otherPhoneCode.status, 200);
    assert.equal(otherPhoneCode.json.code, '123456');
    assert.equal(ctx.capturedSms.length, 0);

    const otherPhoneVerified = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '+237677123457',
      code: '123456',
    });
    assert.equal(otherPhoneVerified.status, 200);

    const verified = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '+237677123456',
      code: '123456',
    });
    assert.equal(verified.status, 200);
    const consumedCode = await postJson(ctx.baseUrl, '/auth/otp/dev-code', {
      phone: '+237677123456',
    });
    assert.equal(consumedCode.json.code, null);

    const production = await startTestServer({
      config: {
        nodeEnv: 'production',
        devOtpTestPhone: '+237677123456',
        devOtpTestCode: '123456',
        devOtpAutoOtp: true,
      },
    });
    cleanups.push(production.close);

    await postJson(production.baseUrl, '/auth/otp/request', {
      phone: '+237677123458',
    });
    const productionCode = await postJson(production.baseUrl, '/auth/otp/dev-code', {
      phone: '+237677123458',
    });
    assert.equal(productionCode.json.code, null);
    assert.equal(production.capturedSms.length, 1);
    assert.equal(production.capturedSms[0].to, '+237677123458');
  });

  it('enforces 60s resend cooldown and max 9 sends per 24-hour limit', async () => {
    let fakeNow = 1_700_000_000_000;
    const ctx = await startTestServer({ now: () => fakeNow });
    cleanups.push(ctx.close);

    const first = await postJson(ctx.baseUrl, '/auth/otp/request', {
      phone: '+237699001122',
    });
    assert.equal(first.status, 200);

    // Resend after 30s -> 429 cooldown
    fakeNow += 30_000;
    const tooFast = await postJson(ctx.baseUrl, '/auth/otp/resend', {
      phone: '+237699001122',
    });
    assert.equal(tooFast.status, 429);
    assert.equal(tooFast.json.success, false);

    // 8 more sends spaced by 65s each (total 9 in 24 hours)
    for (let i = 0; i < 8; i++) {
      fakeNow += 65_000;
      const res = await postJson(ctx.baseUrl, '/auth/otp/resend', {
        phone: '+237699001122',
      });
      assert.equal(res.status, 200);
    }

    // 10th send within 24 hours -> 429 daily limit (max 9)
    fakeNow += 65_000;
    const tenth = await postJson(ctx.baseUrl, '/auth/otp/resend', {
      phone: '+237699001122',
    });
    assert.equal(tenth.status, 429);
    assert.equal(tenth.json.success, false);
    assert.match(String(tenth.json.message), /atteint la limite de 9 codes/i);

    // The limit remains in effect until the 24-hour window has elapsed.
    fakeNow += 23 * 60 * 60 * 1000;
    const stillLimited = await postJson(ctx.baseUrl, '/auth/otp/resend', {
      phone: '+237699001122',
    });
    assert.equal(stillLimited.status, 429);

    fakeNow += 60 * 60 * 1000 + 1;
    const afterWindow = await postJson(ctx.baseUrl, '/auth/otp/resend', {
      phone: '+237699001122',
    });
    assert.equal(afterWindow.status, 200);
  });

  it('invalidates OTP after 5 failed attempts and rejects expired OTPs', async () => {
    let fakeNow = 1_700_000_000_000;
    const ctx = await startTestServer({ now: () => fakeNow });
    cleanups.push(ctx.close);

    await postJson(ctx.baseUrl, '/auth/otp/request', { phone: '+237655001122' });
    const realOtp = extractOtp(ctx.capturedSms[0].text);
    const wrongOtp = realOtp === '000000' ? '999999' : '000000';

    for (let i = 0; i < 5; i++) {
      const bad = await postJson(ctx.baseUrl, '/auth/otp/verify', {
        phone: '+237655001122',
        code: wrongOtp,
      });
      assert.equal(bad.status, 400);
    }

    // Even the real OTP must now be rejected because max attempts invalidated it
    const afterLock = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '+237655001122',
      code: realOtp,
    });
    assert.equal(afterLock.status, 400);
    assert.equal(afterLock.json.message, 'Code invalide ou expiré.');

    // Expiry check (> 5 minutes)
    fakeNow += 120_000;
    await postJson(ctx.baseUrl, '/auth/otp/request', { phone: '+237655001122' });
    const secondOtp = extractOtp(ctx.capturedSms[1].text);
    fakeNow += 301_000;

    const expired = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '+237655001122',
      code: secondOtp,
    });
    assert.equal(expired.status, 400);
    assert.equal(expired.json.message, 'Code invalide ou expiré.');
  });

  it('handles Infobip rejection statuses safely without exposing technical details', async () => {
    const infobip = createInfobipService(
      {
        baseUrl: 'test.api.infobip.com',
        apiKey: 'secret-key',
        sender: 'InfoSMS',
      },
      async () =>
        new Response(
          JSON.stringify({
            messages: [
              {
                status: {
                  groupName: 'REJECTED',
                  name: 'REJECTED_NOT_ENOUGH_CREDITS',
                  description: 'Not enough credits on Infobip account',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
    );

    const ctx = await startTestServer({ sendSmsOverride: infobip.sendSms });
    cleanups.push(ctx.close);

    const res = await postJson(ctx.baseUrl, '/auth/otp/request', {
      phone: '+237677000111',
    });
    assert.equal(res.status, 502);
    assert.equal(res.json.success, false);
    assert.equal(
      String(res.json.message).toLowerCase().includes('infobip'),
      false,
      'Client error must not expose Infobip details'
    );
    assert.equal(
      String(res.json.message).toLowerCase().includes('credits'),
      false,
      'Client error must not expose Infobip reason'
    );
  });

  it('detects trial destination rejection in Infobip logs without consuming the 9-OTP limit', async () => {
    let callIndex = 0;
    const infobip = createInfobipService(
      {
        baseUrl: 'test.api.infobip.com',
        apiKey: 'secret-key',
        sender: 'InfoSMS',
        deliveryCheckDelayMs: 0,
      },
      async (url) => {
        callIndex += 1;
        if (String(url).includes('/sms/3/messages')) {
          return new Response(
            JSON.stringify({
              messages: [
                {
                  messageId: 'msg-trial-1',
                  status: { groupName: 'PENDING', name: 'PENDING_ACCEPTED' },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            results: [
              {
                messageId: 'msg-trial-1',
                status: {
                  groupName: 'REJECTED',
                  name: 'REJECTED_DESTINATION_NOT_REGISTERED',
                  description: 'Destination not registered',
                },
                error: {
                  name: 'EC_DEST_ADDRESS_NOT_IN_SMS_DEMO',
                  description: 'Destination address not in whitelist for SMS demo',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
    );

    const ctx = await startTestServer({ sendSmsOverride: infobip.sendSms });
    cleanups.push(ctx.close);

    const res = await postJson(ctx.baseUrl, '/auth/otp/request', {
      phone: '+237656991619',
    });
    assert.equal(res.status, 502);
    assert.equal(res.json.success, false);
    assert.equal(callIndex, 2);

    const row = ctx.db
      .prepare('SELECT sent_ok FROM otp_codes WHERE phone = ?')
      .get('+237656991619') as { sent_ok: number };
    assert.equal(row.sent_ok, 0);
  });

  it('generates and returns 6-digit autoCode without calling SMS API when otpSmsEnabled is false', async () => {
    const ctx = await startTestServer({
      config: {
        nodeEnv: 'development',
        otpSmsEnabled: false,
        devOtpAutoOtp: true,
      },
    });
    cleanups.push(ctx.close);

    const reqRes = await postJson(ctx.baseUrl, '/auth/otp/request', {
      phone: '+237689112233',
    });
    assert.equal(reqRes.status, 200);
    assert.equal(reqRes.json.success, true);
    assert.match(String(reqRes.json.autoCode), /^\d{6}$/);
    assert.equal(ctx.capturedSms.length, 0);

    const verifyRes = await postJson(ctx.baseUrl, '/auth/otp/verify', {
      phone: '+237689112233',
      code: reqRes.json.autoCode,
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.json.success, true);
    assert.equal(typeof verifyRes.json.token, 'string');
  });
});
