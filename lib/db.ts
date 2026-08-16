import fs from "fs";
import path from "path";
import Database from "better-sqlite3";

let db: Database.Database | null = null;

/**
 * Vercel serverless functions have a read-only filesystem except /tmp.
 * Data there is ephemeral (a fresh instance starts empty), but the app stays
 * fully functional per deployment — uploads, sessions and mastery all work
 * while the instance is warm. Local dev keeps the durable .data directory.
 */
export const DATA_ROOT =
  process.env.VERCEL === "1"
    ? path.join("/tmp", "smartslides")
    : path.join(process.cwd(), ".data");

export function getDb(): Database.Database {
  if (db) return db;

  const uploads = path.join(DATA_ROOT, "uploads");
  fs.mkdirSync(uploads, { recursive: true });

  db = new Database(path.join(DATA_ROOT, "smartslides.db"));
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(SCHEMA);
  return db;
}

/** Close the cached connection so a freshly-downloaded DB file can be reopened. */
export function closeDb(): void {
  if (db) {
    try {
      db.close();
    } catch {
      // Already closed.
    }
    db = null;
  }
}

/**
 * The concept graph is the centre of this schema. Materials feed it, questions
 * hang off it, and mastery is recorded against it. Everything a learner sees is
 * derived from a concept row rather than regenerated from the raw PDF.
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS courses (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  code        TEXT NOT NULL DEFAULT '',
  level       TEXT NOT NULL DEFAULT '',
  exam_date   TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS materials (
  id          TEXT PRIMARY KEY,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  file_name   TEXT NOT NULL,
  page_count  INTEGER NOT NULL DEFAULT 0,
  status      TEXT NOT NULL DEFAULT 'queued',
  progress    REAL NOT NULL DEFAULT 0,
  error       TEXT,
  pdf_path    TEXT,
  raw_text    TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_materials_course ON materials (course_id);

CREATE TABLE IF NOT EXISTS chunks (
  id          TEXT PRIMARY KEY,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  ord         INTEGER NOT NULL,
  text        TEXT NOT NULL,
  page        INTEGER,
  section     TEXT NOT NULL DEFAULT '',
  embedding   BLOB
);
CREATE INDEX IF NOT EXISTS idx_chunks_course ON chunks (course_id, ord);

CREATE TABLE IF NOT EXISTS concepts (
  id               TEXT PRIMARY KEY,
  course_id        TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  kind             TEXT NOT NULL DEFAULT 'definition',
  one_liner        TEXT NOT NULL DEFAULT '',
  definition       TEXT NOT NULL DEFAULT '',
  difficulty       INTEGER NOT NULL DEFAULT 3,
  importance       REAL NOT NULL DEFAULT 0.5,
  source_refs      TEXT NOT NULL DEFAULT '[]',
  order_index      INTEGER NOT NULL DEFAULT 0,
  explanation_json TEXT,
  prompt_version   TEXT NOT NULL DEFAULT '',
  created_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_concepts_course ON concepts (course_id, order_index);

CREATE TABLE IF NOT EXISTS concept_relationships (
  id                TEXT PRIMARY KEY,
  course_id         TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  source_concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  target_concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  type              TEXT NOT NULL,
  weight            REAL NOT NULL DEFAULT 0.5
);
CREATE INDEX IF NOT EXISTS idx_rel_course ON concept_relationships (course_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_rel_unique
  ON concept_relationships (source_concept_id, target_concept_id, type);

CREATE TABLE IF NOT EXISTS questions (
  id             TEXT PRIMARY KEY,
  course_id      TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  concept_id     TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  type           TEXT NOT NULL,
  difficulty     INTEGER NOT NULL DEFAULT 3,
  prompt         TEXT NOT NULL,
  options_json   TEXT,
  correct_index  INTEGER,
  expected_answer TEXT,
  explanation    TEXT NOT NULL DEFAULT '',
  distractor_json TEXT NOT NULL DEFAULT '[]',
  source_refs    TEXT NOT NULL DEFAULT '[]',
  is_boss        INTEGER NOT NULL DEFAULT 0,
  prompt_version TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_questions_concept ON questions (concept_id, difficulty);

CREATE TABLE IF NOT EXISTS mastery (
  course_id             TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  concept_id            TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  score                 REAL NOT NULL DEFAULT 0,
  state                 TEXT NOT NULL DEFAULT 'UNSEEN',
  attempts              INTEGER NOT NULL DEFAULT 0,
  correct_attempts      INTEGER NOT NULL DEFAULT 0,
  confidence            REAL NOT NULL DEFAULT 0.5,
  streak                INTEGER NOT NULL DEFAULT 0,
  max_difficulty_cleared INTEGER NOT NULL DEFAULT 0,
  last_reviewed_at      TEXT,
  next_review_at        TEXT,
  interval_days         REAL NOT NULL DEFAULT 0,
  ease                  REAL NOT NULL DEFAULT 2.5,
  boss_cleared          INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (course_id, concept_id)
);
CREATE INDEX IF NOT EXISTS idx_mastery_review ON mastery (course_id, next_review_at);

CREATE TABLE IF NOT EXISTS attempts (
  id               TEXT PRIMARY KEY,
  course_id        TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  concept_id       TEXT NOT NULL,
  question_id      TEXT NOT NULL,
  session_id       TEXT,
  answer           TEXT NOT NULL DEFAULT '',
  correct          INTEGER NOT NULL DEFAULT 0,
  confidence       REAL NOT NULL DEFAULT 0.5,
  response_time_ms INTEGER NOT NULL DEFAULT 0,
  difficulty       INTEGER NOT NULL DEFAULT 3,
  created_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attempts_course ON attempts (course_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attempts_question ON attempts (question_id);

CREATE TABLE IF NOT EXISTS misconceptions (
  id               TEXT PRIMARY KEY,
  course_id        TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  concept_id       TEXT NOT NULL,
  label            TEXT NOT NULL,
  severity         REAL NOT NULL DEFAULT 0.3,
  observed         INTEGER NOT NULL DEFAULT 1,
  resolved         INTEGER NOT NULL DEFAULT 0,
  last_observed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_misconceptions_concept ON misconceptions (concept_id);

CREATE TABLE IF NOT EXISTS sessions (
  id           TEXT PRIMARY KEY,
  course_id    TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  mode         TEXT NOT NULL DEFAULT 'guided',
  steps_json   TEXT NOT NULL DEFAULT '[]',
  cursor       INTEGER NOT NULL DEFAULT 0,
  xp_earned    INTEGER NOT NULL DEFAULT 0,
  lives_left   INTEGER NOT NULL DEFAULT 3,
  started_at   TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_course ON sessions (course_id, started_at DESC);

CREATE TABLE IF NOT EXISTS xp_events (
  id         TEXT PRIMARY KEY,
  course_id  TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  concept_id TEXT,
  xp         INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_xp_course ON xp_events (course_id, created_at DESC);

CREATE TABLE IF NOT EXISTS achievements (
  id          TEXT PRIMARY KEY,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  key         TEXT NOT NULL,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  unlocked_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_achievements_unique ON achievements (course_id, key);

CREATE TABLE IF NOT EXISTS tutor_messages (
  id         TEXT PRIMARY KEY,
  course_id  TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  role       TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tutor_course ON tutor_messages (course_id, created_at);

CREATE TABLE IF NOT EXISTS concept_resources (
  id          TEXT PRIMARY KEY,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  concept_id  TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,
  title       TEXT NOT NULL,
  url         TEXT NOT NULL,
  creator     TEXT NOT NULL DEFAULT '',
  reason      TEXT NOT NULL DEFAULT '',
  source      TEXT NOT NULL DEFAULT 'knowledge',
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_resources_concept ON concept_resources (concept_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_resources_url ON concept_resources (concept_id, url);
`;

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isId(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function parseJsonColumn<T>(raw: unknown, fallback: T): T {
  if (raw == null || raw === "") return fallback;
  try {
    return JSON.parse(String(raw)) as T;
  } catch {
    return fallback;
  }
}

/** Embeddings are stored as raw float32 to keep the database small. */
export function encodeEmbedding(values: number[]): Buffer {
  return Buffer.from(new Float32Array(values).buffer);
}

export function decodeEmbedding(buf: Buffer | null): number[] {
  if (!buf || buf.length === 0) return [];
  const copy = new Uint8Array(buf).buffer;
  return Array.from(new Float32Array(copy));
}
