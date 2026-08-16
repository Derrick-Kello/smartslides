import { randomUUID } from "crypto";
import { getDb, nowIso } from "@/lib/db";

export type TutorMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export function appendTutorMessage(
  courseId: string,
  role: "user" | "assistant",
  content: string
): TutorMessage {
  const id = randomUUID();
  const createdAt = nowIso();
  getDb()
    .prepare(
      `INSERT INTO tutor_messages (id, course_id, role, content, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(id, courseId, role, content, createdAt);
  return { id, role, content, createdAt };
}

export function listTutorMessages(courseId: string, limit = 60): TutorMessage[] {
  const rows = getDb()
    .prepare(
      `SELECT id, role, content, created_at FROM tutor_messages
       WHERE course_id = ? ORDER BY datetime(created_at) ASC LIMIT ?`
    )
    .all(courseId, limit) as {
    id: string;
    role: string;
    content: string;
    created_at: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    role: r.role === "user" ? "user" : "assistant",
    content: r.content,
    createdAt: r.created_at,
  }));
}

export function clearTutorMessages(courseId: string): void {
  getDb().prepare(`DELETE FROM tutor_messages WHERE course_id = ?`).run(courseId);
}
