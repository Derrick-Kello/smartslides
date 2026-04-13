import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

export async function POST(request: Request) {
  try {
    const { text, difficulty, count } = await request.json();

    if (!text) {
      return NextResponse.json(
        { error: "No slide text provided" },
        { status: 400 }
      );
    }

    const numQuestions = count || 10;
    const level = difficulty || "mixed";

    const response = await client.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      messages: [
        {
          role: "user",
          content: `You are an exam question generator. Based on these lecture slides, generate ${numQuestions} exam-style questions.

LECTURE SLIDES CONTENT:
${text}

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

Focus on content that would actually appear on an exam. Skip obvious/common-sense material. Every question should test real understanding.`,
        },
      ],
    });

    const content = response.content[0];
    const result = content.type === "text" ? content.text : "{}";

    // Parse the JSON from the response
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
    return NextResponse.json(
      { error: "Failed to generate quiz" },
      { status: 500 }
    );
  }
}
