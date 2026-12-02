import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db/database';
import { createInfobipService } from '../src/services/infobip.service';

const BASE_CONFIG = {
  corsOrigin: '*',
  infobipBaseUrl: 'test.api.infobip.com',
  infobipApiKey: 'test-secret-key',
  infobipSender: 'InfoSMS',
  otpTtlSeconds: 300,
  otpMaxAttempts: 5,
  otpResendCooldownSeconds: 60,
  otpMaxSendsPerHour: 5,
  jwtSecret: 'super-secret-jwt-key-for-tests-1234',
  jwtExpiresIn: '7d',
};

async function startTestServer(options: {
  now?: () => number;
  sendSmsOverride?: (to: string, text: string) => Promise<void>;
}) {
  const db = createDatabase(':memory:');
  const capturedSms: Array<{ to: string; text: string }> = [];

  const app = createApp({
    db,
    config: BASE_CONFIG,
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

async function postJson(baseUrl: string, path: string, body: unknown) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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

  it('enforces 60s resend cooldown and 5 sends per hour limit', async () => {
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

    // 4 more sends spaced by 65s each (total 5 in 1 hour)
    for (let i = 0; i < 4; i++) {
      fakeNow += 65_000;
      const res = await postJson(ctx.baseUrl, '/auth/otp/resend', {
        phone: '+237699001122',
      });
      assert.equal(res.status, 200);
    }

    // 6th send within the same hour -> 429 hourly limit
    fakeNow += 65_000;
    const sixth = await postJson(ctx.baseUrl, '/auth/otp/resend', {
      phone: '+237699001122',
    });
    assert.equal(sixth.status, 429);
    assert.equal(sixth.json.success, false);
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
});
