import { notFound } from "next/navigation";
import { getCourse } from "@/lib/repo/courses";
import { listTutorMessages } from "@/lib/repo/tutor";
import { listConcepts } from "@/lib/repo/concepts";
import { studyDays } from "@/lib/repo/mastery";
import { totalXp } from "@/lib/repo/game";
import { computeStreak, levelFromXp } from "@/lib/engine/game";
import { AppShell } from "@/app/components/app-shell";
import { TutorChat } from "@/app/components/tutor-chat";
import { syncDbFromBlob } from "@/lib/blob-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tutor" };

type Props = { params: Promise<{ id: string }> };

export default async function TutorPage({ params }: Props) {
  const { id } = await params;
  // Sync the instance's /tmp DB from Blob before reading, or a cold instance
  // 404s on courses that exist.
  await syncDbFromBlob();
  const course = getCourse(id);
  if (!course) notFound();

  const concepts = listConcepts(id);

  return (
    <AppShell
      courseId={course.id}
      courseName={course.name}
      courseCode={course.code}
      streak={computeStreak(studyDays(id))}
      level={levelFromXp(totalXp(id)).level}
    >
      <TutorChat
        courseId={id}
        initialMessages={listTutorMessages(id)}
        suggestions={concepts.slice(0, 3).map((c) => c.name)}
      />
    </AppShell>
  );
}
