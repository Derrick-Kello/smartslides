import { after, NextResponse } from "next/server";
import { abandonSession, advanceSession } from "@/lib/service/session";
import { getSession } from "@/lib/repo/sessions";
import { persistNow, syncDbFromBlob } from "@/lib/blob-store";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  let session = getSession(id);
  if (!session) {
    // The session may have been created on another instance moments ago and
    // the first sync skipped it inside the clock-skew window — force a fresh
    // download before giving up.
    await syncDbFromBlob({ force: true });
    session = getSession(id);
  }
  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }
  advanceSession(id);
  after(() => persistNow());
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  let session = getSession(id);
  if (!session) {
    await syncDbFromBlob({ force: true });
    session = getSession(id);
  }
  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }
  abandonSession(id);
  after(() => persistNow());
  return NextResponse.json({ ok: true });
}
