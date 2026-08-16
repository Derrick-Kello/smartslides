import Link from "next/link";
import { ArrowRight, BookOpen, CalendarClock, Loader2 } from "lucide-react";
import { listCourses } from "@/lib/repo/courses";
import { daysUntil } from "@/lib/engine/session";
import { Brand } from "@/app/components/app-shell";
import { ThemeToggle } from "@/app/components/theme-toggle";
import { NewCourseDialog } from "@/app/components/new-course-dialog";
import { syncDbFromBlob } from "@/lib/blob-store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Your courses" };

export default async function LibraryPage() {
  // Bring the instance's /tmp DB up to date with Blob before reading, or a
  // cold instance shows an empty library.
  await syncDbFromBlob();
  const courses = listCourses();

  return (
    <div className="min-h-dvh bg-background">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center px-4 sm:px-6">
          <Brand />
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Your courses
            </h1>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              Add the material you were given, and this builds the concept map,
              the practice, and the review schedule around your exam date.
            </p>
          </div>
          <NewCourseDialog />
        </div>

        {courses.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {courses.map((course) => {
              const days = course.examDate ? daysUntil(course.examDate) : null;
              return (
                <li key={course.id}>
                  <Link
                    href={`/course/${course.id}`}
                    className="group flex h-full flex-col rounded-xl border bg-card p-5 transition-colors hover:border-primary/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate font-medium">{course.name}</h2>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {[course.code, course.level].filter(Boolean).join(" · ") ||
                            "No course code set"}
                        </p>
                      </div>
                      <ArrowRight
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </div>

                    {course.processing ? (
                      <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                        Building your concept map
                      </p>
                    ) : course.conceptCount === 0 ? (
                      <p className="mt-5 text-sm text-muted-foreground">
                        No material yet. Open it and upload your slides.
                      </p>
                    ) : (
                      <div className="mt-5 space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-primary"
                              style={{
                                width: `${Math.max(2, Math.round(course.mastery * 100))}%`,
                              }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground tnum">
                            {Math.round(course.mastery * 100)}%
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground tnum">
                          {course.masteredCount} of {course.conceptCount} concepts
                          mastered
                          {course.dueCount > 0 && ` · ${course.dueCount} due today`}
                        </p>
                      </div>
                    )}

                    {days !== null && (
                      <p className="mt-4 flex items-center gap-1.5 border-t pt-3 text-xs text-muted-foreground">
                        <CalendarClock className="size-3.5" aria-hidden />
                        {days > 0
                          ? `${days} ${days === 1 ? "day" : "days"} until the exam`
                          : days === 0
                            ? "Exam is today"
                            : "Exam has passed"}
                      </p>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="mt-10 rounded-xl border border-dashed bg-surface px-6 py-14 text-center">
      <span className="mx-auto flex size-11 items-center justify-center rounded-lg bg-accent-soft text-primary">
        <BookOpen className="size-5" aria-hidden />
      </span>
      <h2 className="mt-4 font-medium">Start with one course</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Create a course, upload a lecture PDF, and you get a concept map, an
        adaptive practice session, and a review schedule within a few minutes.
      </p>
      <div className="mt-6">
        <NewCourseDialog />
      </div>
    </div>
  );
}
