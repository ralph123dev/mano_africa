import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import { createApp } from '../src/app';
import { createDatabase } from '../src/db/database';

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

function makeFakeImageBlob(label: string) {
  return new Blob([`fake-jpeg-${label}`], { type: 'image/jpeg' });
}

function makeFakePdfBlob(label: string) {
  return new Blob([`%PDF-1.4 ${label}`], { type: 'application/pdf' });
}

async function setupServer() {
  const db = createDatabase(':memory:');
  const uploadsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mona-expert-test-'));
  const capturedOtps: string[] = [];

  const app = createApp({
    db,
    config: BASE_CONFIG,
    uploadsDir,
    sendSmsOverride: async (_to, text) => {
      const m = text.match(/\b(\d{6})\b/);
      if (m) capturedOtps.push(m[1]);
    },
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // Authentifier un utilisateur test
  await fetch(`${baseUrl}/auth/otp/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '+237690112233' }),
  });
  const otp = capturedOtps[0];
  assert(otp);
  const verifyRes = await fetch(`${baseUrl}/auth/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: '+237690112233', code: otp }),
  });
  const verifyData = (await verifyRes.json()) as { token: string; user: { id: number } };

  return {
    db,
    baseUrl,
    uploadsDir,
    token: verifyData.token,
    userId: verifyData.user.id,
    close: async () => {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      db.close();
      await fs.rm(uploadsDir, { recursive: true, force: true });
    },
  };
}

