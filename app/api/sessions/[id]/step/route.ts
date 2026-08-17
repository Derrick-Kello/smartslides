import { NextResponse } from "next/server";
import { MissingApiKeyError, RateLimitedError } from "@/lib/ai/gemini";
import { resolveCurrentStep } from "@/lib/service/session";
import { getSession } from "@/lib/repo/sessions";
import { syncDbFromBlob } from "@/lib/blob-store";

export const runtime = "nodejs";
export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  try {
    // A session created on another instance can be missed by the first sync
    // inside the clock-skew window — force a fresh download before giving up.
    let exists = getSession(id);
    if (!exists) {
      await syncDbFromBlob({ force: true });
      exists = getSession(id);
    }
    if (!exists) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    const result = await resolveCurrentStep(id);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RateLimitedError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("Step resolution failed", error);
    return NextResponse.json(
      { error: "Could not prepare the next step." },
      { status: 500 }
    );
  }
}
