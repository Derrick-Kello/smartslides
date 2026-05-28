import { NextResponse } from "next/server";
import { callClaude, truncateForContext } from "@/lib/anthropic";

export async function POST(request: Request) {
  try {
    const { text, messages, studyIndex } = await request.json();

    if (!text || !messages) {
      return NextResponse.json({ error: "Missing data" }, { status: 400 });
    }

    const slideText = truncateForContext(text);
    const indexBlock =
      typeof studyIndex === "string" && studyIndex.trim().length > 0
        ? `\n\nPRE-COMPUTED STUDY INDEX (structured map of the deck — use together with the slide text below):\n${truncateForContext(studyIndex.trim(), 12_000)}`
        : "";

    const result = await callClaude({
      model: "light",
      maxTokens: 2048,
      system: `You are a helpful study assistant. A student has uploaded their lecture slides and wants to ask questions about the content.
${indexBlock}

LECTURE SLIDES CONTENT:
${slideText}

Rules:
- Answer based on the slide content. If something isn't covered in the slides, say so.
- Reference specific pages/sections when possible.
- Give clear, concise answers focused on understanding and exam preparation.
- If the student seems confused, break down concepts step by step.
- Highlight what's exam-relevant vs. what's just context.`,
      messages: messages.map((m: { role: string; content: string }) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    });

    return NextResponse.json({ reply: result });
  } catch (error) {
    console.error("Chat error:", error);
    const msg =
      error instanceof Error && error.message.startsWith("RATE_LIMITED")
        ? "Rate limit reached. Please wait a minute and try again."
        : "Failed to get response";
    return NextResponse.json({ error: msg }, { status: 429 });
  }
}
