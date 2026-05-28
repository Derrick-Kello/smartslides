import { NextResponse } from "next/server";
import { callClaude, truncateForContext } from "@/lib/anthropic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { slideText, selectedText, question, pageNumber } = body as {
      slideText?: string;
      selectedText?: string;
      question?: string;
      pageNumber?: number;
    };

    if (!slideText || !selectedText) {
      return NextResponse.json(
        { error: "Missing slide or selection text" },
        { status: 400 }
      );
    }

    const ctx = truncateForContext(slideText);
    const trimmedQ = typeof question === "string" ? question.trim() : "";
    const q =
      trimmedQ ||
      "Explain this excerpt clearly: what it means and why it matters for understanding the material (and exams if relevant).";

    const result = await callClaude({
      model: "light",
      maxTokens: 2048,
      system: `You are a study assistant. The student is viewing their lecture slides as a PDF and selected a passage on the page.

FULL SLIDE DECK TEXT (for context; wording may differ slightly from the PDF text layer):
${ctx}

Rules:
- Center your answer on the SELECTED PASSAGE. Use the deck text only for supporting context.
- If the selection is short, a label, or a fragment, infer what they likely mean and explain helpfully.
- Be concise. Use short markdown bullets when they help.
- If the answer is not in the slides, say so briefly.`,
      messages: [
        {
          role: "user",
          content: `PDF page: ${typeof pageNumber === "number" ? pageNumber : "unknown"}

SELECTED PASSAGE:
"""
${selectedText}
"""

Student question:
${q}`,
        },
      ],
    });

    return NextResponse.json({ reply: result });
  } catch (error) {
    console.error("Slide selection error:", error);
    const rateLimited =
      error instanceof Error && error.message.startsWith("RATE_LIMITED");
    const msg = rateLimited
      ? "Rate limit reached. Please wait a minute and try again."
      : "Failed to get response";
    return NextResponse.json({ error: msg }, { status: rateLimited ? 429 : 500 });
  }
}
