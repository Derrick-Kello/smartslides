import { NextResponse } from "next/server";
import { createCourse, listCourses } from "@/lib/repo/courses";
import { persistNowForce, syncDbFromBlob } from "@/lib/blob-store";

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

  // Upload the DB before responding: the client navigates to the new course
  // immediately, and a request that lands on another serverless instance will
  // 404 until this write reaches Blob. Fire-and-forget via after() is too
  // late — it races the navigation.
  await persistNowForce();
  return NextResponse.json({ course }, { status: 201 });
}
