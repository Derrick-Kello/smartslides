import { NextResponse } from "next/server";
import { callClaude, truncateForContext } from "@/lib/anthropic";

export async function POST(request: Request) {
  try {
    const { text } = await request.json();

    if (!text) {
      return NextResponse.json(
        { error: "No slide text provided" },
        { status: 400 }
      );
    }

    const slideText = truncateForContext(text);

    const result = await callClaude({
      model: "light",
      maxTokens: 4096,
      messages: [
        {
          role: "user",
          content: `You are an expert academic study assistant. Analyze these lecture slides and help a student focus on what actually matters for their exam.

LECTURE SLIDES CONTENT:
${slideText}

Provide your analysis in this exact format:

## Key Concepts (Exam-Critical)
List the most important concepts, theories, definitions, and frameworks that are likely to appear on an exam. For each, note which page/section it appears on.

## Important Details
Secondary but still testable details — specific examples, comparisons, distinctions, year associated to inventions or historic events and also most referenced concepts or processes described in the slides.

## Common Sense / Filler Content
Briefly list content that is obvious, overly general, simple and commonly known and naturally or easily understood or unlikely to be tested (e.g., "graphics involve visual perception"). This helps the student know what to skip.

## Page-by-Page Importance Rating
For each page/section, give a rating:
- 🔴 HIGH — Core exam material, must study
- 🟡 MEDIUM — Supporting material, review if time permits
- 🟢 LOW — Common sense or filler, safe to skip

Be specific with page references. Be honest about what's filler vs. what matters.`,
        },
      ],
    });

    return NextResponse.json({ analysis: result });
  } catch (error) {
    console.error("Analysis error:", error);
    const msg =
      error instanceof Error && error.message.startsWith("RATE_LIMITED")
        ? "Rate limit reached. Please wait a minute and try again."
        : "Failed to analyze slides";
    return NextResponse.json({ error: msg }, { status: 429 });
  }
}
