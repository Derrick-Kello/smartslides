"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle,
  XCircle,
  RotateCcw,
  Trophy,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { QuizQuestion } from "@/lib/quiz-types";

const OPTION_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function optionLetter(i: number) {
  return OPTION_LETTERS[i] ?? String(i + 1);
}

export interface QuizSessionProps {
  questions: QuizQuestion[];
  onRegenerate?: () => void;
  regenerateLabel?: string;
  headerSlot?: React.ReactNode;
}

export function QuizSession({
  questions,
  onRegenerate,
  regenerateLabel = "New Quiz",
  headerSlot,
}: QuizSessionProps) {
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const [userAnswers, setUserAnswers] = useState<(number | null)[]>(() =>
    questions.map(() => null),
  );

  const handleSelect = (idx: number) => {
    if (answered) return;
    setSelected(idx);
    setAnswered(true);
    setAnsweredCount((c) => c + 1);
    setUserAnswers((prev) => {
      const next = [...prev];
      next[currentQ] = idx;
      return next;
    });
    if (idx === questions[currentQ].correct) setScore((s) => s + 1);
  };

  const nextQuestion = () => {
    if (currentQ + 1 >= questions.length) {
      setShowResults(true);
    } else {
      setCurrentQ((c) => c + 1);
      setSelected(null);
      setAnswered(false);
    }
  };

  if (showResults) {
    const pct = Math.round((score / questions.length) * 100);
    const ringPct = Math.min(100, Math.max(0, pct));
    const circumference = 2 * Math.PI * 42;
    const dash = (ringPct / 100) * circumference;

    return (
      <ScrollArea className="h-[calc(100vh-220px)]">
        <div className="max-w-lg mx-auto px-1 py-6 space-y-8">
          <div className="relative overflow-hidden rounded-3xl border border-primary/15 bg-gradient-to-br from-primary/[0.08] via-card to-chart-2/[0.06] p-8 text-center shadow-lg ring-1 ring-primary/10">
            <div
              className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-primary/20 blur-3xl"
              aria-hidden
            />
            <div
              className="pointer-events-none absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-chart-2/25 blur-3xl"
              aria-hidden
            />

            <div className="relative mx-auto mb-5 flex h-36 w-36 items-center justify-center">
              <svg
                viewBox="0 0 100 100"
                className="h-full w-full -rotate-90 drop-shadow-sm"
                aria-hidden
              >
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  className="stroke-muted/80"
                  strokeWidth="9"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  className="stroke-primary transition-all duration-700 ease-out"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${circumference}`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <Trophy
                  className={cn(
                    "mb-1 h-8 w-8",
                    pct >= 80
                      ? "text-amber-500 drop-shadow-sm"
                      : pct >= 60
                        ? "text-primary"
                        : "text-muted-foreground",
                  )}
                />
                <span className="text-3xl font-bold tabular-nums tracking-tight">
                  {pct}%
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {score} / {questions.length} correct
                </span>
              </div>
            </div>

            <p className="relative text-sm font-medium text-foreground/90">
              {pct >= 80
                ? "Excellent — you really know this material."
                : pct >= 60
                  ? "Solid work — review the reds below."
                  : "Keep going — every miss is a lesson."}
            </p>

            <div className="relative mt-6 flex flex-wrap items-center justify-center gap-3">
              {onRegenerate ? (
                <Button
                  onClick={onRegenerate}
                  className="shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  <RotateCcw className="mr-2 h-4 w-4" /> {regenerateLabel}
                </Button>
              ) : (
                <Link
                  href="/"
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98]",
                  )}
                >
                  Open SmartSlides
                </Link>
              )}
            </div>
          </div>

          <div className="space-y-4 text-left">
            <div className="flex items-center gap-2 px-1">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="font-semibold tracking-tight">
                Review — green is correct, red is what you picked
              </h3>
            </div>
            {questions.map((q, qi) => {
              const picked = userAnswers[qi];
              return (
                <Card
                  key={`${q.id}-${qi}`}
                  className="overflow-hidden border-border/80 shadow-md transition-shadow hover:shadow-lg"
                >
                  <CardContent className="space-y-3 p-4 pt-5">
                    <p className="font-medium leading-snug">
                      <span className="mr-2 inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-primary/15 px-1.5 text-xs font-bold text-primary">
                        {qi + 1}
                      </span>
                      {q.question}
                    </p>
                    <div className="space-y-2">
                      {q.options.map((opt, oi) => {
                        const isCorrect = oi === q.correct;
                        const wasPicked = picked === oi;
                        const wrongPick = wasPicked && !isCorrect;

                        return (
                          <div
                            key={oi}
                            className={cn(
                              "flex gap-3 rounded-xl border-2 px-3 py-2.5 text-sm transition-colors",
                              isCorrect &&
                                "border-emerald-500/70 bg-emerald-500/[0.12] dark:bg-emerald-500/15",
                              wrongPick &&
                                "border-red-500/75 bg-red-500/[0.12] dark:bg-red-500/15",
                              !isCorrect &&
                                !wrongPick &&
                                "border-transparent bg-muted/40 text-muted-foreground",
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold",
                                isCorrect &&
                                  "bg-emerald-600 text-white dark:bg-emerald-500",
                                wrongPick && "bg-red-600 text-white dark:bg-red-500",
                                !isCorrect &&
                                  !wrongPick &&
                                  "bg-muted text-muted-foreground",
                              )}
                            >
                              {optionLetter(oi)}
                            </span>
                            <div className="min-w-0 flex-1 pt-0.5">
                              <p
                                className={cn(
                                  "leading-snug",
                                  isCorrect &&
                                    "font-medium text-emerald-900 dark:text-emerald-100",
                                  wrongPick &&
                                    "font-medium text-red-900 dark:text-red-100",
                                )}
                              >
                                {opt}
                              </p>
                              <div className="mt-1 flex flex-wrap gap-2">
                                {isCorrect && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                                    <CheckCircle className="h-3 w-3" />
                                    {wasPicked
                                      ? "Correct — your choice"
                                      : "Correct answer"}
                                  </span>
                                )}
                                {wrongPick && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-red-600/15 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">
                                    <XCircle className="h-3 w-3" />
                                    Your answer
                                  </span>
                                )}
                              </div>
                            </div>
                            {isCorrect && (
                              <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            )}
                            {wrongPick && (
                              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <p className="rounded-xl border border-border/60 bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
                      <span className="font-medium text-foreground/80">
                        Why:{" "}
                      </span>
                      {q.explanation}{" "}
                      <span className="text-foreground/60">· {q.page_reference}</span>
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </ScrollArea>
    );
  }

  const q = questions[currentQ];
  const progressFrac =
    (currentQ + (answered ? 1 : 0)) / Math.max(questions.length, 1);

  return (
    <div className="max-w-lg mx-auto space-y-5 px-0.5">
      {headerSlot}

      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-foreground">
          Question{" "}
          <span className="tabular-nums text-primary">{currentQ + 1}</span>
          <span className="text-muted-foreground">
            {" "}
            / {questions.length}
          </span>
        </span>
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold tabular-nums text-secondary-foreground">
          Score {score}/{answeredCount}
        </span>
      </div>

      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-muted shadow-inner"
        role="progressbar"
        aria-valuenow={Math.round(progressFrac * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary via-chart-2 to-chart-1 shadow-sm transition-[width] duration-500 ease-out"
          style={{ width: `${progressFrac * 100}%` }}
        />
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-primary/15 bg-card shadow-lg ring-1 ring-primary/10">
        <div
          className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-primary/15 blur-2xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute bottom-0 left-0 h-20 w-20 rounded-full bg-chart-3/20 blur-2xl"
          aria-hidden
        />

        <Card className="relative border-0 bg-transparent shadow-none">
          <CardHeader className="space-y-3 pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={
                  q.difficulty === "easy"
                    ? "secondary"
                    : q.difficulty === "hard"
                      ? "destructive"
                      : "outline"
                }
                className="capitalize shadow-sm"
              >
                {q.difficulty}
              </Badge>
              <span className="text-xs font-medium text-muted-foreground">
                {q.page_reference}
              </span>
            </div>
            <CardTitle className="text-lg font-semibold leading-snug tracking-tight">
              {q.question}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 pb-6">
            {q.options.map((option, i) => {
              const letter = optionLetter(i);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSelect(i)}
                  disabled={answered}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-xl border-2 border-transparent bg-muted/35 p-3.5 text-left text-sm transition-all duration-200",
                    !answered &&
                      "hover:border-primary/35 hover:bg-accent/80 hover:shadow-md active:scale-[0.99]",
                    answered && i === q.correct &&
                      "border-emerald-500/80 bg-emerald-500/10 shadow-sm dark:bg-emerald-500/15",
                    answered &&
                      i === selected &&
                      i !== q.correct &&
                      "border-red-500/80 bg-red-500/10 shadow-sm dark:bg-red-500/15",
                    answered &&
                      i !== q.correct &&
                      i !== selected &&
                      "opacity-45",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-colors",
                      !answered &&
                        "bg-background text-primary ring-1 ring-primary/20 group-hover:bg-primary group-hover:text-primary-foreground group-hover:ring-primary/40",
                      answered && i === q.correct &&
                        "bg-emerald-600 text-white dark:bg-emerald-500",
                      answered &&
                        i === selected &&
                        i !== q.correct &&
                        "bg-red-600 text-white dark:bg-red-500",
                      answered &&
                        i !== q.correct &&
                        i !== selected &&
                        "bg-muted text-muted-foreground",
                    )}
                  >
                    {letter}
                  </span>
                  <span className="min-w-0 flex-1 font-medium leading-snug">
                    {option}
                  </span>
                  {answered && i === q.correct && (
                    <CheckCircle className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {answered && i === selected && i !== q.correct && (
                    <XCircle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
                  )}
                </button>
              );
            })}

            {answered && (
              <div className="space-y-3 pt-2">
                <div className="rounded-xl border border-primary/20 bg-gradient-to-br from-primary/5 to-transparent p-4 text-sm leading-relaxed text-muted-foreground">
                  {q.explanation}
                </div>
                <Button
                  onClick={nextQuestion}
                  className="w-full shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99]"
                >
                  {currentQ + 1 >= questions.length
                    ? "See results"
                    : "Next question"}
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
