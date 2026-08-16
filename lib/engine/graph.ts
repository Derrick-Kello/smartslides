import type { Concept, ConceptRelationship, Mastery } from "@/lib/types";

/**
 * The concept graph turned into something a learner can actually navigate:
 * ordered tiers, lock states, and a reason for every lock.
 */

/** Mastery at or above this counts as "understood well enough to move on". */
export const UNLOCK_THRESHOLD = 0.5;

export type ConceptNode = {
  concept: Concept;
  mastery: Mastery;
  tier: number;
  unlocked: boolean;
  /** Prerequisite concepts still below the unlock threshold. */
  blockedBy: Concept[];
  prerequisites: Concept[];
};

/**
 * Topological depth in the prerequisite graph. Concepts with no unmet
 * prerequisites sit at tier 0 and everything else stacks above them.
 *
 * The graph is meant to be acyclic, but it comes from a model, so a cycle is
 * treated as a flat tier rather than as a crash.
 */
export function computeTiers(
  concepts: Concept[],
  relationships: ConceptRelationship[]
): Map<string, number> {
  const ids = new Set(concepts.map((c) => c.id));
  const incoming = new Map<string, string[]>();
  const outgoing = new Map<string, string[]>();

  for (const id of ids) {
    incoming.set(id, []);
    outgoing.set(id, []);
  }
  for (const rel of relationships) {
    if (rel.type !== "prerequisite_of") continue;
    if (!ids.has(rel.sourceConceptId) || !ids.has(rel.targetConceptId)) continue;
    incoming.get(rel.targetConceptId)?.push(rel.sourceConceptId);
    outgoing.get(rel.sourceConceptId)?.push(rel.targetConceptId);
  }

  const tiers = new Map<string, number>();
  const remaining = new Map<string, number>();
  for (const id of ids) remaining.set(id, incoming.get(id)?.length ?? 0);

  let frontier = [...ids].filter((id) => remaining.get(id) === 0);
  let tier = 0;

  while (frontier.length > 0) {
    const next: string[] = [];
    for (const id of frontier) {
      tiers.set(id, tier);
      for (const child of outgoing.get(id) ?? []) {
        const left = (remaining.get(child) ?? 0) - 1;
        remaining.set(child, left);
        if (left === 0) next.push(child);
      }
    }
    frontier = next;
    tier++;
  }

  // Anything left sits in a cycle. Park it at the deepest tier rather than
  // hiding it from the learner.
  for (const id of ids) {
    if (!tiers.has(id)) tiers.set(id, tier);
  }

  return tiers;
}

export function buildNodes(
  concepts: Concept[],
  relationships: ConceptRelationship[],
  masteryMap: Map<string, Mastery>,
  emptyMastery: (conceptId: string) => Mastery
): ConceptNode[] {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const tiers = computeTiers(concepts, relationships);

  const prereqsOf = new Map<string, Concept[]>();
  for (const rel of relationships) {
    if (rel.type !== "prerequisite_of") continue;
    const source = byId.get(rel.sourceConceptId);
    if (!source) continue;
    const list = prereqsOf.get(rel.targetConceptId) ?? [];
    list.push(source);
    prereqsOf.set(rel.targetConceptId, list);
  }

  return concepts
    .map((concept) => {
      const prerequisites = prereqsOf.get(concept.id) ?? [];
      const blockedBy = prerequisites.filter(
        (p) => (masteryMap.get(p.id)?.score ?? 0) < UNLOCK_THRESHOLD
      );
      return {
        concept,
        mastery: masteryMap.get(concept.id) ?? emptyMastery(concept.id),
        tier: tiers.get(concept.id) ?? 0,
        unlocked: blockedBy.length === 0,
        blockedBy,
        prerequisites,
      };
    })
    .sort(
      (a, b) => a.tier - b.tier || a.concept.orderIndex - b.concept.orderIndex
    );
}

export type CourseLevel = {
  index: number;
  title: string;
  nodes: ConceptNode[];
  mastery: number;
  unlocked: boolean;
};

/**
 * Groups the graph into named levels for the course map. The name is taken
 * from the most important concept in the tier, so it reads like the syllabus
 * rather than like "Level 3".
 */
export function buildLevels(nodes: ConceptNode[]): CourseLevel[] {
  const byTier = new Map<number, ConceptNode[]>();
  for (const node of nodes) {
    const list = byTier.get(node.tier) ?? [];
    list.push(node);
    byTier.set(node.tier, list);
  }

  return [...byTier.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([tier, tierNodes], index) => {
      const anchor = [...tierNodes].sort(
        (a, b) => b.concept.importance - a.concept.importance
      )[0];
      const mastery =
        tierNodes.reduce((sum, n) => sum + n.mastery.score, 0) / tierNodes.length;
      return {
        index: tier,
        title: index === 0 ? "Foundations" : anchor.concept.name,
        nodes: tierNodes,
        mastery,
        unlocked: tierNodes.some((n) => n.unlocked),
      };
    });
}
