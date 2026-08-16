import { after, NextResponse } from "next/server";
import { deleteMaterial, getMaterial } from "@/lib/repo/materials";
import { persistNow, syncDbFromBlob } from "@/lib/blob-store";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  const material = getMaterial(id);
  if (!material) {
    return NextResponse.json({ error: "Material not found" }, { status: 404 });
  }
  return NextResponse.json({ material });
}

export async function DELETE(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  const ok = deleteMaterial(id);
  if (!ok) {
    return NextResponse.json({ error: "Material not found" }, { status: 404 });
  }
  after(() => persistNow());
  return NextResponse.json({ ok: true });
}
