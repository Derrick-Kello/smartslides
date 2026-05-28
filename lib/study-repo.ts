import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { getDb } from "@/lib/db";
import type { QuizQuestion } from "@/lib/quiz-types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type StudyListItem = {
  id: string;
  fileName: string;
  pageCount: number;
  updatedAt: string;
};

export type StudyPayload = {
  id: string;
  fileName: string;
  pageCount: number;
  slideText: string;
  studyIndex: string;
  quickSummary: string;
  chatMessages: { role: "user" | "assistant"; content: string }[];
  analysis: string | null;
  summaries: Record<string, string>;
  quizQuestions: QuizQuestion[];
  flashcards: unknown[];
  mindmap: unknown | null;
  hasPdf: boolean;
};

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (raw == null || raw === "") return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToPayload(row: Record<string, unknown>): StudyPayload {
  const id = String(row.id);
  const pdfPath = row.pdf_path ? String(row.pdf_path) : "";
  const abs = pdfPath ? path.join(process.cwd(), ".data", pdfPath) : "";
  const hasPdf = Boolean(pdfPath && fs.existsSync(abs));

  return {
    id,
    fileName: String(row.file_name),
    pageCount: Number(row.page_count) || 0,
    slideText: String(row.slide_text),
    studyIndex: String(row.study_index ?? ""),
    quickSummary: String(row.quick_summary ?? ""),
    chatMessages: safeJsonParse(String(row.chat_messages ?? "[]"), []),
    analysis: row.analysis != null ? String(row.analysis) : null,
    summaries: safeJsonParse(String(row.summaries_json ?? "{}"), {}),
    quizQuestions: safeJsonParse(String(row.quiz_json ?? "[]"), []),
    flashcards: safeJsonParse(String(row.flashcards_json ?? "[]"), []),
    mindmap:
      row.mindmap_json != null && String(row.mindmap_json).length > 0
        ? safeJsonParse(String(row.mindmap_json), null)
        : null,
    hasPdf,
  };
}

export function listStudies(): StudyListItem[] {
  const rows = getDb()
    .prepare(
      `SELECT id, file_name AS fileName, page_count AS pageCount, updated_at AS updatedAt
       FROM studies ORDER BY datetime(updated_at) DESC`
    )
    .all() as StudyListItem[];
  return rows;
}

export function getStudy(id: string): StudyPayload | null {
  if (!UUID_RE.test(id)) return null;
  const row = getDb()
    .prepare(`SELECT * FROM studies WHERE id = ?`)
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return rowToPayload(row);
}

export function getPdfRelativePath(id: string): string | null {
  if (!UUID_RE.test(id)) return null;
  const row = getDb()
    .prepare(`SELECT pdf_path FROM studies WHERE id = ?`)
    .get(id) as { pdf_path: string | null } | undefined;
  if (!row?.pdf_path) return null;
  return row.pdf_path;
}

export function getPdfAbsolutePath(id: string): string | null {
  const rel = getPdfRelativePath(id);
  if (!rel) return null;
  const abs = path.join(process.cwd(), ".data", rel);
  if (!abs.startsWith(path.join(process.cwd(), ".data"))) return null;
  return fs.existsSync(abs) ? abs : null;
}

export type CreateStudyInput = {
  fileName: string;
  pageCount: number;
  slideText: string;
  studyIndex: string;
  quickSummary: string;
  pdfBuffer: Buffer | null;
};

export function createStudy(input: CreateStudyInput): { id: string } {
  const id = randomUUID();
  const now = new Date().toISOString();
  let pdfRel: string | null = null;

  if (input.pdfBuffer && input.pdfBuffer.length > 0) {
    pdfRel = `uploads/${id}.pdf`;
    const abs = path.join(process.cwd(), ".data", pdfRel);
    fs.writeFileSync(abs, input.pdfBuffer);
  }

  getDb()
    .prepare(
      `INSERT INTO studies (
        id, file_name, page_count, slide_text, study_index, quick_summary,
        chat_messages, analysis, summaries_json, quiz_json, flashcards_json, mindmap_json,
        pdf_path, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.fileName,
      input.pageCount,
      input.slideText,
      input.studyIndex,
      input.quickSummary,
      "[]",
      null,
      "{}",
      "[]",
      "[]",
      null,
      pdfRel,
      now,
      now
    );

  return { id };
}

export type StudyPatch = {
  chatMessages?: { role: "user" | "assistant"; content: string }[];
  analysis?: string | null;
  summaries?: Record<string, string>;
  quizQuestions?: QuizQuestion[];
  flashcards?: unknown[];
  mindmap?: unknown | null;
};

export function patchStudy(id: string, patch: StudyPatch): boolean {
  if (!UUID_RE.test(id)) return false;
  const exists = getDb().prepare(`SELECT 1 FROM studies WHERE id = ?`).get(id);
  if (!exists) return false;

  const sets: string[] = [];
  const values: unknown[] = [];

  if (patch.chatMessages !== undefined) {
    sets.push("chat_messages = ?");
    values.push(JSON.stringify(patch.chatMessages));
  }
  if (patch.analysis !== undefined) {
    sets.push("analysis = ?");
    values.push(patch.analysis);
  }
  if (patch.summaries !== undefined) {
    sets.push("summaries_json = ?");
    values.push(JSON.stringify(patch.summaries));
  }
  if (patch.quizQuestions !== undefined) {
    sets.push("quiz_json = ?");
    values.push(JSON.stringify(patch.quizQuestions));
  }
  if (patch.flashcards !== undefined) {
    sets.push("flashcards_json = ?");
    values.push(JSON.stringify(patch.flashcards));
  }
  if (patch.mindmap !== undefined) {
    sets.push("mindmap_json = ?");
    values.push(patch.mindmap === null ? null : JSON.stringify(patch.mindmap));
  }

  if (sets.length === 0) return true;

  const now = new Date().toISOString();
  sets.push("updated_at = ?");
  values.push(now);
  values.push(id);

  getDb()
    .prepare(`UPDATE studies SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);

  return true;
}
