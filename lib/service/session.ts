import { PROMPT_VERSIONS, generateBossRounds, generateExplanation } from "@/lib/ai/generators";
import {
  contrastsWith,
  getConcept,
  getExplanation,
  listConcepts,
  listRelationships,
  prerequisitesOf,
  saveExplanation,
} from "@/lib/repo/concepts";
import { getMaterialText, listMaterials } from "@/lib/repo/materials";
import {
  emptyMastery,
  getMastery,
  getMasteryMap,
  lastAttemptForConcept,
  questionIdsSeenInSession,
} from "@/lib/repo/mastery";
import {
  hasBossQuestions,
  insertQuestions,
  listQuestionsForConcept,
  selectQuestion,
} from "@/lib/repo/questions";
import { createSession, getSession, updateSession } from "@/lib/repo/sessions";
import { getCourse } from "@/lib/repo/courses";
import { buildNodes } from "@/lib/engine/graph";
import { nextDifficulty } from "@/lib/engine/difficulty";
import { buildSession, describeSession } from "@/lib/engine/session";
import { ensureQuestions, scopeToConcept } from "@/lib/pipeline/ingest";
import type {
  Concept,
  Explanation,
  Mastery,
  Question,
  SessionMode,
  SessionStep,
  StudySession,
} from "@/lib/types";

/**
 * Session orchestration.
 *
 * Steps carry a role and a concept; the question is chosen at the moment the
 * step is served, from mastery as it stands right then. Answering the previous
 * question therefore changes what comes next, which is the whole point.
 */

export type ResolvedStep = {
  index: number;
  total: number;
  kind: SessionStep["kind"];
  concept: Concept;
  mastery: Mastery;
  /** Present for every step except "learn". */
  question: PublicQuestion | null;
  /** Present only for "learn" steps. */
  explanation: Explanation | null;
  prerequisites: string[];
  livesLeft: number;
  xpEarned: number;
};

/** The learner-facing shape of a question. Answers are never sent to the client. */
export type PublicQuestion = {
  id: string;
  type: Question["type"];
  difficulty: number;
  difficultyLabel: string;
  prompt: string;
  options: string[] | null;
};

const DIFFICULTY_LABELS = [
  "",
  "Recognition",
  "Recall",
  "Understanding",
  "Application",
  "Analysis",
  "Transfer",
];

export function toPublicQuestion(question: Question): PublicQuestion {
  return {
    id: question.id,
    type: question.type,
    difficulty: question.difficulty,
    difficultyLabel: DIFFICULTY_LABELS[question.difficulty] ?? "",
    prompt: question.prompt,
    options: question.options,
  };
}

export function startSession(
  courseId: string,
  mode: SessionMode,
  conceptId?: string
): { session: StudySession; summary: ReturnType<typeof describeSession> } | { error: string } {
  const course = getCourse(courseId);
  if (!course) return { error: "Course not found" };

  const concepts = listConcepts(courseId);
  if (concepts.length === 0) {
    return { error: "This course has no concepts yet. Add material first." };
  }

  const nodes = buildNodes(
    concepts,
    listRelationships(courseId),
    getMasteryMap(courseId),
    emptyMastery
  );

  const steps = buildSession(mode, nodes, {
    examDate: course.examDate,
    conceptId,
  });

  if (steps.length === 0) {
    return {
      error:
        mode === "review"
          ? "Nothing is due for review right now."
          : "No concepts are available for this session yet.",
    };
  }

  const session = createSession({ courseId, mode, steps });
  const byId = new Map(concepts.map((c) => [c.id, c]));
  return { session, summary: describeSession(steps, byId) };
}

/**
 * Resolves the current step into something renderable, generating the
 * explanation or the questions if this concept has not needed them before.
 */
