import { NextResponse } from "next/server";
import { callClaude, truncateForContext } from "@/lib/anthropic";

export async function POST(request: Request) {
  try {
    const { text, difficulty, count } = await request.json();

    if (!text) {
      return NextResponse.json(
        { error: "No slide text provided" },
        { status: 400 }
      );
    }

    const slideText = truncateForContext(text);
    const numQuestions = count || 10;
    const level = difficulty || "mixed";

    const result = await callClaude({
      model: "light",
      maxTokens: 4096,
      messages: [
        {
          role: "user",
          content: `You are an exam question generator. Based on these lecture slides, generate ${numQuestions} exam-style questions.

LECTURE SLIDES CONTENT:
${slideText}

Difficulty: ${level} (easy = definitions/recall, medium = application/comparison, hard = analysis/evaluation)

IMPORTANT: Return ONLY valid JSON in this exact format, no other text:
{
  "questions": [
    {
      "id": 1,
      "question": "Question text here?",
      "options": ["A) ...", "B) ...", "C) ...", "D) ..."],
      "correct": 0,
      "explanation": "Brief explanation of why this is correct and references the relevant slide content.",
      "difficulty": "easy|medium|hard",
      "page_reference": "Page X"
    }
  ]
}

Focus on content that would actually appear on an exam. Skip obvious/common-sense material.`,
        },
      ],
    });

    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json(
        { error: "Failed to generate quiz" },
        { status: 500 }
      );
    }

    const quiz = JSON.parse(jsonMatch[0]);
    return NextResponse.json(quiz);
  } catch (error) {
    console.error("Quiz error:", error);
    const msg =
      error instanceof Error && error.message.startsWith("RATE_LIMITED")
        ? "Rate limit reached. Please wait a minute and try again."
        : "Failed to generate quiz";
    return NextResponse.json({ error: msg }, { status: 429 });
  }
}
