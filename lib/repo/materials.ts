import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import {
  DATA_ROOT,
  decodeEmbedding,
  encodeEmbedding,
  getDb,
  isId,
  nowIso,
} from "@/lib/db";
import type { Material, MaterialStatus } from "@/lib/types";

type MaterialRow = {
  id: string;
  course_id: string;
  file_name: string;
  page_count: number;
  status: MaterialStatus;
  progress: number;
  error: string | null;
  pdf_path: string | null;
  raw_text: string;
  created_at: string;
};

function toMaterial(row: MaterialRow): Material {
  return {
    id: row.id,
    courseId: row.course_id,
    fileName: row.file_name,
    pageCount: row.page_count,
    status: row.status,
    progress: row.progress,
    error: row.error,
    createdAt: row.created_at,
  };
}

export function createMaterial(input: {
  courseId: string;
  fileName: string;
  pageCount: number;
  rawText: string;
  pdfBuffer: Buffer | null;
}): Material {
  const id = randomUUID();
  const now = nowIso();
  let pdfPath: string | null = null;

  if (input.pdfBuffer && input.pdfBuffer.length > 0) {
    pdfPath = path.join("uploads", `${id}.pdf`);
    fs.writeFileSync(path.join(/* turbopackIgnore: true */ DATA_ROOT, pdfPath), input.pdfBuffer);
  }

  getDb()
    .prepare(
      `INSERT INTO materials
         (id, course_id, file_name, page_count, status, progress, error, pdf_path, raw_text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`
    )
    .run(
      id,
      input.courseId,
      input.fileName,
      input.pageCount,
      "queued",
      0,
      pdfPath,
      input.rawText,
      now
    );

  return {
    id,
    courseId: input.courseId,
    fileName: input.fileName,
    pageCount: input.pageCount,
    status: "queued",
    progress: 0,
    error: null,
    createdAt: now,
  };
}

export function getMaterial(id: string): Material | null {
  if (!isId(id)) return null;
  const row = getDb()
    .prepare(`SELECT * FROM materials WHERE id = ?`)
    .get(id) as MaterialRow | undefined;
  return row ? toMaterial(row) : null;
}

export function getMaterialText(id: string): string {
  const row = getDb()
    .prepare(`SELECT raw_text FROM materials WHERE id = ?`)
    .get(id) as { raw_text: string } | undefined;
  return row?.raw_text ?? "";
}

export function listMaterials(courseId: string): Material[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM materials WHERE course_id = ? ORDER BY datetime(created_at) ASC`
    )
    .all(courseId) as MaterialRow[];
  return rows.map(toMaterial);
}

export function setMaterialStatus(
  id: string,
  status: MaterialStatus,
  progress: number,
  error?: string
): void {
  getDb()
    .prepare(
      `UPDATE materials SET status = ?, progress = ?, error = ? WHERE id = ?`
    )
    .run(status, Math.min(1, Math.max(0, progress)), error ?? null, id);
}

export function deleteMaterial(id: string): boolean {
  if (!isId(id)) return false;
  const row = getDb()
    .prepare(`SELECT pdf_path FROM materials WHERE id = ?`)
    .get(id) as { pdf_path: string | null } | undefined;
  if (row?.pdf_path) {
    const abs = path.join(/* turbopackIgnore: true */ DATA_ROOT, row.pdf_path);
    if (abs.startsWith(DATA_ROOT) && fs.existsSync(abs)) fs.unlinkSync(abs);
  }
  return getDb().prepare(`DELETE FROM materials WHERE id = ?`).run(id).changes > 0;
}

/* ------------------------------------------------------------------ chunks */

export type Chunk = {
  id: string;
  courseId: string;
  materialId: string;
  ord: number;
  text: string;
  page: number | null;
  section: string;
};

export function insertChunks(
  chunks: (Omit<Chunk, "id"> & { embedding: number[] })[]
): void {
  if (chunks.length === 0) return;
  const stmt = getDb().prepare(
    `INSERT INTO chunks (id, course_id, material_id, ord, text, page, section, embedding)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertAll = getDb().transaction(
    (rows: (Omit<Chunk, "id"> & { embedding: number[] })[]) => {
      for (const c of rows) {
        stmt.run(
          randomUUID(),
          c.courseId,
          c.materialId,
          c.ord,
          c.text,
          c.page,
          c.section,
          c.embedding.length > 0 ? encodeEmbedding(c.embedding) : null
        );
      }
    }
  );
  insertAll(chunks);
}

export function listChunks(
  courseId: string
): (Chunk & { embedding: number[] })[] {
  const rows = getDb()
    .prepare(
      `SELECT id, course_id, material_id, ord, text, page, section, embedding
       FROM chunks WHERE course_id = ? ORDER BY ord ASC`
    )
    .all(courseId) as {
    id: string;
    course_id: string;
    material_id: string;
    ord: number;
    text: string;
    page: number | null;
    section: string;
    embedding: Buffer | null;
  }[];

  return rows.map((r) => ({
    id: r.id,
    courseId: r.course_id,
    materialId: r.material_id,
    ord: r.ord,
    text: r.text,
    page: r.page,
    section: r.section,
    embedding: decodeEmbedding(r.embedding),
  }));
}

export function deleteChunksForMaterial(materialId: string): void {
  if (!isId(materialId)) return;
  getDb().prepare(`DELETE FROM chunks WHERE material_id = ?`).run(materialId);
}

export function getPdfPath(materialId: string): string | null {
  if (!isId(materialId)) return null;
  const row = getDb()
    .prepare(`SELECT pdf_path FROM materials WHERE id = ?`)
    .get(materialId) as { pdf_path: string | null } | undefined;
  if (!row?.pdf_path) return null;
  const abs = path.join(/* turbopackIgnore: true */ DATA_ROOT, row.pdf_path);
  if (!abs.startsWith(DATA_ROOT)) return null;
  return fs.existsSync(abs) ? abs : null;
}
