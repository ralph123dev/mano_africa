import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type DatabaseInstance = Database.Database;

/**
 * Initialise la base SQLite et crée les tables/index nécessaires.
 */
export function createDatabase(dbPath: string): DatabaseInstance {
  if (dbPath !== ':memory:') {
    const resolved = path.resolve(dbPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      email TEXT,
      password_hash TEXT,
      first_name TEXT,
      last_name TEXT,
      city TEXT,
      district TEXT,
      language TEXT,
      role TEXT NOT NULL DEFAULT 'client',
      expert_status TEXT NOT NULL DEFAULT 'none',
      profile_photo_path TEXT
    );

    CREATE TABLE IF NOT EXISTS expert_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      professional_name TEXT NOT NULL,
      age INTEGER NOT NULL,
      gender TEXT NOT NULL,
      profile_photo_path TEXT NOT NULL,
      cni_recto_path TEXT NOT NULL,
      cni_verso_path TEXT NOT NULL,
      neighborhood_proof_path TEXT NOT NULL,
      professional_doc_path TEXT NOT NULL,
      portfolio_photo_1_path TEXT NOT NULL,
      portfolio_photo_2_path TEXT NOT NULL,
      portfolio_photo_3_path TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      ip TEXT,
      sent_ok INTEGER NOT NULL DEFAULT 1,
      consumed_at INTEGER,
      invalidated_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_otp_phone_created
      ON otp_codes (phone, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_otp_ip_created
      ON otp_codes (ip, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_otp_expires
      ON otp_codes (expires_at);
  `);

  const userColumns = db.prepare('PRAGMA table_info(users)').all() as { name: string }[];
  const existingColumns = new Set(userColumns.map(({ name }) => name));
  const profileColumns = [
    ['email', 'TEXT'],
    ['password_hash', 'TEXT'],
    ['first_name', 'TEXT'],
    ['last_name', 'TEXT'],
    ['city', 'TEXT'],
    ['district', 'TEXT'],
    ['language', 'TEXT'],
    ['role', "TEXT NOT NULL DEFAULT 'client'"],
    ['expert_status', "TEXT NOT NULL DEFAULT 'none'"],
    ['profile_photo_path', 'TEXT'],
  ] as const;

  for (const [name, type] of profileColumns) {
    if (!existingColumns.has(name)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
    }
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email
      ON users (email COLLATE NOCASE)
      WHERE email IS NOT NULL;
  `);

  return db;
}

/**
 * Supprime les OTP expirés ou consommés de plus de 24 heures
 * (conserve la fenêtre glissante de 24 heures pour le rate limiting).
 */
export function cleanupOldOtps(db: DatabaseInstance, nowMs: number = Date.now()): number {
  const oneDayAgo = nowMs - 24 * 60 * 60 * 1000;
  const stmt = db.prepare(`
    DELETE FROM otp_codes
    WHERE created_at < ?
      AND (expires_at < ? OR consumed_at IS NOT NULL OR invalidated_at IS NOT NULL)
  `);
  const result = stmt.run(oneDayAgo, nowMs);
  return result.changes;
}
