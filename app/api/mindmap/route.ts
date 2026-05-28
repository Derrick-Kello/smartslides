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
          content: `Analyze these lecture slides and create a structured mind map of the key concepts and their relationships.

LECTURE SLIDES:
${slideText}

Return ONLY valid JSON in this exact format:
{
  "title": "Main Topic",
  "nodes": [
    {
      "id": "1",
      "label": "Main Concept",
      "children": [
        {
          "id": "1.1",
          "label": "Sub-concept",
          "children": [
            { "id": "1.1.1", "label": "Detail", "children": [] }
          ]
        }
      ]
    }
  ]
}

Focus on the hierarchical relationships between concepts. Group related ideas. Skip filler content. Make labels concise but meaningful. Aim for 3-5 main branches with 2-4 levels of depth.`,
        },
      ],
    });

    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json(
        { error: "Failed to generate mind map" },
        { status: 500 }
      );
    }

    const mindmap = JSON.parse(jsonMatch[0]);
    return NextResponse.json(mindmap);
  } catch (error) {
    console.error("Mind map error:", error);
    const msg =
      error instanceof Error && error.message.startsWith("RATE_LIMITED")
        ? "Rate limit reached. Please wait a minute and try again."
        : "Failed to generate mind map";
    return NextResponse.json({ error: msg }, { status: 429 });
  }
}
