import type { SessionStepKind, XpEventType } from "@/lib/types";
import type { ConceptNode } from "./graph";
import { dueNodes } from "./session";

/**
 * The game layer.
 *
 * It sits on top of the learning engine and rewards the behaviours that
 * actually produce retention: retrieval, correcting mistakes, returning for
 * reviews, and clearing a concept across every cognitive level.
 *
 * Deliberately absent, per the plan: energy meters that block studying, streak
 * punishment, leaderboards, and any reward for guessing or for answering fast.
 */

export const XP_VALUES: Record<XpEventType, number> = {
  CORRECT_ANSWER: 10,
  // Getting it right after getting it wrong is the most valuable event in the
  // whole loop, so it pays better than being right first time.
  MISTAKE_CORRECTED: 25,
  REVIEW_COMPLETED: 25,
  CONCEPT_MASTERED: 100,
  BOSS_DEFEATED: 150,
  SESSION_COMPLETED: 40,
  STREAK_EXTENDED: 20,
};

/** Harder questions are worth more, but only when answered correctly. */
export function xpForCorrectAnswer(
  difficulty: number,
  stepKind: SessionStepKind
): number {
  const base = XP_VALUES.CORRECT_ANSWER + 3 * Math.max(0, difficulty - 1);
  if (stepKind === "warmup") return Math.round(base * 1.2);
  if (stepKind === "boss") return Math.round(base * 1.5);
  return base;
}

/* ------------------------------------------------------------------ levels */

/**
 * Learner level from total XP, on a widening curve so early progress feels
 * quick and later levels mean something. Level 1 starts at 0 XP.
 */
export function levelFromXp(xp: number): { level: number; into: number; span: number } {
  let level = 1;
  let remaining = xp;
  let span = 250;
  while (remaining >= span) {
    remaining -= span;
    level++;
    span = Math.round(span * 1.35);
  }
  return { level, into: remaining, span };
}

/* ------------------------------------------------------------------ streaks */

/**
 * Consecutive days ending today or yesterday. Missing a day ends the streak but
 * costs nothing else. There is no penalty, no lost progress, no lost XP.
 */
export function computeStreak(studyDaysDesc: string[], now = new Date()): number {
  if (studyDaysDesc.length === 0) return 0;

  const today = toDayString(now);
  const yesterday = toDayString(new Date(now.getTime() - 86_400_000));

  if (studyDaysDesc[0] !== today && studyDaysDesc[0] !== yesterday) return 0;

  let streak = 1;
  for (let i = 1; i < studyDaysDesc.length; i++) {
    const prev = new Date(`${studyDaysDesc[i - 1]}T00:00:00Z`);
    const curr = new Date(`${studyDaysDesc[i]}T00:00:00Z`);
    const gap = Math.round((prev.getTime() - curr.getTime()) / 86_400_000);
    if (gap !== 1) break;
    streak++;
  }
  return streak;
}

function toDayString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function studiedToday(studyDaysDesc: string[], now = new Date()): boolean {
  return studyDaysDesc[0] === toDayString(now);
}

/* ------------------------------------------------------------------- quests */

export type Quest = {
  id: string;
  title: string;
  detail: string;
  target: number;
  progress: number;
  xp: number;
  mode: "guided" | "review" | "boss" | "survival";
  conceptId?: string;
};

/**
 * One quest a day, generated from the learner's actual state. Never a generic
 * "open the app" objective.
 */
export function todaysQuest(
  nodes: ConceptNode[],
  answeredToday: number,
  now = new Date()
): Quest {
  const due = dueNodes(nodes, now);
  if (due.length >= 3) {
    return {
      id: "clear-reviews",
      title: "Clear your reviews",
      detail: `${due.length} concepts are scheduled to come back today.`,
      target: due.length,
      progress: Math.min(answeredToday, due.length),
      xp: 60,
      mode: "review",
    };
  }

  const bossReady = nodes.find(
    (n) => n.unlocked && n.mastery.score >= 0.6 && !n.mastery.bossCleared
  );
  if (bossReady) {
    return {
      id: `boss-${bossReady.concept.id}`,
      title: `Checkpoint: ${bossReady.concept.name}`,
      detail: "Five rounds, from recall through to applying it somewhere new.",
      target: 5,
      progress: 0,
      xp: XP_VALUES.BOSS_DEFEATED,
      mode: "boss",
      conceptId: bossReady.concept.id,
    };
  }

  const unstarted = nodes.filter((n) => n.unlocked && n.mastery.attempts === 0);
  if (unstarted.length > 0) {
    return {
      id: "learn-new",
      title: "Cover new ground",
      detail: `${unstarted.length} concepts in this course are still untouched.`,
      target: 6,
      progress: Math.min(answeredToday, 6),
      xp: 80,
      mode: "guided",
    };
  }

  return {
    id: "mixed-practice",
    title: "Mixed retrieval",
    detail: "Twelve questions drawn from across the whole course, three lives.",
    target: 12,
    progress: Math.min(answeredToday, 12),
    xp: 100,
    mode: "survival",
  };
}

/* ------------------------------------------------------------ achievements */

export type AchievementRule = {
  key: string;
  title: string;
  description: string;
  met: (state: AchievementState) => boolean;
};

export type AchievementState = {
  masteredCount: number;
  bossesCleared: number;
  streak: number;
  sessionsCompleted: number;
  misconceptionsResolved: number;
  perfectSession: boolean;
};

export const ACHIEVEMENT_RULES: AchievementRule[] = [
  {
    key: "first-concept",
    title: "First concept mastered",
    description: "You took one idea all the way to mastered.",
    met: (s) => s.masteredCount >= 1,
  },
  {
    key: "first-boss",
    title: "First checkpoint cleared",
    description: "You held one concept across all five cognitive levels.",
    met: (s) => s.bossesCleared >= 1,
  },
  {
    key: "week-streak",
    title: "Seven days running",
    description: "You studied seven days in a row.",
    met: (s) => s.streak >= 7,
  },
  {
    key: "ten-concepts",
    title: "Ten concepts mastered",
    description: "A third of a typical course, held properly.",
    met: (s) => s.masteredCount >= 10,
  },
  {
    key: "clean-run",
    title: "Clean run",
    description: "You finished a full session without a single miss.",
    met: (s) => s.perfectSession,
  },
  {
    key: "myth-buster",
    title: "Five misconceptions cleared",
    description: "You found five things you had wrong, and fixed them.",
    met: (s) => s.misconceptionsResolved >= 5,
  },
  {
    key: "ten-sessions",
    title: "Ten sessions in",
    description: "Consistency is doing more work here than any single session.",
    met: (s) => s.sessionsCompleted >= 10,
  },
];

export function newlyEarned(
  state: AchievementState,
  alreadyUnlocked: Set<string>
): AchievementRule[] {
  return ACHIEVEMENT_RULES.filter(
    (rule) => !alreadyUnlocked.has(rule.key) && rule.met(state)
  );
}
