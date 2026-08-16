import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen } from "lucide-react";
import { getCourseState } from "@/lib/service/course";
import { daysUntil } from "@/lib/engine/session";
import {
  contrastsWith,
  getExplanation,
  listConcepts,
  listRelationships,
  prerequisitesOf,
} from "@/lib/repo/concepts";
import { DIFFICULTY_LABELS, type Difficulty } from "@/lib/types";
import { AppShell } from "@/app/components/app-shell";
import { GuideToolbar } from "@/app/components/guide-toolbar";
import { syncDbFromBlob } from "@/lib/blob-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Study guide" };

type Props = { params: Promise<{ id: string }> };

/**
 * The study guide is the "read it back" half of the learning loop. Everything
 * else in the app makes the learner retrieve; this page lets them re-read the
 * whole course as one continuous document, the way NotebookLM's study guide
 * and Turbo's notes work. It is assembled from the concept graph, so it is
 * always in sync with the material and costs no model calls to render.
 */
export default async function StudyGuidePage({ params }: Props) {
  const { id } = await params;
  // Sync the instance's /tmp DB from Blob before reading, or a cold instance
  // 404s on courses that exist.
  await syncDbFromBlob();
  const state = getCourseState(id);
  if (!state) notFound();

  const { course, mastery, conceptCount, masteredCount, streak, learnerLevel } =
    state;
  const concepts = listConcepts(course.id);
  const relationships = listRelationships(course.id);
  const byId = new Map(concepts.map((c) => [c.id, c]));

  const examDays = course.examDate ? daysUntil(course.examDate) : null;

  const items = concepts.map((concept) => ({
    concept,
    explanation: getExplanation(concept.id),
    prerequisites: prerequisitesOf(concept.id, relationships, byId).map(
      (c) => c.name
    ),
    contrasts: contrastsWith(concept.id, relationships, byId).map((c) => c.name),
  }));

  return (
    <AppShell
      courseId={course.id}
      courseName={course.name}
      courseCode={course.code}
      streak={streak}
      level={learnerLevel.level}
    >
      <div className="mx-auto max-w-3xl">
        {/* Title block, kept minimal so it prints cleanly. */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-primary uppercase">
              <BookOpen className="size-3.5" aria-hidden />
              Study guide
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              {course.name}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {conceptCount} concepts · {Math.round(mastery * 100)}% mastered ·{" "}
              {masteredCount} mastered
              {examDays !== null &&
                (examDays >= 0
                  ? ` · ${examDays} ${examDays === 1 ? "day" : "days"} to the exam`
                  : " · exam has passed")}
            </p>
          </div>
          <GuideToolbar />
        </div>

        <p className="mt-6 rounded-xl border bg-card px-5 py-4 text-sm leading-relaxed text-muted-foreground">
          Read this top to bottom the way the material teaches it. Each entry
          carries the one-liner worth memorising, the exam-ready definition,
          what it builds on, and what students usually mix it up with. The
          longer layered explanations live on each concept page and appear here
          once you have opened them.
        </p>

        {items.length === 0 ? (
          <p className="mt-10 rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">
            The study guide appears once your material has been processed.
          </p>
        ) : (
          <ol className="mt-8 space-y-10">
            {items.map(({ concept, explanation, prerequisites, contrasts }, i) => (
              <li key={concept.id} id={concept.id} className="guide-entry">
                <div className="flex items-baseline gap-3">
                  <span className="text-sm text-muted-foreground tnum">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h2 className="text-lg font-semibold tracking-tight">
                    {concept.name}
                  </h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize text-muted-foreground">
                    {concept.kind}
                  </span>
                  <span
                    className="hidden text-xs text-muted-foreground sm:inline tnum"
                    title="Cognitive level of the idea itself"
                  >
                    {DIFFICULTY_LABELS[concept.difficulty as Difficulty]}
                  </span>
                </div>

                <p className="mt-2 text-sm leading-relaxed text-foreground">
                  <span className="font-medium">In one line: </span>
                  {concept.oneLiner}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {concept.definition}
                </p>

                {(prerequisites.length > 0 || contrasts.length > 0) && (
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-xs">
                    {prerequisites.length > 0 && (
                      <p className="text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Builds on:
                        </span>{" "}
                        {prerequisites.join(", ")}
                      </p>
                    )}
                    {contrasts.length > 0 && (
                      <p className="text-muted-foreground">
                        <span className="font-medium text-foreground">
                          Often confused with:
                        </span>{" "}
                        {contrasts.join(", ")}
                      </p>
                    )}
                  </div>
                )}

                {explanation && (
                  <div className="mt-4 space-y-3 border-l-2 border-muted pl-4">
                    {explanation.beginner && (
                      <GuideLayer label="The idea" body={explanation.beginner} />
                    )}
                    {explanation.technical && (
                      <GuideLayer label="Precisely" body={explanation.technical} />
                    )}
                    {explanation.workedExample && (
                      <GuideLayer
                        label="Worked through"
                        body={explanation.workedExample}
                      />
                    )}
                    {explanation.application && (
                      <GuideLayer
                        label="Why it matters"
                        body={explanation.application}
                      />
                    )}
                    {explanation.contrast && (
                      <GuideLayer label="What it is not" body={explanation.contrast} />
                    )}
                  </div>
                )}

                {!explanation && (
                  <p className="mt-3">
                    <Link
                      href={`/course/${course.id}/concept/${concept.id}`}
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      Open the full explanation
                    </Link>
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </AppShell>
  );
}

function GuideLayer({ label, body }: { label: string; body: string }) {
  return (
    <div>
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}
