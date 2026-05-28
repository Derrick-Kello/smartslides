import { NextResponse } from "next/server";
import fs from "fs";
import { getPdfAbsolutePath, getStudy } from "@/lib/study-repo";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const study = getStudy(id);
    if (!study || !study.hasPdf) {
      return NextResponse.json({ error: "No PDF" }, { status: 404 });
    }
    const abs = getPdfAbsolutePath(id);
    if (!abs) {
      return NextResponse.json({ error: "File missing" }, { status: 404 });
    }
    const buf = fs.readFileSync(abs);
    const safeName = study.fileName.replace(/[^\w.\- ()]+/g, "_").slice(0, 120);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${encodeURIComponent(safeName)}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to read PDF" }, { status: 500 });
  }
}
