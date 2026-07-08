import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

// Next.js dev'de route handler / server component ayrı runtime'larda çalışabilir;
// bağlantıyı globalThis üzerinde tekilleştiriyoruz. Veri diskte (WAL) olduğu için
// süreçler arası tutarlılık SQLite tarafından garanti edilir.
const g = globalThis as unknown as { __mvaultDb?: Database.Database };

function init(): Database.Database {
  const dir = path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  const db = new Database(path.join(dir, "muhasebevault.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      firm TEXT,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      testator_name TEXT NOT NULL,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'sealed',
      dsa_public TEXT,
      dsa_secret_wrapped TEXT,
      kem_public TEXT,
      kem_ciphertext TEXT,
      kem_wrapped_datakey TEXT,
      released_key_wrapped TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      opened_at TEXT
    );
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id),
      filename TEXT NOT NULL,
      mime TEXT,
      size INTEGER,
      ciphertext BLOB NOT NULL,
      iv TEXT NOT NULL,
      tag TEXT NOT NULL,
      sha256_plain TEXT NOT NULL,
      signature TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS heirs (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id),
      full_name TEXT NOT NULL,
      relation TEXT,
      email TEXT,
      share_percent REAL
    );
    CREATE TABLE IF NOT EXISTS key_shares (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id),
      idx INTEGER NOT NULL,
      custodian TEXT NOT NULL,
      share_wrapped TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS approvers (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id),
      role_label TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      approved_at TEXT
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      case_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      action TEXT NOT NULL,
      actor TEXT NOT NULL,
      details TEXT,
      ts TEXT NOT NULL,
      prev_hash TEXT NOT NULL,
      hash TEXT NOT NULL,
      signature TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_case ON audit_log(case_id, seq);
  `);
  return db;
}

export function getDb(): Database.Database {
  if (!g.__mvaultDb) g.__mvaultDb = init();
  return g.__mvaultDb;
}
