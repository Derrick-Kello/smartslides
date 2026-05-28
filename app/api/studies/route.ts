import { NextResponse } from "next/server";
import { listStudies } from "@/lib/study-repo";

export const runtime = "nodejs";

export async function GET() {
  try {
    const studies = listStudies();
    return NextResponse.json({ studies });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to list studies" },
      { status: 500 }
    );
  }
}
