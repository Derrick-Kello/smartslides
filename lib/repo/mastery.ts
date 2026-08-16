import { randomUUID } from "crypto";
import { getDb, nowIso } from "@/lib/db";
import type { Attempt, Mastery, MasteryState, Misconception } from "@/lib/types";

type MasteryRow = {
  concept_id: string;
  score: number;
  state: string;
  attempts: number;
  correct_attempts: number;
  confidence: number;
  streak: number;
  max_difficulty_cleared: number;
  last_reviewed_at: string | null;
  next_review_at: string | null;
  interval_days: number;
  ease: number;
  boss_cleared: number;
};

function toMastery(row: MasteryRow): Mastery {
  return {
    conceptId: row.concept_id,
    score: row.score,
    state: row.state as MasteryState,
    attempts: row.attempts,
    correctAttempts: row.correct_attempts,
    confidence: row.confidence,
    streak: row.streak,
    maxDifficultyCleared: row.max_difficulty_cleared,
    lastReviewedAt: row.last_reviewed_at,
    nextReviewAt: row.next_review_at,
    intervalDays: row.interval_days,
    ease: row.ease,
    bossCleared: row.boss_cleared === 1,
  };
}

export function emptyMastery(conceptId: string): Mastery {
  return {
    conceptId,
    score: 0,
    state: "UNSEEN",
    attempts: 0,
    correctAttempts: 0,
    confidence: 0.5,
    streak: 0,
    maxDifficultyCleared: 0,
    lastReviewedAt: null,
    nextReviewAt: null,
    intervalDays: 0,
    ease: 2.5,
    bossCleared: false,
  };
}

export function getMastery(courseId: string, conceptId: string): Mastery {
  const row = getDb()
    .prepare(`SELECT * FROM mastery WHERE course_id = ? AND concept_id = ?`)
    .get(courseId, conceptId) as MasteryRow | undefined;
  return row ? toMastery(row) : emptyMastery(conceptId);
}

/** Every concept in the course, including ones never attempted. */
export function getMasteryMap(courseId: string): Map<string, Mastery> {
  const rows = getDb()
    .prepare(`SELECT * FROM mastery WHERE course_id = ?`)
    .all(courseId) as MasteryRow[];
  return new Map(rows.map((r) => [r.concept_id, toMastery(r)]));
}

export function saveMastery(courseId: string, mastery: Mastery): void {
  getDb()
    .prepare(
      `INSERT INTO mastery
         (course_id, concept_id, score, state, attempts, correct_attempts,
          confidence, streak, max_difficulty_cleared, last_reviewed_at,
          next_review_at, interval_days, ease, boss_cleared)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (course_id, concept_id) DO UPDATE SET
         score = excluded.score,
         state = excluded.state,
         attempts = excluded.attempts,
         correct_attempts = excluded.correct_attempts,
         confidence = excluded.confidence,
         streak = excluded.streak,
         max_difficulty_cleared = excluded.max_difficulty_cleared,
         last_reviewed_at = excluded.last_reviewed_at,
         next_review_at = excluded.next_review_at,
         interval_days = excluded.interval_days,
         ease = excluded.ease,
         boss_cleared = excluded.boss_cleared`
    )
    .run(
      courseId,
      mastery.conceptId,
      mastery.score,
      mastery.state,
      mastery.attempts,
      mastery.correctAttempts,
      mastery.confidence,
      mastery.streak,
      mastery.maxDifficultyCleared,
      mastery.lastReviewedAt,
      mastery.nextReviewAt,
      mastery.intervalDays,
      mastery.ease,
      mastery.bossCleared ? 1 : 0
    );
}

/* ----------------------------------------------------------------- attempts */

export function recordAttempt(input: Omit<Attempt, "id" | "createdAt">): Attempt {
  const id = randomUUID();
  const createdAt = nowIso();
  getDb()
    .prepare(
      `INSERT INTO attempts
         (id, course_id, concept_id, question_id, session_id, answer, correct,
          confidence, response_time_ms, difficulty, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.courseId,
      input.conceptId,
      input.questionId,
      input.sessionId,
      input.answer,
      input.correct ? 1 : 0,
      input.confidence,
      input.responseTimeMs,
      input.difficulty,
      createdAt
    );
  return { ...input, id, createdAt };
}

export function recentAttempts(courseId: string, limit = 50): Attempt[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM attempts WHERE course_id = ?
       ORDER BY datetime(created_at) DESC LIMIT ?`
    )
    .all(courseId, limit) as {
    id: string;
    course_id: string;
    concept_id: string;
    question_id: string;
    session_id: string | null;
    answer: string;
    correct: number;
    confidence: number;
    response_time_ms: number;
    difficulty: number;
    created_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    courseId: r.course_id,
    conceptId: r.concept_id,
    questionId: r.question_id,
    sessionId: r.session_id,
    answer: r.answer,
    correct: r.correct === 1,
    confidence: r.confidence,
    responseTimeMs: r.response_time_ms,
    difficulty: r.difficulty,
    createdAt: r.created_at,
  }));
}

/**
 * Distinct calendar days on which this concept has been answered correctly.
 * The mastery ceiling depends on this: retrieval spread across days is what
 * separates retention from same-afternoon recall.
 */
