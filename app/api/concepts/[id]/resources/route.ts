import { NextResponse } from "next/server";
import { MissingApiKeyError, RateLimitedError } from "@/lib/ai/gemini";
import { generateVideoResources } from "@/lib/ai/generators";
import { getConcept } from "@/lib/repo/concepts";
import { getCourse } from "@/lib/repo/courses";
import { syncDbFromBlob } from "@/lib/blob-store";
import {
  clearResourcesForConcept,
  insertResources,
  listResourcesForConcept,
} from "@/lib/repo/resources";

export const runtime = "nodejs";
export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

/**
 * Recommended YouTube resources for one concept. Generated on first view and
 * cached in the concept_resources table, so a student revisiting a concept
 * pays nothing. ?refresh=1 regenerates.
 */
export async function GET(request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  const concept = getConcept(id);
  if (!concept) {
    return NextResponse.json({ error: "Concept not found" }, { status: 404 });
  }

  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  if (refresh) clearResourcesForConcept(concept.id);

  const cached = listResourcesForConcept(concept.id);
  if (cached.length > 0) {
    return NextResponse.json({ resources: cached });
  }

  const course = getCourse(concept.courseId);

  try {
    const { resources, source } = await generateVideoResources(
      concept,
      course?.name ?? concept.courseId
    );
    if (resources.length === 0) {
      return NextResponse.json(
        { resources: [], error: "No reliable resources could be found for this concept." },
        { status: 502 }
      );
    }
    const saved = insertResources(
      concept.courseId,
      concept.id,
      resources,
      source
    );
    return NextResponse.json({ resources: saved });
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RateLimitedError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("Video resource generation failed", error);
    return NextResponse.json(
      { resources: [], error: "Could not find video resources for this concept." },
      { status: 500 }
    );
  }
}