describe('Expert Application Endpoints', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  it('requires authentication and submits full expert application with files', async () => {
    const ctx = await setupServer();
    cleanups.push(ctx.close);

    // Unauthenticated rejected
    const unauth = await fetch(`${ctx.baseUrl}/expert/application`);
    assert.equal(unauth.status, 401);

    // Build complete multipart FormData
    const form = new FormData();
    form.append('email', 'expert@monaafrica.cm');
    form.append('professionalName', 'Atelier Kamga Pro');
    form.append('age', '29');
    form.append('gender', 'Homme');
    form.append('profilePhoto', makeFakeImageBlob('selfie'), 'selfie.jpg');
    form.append('cniRecto', makeFakeImageBlob('recto'), 'cni-recto.jpg');
    form.append('cniVerso', makeFakeImageBlob('verso'), 'cni-verso.jpg');
    form.append('neighborhoodProof', makeFakePdfBlob('eneo'), 'eneo.pdf');
    form.append('professionalDoc', makeFakePdfBlob('diplome'), 'diplome.pdf');
    form.append('portfolioPhotos', makeFakeImageBlob('real1'), 'real1.jpg');
    form.append('portfolioPhotos', makeFakeImageBlob('real2'), 'real2.jpg');
    form.append('portfolioPhotos', makeFakeImageBlob('real3'), 'real3.jpg');

    const submitRes = await fetch(`${ctx.baseUrl}/expert/application`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ctx.token}` },
      body: form,
    });
    assert.equal(submitRes.status, 200);
    const submitJson = (await submitRes.json()) as {
      success: boolean;
      user: { email: string; role: string; expertStatus: string; profilePhotoFile: string };
      application: {
        professionalName: string;
        age: number;
        gender: string;
        status: string;
        profilePhotoFile: string;
      };
    };

    assert.equal(submitJson.success, true);
    assert.equal(submitJson.user.email, 'expert@monaafrica.cm');
    assert.equal(submitJson.user.role, 'pro');
    assert.equal(submitJson.user.expertStatus, 'pending');
    assert.equal(submitJson.application.professionalName, 'Atelier Kamga Pro');
    assert.equal(submitJson.application.age, 29);
    assert.equal(submitJson.application.gender, 'Homme');
    assert.equal(submitJson.application.status, 'pending');

    // Fetch saved application
    const getRes = await fetch(`${ctx.baseUrl}/expert/application`, {
      headers: { Authorization: `Bearer ${ctx.token}` },
    });
    assert.equal(getRes.status, 200);
    const getJson = (await getRes.json()) as { application: { status: string } };
    assert.equal(getJson.application.status, 'pending');

    // Fetch own profile photo file
    const fileRes = await fetch(
      `${ctx.baseUrl}/expert/files/${encodeURIComponent(submitJson.application.profilePhotoFile)}`,
      { headers: { Authorization: `Bearer ${ctx.token}` } }
    );
    assert.equal(fileRes.status, 200);
    assert.equal(await fileRes.text(), 'fake-jpeg-selfie');
  });

  it('rejects incomplete portfolio or underage applicant and cleans up uploaded files', async () => {
    const ctx = await setupServer();
    cleanups.push(ctx.close);

    const form = new FormData();
    form.append('email', 'young@monaafrica.cm');
    form.append('professionalName', 'Jeune Artisan');
    form.append('age', '16');
    form.append('gender', 'Femme');
    form.append('profilePhoto', makeFakeImageBlob('selfie'), 'selfie.jpg');
    form.append('cniRecto', makeFakeImageBlob('recto'), 'cni-recto.jpg');
    form.append('cniVerso', makeFakeImageBlob('verso'), 'cni-verso.jpg');
    form.append('neighborhoodProof', makeFakeImageBlob('camwater'), 'camwater.jpg');
    form.append('professionalDoc', makeFakeImageBlob('cert'), 'cert.jpg');
    form.append('portfolioPhotos', makeFakeImageBlob('real1'), 'real1.jpg');
    form.append('portfolioPhotos', makeFakeImageBlob('real2'), 'real2.jpg');

    const badRes = await fetch(`${ctx.baseUrl}/expert/application`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ctx.token}` },
      body: form,
    });
    assert.equal(badRes.status, 400);

    const userUploadDir = path.join(ctx.uploadsDir, String(ctx.userId));
    const remainingFiles = await fs.readdir(userUploadDir).catch(() => []);
    assert.equal(remainingFiles.length, 0);
  });

  it('allows switching back to client role', async () => {
    const ctx = await setupServer();
    cleanups.push(ctx.close);

    const res = await fetch(`${ctx.baseUrl}/expert/role`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ctx.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ role: 'client' }),
    });
    assert.equal(res.status, 200);
    const data = (await res.json()) as { user: { role: string } };
    assert.equal(data.user.role, 'client');
  });

  it('cancels a pending application and removes its uploaded files', async () => {
    const ctx = await setupServer();
    cleanups.push(ctx.close);

    const form = new FormData();
    form.append('email', 'cancel@monaafrica.cm');
    form.append('professionalName', 'Atelier Test');
    form.append('age', '31');
    form.append('gender', 'Homme');
    form.append('profilePhoto', makeFakeImageBlob('selfie'), 'selfie.jpg');
    form.append('cniRecto', makeFakeImageBlob('recto'), 'cni-recto.jpg');
    form.append('cniVerso', makeFakeImageBlob('verso'), 'cni-verso.jpg');
    form.append('neighborhoodProof', makeFakePdfBlob('address'), 'address.pdf');
    form.append('professionalDoc', makeFakePdfBlob('certificate'), 'certificate.pdf');
    form.append('portfolioPhotos', makeFakeImageBlob('work-1'), 'work-1.jpg');
    form.append('portfolioPhotos', makeFakeImageBlob('work-2'), 'work-2.jpg');
    form.append('portfolioPhotos', makeFakeImageBlob('work-3'), 'work-3.jpg');

    const submitted = await fetch(`${ctx.baseUrl}/expert/application`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ctx.token}` },
      body: form,
    });
    assert.equal(submitted.status, 200);

    const cancelled = await fetch(`${ctx.baseUrl}/expert/application/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ctx.token}` },
    });
    assert.equal(cancelled.status, 200);
    const cancelledJson = (await cancelled.json()) as {
      application: null;
      user: { role: string; expertStatus: string; profilePhotoFile: string | null };
    };
    assert.equal(cancelledJson.application, null);
    assert.equal(cancelledJson.user.role, 'client');
    assert.equal(cancelledJson.user.expertStatus, 'none');
    assert.equal(cancelledJson.user.profilePhotoFile, null);

    const current = await fetch(`${ctx.baseUrl}/expert/application`, {
      headers: { Authorization: `Bearer ${ctx.token}` },
    });
    const currentJson = (await current.json()) as { application: null };
    assert.equal(currentJson.application, null);

    const userUploadDir = path.join(ctx.uploadsDir, String(ctx.userId));
    const remainingFiles = await fs.readdir(userUploadDir).catch(() => []);
    assert.equal(remainingFiles.length, 0);
  });
});
