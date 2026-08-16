import { randomUUID } from "crypto";
import { getDb, isId, nowIso, parseJsonColumn } from "@/lib/db";
import type { Difficulty, Question, QuestionType, SourceRef } from "@/lib/types";

type QuestionRow = {
  id: string;
  course_id: string;
  concept_id: string;
  type: string;
  difficulty: number;
  prompt: string;
  options_json: string | null;
  correct_index: number | null;
  expected_answer: string | null;
  explanation: string;
  distractor_json: string;
  source_refs: string;
  is_boss: number;
};

function toQuestion(row: QuestionRow): Question {
  return {
    id: row.id,
    courseId: row.course_id,
    conceptId: row.concept_id,
    type: row.type as QuestionType,
    difficulty: row.difficulty as Difficulty,
    prompt: row.prompt,
    options: row.options_json
      ? parseJsonColumn<string[] | null>(row.options_json, null)
      : null,
    correctIndex: row.correct_index,
    expectedAnswer: row.expected_answer,
    explanation: row.explanation,
    distractorMisconceptions: parseJsonColumn<string[]>(row.distractor_json, []),
    sourceRefs: parseJsonColumn<SourceRef[]>(row.source_refs, []),
  };
}

export function insertQuestions(
  courseId: string,
  conceptId: string,
  questions: Omit<Question, "id" | "courseId" | "conceptId">[],
  options: { isBoss?: boolean; promptVersion: string }
): Question[] {
  if (questions.length === 0) return [];
  const now = nowIso();
  const stmt = getDb().prepare(
    `INSERT INTO questions
       (id, course_id, concept_id, type, difficulty, prompt, options_json,
        correct_index, expected_answer, explanation, distractor_json,
        source_refs, is_boss, prompt_version, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const created: Question[] = [];
  const run = getDb().transaction(() => {
    for (const q of questions) {
      const id = randomUUID();
      stmt.run(
        id,
        courseId,
        conceptId,
        q.type,
        q.difficulty,
        q.prompt,
        q.options ? JSON.stringify(q.options) : null,
        q.correctIndex,
        q.expectedAnswer,
        q.explanation,
        JSON.stringify(q.distractorMisconceptions),
        JSON.stringify(q.sourceRefs),
        options.isBoss ? 1 : 0,
        options.promptVersion,
        now
      );
      created.push({ ...q, id, courseId, conceptId });
    }
  });
  run();
  return created;
}

export function getQuestion(id: string): Question | null {
  if (!isId(id)) return null;
  const row = getDb()
    .prepare(`SELECT * FROM questions WHERE id = ?`)
    .get(id) as QuestionRow | undefined;
  return row ? toQuestion(row) : null;
}

export function listQuestionsForConcept(
  conceptId: string,
  opts: { boss?: boolean } = {}
): Question[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM questions WHERE concept_id = ? AND is_boss = ?
       ORDER BY difficulty ASC`
    )
    .all(conceptId, opts.boss ? 1 : 0) as QuestionRow[];
  return rows.map(toQuestion);
}

export function countQuestions(courseId: string): number {
  const row = getDb()
    .prepare(`SELECT COUNT(*) AS n FROM questions WHERE course_id = ?`)
    .get(courseId) as { n: number };
  return row.n;
}

export function hasBossQuestions(conceptId: string): boolean {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM questions WHERE concept_id = ? AND is_boss = 1`
    )
    .get(conceptId) as { n: number };
  return row.n > 0;
}

/**
 * Picks a question at or near the requested difficulty, preferring ones the
 * learner has seen least recently. Repeating the same three questions is the
 * fastest way to turn retrieval practice back into memorisation.
 */
export function selectQuestion(
  conceptId: string,
  targetDifficulty: number,
  excludeQuestionIds: string[] = []
): Question | null {
  const placeholders = excludeQuestionIds.map(() => "?").join(",");
  const row = getDb()
    .prepare(
      `SELECT q.*,
              (SELECT COUNT(*) FROM attempts a WHERE a.question_id = q.id) AS seen,
              (SELECT MAX(a.created_at) FROM attempts a WHERE a.question_id = q.id) AS last_seen
       FROM questions q
       WHERE q.concept_id = ?
         AND q.is_boss = 0
         ${excludeQuestionIds.length ? `AND q.id NOT IN (${placeholders})` : ""}
       ORDER BY ABS(q.difficulty - ?) ASC, seen ASC, COALESCE(last_seen, '') ASC
       LIMIT 1`
    )
    .get(conceptId, ...excludeQuestionIds, targetDifficulty) as
    | QuestionRow
    | undefined;
  return row ? toQuestion(row) : null;
}

/** Multiple choice is graded locally. Only open answers need a model call. */
export function isAutoGradable(question: Question): boolean {
  return question.options !== null && question.correctIndex !== null;
}
