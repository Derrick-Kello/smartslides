import { after, NextResponse } from "next/server";
import { deleteCourse, getCourse, updateCourse } from "@/lib/repo/courses";
import { persistNow, syncDbFromBlob } from "@/lib/blob-store";
import { getCourseState } from "@/lib/service/course";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  const state = getCourseState(id);
  if (!state) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }
  return NextResponse.json(state);
}

export async function PATCH(request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  if (!getCourse(id)) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    code?: string;
    level?: string;
    examDate?: string | null;
  };
  updateCourse(id, body);
  after(() => persistNow());
  return NextResponse.json({ course: getCourse(id) });
}

export async function DELETE(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  const ok = deleteCourse(id);
  if (!ok) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }
  after(() => persistNow());
  return NextResponse.json({ ok: true });
}
