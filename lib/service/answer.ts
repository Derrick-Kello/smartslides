import { gradeOpenAnswer } from "@/lib/ai/generators";
import { getConcept } from "@/lib/repo/concepts";
import { getQuestion, isAutoGradable } from "@/lib/repo/questions";
import {
  countResolvedMisconceptions,
  decayMisconceptions,
  distinctCorrectDays,
  getMastery,
  observeMisconception,
  recordAttempt,
  saveMastery,
  sessionAttemptsForConcept,
  studyDays,
} from "@/lib/repo/mastery";
import { getSession, countCompletedSessions, updateSession } from "@/lib/repo/sessions";
import {
  listAchievements,
  recordXp,
  unlockAchievement,
} from "@/lib/repo/game";
import { applyAttempt } from "@/lib/engine/mastery";
import {
  computeStreak,
  newlyEarned,
  xpForCorrectAnswer,
  XP_VALUES,
  type AchievementState,
} from "@/lib/engine/game";
import { getMasteryMap } from "@/lib/repo/mastery";
import { listConcepts } from "@/lib/repo/concepts";
import type { Mastery, SessionStepKind, Verdict, XpEvent } from "@/lib/types";

export type SubmitAnswerInput = {
  courseId: string;
  questionId: string;
  sessionId: string | null;
  /** Chosen option index for multiple choice, else null. */
  answerIndex: number | null;
  /** Free text for open questions, else "". */
  answerText: string;
  confidence: number;
  responseTimeMs: number;
  stepKind: SessionStepKind;
};

export type SubmitAnswerResult = {
  verdict: Verdict;
  masteryBefore: Mastery;
  masteryAfter: Mastery;
  xpEvents: XpEvent[];
  totalXpEarned: number;
  unlockedAchievements: { key: string; title: string; description: string }[];
  /** True when the learner got this right after getting it wrong earlier in the session. */
  recovered: boolean;
  bossCleared: boolean;
};

/**
 * The core loop, in one transaction of intent: grade, diagnose, update the
 * learner model, schedule the next review, and pay out.
 *
 * Grading multiple choice locally matters. It keeps the common path instant
 * and free, and reserves the model for answers that genuinely need reading.
 */
