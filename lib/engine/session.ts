import type {
  Concept,
  Mastery,
  SessionMode,
  SessionStep,
} from "@/lib/types";
import { forgettingRisk, isDue } from "./mastery";
import type { ConceptNode } from "./graph";

/**
 * Builds a study session.
 *
 * A session is a shape, not a fixed question list. Steps carry a concept and a
 * role; the actual question is chosen when the step is served, using mastery as
 * it stands at that moment. That is what makes the session adaptive rather than
 * a pre-baked quiz.
 */

export type PriorityInput = {
  node: ConceptNode;
  examDate: string | null;
  now: Date;
};

/**
 * priority = importance x weakness x forgetting risk x exam urgency
 *
 * Locked concepts score zero so the learner is never sent at something whose
 * prerequisites they do not hold.
 */
export function conceptPriority({ node, examDate, now }: PriorityInput): number {
  if (!node.unlocked) return 0;

  const weakness = 1 - node.mastery.score;
  const risk = forgettingRisk(node.mastery, now);
  const urgency = examUrgency(examDate, now);

  // Never-seen concepts carry full forgetting risk, which would otherwise let
  // a barely-remembered concept outrank material the learner has not opened.
  const coverage = node.mastery.attempts === 0 ? 1.15 : 1;

  return (
    node.concept.importance * weakness * (0.4 + 0.6 * risk) * urgency * coverage
  );
}

/** Ramps from 1 to about 1.6 as the exam approaches. */
function examUrgency(examDate: string | null, now: Date): number {
  if (!examDate) return 1;
  const days = daysUntil(examDate, now);
  if (days === null || days > 30) return 1;
  if (days <= 0) return 1.6;
  return 1 + 0.6 * (1 - days / 30);
}

export function daysUntil(dateIso: string, now = new Date()): number | null {
  const target = new Date(dateIso);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - now.getTime()) / 86_400_000);
}

export function rankConcepts(
  nodes: ConceptNode[],
  examDate: string | null,
  now = new Date()
): ConceptNode[] {
  return [...nodes]
    .map((node) => ({ node, score: conceptPriority({ node, examDate, now }) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.node);
}

export function dueNodes(nodes: ConceptNode[], now = new Date()): ConceptNode[] {
  return nodes
    .filter((n) => n.mastery.attempts > 0 && isDue(n.mastery, now))
    .sort(
      (a, b) =>
        forgettingRisk(b.mastery, now) - forgettingRisk(a.mastery, now)
    );
}

/**
 * The guided session from the plan: warm up on something owed, learn one new
 * thing, practise it, apply it, then a boss checkpoint if the concept is ready.
 * Around 10 to 15 minutes.
 */
export function buildGuidedSession(
  nodes: ConceptNode[],
  examDate: string | null,
  now = new Date()
): SessionStep[] {
  const steps: SessionStep[] = [];

  // Warm-up: up to two concepts that are due, so the session opens with
  // retrieval of something already learned rather than with new material.
  const due = dueNodes(nodes, now).slice(0, 2);
  for (const node of due) {
    steps.push({ kind: "warmup", conceptId: node.concept.id, questionId: null });
  }

  const ranked = rankConcepts(nodes, examDate, now);
  const focus = ranked.find((n) => !due.some((d) => d.concept.id === n.concept.id))
    ?? ranked[0]
    ?? nodes.find((n) => n.unlocked);

  if (!focus) return steps;

  const focusId = focus.concept.id;
  steps.push({ kind: "learn", conceptId: focusId, questionId: null });

  // Weaker concepts get more repetitions before they are pushed to application.
  const practiceCount = focus.mastery.score < 0.4 ? 3 : 2;
  for (let i = 0; i < practiceCount; i++) {
    steps.push({ kind: "practice", conceptId: focusId, questionId: null });
  }

  steps.push({ kind: "challenge", conceptId: focusId, questionId: null });

  // The boss only appears once the concept is genuinely strong, so it stays a
  // checkpoint rather than a wall.
  if (focus.mastery.score >= 0.6 && !focus.mastery.bossCleared) {
    steps.push({ kind: "boss", conceptId: focusId, questionId: null });
  }

  return steps;
}

/** Pure spaced review. Everything owed, hardest-forgotten first. */
export function buildReviewSession(
  nodes: ConceptNode[],
  now = new Date()
): SessionStep[] {
  const due = dueNodes(nodes, now).slice(0, 8);
  if (due.length === 0) return [];
  return due.map((node) => ({
    kind: "warmup" as const,
    conceptId: node.concept.id,
    questionId: null,
  }));
}

/** One concept, probed across every cognitive level. */
export function buildBossSession(conceptId: string, rounds: number): SessionStep[] {
  return Array.from({ length: rounds }, () => ({
    kind: "boss" as const,
    conceptId,
    questionId: null,
  }));
}

/**
 * Survival: a mixed run across the whole course with three lives. Wrong answers
 * cost a life and trigger a remediation step on the same concept, so losing is
 * still a learning event.
 */
export function buildSurvivalSession(
  nodes: ConceptNode[],
  examDate: string | null,
  now = new Date()
): SessionStep[] {
  const pool = rankConcepts(nodes, examDate, now).filter(
    (n) => n.mastery.attempts > 0
  );
  const source = pool.length >= 3 ? pool : nodes.filter((n) => n.unlocked);
  return source.slice(0, 12).map((node) => ({
    kind: "challenge" as const,
    conceptId: node.concept.id,
    questionId: null,
  }));
}

export function buildSession(
  mode: SessionMode,
  nodes: ConceptNode[],
  options: { examDate: string | null; conceptId?: string; bossRounds?: number; now?: Date }
): SessionStep[] {
  const now = options.now ?? new Date();
  switch (mode) {
    case "review":
      return buildReviewSession(nodes, now);
    case "boss":
      return options.conceptId
        ? buildBossSession(options.conceptId, options.bossRounds ?? 5)
        : [];
    case "survival":
      return buildSurvivalSession(nodes, options.examDate, now);
    default:
      return buildGuidedSession(nodes, options.examDate, now);
  }
}

/** Human summary of what a session will cover, shown before the learner starts. */
export function describeSession(
  steps: SessionStep[],
  conceptsById: Map<string, Concept>
): { conceptNames: string[]; questionCount: number; estimatedMinutes: number } {
  const names: string[] = [];
  for (const step of steps) {
    const name = conceptsById.get(step.conceptId)?.name;
    if (name && !names.includes(name)) names.push(name);
  }
  const questionCount = steps.filter((s) => s.kind !== "learn").length;
  return {
    conceptNames: names,
    questionCount,
    // Roughly 45 seconds per question, plus 2 minutes to read an explanation.
    estimatedMinutes: Math.max(
      3,
      Math.round(questionCount * 0.75 + steps.filter((s) => s.kind === "learn").length * 2)
    ),
  };
}

export type MasteryBand = {
  label: string;
  /** Semantic token suffix, resolved to a colour by the UI layer. */
  tone: "critical" | "warning" | "progress" | "good" | "excellent" | "neutral";
};

export function masteryBand(mastery: Mastery): MasteryBand {
  if (mastery.attempts === 0) return { label: "Not started", tone: "neutral" };
  if (mastery.score < 0.25) return { label: "Weak", tone: "critical" };
  if (mastery.score < 0.45) return { label: "Shaky", tone: "warning" };
  if (mastery.score < 0.65) return { label: "Developing", tone: "progress" };
  if (mastery.score < 0.85) return { label: "Strong", tone: "good" };
  return { label: "Mastered", tone: "excellent" };
}
