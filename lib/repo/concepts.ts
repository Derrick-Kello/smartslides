import { randomUUID } from "crypto";
import { getDb, isId, nowIso, parseJsonColumn } from "@/lib/db";
import type {
  Concept,
  ConceptKind,
  ConceptRelationship,
  Explanation,
  RelationshipType,
  SourceRef,
} from "@/lib/types";

type ConceptRow = {
  id: string;
  course_id: string;
  name: string;
  kind: string;
  one_liner: string;
  definition: string;
  difficulty: number;
  importance: number;
  source_refs: string;
  order_index: number;
  explanation_json: string | null;
};

function toConcept(row: ConceptRow): Concept {
  return {
    id: row.id,
    courseId: row.course_id,
    name: row.name,
    kind: row.kind as ConceptKind,
    oneLiner: row.one_liner,
    definition: row.definition,
    difficulty: row.difficulty,
    importance: row.importance,
    sourceRefs: parseJsonColumn<SourceRef[]>(row.source_refs, []),
    orderIndex: row.order_index,
  };
}

export function insertConcepts(
  courseId: string,
  concepts: {
    name: string;
    kind: ConceptKind;
    oneLiner: string;
    definition: string;
    difficulty: number;
    importance: number;
    sourceRefs: SourceRef[];
  }[],
  promptVersion: string
): Concept[] {
  if (concepts.length === 0) return [];

  const existing = new Set(
    listConcepts(courseId).map((c) => c.name.toLowerCase())
  );
  const startIndex = countConcepts(courseId);
  const now = nowIso();

  const stmt = getDb().prepare(
    `INSERT INTO concepts
       (id, course_id, name, kind, one_liner, definition, difficulty, importance,
        source_refs, order_index, explanation_json, prompt_version, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
  );

  const created: Concept[] = [];
  const run = getDb().transaction(() => {
    let offset = 0;
    for (const c of concepts) {
      // A second upload of overlapping material should extend the graph, not
      // duplicate it.
      if (existing.has(c.name.toLowerCase())) continue;
      existing.add(c.name.toLowerCase());
      const id = randomUUID();
      const orderIndex = startIndex + offset;
      stmt.run(
        id,
        courseId,
        c.name,
        c.kind,
        c.oneLiner,
        c.definition,
        c.difficulty,
        c.importance,
        JSON.stringify(c.sourceRefs),
        orderIndex,
        promptVersion,
        now
      );
      created.push({
        id,
        courseId,
        name: c.name,
        kind: c.kind,
        oneLiner: c.oneLiner,
        definition: c.definition,
        difficulty: c.difficulty,
        importance: c.importance,
        sourceRefs: c.sourceRefs,
        orderIndex,
      });
      offset++;
    }
  });
  run();

  return created;
}

export function countConcepts(courseId: string): number {
  const row = getDb()
    .prepare(`SELECT COUNT(*) AS n FROM concepts WHERE course_id = ?`)
    .get(courseId) as { n: number };
  return row.n;
}

export function listConcepts(courseId: string): Concept[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM concepts WHERE course_id = ? ORDER BY order_index ASC`
    )
    .all(courseId) as ConceptRow[];
  return rows.map(toConcept);
}

export function getConcept(id: string): Concept | null {
  if (!isId(id)) return null;
  const row = getDb()
    .prepare(`SELECT * FROM concepts WHERE id = ?`)
    .get(id) as ConceptRow | undefined;
  return row ? toConcept(row) : null;
}

/* ------------------------------------------------------------ explanations */

export function getExplanation(conceptId: string): Explanation | null {
  const row = getDb()
    .prepare(`SELECT explanation_json FROM concepts WHERE id = ?`)
    .get(conceptId) as { explanation_json: string | null } | undefined;
  if (!row?.explanation_json) return null;
  return parseJsonColumn<Explanation | null>(row.explanation_json, null);
}

export function saveExplanation(
  conceptId: string,
  explanation: Omit<Explanation, "conceptId">
): Explanation {
  const full: Explanation = { ...explanation, conceptId };
  getDb()
    .prepare(`UPDATE concepts SET explanation_json = ? WHERE id = ?`)
    .run(JSON.stringify(full), conceptId);
  return full;
}

/* ----------------------------------------------------------- relationships */

type RelRow = {
  id: string;
  course_id: string;
  source_concept_id: string;
  target_concept_id: string;
  type: string;
  weight: number;
};

export function insertRelationships(
  courseId: string,
  relationships: {
    sourceConceptId: string;
    targetConceptId: string;
    type: RelationshipType;
    weight: number;
  }[]
): void {
  if (relationships.length === 0) return;
  const stmt = getDb().prepare(
    `INSERT OR IGNORE INTO concept_relationships
       (id, course_id, source_concept_id, target_concept_id, type, weight)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const run = getDb().transaction(() => {
    for (const r of relationships) {
      stmt.run(
        randomUUID(),
        courseId,
        r.sourceConceptId,
        r.targetConceptId,
        r.type,
        r.weight
      );
    }
  });
  run();
}

export function listRelationships(courseId: string): ConceptRelationship[] {
  const rows = getDb()
    .prepare(`SELECT * FROM concept_relationships WHERE course_id = ?`)
    .all(courseId) as RelRow[];
  return rows.map((r) => ({
    id: r.id,
    courseId: r.course_id,
    sourceConceptId: r.source_concept_id,
    targetConceptId: r.target_concept_id,
    type: r.type as RelationshipType,
    weight: r.weight,
  }));
}

/** Concepts that must be understood before this one, as a name list. */
export function prerequisitesOf(
  conceptId: string,
  relationships: ConceptRelationship[],
  byId: Map<string, Concept>
): Concept[] {
  return relationships
    .filter((r) => r.type === "prerequisite_of" && r.targetConceptId === conceptId)
    .map((r) => byId.get(r.sourceConceptId))
    .filter((c): c is Concept => Boolean(c));
}

export function contrastsWith(
  conceptId: string,
  relationships: ConceptRelationship[],
  byId: Map<string, Concept>
): Concept[] {
  return relationships
    .filter(
      (r) =>
        r.type === "contrasts_with" &&
        (r.sourceConceptId === conceptId || r.targetConceptId === conceptId)
    )
    .map((r) =>
      byId.get(
        r.sourceConceptId === conceptId ? r.targetConceptId : r.sourceConceptId
      )
    )
    .filter((c): c is Concept => Boolean(c));
}
