import { notFound } from "next/navigation";
import { getCourse } from "@/lib/repo/courses";
import { getSession } from "@/lib/repo/sessions";
import { SessionPlayer } from "@/app/components/session-player";
import { syncDbFromBlob } from "@/lib/blob-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Study session" };

type Props = { params: Promise<{ id: string; sessionId: string }> };

export default async function StudySessionPage({ params }: Props) {
  const { id, sessionId } = await params;
  // Sync the instance's /tmp DB from Blob before reading — a session created
  // on another instance is only visible after the sync, otherwise this 404s.
  await syncDbFromBlob();
  let course = getCourse(id);
  let session = getSession(sessionId);
  if (!course || !session || session.courseId !== id) {
    // The session may have been created on another instance moments ago and
    // the first sync skipped it inside the clock-skew window. Force a fresh
    // download before giving up.
    await syncDbFromBlob({ force: true });
    course = getCourse(id);
    session = getSession(sessionId);
    if (!course || !session || session.courseId !== id) notFound();
  }

  return (
    <SessionPlayer
      courseId={id}
      sessionId={sessionId}
      courseName={course.name}
      mode={session.mode}
    />
  );
}
