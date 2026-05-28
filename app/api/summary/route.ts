import { NextResponse } from "next/server";
import { callClaude, truncateForContext } from "@/lib/anthropic";

export async function POST(request: Request) {
  try {
    const { text, type } = await request.json();

    if (!text) {
      return NextResponse.json(
        { error: "No slide text provided" },
        { status: 400 }
      );
    }

    const slideText = truncateForContext(text);

    const prompts: Record<string, string> = {
      quick: `Summarize these lecture slides in a concise bullet-point format. Focus only on the key takeaways a student needs to know. Skip any filler or common-sense content. Keep it under 500 words.\n\nSLIDES:\n${slideText}`,
      detailed: `Create a detailed study summary of these lecture slides. Organize by topic. Include definitions, key concepts, and important relationships between ideas. Reference page numbers. Skip obvious/filler content.\n\nSLIDES:\n${slideText}`,
      "exam-prep": `Create an exam preparation cheat sheet from these lecture slides. Format it as:\n\n1. **Must-Know Definitions** — key terms with concise definitions\n2. **Core Concepts** — the main ideas explained in 1-2 sentences each\n3. **Key Comparisons** — any important distinctions or comparisons\n4. **Potential Exam Questions** — likely questions based on the material\n5. **Quick-Review Mnemonics** — memory aids for complex topics\n\nSkip all filler/common-sense content. Only include what could appear on a test.\n\nSLIDES:\n${slideText}`,
    };

    const result = await callClaude({
      model: "light",
      maxTokens: 4096,
      messages: [{ role: "user", content: prompts[type] || prompts.quick }],
    });

    return NextResponse.json({ summary: result });
  } catch (error) {
    console.error("Summary error:", error);
    const msg =
      error instanceof Error && error.message.startsWith("RATE_LIMITED")
        ? "Rate limit reached. Please wait a minute and try again."
        : "Failed to generate summary";
    return NextResponse.json({ error: msg }, { status: 429 });
  }
}
