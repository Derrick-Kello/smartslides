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
  const course = getCourse(id);
  const session = getSession(sessionId);
  if (!course || !session || session.courseId !== id) notFound();

  return (
    <SessionPlayer
      courseId={id}
      sessionId={sessionId}
      courseName={course.name}
      mode={session.mode}
    />
  );
}