export async function resolveCurrentStep(
  sessionId: string
): Promise<ResolvedStep | { error: string } | { done: true; session: StudySession }> {
  const session = getSession(sessionId);
  if (!session) return { error: "Session not found" };

  if (session.cursor >= session.steps.length) {
    return { done: true, session };
  }
  if (session.mode === "survival" && session.livesLeft <= 0) {
    return { done: true, session };
  }

  const step = session.steps[session.cursor];
  const concept = getConcept(step.conceptId);
  if (!concept) return { error: "Concept not found" };

  const mastery = getMastery(session.courseId, concept.id);
  const materialText = courseMaterialText(session.courseId);

  const relationships = listRelationships(session.courseId);
  const byId = new Map(listConcepts(session.courseId).map((c) => [c.id, c]));
  const prerequisites = prerequisitesOf(concept.id, relationships, byId).map(
    (c) => c.name
  );

  if (step.kind === "learn") {
    let explanation = getExplanation(concept.id);
    if (!explanation) {
      const generated = await generateExplanation(
        concept,
        scopeToConcept(materialText, concept.name),
        {
          prerequisites,
          contrasts: contrastsWith(concept.id, relationships, byId).map(
            (c) => c.name
          ),
        }
      );
      explanation = saveExplanation(concept.id, generated);
    }
    return {
      index: session.cursor,
      total: session.steps.length,
      kind: step.kind,
      concept,
      mastery,
      question: null,
      explanation,
      prerequisites,
      livesLeft: session.livesLeft,
      xpEarned: session.xpEarned,
    };
  }

  const question = await pickQuestion(session, step, concept, mastery, materialText);
  if (!question) {
    // Nothing generatable for this concept. Skip rather than dead-end the run.
    updateSession(sessionId, { cursor: session.cursor + 1 });
    return resolveCurrentStep(sessionId);
  }

  const steps = [...session.steps];
  steps[session.cursor] = { ...step, questionId: question.id };
  updateSession(sessionId, { steps });

  return {
    index: session.cursor,
    total: session.steps.length,
    kind: step.kind,
    concept,
    mastery,
    question: toPublicQuestion(question),
    explanation: null,
    prerequisites,
    livesLeft: session.livesLeft,
    xpEarned: session.xpEarned,
  };
}

async function pickQuestion(
  session: StudySession,
  step: SessionStep,
  concept: Concept,
  mastery: Mastery,
  materialText: string
): Promise<Question | null> {
  if (step.kind === "boss") {
    if (!hasBossQuestions(concept.id)) {
      const rounds = await generateBossRounds(
        concept,
        scopeToConcept(materialText, concept.name)
      );
      insertQuestions(session.courseId, concept.id, rounds, {
        isBoss: true,
        promptVersion: PROMPT_VERSIONS.boss,
      });
    }
    const seen = new Set(questionIdsSeenInSession(session.id));
    const rounds = listQuestionsForConcept(concept.id, { boss: true });
    return rounds.find((q) => !seen.has(q.id)) ?? rounds[0] ?? null;
  }

  // Lazily generate practice questions the first time this concept comes up.
  if (listQuestionsForConcept(concept.id).length === 0) {
    await ensureQuestions(concept, materialText, session.courseId);
  }

  const last = lastAttemptForConcept(session.courseId, concept.id);
  let target = nextDifficulty(mastery, {
    lastCorrect: last?.correct ?? null,
    conceptDifficulty: concept.difficulty,
  });

  // A challenge step deliberately reaches for application or above.
  if (step.kind === "challenge") target = Math.max(4, target) as typeof target;
  // A warm-up should confirm retention, not introduce a new wall.
  if (step.kind === "warmup") target = Math.min(target, 4) as typeof target;

  return selectQuestion(
    concept.id,
    target,
    questionIdsSeenInSession(session.id)
  );
}

export function advanceSession(sessionId: string): StudySession | null {
  const session = getSession(sessionId);
  if (!session) return null;
  const cursor = session.cursor + 1;
  const finished =
    cursor >= session.steps.length ||
    (session.mode === "survival" && session.livesLeft <= 0);
  updateSession(sessionId, { cursor, completed: finished });
  return getSession(sessionId);
}

export function abandonSession(sessionId: string): void {
  updateSession(sessionId, { completed: true });
}

/**
 * Concatenated text of every material in the course, used as the grounding
 * corpus for generation. Scoped down per concept before it reaches a prompt.
 */
function courseMaterialText(courseId: string): string {
  return listMaterials(courseId)
    .map((m) => getMaterialText(m.id))
    .filter(Boolean)
    .join("\n\n");
}
