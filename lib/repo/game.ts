import { randomUUID } from "crypto";
import { getDb, nowIso } from "@/lib/db";
import type { Achievement, XpEvent, XpEventType } from "@/lib/types";

export function recordXp(
  courseId: string,
  type: XpEventType,
  xp: number,
  conceptId: string | null = null
): XpEvent {
  const id = randomUUID();
  const createdAt = nowIso();
  getDb()
    .prepare(
      `INSERT INTO xp_events (id, course_id, type, concept_id, xp, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(id, courseId, type, conceptId, xp, createdAt);
  return { id, courseId, type, conceptId, xp, createdAt };
}

export function totalXp(courseId: string): number {
  const row = getDb()
    .prepare(`SELECT COALESCE(SUM(xp), 0) AS total FROM xp_events WHERE course_id = ?`)
    .get(courseId) as { total: number };
  return row.total;
}

export function xpToday(courseId: string): number {
  const row = getDb()
    .prepare(
      `SELECT COALESCE(SUM(xp), 0) AS total FROM xp_events
       WHERE course_id = ? AND date(created_at) = date('now')`
    )
    .get(courseId) as { total: number };
  return row.total;
}

export function unlockAchievement(
  courseId: string,
  key: string,
  title: string,
  description: string
): Achievement | null {
  const unlockedAt = nowIso();
  const info = getDb()
    .prepare(
      `INSERT OR IGNORE INTO achievements (id, course_id, key, title, description, unlocked_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(randomUUID(), courseId, key, title, description, unlockedAt);
  if (info.changes === 0) return null;
  return {
    id: String(info.lastInsertRowid),
    courseId,
    key,
    title,
    description,
    unlockedAt,
  };
}

export function listAchievements(courseId: string): Achievement[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM achievements WHERE course_id = ?
       ORDER BY datetime(unlocked_at) DESC`
    )
    .all(courseId) as {
    id: string;
    course_id: string;
    key: string;
    title: string;
    description: string;
    unlocked_at: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    courseId: r.course_id,
    key: r.key,
    title: r.title,
    description: r.description,
    unlockedAt: r.unlocked_at,
  }));
}
