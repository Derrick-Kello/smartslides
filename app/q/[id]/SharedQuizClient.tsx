"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QuizSession } from "@/app/components/QuizSession";
import { FunLoader } from "@/app/components/FunLoader";
import type { QuizQuestion } from "@/lib/quiz-types";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SharedQuizClient({ id }: { id: string }) {
  const [title, setTitle] = useState<string | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setError(null);
      setQuestions(null);
      try {
        const res = await fetch(`/api/quiz/share/${encodeURIComponent(id)}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(typeof data.error === "string" ? data.error : "Quiz not found");
          return;
        }
        if (!Array.isArray(data.questions) || data.questions.length === 0) {
          setError("This quiz has no questions.");
          return;
        }
        setTitle(typeof data.title === "string" ? data.title : null);
        setQuestions(data.questions as QuizQuestion[]);
      } catch {
        if (!cancelled) setError("Could not load quiz");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-muted-foreground">{error}</p>
        <Link
          href="/"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Back to SmartSlides
        </Link>
      </div>
    );
  }

  if (!questions) {
    return <FunLoader subtitle="Loading shared quiz" />;
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-6">
      <div className="text-center space-y-1">
        <p className="text-xs text-muted-foreground uppercase tracking-wide">
          Shared quiz
        </p>
        <h1 className="text-xl font-semibold">
          {title?.trim() ? title : "Quiz"}
        </h1>
      </div>
      <QuizSession questions={questions} />
    </div>
  );
}
