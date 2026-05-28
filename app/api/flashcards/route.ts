import { NextResponse } from "next/server";
import { callClaude, truncateForContext } from "@/lib/anthropic";

export async function POST(request: Request) {
  try {
    const { text, count } = await request.json();

    if (!text) {
      return NextResponse.json(
        { error: "No slide text provided" },
        { status: 400 }
      );
    }

    const slideText = truncateForContext(text);
    const numCards = count || 15;

    const result = await callClaude({
      model: "light",
      maxTokens: 4096,
      messages: [
        {
          role: "user",
          content: `Generate ${numCards} study flashcards from these lecture slides. Focus on exam-worthy content only — skip obvious or filler material.

LECTURE SLIDES:
${slideText}

Return ONLY valid JSON in this exact format:
{
  "cards": [
    {
      "id": 1,
      "front": "Question or term on front of card",
      "back": "Answer or definition on back of card",
      "category": "concept|definition|comparison|process|fact",
      "page_reference": "Page X",
      "study_hint": "One short sentence: a memory hook, analogy, or what to picture — helps when the learner is stuck (max ~140 chars)."
    }
  ]
}

Make the fronts concise questions or key terms. Make the backs clear, memorable answers. Prioritize testable material.
Every card MUST include study_hint: something concrete (not repeating the back verbatim) that nudges understanding.`,
        },
      ],
    });

    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json(
        { error: "Failed to generate flashcards" },
        { status: 500 }
      );
    }

    const cards = JSON.parse(jsonMatch[0]);
    return NextResponse.json(cards);
  } catch (error) {
    console.error("Flashcards error:", error);
    const msg =
      error instanceof Error && error.message.startsWith("RATE_LIMITED")
        ? "Rate limit reached. Please wait a minute and try again."
        : "Failed to generate flashcards";
    return NextResponse.json({ error: msg }, { status: 429 });
  }
}
