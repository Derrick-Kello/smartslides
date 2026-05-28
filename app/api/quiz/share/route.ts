import { NextResponse } from "next/server";
import { createSharedQuiz } from "@/lib/shared-quiz-store";
import { isValidQuizQuestions } from "@/lib/quiz-types";

export const runtime = "nodejs";

function shareUrl(request: Request, id: string): string {
  const env = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (env) return `${env}/q/${id}`;
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  if (host) return `${proto}://${host}/q/${id}`;
  return `/q/${id}`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { questions, title } = body as {
      questions?: unknown;
      title?: unknown;
    };

    if (!isValidQuizQuestions(questions)) {
      return NextResponse.json(
        { error: "Invalid questions payload" },
        { status: 400 },
      );
    }
    if (questions.length > 50) {
      return NextResponse.json(
        { error: "Too many questions (max 50)" },
        { status: 400 },
      );
    }

    const titleStr =
      typeof title === "string" && title.trim().length > 0
        ? title.slice(0, 200)
        : null;

    const id = await createSharedQuiz(
      titleStr,
      JSON.stringify(questions),
    );

    return NextResponse.json({
      id,
      url: shareUrl(request, id),
    });
  } catch (e) {
    console.error("quiz share POST:", e);
    return NextResponse.json(
      { error: "Failed to save shared quiz" },
      { status: 500 },
    );
  }
}
