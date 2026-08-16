import { randomUUID } from "crypto";
import { getDb, isId, nowIso } from "@/lib/db";
import type { ConceptResource } from "@/lib/types";

type ResourceRow = {
  id: string;
  course_id: string;
  concept_id: string;
  kind: string;
  title: string;
  url: string;
  creator: string;
  reason: string;
  source: string;
  created_at: string;
};

function toResource(row: ResourceRow): ConceptResource {
  return {
    id: row.id,
    conceptId: row.concept_id,
    kind: row.kind as ConceptResource["kind"],
    title: row.title,
    url: row.url,
    creator: row.creator,
    reason: row.reason,
    source: row.source === "web" ? "web" : "knowledge",
    createdAt: row.created_at,
  };
}

export function insertResources(
  courseId: string,
  conceptId: string,
  resources: Omit<ConceptResource, "id" | "conceptId" | "createdAt" | "source">[],
  source: "web" | "knowledge"
): ConceptResource[] {
  if (resources.length === 0) return [];
  const now = nowIso();
  const stmt = getDb().prepare(
    `INSERT OR IGNORE INTO concept_resources\n       (id, course_id, concept_id, kind, title, url, creator, reason, source, created_at)\n     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` 
  );
  const run = getDb().transaction(() => {
    for (const r of resources) {
      stmt.run(
        randomUUID(),
        courseId,
        conceptId,
        r.kind,
        r.title,
        r.url,
        r.creator,
        r.reason,
        source,
        now
      );
    }
  });
  run();
  return listResourcesForConcept(conceptId);
}

export function listResourcesForConcept(conceptId: string): ConceptResource[] {
  if (!isId(conceptId)) return [];
  const rows = getDb()
    .prepare(
      `SELECT * FROM concept_resources WHERE concept_id = ? ORDER BY rowid ASC`
    )
    .all(conceptId) as ResourceRow[];
  return rows.map(toResource);
}

export function clearResourcesForConcept(conceptId: string): void {
  if (!isId(conceptId)) return;
  getDb().prepare(`DELETE FROM concept_resources WHERE concept_id = ?`).run(conceptId);
}
