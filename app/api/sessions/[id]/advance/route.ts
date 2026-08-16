import { after, NextResponse } from "next/server";
import { abandonSession, advanceSession } from "@/lib/service/session";
import { persistNow, syncDbFromBlob } from "@/lib/blob-store";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  const session = advanceSession(id);
  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }
  after(() => persistNow());
  return NextResponse.json({ session });
}

export async function DELETE(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  abandonSession(id);
  after(() => persistNow());
  return NextResponse.json({ ok: true });
}
