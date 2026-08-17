import { embed } from "@/lib/ai/gemini";
import {
  PROMPT_VERSIONS,
  extractConcepts,
  extractRelationships,
  generateExplanation,
  generateQuestions,
} from "@/lib/ai/generators";
import { chunkDocument, type PageText } from "./extract";
import { getMaterialText, insertChunks, setMaterialStatus } from "@/lib/repo/materials";
import {
  contrastsWith,
  getExplanation,
  insertConcepts,
  insertRelationships,
  listConcepts,
  listRelationships,
  prerequisitesOf,
  saveExplanation,
} from "@/lib/repo/concepts";
import { insertQuestions, listQuestionsForConcept } from "@/lib/repo/questions";
import { touchCourse } from "@/lib/repo/courses";
import { persistNow, persistNowForce } from "@/lib/blob-store";
import type { Concept, Difficulty, MaterialStatus } from "@/lib/types";

/**
 * The ingestion job.
 *
 * Runs as a fire-and-forget background task and reports progress through the
 * material row, so the UI can show real stages instead of an indeterminate
 * spinner. Every stage is recoverable: a failure late in the pipeline still
 * leaves the earlier artifacts in place.
 */

const running = new Set<string>();

export function isIngesting(materialId: string): boolean {
  return running.has(materialId);
}

/** The spread of cognitive levels generated up front for each concept. */
const INITIAL_DIFFICULTIES: Difficulty[] = [1, 2, 3, 4];

/**
 * How many model calls run in parallel during the pre-generation stage.
 * Bounded so a large course stays inside the function's time budget instead of
 * serialising one slow call per concept.
 */
const GENERATION_CONCURRENCY = 3;

/** Run async work over a list with a bounded number of in-flight calls. */
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker())
  );
  return results;
}

/**
 * Advance the material row and push it to Blob.
 *
 * Without the push, mid-ingestion state lives only in this instance's /tmp
 * until the final persist in `finally`. Serverless routing can then serve the
 * student's next request (or poll) from an instance whose local DB is stale,
 * making the upload appear to vanish. persistNow is debounced, so a long
 * ingestion coalesces into one upload roughly every few seconds.
 */
async function reportProgress(
  materialId: string,
  status: MaterialStatus,
  progress: number,
  error?: string
): Promise<void> {
  setMaterialStatus(materialId, status, progress, error);
  await persistNow();
}

