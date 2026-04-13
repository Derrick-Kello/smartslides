import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

export async function POST(request: Request) {
  try {
    const { text } = await request.json();

    if (!text) {
      return NextResponse.json(
        { error: "No slide text provided" },
        { status: 400 }
      );
    }

    const message = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: `You are an expert academic study assistant. Analyze these lecture slides and help a student focus on what actually matters for their exam and also help them generate quizes most likely to be questioned on based on levels.

LECTURE SLIDES CONTENT:
${text}

Provide your analysis in this exact format:

## Key Concepts (Exam-Critical)
List the most important concepts, theories, definitions, and frameworks that are likely to appear on an exam. For each, note which page/section it appears on.

## Important Details
Secondary but still testable details — specific examples, comparisons, distinctions, year associated to inventions or historic events and also most referenced concepts or processes described in the slides.

## Common Sense / Filler Content
Briefly list content that is obvious, overly general, simple and commonly known and naturally or easly understood or unlikely to be tested (e.g., "graphics involve visual perception"). This helps the student know what to skip.

## Page-by-Page Importance Rating
For each page/section, give a rating:
- 🔴 HIGH — Core exam material, must study
- 🟡 MEDIUM — Supporting material, review if time permits
- 🟢 LOW — Common sense or filler, safe to skip

Be specific with page references. Be honest about what's filler vs. what matters.`,
        },
      ],
    });

    const content = message.content[0];
    const result = content.type === "text" ? content.text : "";

    return NextResponse.json({ analysis: result });
  } catch (error) {
    console.error("Analysis error:", error);
    return NextResponse.json(
      { error: "Failed to analyze slides" },
      { status: 500 }
    );
  }
}
