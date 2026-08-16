import Link from "next/link";
import { Flame, GraduationCap } from "lucide-react";
import { ThemeToggle } from "./theme-toggle";
import { CourseNav } from "./course-nav";
import { cn } from "@/lib/utils";

export function Brand({ className }: { className?: string }) {
  return (
    <Link
      href="/library"
      className={cn(
        "flex items-center gap-2 rounded-md text-sm font-semibold tracking-tight",
        className
      )}
    >
      <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <GraduationCap className="size-4" aria-hidden />
      </span>
      SmartSlides
    </Link>
  );
}

/**
 * Shell for every course screen. The header carries navigation and the two
 * live signals worth persistent space: the streak and the current level.
 */
export function AppShell({
  courseId,
  courseName,
  courseCode,
  streak,
  level,
  children,
}: {
  courseId: string;
  courseName: string;
  courseCode: string;
  streak: number;
  level: number;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-sm print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Brand className="shrink-0" />
          <span className="hidden h-4 w-px bg-border sm:block" aria-hidden />
          <div className="hidden min-w-0 flex-1 sm:block">
            <p className="truncate text-sm font-medium">{courseName}</p>
            {courseCode && (
              <p className="truncate text-xs text-muted-foreground">{courseCode}</p>
            )}
          </div>

          <div className="ml-auto flex items-center gap-1">
            {streak > 0 && (
              <span
                className="mr-1 hidden items-center gap-1.5 rounded-full bg-mastery-shaky-soft px-2.5 py-1 text-xs font-medium text-mastery-shaky sm:inline-flex"
                title={`${streak} day study streak`}
              >
                <Flame className="size-3.5" aria-hidden />
                <span className="tnum">{streak}</span>
                <span className="sr-only">day study streak</span>
              </span>
            )}
            <span className="mr-1 hidden rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground sm:inline-block">
              Level <span className="tnum">{level}</span>
            </span>
            <ThemeToggle />
          </div>
        </div>

        <CourseNav courseId={courseId} />
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