export function distinctCorrectDays(courseId: string, conceptId: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(DISTINCT date(created_at)) AS n FROM attempts
       WHERE course_id = ? AND concept_id = ? AND correct = 1`
    )
    .get(courseId, conceptId) as { n: number };
  return row.n;
}

/** Attempts made in this session on one concept, oldest first. */
export function sessionAttemptsForConcept(
  sessionId: string,
  conceptId: string
): { correct: boolean; difficulty: number }[] {
  const rows = getDb()
    .prepare(
      `SELECT correct, difficulty FROM attempts
       WHERE session_id = ? AND concept_id = ? ORDER BY datetime(created_at) ASC`
    )
    .all(sessionId, conceptId) as { correct: number; difficulty: number }[];
  return rows.map((r) => ({ correct: r.correct === 1, difficulty: r.difficulty }));
}

export function countAttemptsToday(courseId: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM attempts
       WHERE course_id = ? AND date(created_at) = date('now')`
    )
    .get(courseId) as { n: number };
  return row.n;
}

export function lastAttemptForConcept(
  courseId: string,
  conceptId: string
): { correct: boolean } | null {
  const row = getDb()
    .prepare(
      `SELECT correct FROM attempts WHERE course_id = ? AND concept_id = ?
       ORDER BY datetime(created_at) DESC LIMIT 1`
    )
    .get(courseId, conceptId) as { correct: number } | undefined;
  return row ? { correct: row.correct === 1 } : null;
}

export function countResolvedMisconceptions(courseId: string): number {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM misconceptions WHERE course_id = ? AND resolved = 1`
    )
    .get(courseId) as { n: number };
  return row.n;
}

export function questionIdsSeenInSession(sessionId: string): string[] {
  const rows = getDb()
    .prepare(`SELECT DISTINCT question_id FROM attempts WHERE session_id = ?`)
    .all(sessionId) as { question_id: string }[];
  return rows.map((r) => r.question_id);
}

/** Distinct calendar days with at least one attempt, newest first. */
export function studyDays(courseId: string, limit = 400): string[] {
  const rows = getDb()
    .prepare(
      `SELECT DISTINCT date(created_at) AS day FROM attempts
       WHERE course_id = ? ORDER BY day DESC LIMIT ?`
    )
    .all(courseId, limit) as { day: string }[];
  return rows.map((r) => r.day);
}

/* ----------------------------------------------------------- misconceptions */

type MisconceptionRow = {
  id: string;
  course_id: string;
  concept_id: string;
  label: string;
  severity: number;
  observed: number;
  resolved: number;
  last_observed_at: string;
};

function toMisconception(row: MisconceptionRow): Misconception {
  return {
    id: row.id,
    courseId: row.course_id,
    conceptId: row.concept_id,
    label: row.label,
    severity: row.severity,
    observed: row.observed,
    resolved: row.resolved === 1,
    lastObservedAt: row.last_observed_at,
  };
}

/**
 * Records a misconception, or deepens it if the learner has made the same
 * mistake before. Repetition is the signal that matters here.
 */
export function observeMisconception(
  courseId: string,
  conceptId: string,
  label: string
): void {
  const clean = label.trim();
  if (!clean) return;
  const now = nowIso();

  const existing = getDb()
    .prepare(
      `SELECT * FROM misconceptions
       WHERE course_id = ? AND concept_id = ? AND lower(label) = lower(?)`
    )
    .get(courseId, conceptId, clean) as MisconceptionRow | undefined;

  if (existing) {
    getDb()
      .prepare(
        `UPDATE misconceptions
         SET observed = observed + 1,
             severity = MIN(1.0, severity + 0.25),
             resolved = 0,
             last_observed_at = ?
         WHERE id = ?`
      )
      .run(now, existing.id);
    return;
  }

  getDb()
    .prepare(
      `INSERT INTO misconceptions
         (id, course_id, concept_id, label, severity, observed, resolved, last_observed_at)
       VALUES (?, ?, ?, ?, 0.35, 1, 0, ?)`
    )
    .run(randomUUID(), courseId, conceptId, clean, now);
}

/** A correct answer on a concept softens, and eventually clears, its misconceptions. */
export function decayMisconceptions(courseId: string, conceptId: string): void {
  getDb()
    .prepare(
      `UPDATE misconceptions SET severity = MAX(0, severity - 0.2)
       WHERE course_id = ? AND concept_id = ? AND resolved = 0`
    )
    .run(courseId, conceptId);
  getDb()
    .prepare(
      `UPDATE misconceptions SET resolved = 1
       WHERE course_id = ? AND concept_id = ? AND severity <= 0.05`
    )
    .run(courseId, conceptId);
}

export function listMisconceptions(
  courseId: string,
  opts: { openOnly?: boolean } = {}
): Misconception[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM misconceptions WHERE course_id = ?
       ${opts.openOnly ? "AND resolved = 0" : ""}
       ORDER BY severity DESC, observed DESC`
    )
    .all(courseId) as MisconceptionRow[];
  return rows.map(toMisconception);
}

export function misconceptionsForConcept(
  courseId: string,
  conceptId: string
): Misconception[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM misconceptions
       WHERE course_id = ? AND concept_id = ? AND resolved = 0
       ORDER BY severity DESC`
    )
    .all(courseId, conceptId) as MisconceptionRow[];
  return rows.map(toMisconception);
}
