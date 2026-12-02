import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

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
      created_at INTEGER NOT NULL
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

  return db;
}

/**
 * Supprime les OTP expirés ou consommés de plus d'une heure
 * (conserve la fenêtre glissante d'une heure pour le rate limiting).
 */
export function cleanupOldOtps(db: DatabaseInstance, nowMs: number = Date.now()): number {
  const oneHourAgo = nowMs - 60 * 60 * 1000;
  const stmt = db.prepare(`
    DELETE FROM otp_codes
    WHERE created_at < ?
      AND (expires_at < ? OR consumed_at IS NOT NULL OR invalidated_at IS NOT NULL)
  `);
  const result = stmt.run(oneHourAgo, nowMs);
  return result.changes;
}
