import { after, NextResponse } from "next/server";
import { MissingApiKeyError, RateLimitedError } from "@/lib/ai/gemini";
import { persistNow, syncDbFromBlob } from "@/lib/blob-store";
import { getSession } from "@/lib/repo/sessions";
import { submitAnswer } from "@/lib/service/answer";
import type { SessionStepKind } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

const STEP_KINDS: SessionStepKind[] = [
  "warmup",
  "learn",
  "practice",
  "challenge",
  "boss",
];

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id: sessionId } = await params;
  let session = getSession(sessionId);
  if (!session) {
    // The session may have been created on another instance moments ago and
    // the first sync skipped it inside the clock-skew window — force a fresh
    // download before giving up.
    await syncDbFromBlob({ force: true });
    session = getSession(sessionId);
  }
  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }
  if (session.completedAt) {
    return NextResponse.json(
      { error: "This session is already finished." },
      { status: 409 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    questionId?: string;
    answerIndex?: number | null;
    answerText?: string;
    confidence?: number;
    responseTimeMs?: number;
    stepKind?: string;
  };

  if (!body.questionId) {
    return NextResponse.json({ error: "questionId is required" }, { status: 400 });
  }

  try {
    const result = await submitAnswer({
      courseId: session.courseId,
      sessionId,
      questionId: body.questionId,
      answerIndex:
        typeof body.answerIndex === "number" ? body.answerIndex : null,
      answerText: typeof body.answerText === "string" ? body.answerText : "",
      confidence: clamp01(body.confidence ?? 0.5),
      responseTimeMs: Math.max(0, Math.round(body.responseTimeMs ?? 0)),
      stepKind: STEP_KINDS.includes(body.stepKind as SessionStepKind)
        ? (body.stepKind as SessionStepKind)
        : "practice",
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    after(() => persistNow());
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RateLimitedError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("Answer submission failed", error);
    return NextResponse.json({ error: "Could not mark that answer." }, { status: 500 });
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}
