import type { Difficulty, Mastery } from "@/lib/types";
import { isUnderconfident } from "./mastery";

/**
 * Picks the cognitive level of the next question.
 *
 * Two guard rails matter more than the arithmetic: never jump more than one
 * level above what the learner has already cleared, and step down immediately
 * after a miss so a struggling learner gets a foothold instead of a wall.
 */
export function nextDifficulty(
  mastery: Mastery,
  options: {
    /** Outcome of the most recent attempt on this concept, if any. */
    lastCorrect?: boolean | null;
    /** Intrinsic difficulty of the concept, 1 to 5. Hard ideas start lower. */
    conceptDifficulty?: number;
  } = {}
): Difficulty {
  const { lastCorrect = null, conceptDifficulty = 3 } = options;

  if (mastery.attempts === 0) {
    // First contact. Start at recall for easy ideas, recognition for hard ones.
    return conceptDifficulty >= 4 ? 1 : 2;
  }

  // Mastery sets the baseline ambition.
  let target = Math.floor(mastery.score * 6) + 1;

  // Underconfident learners are ready for transfer, not for more drilling.
  if (isUnderconfident(mastery)) target = Math.max(target, 4);

  if (lastCorrect === false) target -= 1;
  else if (lastCorrect === true && mastery.streak >= 2) target += 1;

  // The anti-frustration rail. One level above proven ground, never more.
  const ceiling = Math.min(6, mastery.maxDifficultyCleared + 1);
  target = Math.min(target, ceiling);

  return Math.max(1, Math.min(6, target)) as Difficulty;
}

/**
 * After a wrong answer the learner gets an easier retry on the same concept,
 * so the session ends on understanding rather than on the mistake.
 */
export function remediationDifficulty(failedAt: number): Difficulty {
  return Math.max(1, failedAt - 1) as Difficulty;
}
