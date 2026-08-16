import type { Mastery, MasteryState } from "@/lib/types";

/**
 * Mastery scoring.
 *
 * The rule this file exists to enforce: answering the same easy question
 * correctly, over and over, on one afternoon, is not mastery. A score can only
 * climb as high as the hardest question the learner has actually cleared, and
 * the top band additionally requires retrieval on separate days.
 */

const STATE_BANDS: { min: number; state: MasteryState }[] = [
  { min: 0.96, state: "EXPERT" },
  { min: 0.81, state: "MASTERED" },
  { min: 0.61, state: "STRONG" },
  { min: 0.41, state: "DEVELOPING" },
  { min: 0.21, state: "FAMILIAR" },
  { min: 0, state: "UNSEEN" },
];

export function stateFor(score: number, attempts: number): MasteryState {
  if (attempts === 0) return "UNSEEN";
  return STATE_BANDS.find((b) => score >= b.min)?.state ?? "UNSEEN";
}

export function stateLabel(state: MasteryState): string {
  switch (state) {
    case "EXPERT":
      return "Expert";
    case "MASTERED":
      return "Mastered";
    case "STRONG":
      return "Strong";
    case "DEVELOPING":
      return "Developing";
    case "FAMILIAR":
      return "Familiar";
    default:
      return "Not started";
  }
}

/**
 * The highest score reachable given the hardest cognitive level cleared.
 * Index is maxDifficultyCleared, 0 meaning nothing cleared yet.
 */
const CEILING_BY_DIFFICULTY = [0.15, 0.4, 0.55, 0.7, 0.82, 0.92, 1.0];

export function masteryCeiling(
  maxDifficultyCleared: number,
  distinctCorrectDays: number,
  bossCleared: boolean
): number {
  const byDifficulty =
    CEILING_BY_DIFFICULTY[
      Math.min(CEILING_BY_DIFFICULTY.length - 1, Math.max(0, maxDifficultyCleared))
    ];
  // Retrieval on a single day is recall, not retention.
  const bySpacing = distinctCorrectDays >= 2 ? 1 : 0.8;
  // The top band is reserved for concepts probed across every cognitive level.
  const byBoss = bossCleared ? 1 : 0.95;
  return Math.min(byDifficulty, bySpacing, byBoss);
}

export type AttemptOutcome = {
  correct: boolean;
  difficulty: number;
  confidence: number;
  responseTimeMs: number;
  /** Distinct days on which this concept has been answered correctly, including today. */
  distinctCorrectDays: number;
  bossCleared: boolean;
  now?: Date;
};

/**
 * Applies one attempt to a mastery record and returns the updated record.
 * Pure, so the scoring rules can be reasoned about and tested in isolation.
 */
export function applyAttempt(current: Mastery, outcome: AttemptOutcome): Mastery {
  const now = outcome.now ?? new Date();
  const { correct, difficulty } = outcome;

  const attempts = current.attempts + 1;
  const correctAttempts = current.correctAttempts + (correct ? 1 : 0);
  const maxDifficultyCleared = correct
    ? Math.max(current.maxDifficultyCleared, difficulty)
    : current.maxDifficultyCleared;
  const streak = correct ? current.streak + 1 : 0;

  let score = current.score;
  if (correct) {
    // Approach the ceiling asymptotically; harder questions move it further.
    const rate = 0.18 + 0.06 * ((difficulty - 1) / 5);
    score += (1 - score) * rate;
  } else {
    // Missing a transfer question says less about the basics than missing a
    // recognition question does.
    const rate = Math.max(0.12, 0.3 - 0.03 * (difficulty - 1));
    score -= score * rate;
  }

  const ceiling = masteryCeiling(
    maxDifficultyCleared,
    outcome.distinctCorrectDays,
    outcome.bossCleared
  );
  score = Math.max(0, Math.min(ceiling, score));

  // Confidence is a rolling mean so one uncertain answer does not swing it.
  const confidence =
    current.attempts === 0
      ? outcome.confidence
      : current.confidence * 0.7 + outcome.confidence * 0.3;

  const scheduled = scheduleReview(current, outcome, now);

  return {
    ...current,
    score,
    state: stateFor(score, attempts),
    attempts,
    correctAttempts,
    confidence,
    streak,
    maxDifficultyCleared,
    bossCleared: outcome.bossCleared || current.bossCleared,
    lastReviewedAt: now.toISOString(),
    ...scheduled,
  };
}

/**
 * Spaced repetition, an SM-2 variant. Quality is graded from correctness,
 * self-reported confidence and how long the answer took, because a correct but
 * slow and uncertain answer is not the same as a fluent one.
 */
function scheduleReview(
  current: Mastery,
  outcome: AttemptOutcome,
  now: Date
): { nextReviewAt: string; intervalDays: number; ease: number } {
  const quality = gradeQuality(outcome);

  let ease = current.ease;
  let intervalDays = current.intervalDays;

  if (quality < 3) {
    // Failed recall. Reset the interval and see it again the same day.
    intervalDays = 0;
    ease = Math.max(1.3, ease - 0.2);
  } else {
    ease = Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    if (intervalDays === 0) intervalDays = 1;
    else if (intervalDays === 1) intervalDays = 3;
    else intervalDays = Math.min(180, Math.round(intervalDays * ease));
  }

  const next = new Date(now.getTime());
  if (intervalDays === 0) next.setHours(next.getHours() + 4);
  else next.setDate(next.getDate() + intervalDays);

  return { nextReviewAt: next.toISOString(), intervalDays, ease };
}

function gradeQuality(outcome: AttemptOutcome): number {
  if (!outcome.correct) {
    // A confident wrong answer is worse than a hesitant one; it means the
    // misconception is firmly held.
    return outcome.confidence > 0.6 ? 0 : 2;
  }
  const fast = outcome.responseTimeMs > 0 && outcome.responseTimeMs < 15_000;
  if (outcome.confidence >= 0.75 && fast) return 5;
  if (outcome.confidence >= 0.5) return 4;
  return 3;
}

/** Concepts whose next review has come due. */
export function isDue(mastery: Mastery, now = new Date()): boolean {
  if (!mastery.nextReviewAt) return false;
  return new Date(mastery.nextReviewAt).getTime() <= now.getTime();
}

/**
 * How likely the learner is to have forgotten this by now, 0 to 1. Drives both
 * review ordering and the study planner's priority score.
 */
export function forgettingRisk(mastery: Mastery, now = new Date()): number {
  if (!mastery.lastReviewedAt || mastery.attempts === 0) return 1;
  const days =
    (now.getTime() - new Date(mastery.lastReviewedAt).getTime()) / 86_400_000;
  const halfLife = Math.max(0.5, mastery.intervalDays || 1);
  // Retention decays exponentially against the scheduled interval.
  return 1 - Math.exp(-days / halfLife);
}

/**
 * The interesting case from the plan: strong performance paired with low
 * confidence. The right response is not a harder question, it is telling the
 * learner they know it and testing transfer.
 */
export function isUnderconfident(mastery: Mastery): boolean {
  const accuracy =
    mastery.attempts > 0 ? mastery.correctAttempts / mastery.attempts : 0;
  return mastery.attempts >= 4 && accuracy >= 0.8 && mastery.confidence < 0.5;
}