export async function runIngestion(input: {
  materialId: string;
  courseId: string;
  courseName: string;
  level: string;
  pages: PageText[];
}): Promise<void> {
  const { materialId, courseId, courseName, level, pages } = input;
  if (running.has(materialId)) return;
  running.add(materialId);

  try {
    // Chunking
    await reportProgress(materialId, "chunking", 0.15);
    const chunks = chunkDocument(pages);
    if (chunks.length === 0) {
      await reportProgress(
        materialId,
        "failed",
        0,
        "No readable text found. If this is a scanned PDF it needs OCR first."
      );
      return;
    }

    // Embeddings, batched so a large deck does not become one huge request.
    const vectors: number[][] = [];
    for (let i = 0; i < chunks.length; i += 32) {
      const batch = chunks.slice(i, i + 32);
      vectors.push(...(await embed(batch.map((c) => c.text))));
      await reportProgress(
        materialId,
        "chunking",
        0.15 + 0.15 * ((i + batch.length) / chunks.length)
      );
    }

    insertChunks(
      chunks.map((c, i) => ({
        courseId,
        materialId,
        ord: c.ord,
        text: c.text,
        page: c.page,
        section: c.section,
        embedding: vectors[i] ?? [],
      }))
    );

    // Concepts
    await reportProgress(materialId, "concepts", 0.35);
    const materialText = getMaterialText(materialId);
    const extracted = await extractConcepts(materialText, {
      courseName,
      level,
      materialId,
    });

    if (extracted.length === 0) {
      await reportProgress(
        materialId,
        "failed",
        0.35,
        "No teachable concepts could be found in this document."
      );
      return;
    }

    insertConcepts(courseId, extracted, PROMPT_VERSIONS.concepts);
    const allConcepts = listConcepts(courseId);

    // Relationships across the whole course, not just this upload, so a second
    // document links into what is already there.
    await reportProgress(materialId, "relationships", 0.55);
    const relations = await extractRelationships(
      allConcepts.map((c) => ({ name: c.name, oneLiner: c.oneLiner })),
      courseName
    );

    const idByName = new Map(
      allConcepts.map((c) => [c.name.toLowerCase(), c.id] as const)
    );
    insertRelationships(
      courseId,
      relations
        .map((r) => ({
          sourceConceptId: idByName.get(r.sourceName.toLowerCase()) ?? "",
          targetConceptId: idByName.get(r.targetName.toLowerCase()) ?? "",
          type: r.type,
          weight: r.weight,
        }))
        .filter((r) => r.sourceConceptId && r.targetConceptId)
    );

    // Pre-generate explanations and questions for every concept, so the first
    // session never stalls mid-step on a model call. This is the expensive
    // stage, so it runs with bounded concurrency and reports progress per
    // concept; if the function's time budget runs out mid-way, the leftover
    // concepts fall back to lazy generation in the session service and the
    // rows already produced are durable because each one is persisted.
    await reportProgress(materialId, "questions", 0.7);
    const relationships = listRelationships(courseId);
    const byId = new Map(allConcepts.map((c) => [c.id, c]));
    const total = allConcepts.length;
    let done = 0;

    await mapWithConcurrency(
      allConcepts,
      GENERATION_CONCURRENCY,
      async (concept) => {
        try {
          if (!getExplanation(concept.id)) {
            const generated = await generateExplanation(
              concept,
              scopeToConcept(materialText, concept.name),
              {
                prerequisites: prerequisitesOf(
                  concept.id,
                  relationships,
                  byId
                ).map((c) => c.name),
                contrasts: contrastsWith(
                  concept.id,
                  relationships,
                  byId
                ).map((c) => c.name),
              }
            );
            saveExplanation(concept.id, generated);
          }
          await ensureQuestions(concept, materialText, courseId);
        } catch (error) {
          // One bad concept must not sink the rest of the course.
          console.error(`Pre-generation failed for ${concept.name}`, error);
        }
        done++;
        await reportProgress(
          materialId,
          "questions",
          0.7 + 0.28 * (done / total)
        );
      }
    );

    await reportProgress(materialId, "completed", 1);
    touchCourse(courseId);
  } catch (error) {
    console.error("Ingestion failed", error);
    setMaterialStatus(
      materialId,
      "failed",
      0,
      error instanceof Error ? error.message : "Processing failed"
    );
  } finally {
    running.delete(materialId);
    // Push the final state (concepts, questions, status) to Blob so the next
    // cold instance restores everything. Awaited here because ingestion runs
    // inside after(), which keeps the function alive until this settles.
    await persistNowForce();
  }
}

/**
 * Generates the practice questions for a concept if it does not have any yet.
 * Called during ingestion for high-value concepts and lazily by the session
 * builder for everything else.
 */
export async function ensureQuestions(
  concept: Concept,
  materialText: string,
  courseId: string
): Promise<void> {
  if (listQuestionsForConcept(concept.id).length > 0) return;

  const questions = await generateQuestions(
    concept,
    scopeToConcept(materialText, concept.name),
    INITIAL_DIFFICULTIES
  );
  insertQuestions(courseId, concept.id, questions, {
    promptVersion: PROMPT_VERSIONS.questions,
  });
}

/**
 * Narrows a long document down to the passages that actually mention the
 * concept. Sending a whole 45 page deck to generate four questions about one
 * idea wastes context and dilutes the model's attention.
 */
export function scopeToConcept(
  materialText: string,
  conceptName: string,
  window = 2_500
): string {
  const needle = conceptName.toLowerCase();
  const haystack = materialText.toLowerCase();
  const hits: string[] = [];
  let from = 0;

  while (hits.length < 4) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) break;
    const start = Math.max(0, at - window / 2);
    hits.push(materialText.slice(start, start + window));
    from = at + window;
  }

  if (hits.length === 0) return materialText.slice(0, 12_000);
  return hits.join("\n\n[...]\n\n");
}
