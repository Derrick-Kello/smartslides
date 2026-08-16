import { after, NextResponse } from "next/server";
import { createCourse, listCourses } from "@/lib/repo/courses";
import { persistNow, syncDbFromBlob } from "@/lib/blob-store";

export const runtime = "nodejs";

export async function GET() {
  await syncDbFromBlob();
  return NextResponse.json({ courses: listCourses() });
}

export async function POST(request: Request) {
  await syncDbFromBlob();
  const body = (await request.json().catch(() => null)) as {
    name?: string;
    code?: string;
    level?: string;
    examDate?: string | null;
  } | null;

  const name = body?.name?.trim();
  if (!name) {
    return NextResponse.json({ error: "Course name is required" }, { status: 400 });
  }

  const course = createCourse({
    name,
    code: body?.code,
    level: body?.level,
    examDate: body?.examDate ?? null,
  });

  after(() => persistNow());
  return NextResponse.json({ course }, { status: 201 });
}
