import { randomUUID } from "crypto";
import { getDb, isId, nowIso } from "@/lib/db";
import type { Course } from "@/lib/types";

type CourseRow = {
  id: string;
  name: string;
  code: string;
  level: string;
  exam_date: string | null;
  created_at: string;
  updated_at: string;
};

function toCourse(row: CourseRow): Course {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    level: row.level,
    examDate: row.exam_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type CourseSummary = Course & {
  conceptCount: number;
  masteredCount: number;
  /** Mean mastery across every concept, 0 to 1. */
  mastery: number;
  dueCount: number;
  materialCount: number;
  processing: boolean;
};

export function createCourse(input: {
  name: string;
  code?: string;
  level?: string;
  examDate?: string | null;
}): Course {
  const id = randomUUID();
  const now = nowIso();
  getDb()
    .prepare(
      `INSERT INTO courses (id, name, code, level, exam_date, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.name.trim(),
      input.code?.trim() ?? "",
      input.level?.trim() ?? "",
      input.examDate || null,
      now,
      now
    );
  return {
    id,
    name: input.name.trim(),
    code: input.code?.trim() ?? "",
    level: input.level?.trim() ?? "",
    examDate: input.examDate || null,
    createdAt: now,
    updatedAt: now,
  };
}

export function getCourse(id: string): Course | null {
  if (!isId(id)) return null;
  const row = getDb()
    .prepare(`SELECT * FROM courses WHERE id = ?`)
    .get(id) as CourseRow | undefined;
  return row ? toCourse(row) : null;
}

export function updateCourse(
  id: string,
  patch: { name?: string; code?: string; level?: string; examDate?: string | null }
): boolean {
  if (!isId(id)) return false;
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    values.push(patch.name.trim());
  }
  if (patch.code !== undefined) {
    sets.push("code = ?");
    values.push(patch.code.trim());
  }
  if (patch.level !== undefined) {
    sets.push("level = ?");
    values.push(patch.level.trim());
  }
  if (patch.examDate !== undefined) {
    sets.push("exam_date = ?");
    values.push(patch.examDate || null);
  }
  if (sets.length === 0) return true;
  sets.push("updated_at = ?");
  values.push(nowIso(), id);
  const info = getDb()
    .prepare(`UPDATE courses SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
  return info.changes > 0;
}

export function deleteCourse(id: string): boolean {
  if (!isId(id)) return false;
  return getDb().prepare(`DELETE FROM courses WHERE id = ?`).run(id).changes > 0;
}

export function touchCourse(id: string): void {
  getDb().prepare(`UPDATE courses SET updated_at = ? WHERE id = ?`).run(nowIso(), id);
}

/**
 * One query per course would be simpler but this list renders on every page
 * load, so the aggregates are joined in a single pass.
 */
export function listCourses(): CourseSummary[] {
  const now = nowIso();
  const rows = getDb()
    .prepare(
      `SELECT
         c.*,
         (SELECT COUNT(*) FROM concepts cn WHERE cn.course_id = c.id) AS concept_count,
         (SELECT COUNT(*) FROM materials m WHERE m.course_id = c.id) AS material_count,
         (SELECT COUNT(*) FROM materials m WHERE m.course_id = c.id
            AND m.status NOT IN ('completed', 'failed')) AS processing_count,
         (SELECT COALESCE(SUM(ms.score), 0) FROM mastery ms WHERE ms.course_id = c.id) AS mastery_sum,
         (SELECT COUNT(*) FROM mastery ms WHERE ms.course_id = c.id AND ms.score >= 0.81) AS mastered_count,
         (SELECT COUNT(*) FROM mastery ms WHERE ms.course_id = c.id
            AND ms.next_review_at IS NOT NULL AND ms.next_review_at <= ?) AS due_count
       FROM courses c
       ORDER BY datetime(c.updated_at) DESC`
    )
    .all(now) as (CourseRow & {
    concept_count: number;
    material_count: number;
    processing_count: number;
    mastery_sum: number;
    mastered_count: number;
    due_count: number;
  })[];

  return rows.map((row) => ({
    ...toCourse(row),
    conceptCount: row.concept_count,
    materialCount: row.material_count,
    masteredCount: row.mastered_count,
    // Concepts with no mastery row have never been seen, so they weigh in as
    // zero rather than being excluded from the average.
    mastery: row.concept_count > 0 ? row.mastery_sum / row.concept_count : 0,
    dueCount: row.due_count,
    processing: row.processing_count > 0,
  }));
}
