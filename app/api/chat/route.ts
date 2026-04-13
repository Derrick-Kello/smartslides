import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

export async function POST(request: Request) {
  try {
    const { text, messages } = await request.json();

    if (!text || !messages) {
      return NextResponse.json({ error: "Missing data" }, { status: 400 });
    }

    const systemPrompt = `You are a helpful study assistant. A student has uploaded their lecture slides and wants to ask questions about the content.

LECTURE SLIDES CONTENT:
${text}

Rules:
- Answer based on the slide content. If something isn't covered in the slides, say so.
- Reference specific pages/sections when possible.
- Give clear, concise answers focused on understanding and exam preparation.
- If the student seems confused, break down concepts step by step.
- Highlight what's exam-relevant vs. what's just context.`;

    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 2048,
      system: systemPrompt,
      messages: messages.map((m: { role: string; content: string }) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    });

    const content = response.content[0];
    const result = content.type === "text" ? content.text : "";

    return NextResponse.json({ reply: result });
  } catch (error) {
    console.error("Chat error:", error);
    return NextResponse.json(
      { error: "Failed to get response" },
      { status: 500 }
    );
  }
}
