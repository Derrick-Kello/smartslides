import { after, NextResponse } from "next/server";
import { MissingApiKeyError, RateLimitedError } from "@/lib/ai/gemini";
import { persistNow, syncDbFromBlob } from "@/lib/blob-store";
import { tutorReply } from "@/lib/ai/generators";
import { getCourse } from "@/lib/repo/courses";
import { listConcepts } from "@/lib/repo/concepts";
import { getMasteryMap, listMisconceptions } from "@/lib/repo/mastery";
import {
  appendTutorMessage,
  clearTutorMessages,
  listTutorMessages,
} from "@/lib/repo/tutor";
import { retrieve } from "@/lib/pipeline/retrieve";

export const runtime = "nodejs";
export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  return NextResponse.json({ messages: listTutorMessages(id) });
}

export async function DELETE(_request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id } = await params;
  clearTutorMessages(id);
  after(() => persistNow());
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request, { params }: Params) {
  await syncDbFromBlob();
  const { id: courseId } = await params;
  const course = getCourse(courseId);
  if (!course) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  const body = (await request.json().catch(() => ({}))) as { message?: string };
  const message = body.message?.trim();
  if (!message) {
    return NextResponse.json({ error: "Message is required" }, { status: 400 });
  }

  try {
    const history = listTutorMessages(courseId);
    const chunks = await retrieve(courseId, message);

    // The tutor is told where the learner is weak so it can pitch the answer
    // at them rather than at an average student.
    const concepts = listConcepts(courseId);
    const masteryMap = getMasteryMap(courseId);
    const weakConcepts = concepts
      .filter((c) => {
        const m = masteryMap.get(c.id);
        return m && m.attempts > 0 && m.score < 0.5;
      })
      .slice(0, 5)
      .map((c) => c.name);

    const userMessage = appendTutorMessage(courseId, "user", message);

    const reply = await tutorReply(
      message,
      {
        courseName: course.name,
        chunks: chunks.map((c) => ({
          text: c.text,
          page: c.page,
          section: c.section,
        })),
        weakConcepts,
        recentMisconceptions: listMisconceptions(courseId, { openOnly: true })
          .slice(0, 3)
          .map((m) => m.label),
      },
      history.map((m) => ({ role: m.role, content: m.content }))
    );

    const assistantMessage = appendTutorMessage(courseId, "assistant", reply);
    after(() => persistNow());

    return NextResponse.json({
      userMessage,
      assistantMessage,
      sources: chunks.map((c, i) => ({
        index: i + 1,
        page: c.page,
        section: c.section,
      })),
    });
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RateLimitedError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }
    console.error("Tutor failed", error);
    return NextResponse.json({ error: "The tutor could not reply." }, { status: 500 });
  }
}
