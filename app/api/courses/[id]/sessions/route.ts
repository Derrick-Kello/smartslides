import { after, NextResponse } from "next/server";
import { startSession } from "@/lib/service/session";
import { persistNow, syncDbFromBlob } from "@/lib/blob-store";
import type { SessionMode } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

const MODES: SessionMode[] = ["guided", "review", "boss", "survival"];

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id: courseId } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    mode?: string;
    conceptId?: string;
  };

  const mode = MODES.includes(body.mode as SessionMode)
    ? (body.mode as SessionMode)
    : "guided";

  const result = startSession(courseId, mode, body.conceptId);
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  after(() => persistNow());
  return NextResponse.json(result, { status: 201 });
}
