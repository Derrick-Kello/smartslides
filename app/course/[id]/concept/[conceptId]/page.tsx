import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCourse } from "@/lib/repo/courses";
import {
  contrastsWith,
  getConcept,
  listConcepts,
  listRelationships,
  prerequisitesOf,
} from "@/lib/repo/concepts";
import { getMastery, misconceptionsForConcept } from "@/lib/repo/mastery";
import { computeStreak, levelFromXp } from "@/lib/engine/game";
import { studyDays } from "@/lib/repo/mastery";
import { totalXp } from "@/lib/repo/game";
import { AppShell } from "@/app/components/app-shell";
import { MasteryBar, MasteryChip } from "@/app/components/mastery";
import { ConceptExplanation } from "@/app/components/concept-explanation";
import { VideoResources } from "@/app/components/video-resources";
import { StartSessionButton } from "@/app/components/start-session-button";
import { syncDbFromBlob } from "@/lib/blob-store";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string; conceptId: string }> };

export async function generateMetadata({ params }: Props) {
  await syncDbFromBlob();
  const { conceptId } = await params;
  return { title: getConcept(conceptId)?.name ?? "Concept" };
}

export default async function ConceptPage({ params }: Props) {
  const { id, conceptId } = await params;
  // Sync the instance's /tmp DB from Blob before reading — the body renders
  // concurrently with generateMetadata, so a cold instance would otherwise
  // 404 on records that exist.
  await syncDbFromBlob();
  const course = getCourse(id);
  const concept = getConcept(conceptId);
  if (!course || !concept || concept.courseId !== id) notFound();

  const relationships = listRelationships(id);
  const byId = new Map(listConcepts(id).map((c) => [c.id, c]));
  const prerequisites = prerequisitesOf(conceptId, relationships, byId);
  const contrasts = contrastsWith(conceptId, relationships, byId);
  const mastery = getMastery(id, conceptId);
  const misconceptions = misconceptionsForConcept(id, conceptId);

  return (
    <AppShell
      courseId={course.id}
      courseName={course.name}
      courseCode={course.code}
      streak={computeStreak(studyDays(id))}
      level={levelFromXp(totalXp(id)).level}
    >
      <Link
        href={`/course/${id}/map`}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Course map
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <header>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-balance">
                {concept.name}
              </h1>
              <MasteryChip mastery={mastery} />
            </div>
            <p className="mt-2 max-w-[62ch] leading-relaxed text-muted-foreground">
              {concept.oneLiner}
            </p>
          </header>

          <div className="mt-8">
            <ConceptExplanation conceptId={conceptId} />
          </div>

          <div className="mt-8">
            <VideoResources conceptId={conceptId} />
          </div>
        </div>

        <aside className="space-y-6">
          <section className="rounded-xl border bg-card p-5">
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Your mastery
            </h2>
            <p className="mt-2 text-2xl font-semibold tracking-tight tnum">
              {Math.round(mastery.score * 100)}%
            </p>
            <MasteryBar mastery={mastery} className="mt-2" showLabel={false} />

            <dl className="mt-4 space-y-1.5 border-t pt-4 text-xs">
              <Row
                label="Answered"
                value={`${mastery.correctAttempts} of ${mastery.attempts} correct`}
              />
              <Row
                label="Hardest cleared"
                value={
                  mastery.maxDifficultyCleared > 0
                    ? DIFFICULTY_NAMES[mastery.maxDifficultyCleared]
                    : "None yet"
                }
              />
              <Row
                label="Next review"
                value={
                  mastery.nextReviewAt
                    ? formatDate(mastery.nextReviewAt)
                    : "Not scheduled"
                }
              />
              <Row
                label="Checkpoint"
                value={mastery.bossCleared ? "Cleared" : "Not cleared"}
              />
            </dl>

            <div className="mt-5">
              <StartSessionButton
                courseId={id}
                mode="guided"
                conceptId={conceptId}
                label="Practise this"
                variant="outline"
                className="w-full"
              />
            </div>
          </section>

          {misconceptions.length > 0 && (
            <section className="rounded-xl border bg-card p-5">
              <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Your mistakes here
              </h2>
              <ul className="mt-3 space-y-2.5">
                {misconceptions.map((item) => (
                  <li key={item.id} className="text-sm">
                    {item.label}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(prerequisites.length > 0 || contrasts.length > 0) && (
            <section className="rounded-xl border bg-card p-5">
              <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Connected concepts
              </h2>

              {prerequisites.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs text-muted-foreground">Builds on</p>
                  <ConceptLinks courseId={id} concepts={prerequisites} />
                </div>
              )}

              {contrasts.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs text-muted-foreground">
                    Often confused with
                  </p>
                  <ConceptLinks courseId={id} concepts={contrasts} />
                </div>
              )}
            </section>
          )}
        </aside>
      </div>
    </AppShell>
  );
}

const DIFFICULTY_NAMES: Record<number, string> = {
  1: "Recognition",
  2: "Recall",
  3: "Understanding",
  4: "Application",
  5: "Analysis",
  6: "Transfer",
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tnum">{value}</dd>
    </div>
  );
}

function ConceptLinks({
  courseId,
  concepts,
}: {
  courseId: string;
  concepts: { id: string; name: string }[];
}) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1.5">
      {concepts.map((concept) => (
        <li key={concept.id}>
          <Link
            href={`/course/${courseId}/concept/${concept.id}`}
            className="inline-block rounded-md bg-muted px-2 py-1 text-xs transition-colors hover:bg-accent-soft hover:text-primary"
          >
            {concept.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  const days = Math.ceil((date.getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "Due now";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}
