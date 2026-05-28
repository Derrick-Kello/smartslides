import fs from "fs";
import path from "path";
import Database from "better-sqlite3";

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;

  const root = path.join(process.cwd(), ".data");
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
  const uploads = path.join(root, "uploads");
  if (!fs.existsSync(uploads)) {
    fs.mkdirSync(uploads, { recursive: true });
  }

  const dbPath = path.join(root, "smartslides.db");
  db = new Database(dbPath);
  db.pragma("journal_mode = WAL");

  db.exec(`
    CREATE TABLE IF NOT EXISTS studies (
      id TEXT PRIMARY KEY,
      file_name TEXT NOT NULL,
      page_count INTEGER NOT NULL,
      slide_text TEXT NOT NULL,
      study_index TEXT NOT NULL DEFAULT '',
      quick_summary TEXT NOT NULL DEFAULT '',
      chat_messages TEXT NOT NULL DEFAULT '[]',
      analysis TEXT,
      summaries_json TEXT,
      quiz_json TEXT,
      flashcards_json TEXT,
      mindmap_json TEXT,
      pdf_path TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_studies_updated ON studies (updated_at DESC);
  `);

  return db;
}
