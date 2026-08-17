import fs from "fs";
import { after, NextResponse } from "next/server";
import { getCourse } from "@/lib/repo/courses";
import {
  deleteChunksForMaterial,
  getMaterial,
  getMaterialText,
  getPdfPath,
  setMaterialStatus,
} from "@/lib/repo/materials";
import { extractPdf, type PageText } from "@/lib/pipeline/extract";
import { runIngestion } from "@/lib/pipeline/ingest";
import { persistNowForce, syncDbFromBlob } from "@/lib/blob-store";

export const runtime = "nodejs";
export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

/**
 * Re-runs ingestion for a failed material.
 *
 * The PDF is kept on disk and the extracted text is kept in the row, so a
 * failure (a missing key, a retired model, a transient rate limit) never
 * forces the student to upload the file again. Partial runs leave chunks
 * behind, so those are wiped first to keep the retry clean.
 */
export async function POST(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  const material = getMaterial(id);
  if (!material) {
    return NextResponse.json({ error: "Material not found" }, { status: 404 });
  }
  if (material.status !== "failed") {
    return NextResponse.json(
      { error: "Only a failed material can be retried." },
      { status: 409 }
    );
  }

  const course = getCourse(material.courseId);
  if (!course) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  deleteChunksForMaterial(material.id);

  // Prefer the stored PDF, fall back to the text already extracted from it.
  let pages: PageText[];
  const pdfPath = getPdfPath(material.id);
  if (pdfPath) {
    const extracted = await extractPdf(fs.readFileSync(pdfPath)).catch(
      () => null
    );
    pages =
      extracted && extracted.pages.length > 0
        ? extracted.pages
        : [{ page: 1, text: getMaterialText(material.id) }];
  } else {
    pages = [{ page: 1, text: getMaterialText(material.id) }];
  }

  setMaterialStatus(material.id, "extracting", 0.1);
  // Same as the upload route: the row must be in Blob before the client starts
  // polling from whatever instance answers.
  await persistNowForce();

  // Fire-and-forget via after(), same as the original upload. The client polls.
  after(() => {
    void runIngestion({
      materialId: material.id,
      courseId: material.courseId,
      courseName: course.name,
      level: course.level,
      pages,
    });
  });

  return NextResponse.json({ ok: true }, { status: 202 });
}