export async function submitAnswer(
  input: SubmitAnswerInput
): Promise<SubmitAnswerResult | { error: string }> {
  const question = getQuestion(input.questionId);
  if (!question || question.courseId !== input.courseId) {
    return { error: "Question not found" };
  }
  const concept = getConcept(question.conceptId);
  if (!concept) return { error: "Concept not found" };

  const masteryBefore = getMastery(input.courseId, concept.id);

  let verdict: Verdict;
  let answerRecorded: string;

  if (isAutoGradable(question) && input.answerIndex !== null) {
    const correct = input.answerIndex === question.correctIndex;
    const options = question.options ?? [];
    answerRecorded = options[input.answerIndex] ?? String(input.answerIndex);
    const misconception = correct
      ? null
      : question.distractorMisconceptions[input.answerIndex]?.trim() || null;

    verdict = {
      correct,
      headline: correct ? "Correct" : "Not quite",
      why: question.explanation,
      misconception,
      followUp: null,
      sourceRefs: question.sourceRefs,
    };
  } else {
    answerRecorded = input.answerText;
    if (!input.answerText.trim()) {
      return { error: "Answer cannot be empty" };
    }
    verdict = await gradeOpenAnswer(question, input.answerText, concept.name);
  }

  // Recovery: wrong earlier in this session on the same concept, right now.
  const priorInSession = input.sessionId
    ? sessionAttemptsForConcept(input.sessionId, concept.id)
    : [];
  const recovered =
    verdict.correct && priorInSession.some((a) => !a.correct);

  recordAttempt({
    courseId: input.courseId,
    conceptId: concept.id,
    questionId: question.id,
    sessionId: input.sessionId,
    answer: answerRecorded,
    correct: verdict.correct,
    confidence: input.confidence,
    responseTimeMs: input.responseTimeMs,
    difficulty: question.difficulty,
  });

  // Misconception tracking. A correct answer softens whatever was recorded
  // against this concept before, so old diagnoses do not haunt the learner.
  if (!verdict.correct && verdict.misconception) {
    observeMisconception(input.courseId, concept.id, verdict.misconception);
  } else if (verdict.correct) {
    decayMisconceptions(input.courseId, concept.id);
  }

  // A boss is only cleared when every round in this session was answered right.
  const bossCleared =
    input.stepKind === "boss" &&
    verdict.correct &&
    isFinalBossRound(input.sessionId, concept.id) &&
    priorInSession.filter((a) => !a.correct).length === 0;

  const masteryAfter = applyAttempt(masteryBefore, {
    correct: verdict.correct,
    difficulty: question.difficulty,
    confidence: input.confidence,
    responseTimeMs: input.responseTimeMs,
    distinctCorrectDays: distinctCorrectDays(input.courseId, concept.id),
    bossCleared: bossCleared || masteryBefore.bossCleared,
  });
  saveMastery(input.courseId, masteryAfter);

  /* ------------------------------------------------------------------- xp */

  const xpEvents: XpEvent[] = [];

  if (verdict.correct) {
    xpEvents.push(
      recordXp(
        input.courseId,
        "CORRECT_ANSWER",
        xpForCorrectAnswer(question.difficulty, input.stepKind),
        concept.id
      )
    );
    if (input.stepKind === "warmup") {
      xpEvents.push(
        recordXp(
          input.courseId,
          "REVIEW_COMPLETED",
          XP_VALUES.REVIEW_COMPLETED,
          concept.id
        )
      );
    }
  }

  if (recovered) {
    xpEvents.push(
      recordXp(
        input.courseId,
        "MISTAKE_CORRECTED",
        XP_VALUES.MISTAKE_CORRECTED,
        concept.id
      )
    );
  }

  // Crossing into mastered pays once, on the crossing.
  if (masteryBefore.score < 0.81 && masteryAfter.score >= 0.81) {
    xpEvents.push(
      recordXp(
        input.courseId,
        "CONCEPT_MASTERED",
        XP_VALUES.CONCEPT_MASTERED,
        concept.id
      )
    );
  }

  if (bossCleared) {
    xpEvents.push(
      recordXp(input.courseId, "BOSS_DEFEATED", XP_VALUES.BOSS_DEFEATED, concept.id)
    );
  }

  if (input.sessionId) {
    const session = getSession(input.sessionId);
    if (session) {
      const earned = xpEvents.reduce((sum, e) => sum + e.xp, 0);
      updateSession(input.sessionId, {
        xpEarned: session.xpEarned + earned,
        livesLeft:
          session.mode === "survival" && !verdict.correct
            ? Math.max(0, session.livesLeft - 1)
            : session.livesLeft,
      });
    }
  }

  const unlockedAchievements = checkAchievements(input.courseId);

  return {
    verdict,
    masteryBefore,
    masteryAfter,
    xpEvents,
    totalXpEarned: xpEvents.reduce((sum, e) => sum + e.xp, 0),
    unlockedAchievements,
    recovered,
    bossCleared,
  };
}

function isFinalBossRound(sessionId: string | null, conceptId: string): boolean {
  if (!sessionId) return false;
  const session = getSession(sessionId);
  if (!session) return false;
  const bossSteps = session.steps.filter(
    (s) => s.kind === "boss" && s.conceptId === conceptId
  );
  const answered = sessionAttemptsForConcept(sessionId, conceptId).length;
  // The attempt being processed is already recorded by this point.
  return answered >= bossSteps.length;
}

function checkAchievements(
  courseId: string
): { key: string; title: string; description: string }[] {
  const concepts = listConcepts(courseId);
  const masteryMap = getMasteryMap(courseId);
  const values = [...masteryMap.values()];

  const state: AchievementState = {
    masteredCount: values.filter((m) => m.score >= 0.81).length,
    bossesCleared: values.filter((m) => m.bossCleared).length,
    streak: computeStreak(studyDays(courseId)),
    sessionsCompleted: countCompletedSessions(courseId),
    misconceptionsResolved: countResolvedMisconceptions(courseId),
    perfectSession: false,
  };
  void concepts;

  const already = new Set(listAchievements(courseId).map((a) => a.key));
  const earned = newlyEarned(state, already);

  for (const rule of earned) {
    unlockAchievement(courseId, rule.key, rule.title, rule.description);
  }

  return earned.map((r) => ({
    key: r.key,
    title: r.title,
    description: r.description,
  }));
}
