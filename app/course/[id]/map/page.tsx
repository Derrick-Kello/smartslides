import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { getCourseState } from "@/lib/service/course";
import { AppShell } from "@/app/components/app-shell";
import { MasteryBar, MasteryChip, MasteryDot } from "@/app/components/mastery";
import { syncDbFromBlob } from "@/lib/blob-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Course map" };

type Props = { params: Promise<{ id: string }> };

export default async function CourseMapPage({ params }: Props) {
  const { id } = await params;
  // Bring the instance's /tmp DB up to date with Blob before reading, or a
  // cold instance 404s on courses that exist.
  await syncDbFromBlob();
  const state = getCourseState(id);
  if (!state) notFound();

  const { course, levels } = state;

  return (
    <AppShell
      courseId={course.id}
      courseName={course.name}
      courseCode={course.code}
      streak={state.streak}
      level={state.learnerLevel.level}
    >
      <div className="max-w-3xl">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          Course map
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Ordered by what depends on what. A concept unlocks once the things it
          builds on are understood, so you are never sent at something you are
          not equipped for.
        </p>
      </div>

      {levels.length === 0 ? (
        <p className="mt-10 rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">
          The map appears once your material has been processed.
        </p>
      ) : (
        <ol className="mt-8 space-y-8">
          {levels.map((level, levelIndex) => (
            <li key={level.index}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="text-sm font-medium">
                  <span className="text-muted-foreground tnum">
                    Level {levelIndex + 1}
                  </span>{" "}
                  <span className="text-muted-foreground">·</span> {level.title}
                </h2>
                <span className="text-xs text-muted-foreground tnum">
                  {Math.round(level.mastery * 100)}% across{" "}
                  {level.nodes.length}{" "}
                  {level.nodes.length === 1 ? "concept" : "concepts"}
                </span>
              </div>

              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {level.nodes.map((node) => {
                  const body = (
                    <>
                      <div className="flex items-start gap-2.5">
                        <span className="mt-1.5">
                          {node.unlocked ? (
                            <MasteryDot mastery={node.mastery} />
                          ) : (
                            <Lock
                              className="size-3 text-muted-foreground"
                              aria-hidden
                            />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {node.concept.name}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                            {node.concept.oneLiner}
                          </p>
                        </div>
                        {node.unlocked && (
                          <MasteryChip
                            mastery={node.mastery}
                            className="shrink-0"
                          />
                        )}
                      </div>

                      {node.unlocked ? (
                        node.mastery.attempts > 0 && (
                          <MasteryBar
                            mastery={node.mastery}
                            className="mt-3"
                            showLabel={false}
                          />
                        )
                      ) : (
                        // A lock is only fair if it says what to do about it.
                        <p className="mt-3 text-xs text-muted-foreground">
                          Master first:{" "}
                          {node.blockedBy.map((c) => c.name).join(", ")}
                        </p>
                      )}
                    </>
                  );

                  return (
                    <li key={node.concept.id}>
                      {node.unlocked ? (
                        <Link
                          href={`/course/${course.id}/concept/${node.concept.id}`}
                          className="block h-full rounded-xl border bg-card p-4 transition-colors hover:border-primary/40"
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className="h-full rounded-xl border border-dashed bg-surface p-4">
                          {body}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </AppShell>
  );
}
