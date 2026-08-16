import { NextResponse } from "next/server";
import { MissingApiKeyError, RateLimitedError } from "@/lib/ai/gemini";
import { generateExplanation } from "@/lib/ai/generators";
import {
  contrastsWith,
  getConcept,
  getExplanation,
  listConcepts,
  listRelationships,
  prerequisitesOf,
  saveExplanation,
} from "@/lib/repo/concepts";
import { getMaterialText, listMaterials } from "@/lib/repo/materials";
import { getMastery, misconceptionsForConcept } from "@/lib/repo/mastery";
import { scopeToConcept } from "@/lib/pipeline/ingest";
import { syncDbFromBlob } from "@/lib/blob-store";

export const runtime = "nodejs";
export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

/**
 * Concept detail. The explanation is generated on first view and cached on the
 * concept row, so opening it a second time costs nothing.
 */
export async function GET(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  const concept = getConcept(id);
  if (!concept) {
    return NextResponse.json({ error: "Concept not found" }, { status: 404 });
  }

  const relationships = listRelationships(concept.courseId);
  const byId = new Map(listConcepts(concept.courseId).map((c) => [c.id, c]));
  const prerequisites = prerequisitesOf(concept.id, relationships, byId);
  const contrasts = contrastsWith(concept.id, relationships, byId);

  try {
    let explanation = getExplanation(concept.id);
    if (!explanation) {
      const materialText = listMaterials(concept.courseId)
        .map((m) => getMaterialText(m.id))
        .join("\n\n");
      const generated = await generateExplanation(
        concept,
        scopeToConcept(materialText, concept.name),
        {
          prerequisites: prerequisites.map((c) => c.name),
          contrasts: contrasts.map((c) => c.name),
        }
      );
      explanation = saveExplanation(concept.id, generated);
    }

    return NextResponse.json({
      concept,
      explanation,
      mastery: getMastery(concept.courseId, concept.id),
      prerequisites: prerequisites.map((c) => ({ id: c.id, name: c.name })),
      contrasts: contrasts.map((c) => ({ id: c.id, name: c.name })),
      misconceptions: misconceptionsForConcept(concept.courseId, concept.id),
    });
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RateLimitedError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("Concept explanation failed", error);
    return NextResponse.json(
      { error: "Could not build an explanation for this concept." },
      { status: 500 }
    );
  }
}
