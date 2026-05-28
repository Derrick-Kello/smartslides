import { NextResponse } from "next/server";
import { callClaude, truncateForContext } from "@/lib/anthropic";

const MARK_INDEX = "<<<STUDY_INDEX>>>";
const MARK_SUMMARY = "<<<QUICK_SUMMARY>>>";

function parseIngestBlocks(raw: string): { studyIndex: string; quickSummary: string } {
  const i0 = raw.indexOf(MARK_INDEX);
  const i1 = raw.indexOf(MARK_SUMMARY);
  if (i0 === -1 || i1 === -1 || i1 <= i0) {
    return { studyIndex: raw.trim(), quickSummary: "" };
  }
  const studyIndex = raw.slice(i0 + MARK_INDEX.length, i1).trim();
  const quickSummary = raw.slice(i1 + MARK_SUMMARY.length).trim();
  return { studyIndex, quickSummary };
}

export async function POST(request: Request) {
  try {
    const { text } = await request.json();

    if (!text || typeof text !== "string") {
      return NextResponse.json(
        { error: "No slide text provided" },
        { status: 400 }
      );
    }

    const slideText = truncateForContext(text);

    const result = await callClaude({
      model: "light",
      maxTokens: 6144,
      messages: [
        {
          role: "user",
          content: `You are preparing a study corpus from lecture slides. Read everything carefully.

SLIDE TEXT:
${slideText}

Output EXACTLY two blocks in this order, with these exact delimiter lines (alone on their own lines):

${MARK_INDEX}
(structured markdown for another AI to use as a retrieval-style index)
${MARK_SUMMARY}
(markdown bullets: fastest read before an exam, must-know ideas only, under ~450 words)

Requirements for the first block (after ${MARK_INDEX}):
- Short "Corpus overview" (2–4 sentences)
- "Topic outline" with sections and approximate page references where possible
- "Key terms & definitions" (bullet list)
- "Likely exam focal points" (bullet list)
- "Page / section map" if page markers exist in the text; otherwise infer from flow
Keep it dense but readable; aim under 3500 characters if possible.

Do not use markdown fences. Do not add any text before ${MARK_INDEX} or after the quick summary content.`,
        },
      ],
    });

    const { studyIndex, quickSummary } = parseIngestBlocks(result);

    return NextResponse.json({
      studyIndex: studyIndex || "",
      quickSummary: quickSummary || "",
    });
  } catch (error) {
    console.error("Ingest error:", error);
    const msg =
      error instanceof Error && error.message.startsWith("RATE_LIMITED")
        ? "Rate limit reached. Please wait a minute and try again."
        : "Failed to index slides";
    return NextResponse.json({ error: msg }, { status: 429 });
  }
}
