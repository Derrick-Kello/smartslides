import { after, NextResponse } from "next/server";
import { getCourse } from "@/lib/repo/courses";
import { createMaterial, listMaterials, setMaterialStatus } from "@/lib/repo/materials";
import { persistNowForce, syncDbFromBlob } from "@/lib/blob-store";
import { extractPdf } from "@/lib/pipeline/extract";
import { runIngestion } from "@/lib/pipeline/ingest";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_BYTES = 50 * 1024 * 1024;

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  return NextResponse.json({ materials: listMaterials(id) });
}

/**
 * Uploads a document and starts ingestion.
 *
 * Text extraction is synchronous because it is fast and its failure modes are
 * worth reporting immediately. Everything after it runs in the background and
 * reports progress through the material row.
 */
export async function POST(request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id: courseId } = await params;
  const course = getCourse(courseId);
  if (!course) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (file.type !== "application/pdf") {
    return NextResponse.json(
      { error: "Only PDF files are supported right now." },
      { status: 400 }
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "That file is over the 50MB limit." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  let extracted;
  try {
    extracted = await extractPdf(buffer);
  } catch (error) {
    console.error("PDF extraction failed", error);
    return NextResponse.json(
      { error: "That PDF could not be read. It may be corrupt or password protected." },
      { status: 400 }
    );
  }

  if (extracted.fullText.trim().length < 200) {
    return NextResponse.json(
      {
        error:
          "Almost no text came out of that PDF. If it is a scan, it needs OCR before it can be used.",
      },
      { status: 400 }
    );
  }

  const material = createMaterial({
    courseId,
    fileName: file.name,
    pageCount: extracted.pageCount,
    rawText: extracted.fullText,
    pdfBuffer: buffer,
  });

  setMaterialStatus(material.id, "extracting", 0.1);

  // Upload the row before responding: the client navigates and polls
  // immediately, and a request landing on another serverless instance would
  // show no trace of the upload until this write reaches Blob. A debounced
  // fire-and-forget persist is too slow here.
  await persistNowForce();

  // Fire-and-forget via after(), the Vercel-safe way to run background work
  // past the response. The client polls the status endpoint; ingestion
  // persists its own progress to Blob as it goes.
  after(() => {
    void runIngestion({
      materialId: material.id,
      courseId,
      courseName: course.name,
      level: course.level,
      pages: extracted.pages,
    });
  });

  return NextResponse.json({ material }, { status: 202 });
}
