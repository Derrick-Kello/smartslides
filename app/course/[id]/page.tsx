import { notFound } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  ChevronRight,
  Sparkles,
  Swords,
  Target,
  Trophy,
} from "lucide-react";
import { getCourseState } from "@/lib/service/course";
import { daysUntil } from "@/lib/engine/session";
import { AppShell } from "@/app/components/app-shell";
import { MasteryBar, MasteryChip } from "@/app/components/mastery";
import { StartSessionButton } from "@/app/components/start-session-button";
import { MaterialsPanel } from "@/app/components/materials-panel";
import { syncDbFromBlob } from "@/lib/blob-store";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  await syncDbFromBlob();
  const { id } = await params;
  const state = getCourseState(id);
  return { title: state?.course.name ?? "Course" };
}

export default async function CourseDashboard({ params }: Props) {
  const { id } = await params;
  // The serverless instance's local /tmp DB may be stale or empty (it is
  // seeded from Vercel Blob). Sync before reading, or a fresh instance serves
  // a 404 for a course that exists. generateMetadata alone is not enough — it
  // resolves concurrently with this body.
  await syncDbFromBlob();
  let state = getCourseState(id);
  if (!state) {
    // The course may have been created on another instance moments ago and
    // the first sync skipped it inside the clock-skew window. Force a fresh
    // download before giving up.
    await syncDbFromBlob({ force: true });
    state = getCourseState(id);
    if (!state) notFound();
  }

  const { course, nextAction, quest, plan } = state;
  const examDays = course.examDate ? daysUntil(course.examDate) : null;
  const today = plan.days[0];

  return (
    <AppShell
      courseId={course.id}
      courseName={course.name}
      courseCode={course.code}
      streak={state.streak}
      level={state.learnerLevel.level}
    >
      {!state.ready ? (
        <section className="mx-auto max-w-2xl">
          <h1 className="text-xl font-semibold tracking-tight">
            Add your course material
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Upload the slides, notes, or textbook chapter you were given. It gets
            read once, turned into a concept map, and everything else is built
            from that.
          </p>
          <div className="mt-6">
            <MaterialsPanel courseId={course.id} materials={state.materials} />
          </div>
        </section>
      ) : (
        <div className="space-y-8">
          {/* The single most important element: what to do right now. */}
          <section
            aria-labelledby="next-action"
            className="rounded-2xl border bg-card p-6 sm:p-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="min-w-0 max-w-xl">
                <p className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-primary uppercase">
                  <Target className="size-3.5" aria-hidden />
                  Best move right now
                </p>
                <h1
                  id="next-action"
                  className="mt-2 text-xl font-semibold tracking-tight sm:text-2xl"
                >
                  {nextAction.headline}
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {nextAction.detail}
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <StartSessionButton
                    courseId={course.id}
                    mode={nextAction.mode}
                    conceptId={nextAction.conceptId}
                    label="Start session"
                  />
                  {state.dueCount > 0 && nextAction.mode !== "review" && (
                    <StartSessionButton
                      courseId={course.id}
                      mode="review"
                      variant="outline"
                      label={`Review ${state.dueCount} due`}
                    />
                  )}
                </div>
              </div>

              <dl className="grid shrink-0 grid-cols-3 gap-x-6 gap-y-1 sm:gap-x-8">
                <Stat label="Mastery" value={`${Math.round(state.mastery * 100)}%`} />
                <Stat
                  label="Mastered"
                  value={`${state.masteredCount}/${state.conceptCount}`}
                />
                <Stat label="Due" value={String(state.dueCount)} />
              </dl>
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              {/* Weak concepts, ordered by how much they cost. */}
              <section aria-labelledby="weak" className="rounded-xl border bg-card">
                <div className="flex items-center justify-between border-b px-5 py-3.5">
                  <h2 id="weak" className="text-sm font-medium">
                    Where you are losing marks
                  </h2>
                  <Link
                    href={`/course/${course.id}/map`}
                    className="flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Full map
                    <ChevronRight className="size-3.5" aria-hidden />
                  </Link>
                </div>

                {state.weakest.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                    Nothing measured yet. Finish a session and your weak spots
                    show up here.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {state.weakest.map((node) => (
                      <li key={node.concept.id}>
                        <Link
                          href={`/course/${course.id}/concept/${node.concept.id}`}
                          className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-muted/50"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {node.concept.name}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {node.concept.oneLiner}
                            </p>
                          </div>
                          <div className="hidden w-32 shrink-0 sm:block">
                            <MasteryBar mastery={node.mastery} />
                          </div>
                          <MasteryChip mastery={node.mastery} className="shrink-0" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Misconceptions. The most actionable thing on the page. */}
              {state.misconceptions.length > 0 && (
                <section
                  aria-labelledby="misconceptions"
                  className="rounded-xl border bg-card"
                >
                  <div className="border-b px-5 py-3.5">
                    <h2
                      id="misconceptions"
                      className="flex items-center gap-2 text-sm font-medium"
                    >
                      <AlertTriangle
                        className="size-4 text-mastery-shaky"
                        aria-hidden
                      />
                      Things you have mixed up
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Taken from the specific mistakes in your answers, not from
                      generic wrong-answer counts.
                    </p>
                  </div>
                  <ul className="divide-y">
                    {state.misconceptions.map((item) => (
                      <li key={item.id} className="px-5 py-3">
                        <p className="text-sm">{item.label}</p>
                        <p className="mt-1 text-xs text-muted-foreground tnum">
                          Seen {item.observed}{" "}
                          {item.observed === 1 ? "time" : "times"}
                        </p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <MaterialsPanel courseId={course.id} materials={state.materials} />
            </div>

            <div className="space-y-6">
              {/* Today's quest. Generated from real state, never from a calendar. */}
              <section
                aria-labelledby="quest"
                className="rounded-xl border bg-card p-5"
              >
                <h2
                  id="quest"
                  className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                  <Swords className="size-3.5" aria-hidden />
                  Today
                </h2>
                <p className="mt-2.5 font-medium">{quest.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{quest.detail}</p>

                <div className="mt-4 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-500"
                      style={{
                        width: `${Math.min(100, (quest.progress / quest.target) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground tnum">
                    {quest.progress}/{quest.target}
                  </span>
                </div>

                <div className="mt-4">
                  <StartSessionButton
                    courseId={course.id}
                    mode={quest.mode}
                    conceptId={quest.conceptId}
                    variant="outline"
                    label={`Start · ${quest.xp} XP`}
                    className="w-full"
                  />
                </div>
              </section>

              {/* Study plan, recomputed after every session. */}
              <section
                aria-labelledby="plan"
                className="rounded-xl border bg-card p-5"
              >
                <h2
                  id="plan"
                  className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                  <CalendarClock className="size-3.5" aria-hidden />
                  Study plan
                </h2>

                {examDays !== null ? (
                  <p className="mt-2.5 text-sm">
                    <span className="font-medium tnum">
                      {examDays > 0 ? examDays : 0}
                    </span>{" "}
                    {examDays === 1 ? "day" : "days"} until the exam,{" "}
                    <span className="tnum">{plan.conceptsRemaining}</span> concepts
                    still to cover.
                  </p>
                ) : (
                  <p className="mt-2.5 text-sm text-muted-foreground">
                    No exam date set. Add one and this becomes a dated plan.
                  </p>
                )}

                {plan.behind && (
                  <p className="mt-3 rounded-md bg-mastery-shaky-soft px-3 py-2 text-xs text-mastery-shaky">
                    At this pace you will not cover everything. Consider longer
                    sessions or narrowing to the highest weighted concepts.
                  </p>
                )}

                {today && today.estimatedMinutes > 0 && (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Today: {today.focus.toLowerCase()}, about{" "}
                    <span className="tnum">{today.estimatedMinutes}</span> minutes.
                  </p>
                )}

                <ol className="mt-4 space-y-2 border-t pt-4">
                  {plan.days.slice(1, 5).map((day) => (
                    <li
                      key={day.date}
                      className="flex items-baseline justify-between gap-3 text-xs"
                    >
                      <span className="shrink-0 text-muted-foreground tnum">
                        {formatShortDate(day.date)}
                      </span>
                      <span className="truncate text-right text-muted-foreground">
                        {day.focus}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Progress signals. Kept small on purpose. */}
              <section
                aria-labelledby="progress"
                className="rounded-xl border bg-card p-5"
              >
                <h2
                  id="progress"
                  className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                  <Sparkles className="size-3.5" aria-hidden />
                  Progress
                </h2>

                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl font-semibold tracking-tight tnum">
                    {state.xp}
                  </span>
                  <span className="text-sm text-muted-foreground">XP total</span>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${(state.learnerLevel.into / state.learnerLevel.span) * 100}%`,
                      }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground tnum">
                    L{state.learnerLevel.level}
                  </span>
                </div>

                {state.xpToday > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground tnum">
                    {state.xpToday} XP earned today
                  </p>
                )}

                {state.achievements.length > 0 && (
                  <ul className="mt-4 space-y-2 border-t pt-4">
                    {state.achievements.slice(0, 3).map((achievement) => (
                      <li
                        key={achievement.id}
                        className="flex items-start gap-2 text-xs"
                      >
                        <Trophy
                          className="mt-0.5 size-3.5 shrink-0 text-mastery-shaky"
                          aria-hidden
                        />
                        <span>
                          <span className="font-medium text-foreground">
                            {achievement.title}
                          </span>
                          <span className="block text-muted-foreground">
                            {achievement.description}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dd className="text-xl font-semibold tracking-tight tnum">{value}</dd>
      <dt className="text-xs text-muted-foreground">{label}</dt>
    </div>
  );
}

function formatShortDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  return date.toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
}
