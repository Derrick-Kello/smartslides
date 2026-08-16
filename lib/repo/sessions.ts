import { randomUUID } from "crypto";
import { getDb, isId, nowIso, parseJsonColumn } from "@/lib/db";
import type { SessionMode, SessionStep, StudySession } from "@/lib/types";

type SessionRow = {
  id: string;
  course_id: string;
  mode: string;
  steps_json: string;
  cursor: number;
  xp_earned: number;
  lives_left: number;
  started_at: string;
  completed_at: string | null;
};

function toSession(row: SessionRow): StudySession {
  return {
    id: row.id,
    courseId: row.course_id,
    mode: row.mode as SessionMode,
    steps: parseJsonColumn<SessionStep[]>(row.steps_json, []),
    cursor: row.cursor,
    xpEarned: row.xp_earned,
    livesLeft: row.lives_left,
    startedAt: row.started_at,
    completedAt: row.completed_at,
  };
}

export function createSession(input: {
  courseId: string;
  mode: SessionMode;
  steps: SessionStep[];
  lives?: number;
}): StudySession {
  const id = randomUUID();
  const startedAt = nowIso();
  const lives = input.mode === "survival" ? (input.lives ?? 3) : 99;
  getDb()
    .prepare(
      `INSERT INTO sessions
         (id, course_id, mode, steps_json, cursor, xp_earned, lives_left, started_at, completed_at)
       VALUES (?, ?, ?, ?, 0, 0, ?, ?, NULL)`
    )
    .run(id, input.courseId, input.mode, JSON.stringify(input.steps), lives, startedAt);

  return {
    id,
    courseId: input.courseId,
    mode: input.mode,
    steps: input.steps,
    cursor: 0,
    xpEarned: 0,
    livesLeft: lives,
    startedAt,
    completedAt: null,
  };
}

export function getSession(id: string): StudySession | null {
  if (!isId(id)) return null;
  const row = getDb()
    .prepare(`SELECT * FROM sessions WHERE id = ?`)
    .get(id) as SessionRow | undefined;
  return row ? toSession(row) : null;
}

export function updateSession(
  id: string,
  patch: {
    cursor?: number;
    xpEarned?: number;
    livesLeft?: number;
    steps?: SessionStep[];
    completed?: boolean;
  }
): void {
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.cursor !== undefined) {
    sets.push("cursor = ?");
    values.push(patch.cursor);
  }
  if (patch.xpEarned !== undefined) {
    sets.push("xp_earned = ?");
    values.push(patch.xpEarned);
  }
  if (patch.livesLeft !== undefined) {
    sets.push("lives_left = ?");
    values.push(patch.livesLeft);
  }
  if (patch.steps !== undefined) {
    sets.push("steps_json = ?");
    values.push(JSON.stringify(patch.steps));
  }
  if (patch.completed) {
    sets.push("completed_at = ?");
    values.push(nowIso());
  }
  if (sets.length === 0) return;
  values.push(id);
  getDb().prepare(`UPDATE sessions SET ${sets.join(", ")} WHERE id = ?`).run(...values);
}

export function activeSession(courseId: string): StudySession | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM sessions WHERE course_id = ? AND completed_at IS NULL
       ORDER BY datetime(started_at) DESC LIMIT 1`
    )
    .get(courseId) as SessionRow | undefined;
  return row ? toSession(row) : null;
}

export function countCompletedSessions(courseId: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM sessions WHERE course_id = ? AND completed_at IS NOT NULL`
    )
    .get(courseId) as { n: number };
  return row.n;
}
