import { NextResponse } from "next/server";
import { getStudy, patchStudy, type StudyPatch } from "@/lib/study-repo";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const study = getStudy(id);
    if (!study) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(study);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to load study" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await ctx.params;
    const body = (await request.json()) as StudyPatch;
    const ok = patchStudy(id, body);
    if (!ok) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to update study" },
      { status: 500 }
    );
  }
}
