import { NextResponse } from "next/server";
import { createStudy } from "@/lib/study-repo";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const fd = await request.formData();
    const fileName = String(fd.get("fileName") || "slides.pdf");
    const pageCount = Math.max(0, parseInt(String(fd.get("pageCount") || "0"), 10) || 0);
    const slideText = String(fd.get("slideText") ?? "");
    const studyIndex = String(fd.get("studyIndex") ?? "");
    const quickSummary = String(fd.get("quickSummary") ?? "");

    if (!slideText.trim()) {
      return NextResponse.json({ error: "Missing slide text" }, { status: 400 });
    }

    const fileField = fd.get("file");
    let pdfBuffer: Buffer | null = null;
    if (fileField instanceof File && fileField.size > 0) {
      if (fileField.type !== "application/pdf") {
        return NextResponse.json({ error: "PDF only" }, { status: 400 });
      }
      pdfBuffer = Buffer.from(await fileField.arrayBuffer());
    }

    const { id } = createStudy({
      fileName,
      pageCount,
      slideText,
      studyIndex,
      quickSummary,
      pdfBuffer,
    });

    return NextResponse.json({ id });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to save study" },
      { status: 500 }
    );
  }
}
