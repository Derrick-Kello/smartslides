import type { PlanDay } from "@/lib/types";
import type { ConceptNode } from "./graph";
import { conceptPriority, daysUntil, dueNodes } from "./session";

/**
 * Exam-date study plan.
 *
 * The plan is derived, never stored. Recomputing it after every session is what
 * makes it stay honest: fall behind and the plan compresses, get ahead and it
 * hands the spare days back to review.
 */

const CONCEPTS_PER_DAY = 3;
const MINUTES_PER_NEW_CONCEPT = 12;
const MINUTES_PER_REVIEW = 4;

export type StudyPlan = {
  days: PlanDay[];
  examDate: string | null;
  daysLeft: number | null;
  /** True when there is not enough time to cover everything at a sane pace. */
  behind: boolean;
  conceptsRemaining: number;
};

export function buildStudyPlan(
  nodes: ConceptNode[],
  examDate: string | null,
  now = new Date()
): StudyPlan {
  const daysLeft = examDate ? daysUntil(examDate, now) : null;
  // With no exam date, plan a rolling week so the learner still gets a "today".
  const horizon = daysLeft === null ? 7 : Math.max(1, Math.min(daysLeft, 60));

  // Prerequisites must come before the concepts that depend on them, so the
  // plan follows tier order and uses priority only to break ties inside a tier.
  const unlearned = nodes
    .filter((n) => n.mastery.score < 0.65)
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        conceptPriority({ node: b, examDate, now }) -
          conceptPriority({ node: a, examDate, now })
    );

  const reviews = dueNodes(nodes, now);

  // The final stretch is reserved for consolidation, not for new material.
  const consolidationDays = daysLeft !== null && daysLeft >= 4 ? 3 : 0;
  const teachingDays = Math.max(1, horizon - consolidationDays);

  const perDay = Math.max(
    1,
    Math.min(
      6,
      Math.ceil(unlearned.length / teachingDays) || CONCEPTS_PER_DAY
    )
  );

  const days: PlanDay[] = [];
  let cursor = 0;
  let reviewCursor = 0;

  for (let i = 0; i < horizon; i++) {
    const date = new Date(now.getTime());
    date.setDate(date.getDate() + i);
    const dateIso = date.toISOString().slice(0, 10);
    const isConsolidation = i >= horizon - consolidationDays;

    if (isConsolidation) {
      const weakest = [...nodes]
        .filter((n) => n.mastery.attempts > 0)
        .sort((a, b) => a.mastery.score - b.mastery.score)
        .slice(0, 5)
        .map((n) => n.concept.id);
      const remaining = horizon - i;
      days.push({
        date: dateIso,
        conceptIds: [],
        reviewConceptIds: weakest,
        focus:
          remaining === 1
            ? "Light review only. Do not learn anything new today."
            : remaining === 2
              ? "Weak topic remediation"
              : "Full mixed retrieval across the course",
        estimatedMinutes: remaining === 1 ? 20 : 45,
      });
      continue;
    }

    const conceptIds = unlearned
      .slice(cursor, cursor + perDay)
      .map((n) => n.concept.id);
    cursor += perDay;

    const reviewIds = reviews
      .slice(reviewCursor, reviewCursor + 3)
      .map((n) => n.concept.id);
    reviewCursor += 3;

    if (conceptIds.length === 0 && reviewIds.length === 0) {
      // Nothing owed and nothing left to learn. Say so rather than inventing work.
      days.push({
        date: dateIso,
        conceptIds: [],
        reviewConceptIds: [],
        focus: "Nothing due. Rest or revisit a concept you want to feel surer about.",
        estimatedMinutes: 0,
      });
      continue;
    }

    days.push({
      date: dateIso,
      conceptIds,
      reviewConceptIds: reviewIds,
      focus: conceptIds.length > 0 ? "New concepts plus review" : "Review only",
      estimatedMinutes:
        conceptIds.length * MINUTES_PER_NEW_CONCEPT +
        reviewIds.length * MINUTES_PER_REVIEW,
    });
  }

  const conceptsRemaining = unlearned.length;
  const behind =
    daysLeft !== null &&
    daysLeft > 0 &&
    conceptsRemaining / Math.max(1, teachingDays) > 6;

  return { days, examDate, daysLeft, behind, conceptsRemaining };
}

/**
 * The single most useful sentence on the dashboard: what to do right now.
 * Answers the plan's core UX question instead of listing everything available.
 */
export function nextBestAction(
  nodes: ConceptNode[],
  examDate: string | null,
  now = new Date()
): { headline: string; detail: string; mode: "guided" | "review" | "boss"; conceptId?: string } {
  const due = dueNodes(nodes, now);
  if (due.length >= 3) {
    return {
      headline: `Clear ${due.length} reviews`,
      detail:
        "These are scheduled to come back today. Reviewing on time is what keeps them from slipping.",
      mode: "review",
    };
  }

  const bossReady = nodes.find(
    (n) => n.unlocked && n.mastery.score >= 0.6 && !n.mastery.bossCleared
  );
  if (bossReady) {
    return {
      headline: `Take on ${bossReady.concept.name}`,
      detail:
        "You are strong on this. The checkpoint tests it across every level, from recall through to transfer.",
      mode: "boss",
      conceptId: bossReady.concept.id,
    };
  }

  const weakest = [...nodes]
    .filter((n) => n.unlocked)
    .sort(
      (a, b) =>
        conceptPriority({ node: b, examDate, now }) -
        conceptPriority({ node: a, examDate, now })
    )[0];

  if (!weakest) {
    return {
      headline: "Add course material",
      detail: "Upload your slides or notes and the concept map builds itself.",
      mode: "guided",
    };
  }

  return {
    headline:
      weakest.mastery.attempts === 0
        ? `Learn ${weakest.concept.name}`
        : `Work on ${weakest.concept.name}`,
    detail:
      weakest.mastery.attempts === 0
        ? "This carries weight in the material and you have not covered it yet."
        : `You are at ${Math.round(weakest.mastery.score * 100)} percent here. This session pushes it further.`,
    mode: "guided",
    conceptId: weakest.concept.id,
  };
}
