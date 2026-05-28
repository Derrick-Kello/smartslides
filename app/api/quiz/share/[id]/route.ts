import { NextResponse } from "next/server";
import { getSharedQuiz } from "@/lib/shared-quiz-store";
import { isValidQuizQuestions, type QuizQuestion } from "@/lib/quiz-types";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const row = await getSharedQuiz(id);
    if (!row) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(row.questions);
    } catch {
      return NextResponse.json({ error: "Invalid stored quiz" }, { status: 500 });
    }

    if (!isValidQuizQuestions(parsed)) {
      return NextResponse.json({ error: "Invalid stored quiz" }, { status: 500 });
    }

    const questions: QuizQuestion[] = parsed.map((q, i) => ({
      ...q,
      id: typeof q.id === "number" ? q.id : i + 1,
    }));

    return NextResponse.json({
      id: row.id,
      title: row.title,
      questions,
    });
  } catch (e) {
    console.error("quiz share GET:", e);
    return NextResponse.json(
      { error: "Failed to load quiz" },
      { status: 500 },
    );
  }
}
