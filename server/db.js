import fs from "node:fs/promises";
import path from "node:path";
import sqlite3Module from "sqlite3";
import { open } from "sqlite";
import { config } from "./config.js";

const sqlite3 = sqlite3Module.verbose();
let dbPromise;

export async function ensureDataDirs() {
  await Promise.all([
    fs.mkdir(config.DATA_DIR, { recursive: true }),
    fs.mkdir(config.UPLOADS_DIR, { recursive: true }),
    fs.mkdir(config.GENERATED_DIR, { recursive: true }),
    fs.mkdir(config.FINALS_DIR, { recursive: true }),
    fs.mkdir(config.QR_DIR, { recursive: true })
  ]);
}

export async function getDb() {
  if (!dbPromise) {
    await ensureDataDirs();
    dbPromise = open({
      filename: config.DB_PATH,
      driver: sqlite3.Database
    });
    const db = await dbPromise;
    await db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        style TEXT NOT NULL,
        status TEXT NOT NULL,
        ai_mode TEXT NOT NULL,
        consent INTEGER NOT NULL DEFAULT 0,
        original_path TEXT,
        original_mime TEXT,
        ai_path TEXT,
        final_path TEXT,
        qr_path TEXT,
        download_url TEXT,
        error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_created_at
        ON sessions(created_at DESC);
    `);
    await ensureSessionColumn(db, "original_mime", "TEXT");
  }
  return dbPromise;
}

async function ensureSessionColumn(db, columnName, columnType) {
  const columns = await db.all("PRAGMA table_info(sessions)");
  if (!columns.some((column) => column.name === columnName)) {
    await db.exec(`ALTER TABLE sessions ADD COLUMN ${columnName} ${columnType}`);
  }
}

export async function createSession(session) {
  const db = await getDb();
  await db.run(
    `INSERT INTO sessions (
      id, mode, style, status, ai_mode, consent, original_path, original_mime,
      ai_path, final_path, qr_path, download_url, error, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      session.id,
      session.mode,
      session.style,
      session.status,
      session.ai_mode,
      session.consent ? 1 : 0,
      session.original_path || null,
      session.original_mime || null,
      session.ai_path || null,
      session.final_path || null,
      session.qr_path || null,
      session.download_url || null,
      session.error || null,
      session.created_at,
      session.updated_at
    ]
  );
}

export async function updateSession(id, changes) {
  const db = await getDb();
  const allowed = [
    "mode",
    "style",
    "status",
    "ai_mode",
    "consent",
    "original_path",
    "original_mime",
    "ai_path",
    "final_path",
    "qr_path",
    "download_url",
    "error",
    "updated_at"
  ];
  const keys = Object.keys(changes).filter((key) => allowed.includes(key));
  if (!keys.length) return;
  const assignments = keys.map((key) => `${key} = ?`).join(", ");
  await db.run(
    `UPDATE sessions SET ${assignments} WHERE id = ?`,
    [...keys.map((key) => changes[key]), id]
  );
}

export async function getSession(id) {
  const db = await getDb();
  return db.get("SELECT * FROM sessions WHERE id = ?", id);
}

export async function listSessions(limit = 100) {
  const db = await getDb();
  return db.all(
    "SELECT * FROM sessions ORDER BY created_at DESC LIMIT ?",
    Math.min(Math.max(Number(limit) || 100, 1), 500)
  );
}

export async function removeSession(id) {
  const db = await getDb();
  const session = await getSession(id);
  if (!session) return null;
  await db.run("DELETE FROM sessions WHERE id = ?", id);
  await Promise.all(
    [
      session.original_path,
      session.ai_path,
      session.final_path,
      session.qr_path,
      path.join(config.GENERATED_DIR, `${id}.png`),
      path.join(config.FINALS_DIR, `${id}.png`),
      path.join(config.QR_DIR, `${id}.png`)
    ]
      .filter(Boolean)
      .map(async (filePath) => {
        const resolved = path.resolve(filePath);
        if (!resolved.startsWith(path.resolve(config.DATA_DIR))) return;
        await fs.unlink(resolved).catch(() => {});
      })
  );
  return session;
}
