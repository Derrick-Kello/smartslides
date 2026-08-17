"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Heart,
  Lightbulb,
  Loader2,
  Sparkles,
  Swords,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Markdown } from "./markdown";
import { MasteryBar } from "./mastery";
import { cn } from "@/lib/utils";
import type {
  Concept,
  Explanation,
  Mastery,
  SessionMode,
  SessionStepKind,
  Verdict,
} from "@/lib/types";

type PublicQuestion = {
  id: string;
  type: string;
  difficulty: number;
  difficultyLabel: string;
  prompt: string;
  options: string[] | null;
};

type Step = {
  index: number;
  total: number;
  kind: SessionStepKind;
  concept: Concept;
  mastery: Mastery;
  question: PublicQuestion | null;
  explanation: Explanation | null;
  prerequisites: string[];
  livesLeft: number;
  xpEarned: number;
};

type AnswerResult = {
  verdict: Verdict;
  masteryBefore: Mastery;
  masteryAfter: Mastery;
  totalXpEarned: number;
  unlockedAchievements: { key: string; title: string; description: string }[];
  recovered: boolean;
  bossCleared: boolean;
};

const STEP_LABELS: Record<SessionStepKind, string> = {
  warmup: "Warm up",
  learn: "Learn",
  practice: "Practice",
  challenge: "Challenge",
  boss: "Checkpoint",
};

/** Three plain options beat an eleven point slider nobody reads. */
const CONFIDENCE_CHOICES = [
  { value: 0.9, label: "Sure" },
  { value: 0.5, label: "Fairly sure" },
  { value: 0.15, label: "Guessing" },
];

export function SessionPlayer({
  courseId,
  sessionId,
  courseName,
  mode,
}: {
  courseId: string;
  sessionId: string;
  courseName: string;
  mode: SessionMode;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  const [selected, setSelected] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [confidence, setConfidence] = useState(0.5);
  const [submitting, setSubmitting] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [sessionXp, setSessionXp] = useState(0);

  const shownAt = useRef<number>(Date.now());

  const loadStep = useCallback(async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    setSelected(null);
    setText("");
    setConfidence(0.5);
    try {
      const response = await fetch(`/api/sessions/${sessionId}/step`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not load this step");
      if (data.done) {
        setFinished(true);
        setStep(null);
      } else {
        setStep(data as Step);
        setSessionXp((data as Step).xpEarned);
        shownAt.current = Date.now();
      }
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not load this step"
      );
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadStep();
  }, [loadStep]);

  async function submit() {
    if (!step?.question) return;
    const isChoice = step.question.options !== null;
    if (isChoice && selected === null) return;
    if (!isChoice && !text.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/sessions/${sessionId}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: step.question.id,
          answerIndex: isChoice ? selected : null,
          answerText: isChoice ? "" : text,
          confidence,
          responseTimeMs: Date.now() - shownAt.current,
          stepKind: step.kind,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not mark that answer");
      setResult(data as AnswerResult);
      setSessionXp((xp) => xp + (data as AnswerResult).totalXpEarned);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not mark that answer"
      );
    } finally {
      setSubmitting(false);
    }
  }

  const advancingRef = useRef(false);

  async function advance() {
    // Guard against double-clicks: two rapid POSTs would skip the next step.
    if (advancingRef.current) return;
    advancingRef.current = true;
    setAdvancing(true);
    setError(null);
    try {
      const response = await fetch(`/api/sessions/${sessionId}/advance`, {
        method: "POST",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error ?? "Could not advance the session");
      }
      await loadStep();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not advance the session"
      );
    } finally {
      advancingRef.current = false;
      setAdvancing(false);
    }
  }

  async function finish() {
    if (advancingRef.current) return;
    advancingRef.current = true;
    setAdvancing(true);
    try {
      const response = await fetch(`/api/sessions/${sessionId}/advance`, {
        method: "DELETE",
      });
      if (!response.ok) {
        // The session is gone or finished — treat the exit as best-effort.
        const data = await response.json().catch(() => ({}));
        if (response.status !== 404) {
          setError(data.error ?? "Could not end the session");
          return;
        }
      }
      router.push(`/course/${courseId}`);
      router.refresh();
    } finally {
      advancingRef.current = false;
      setAdvancing(false);
    }
  }

  /* ------------------------------------------------------------- rendering */

  if (finished) {
    return (
      <SessionFrame courseId={courseId} courseName={courseName} onExit={finish}>
        <div className="rounded-2xl border bg-card px-6 py-12 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-mastery-mastered-soft text-mastery-mastered">
            <Check className="size-6" aria-hidden />
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight">
            Session complete
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            You earned <span className="font-medium tnum">{sessionXp}</span> XP.
            Anything you got wrong has been scheduled to come back.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Button size="lg" onClick={finish}>
              Back to course
            </Button>
          </div>
        </div>
      </SessionFrame>
    );
  }

  if (loading && !step) {
    return (
      <SessionFrame courseId={courseId} courseName={courseName} onExit={finish}>
        <div className="rounded-2xl border bg-card px-6 py-16 text-center">
          <Loader2
            className="mx-auto size-5 animate-spin text-muted-foreground"
            aria-hidden
          />
          <p className="mt-3 text-sm text-muted-foreground">
            Building your next step
          </p>
        </div>
      </SessionFrame>
    );
  }

  if (error && !step) {
    return (
      <SessionFrame courseId={courseId} courseName={courseName} onExit={finish}>
        <div className="rounded-2xl border bg-card px-6 py-12 text-center">
          <h1 className="font-medium">This session could not continue</h1>
          <p role="alert" className="mx-auto mt-2 max-w-md text-sm text-destructive">
            {error}
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Button variant="outline" size="lg" onClick={() => void loadStep()}>
              Try again
            </Button>
            <Button size="lg" onClick={finish}>
              Back to course
            </Button>
          </div>
        </div>
      </SessionFrame>
    );
  }

  if (!step) return null;

  return (
    <SessionFrame
      courseId={courseId}
      courseName={courseName}
      onExit={finish}
      progress={{ index: step.index, total: step.total }}
      lives={mode === "survival" ? step.livesLeft : null}
      xp={sessionXp}
    >
      <article className="rounded-2xl border bg-card">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-6 py-3.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
              step.kind === "boss"
                ? "bg-accent-soft text-primary"
                : "bg-muted text-muted-foreground"
            )}
          >
            {step.kind === "boss" && <Swords className="size-3" aria-hidden />}
            {STEP_LABELS[step.kind]}
          </span>
          <span className="truncate text-sm font-medium">{step.concept.name}</span>
          {step.question && (
            <span className="ml-auto text-xs text-muted-foreground">
              {step.question.difficultyLabel}
            </span>
          )}
        </header>

        {step.kind === "learn" && step.explanation ? (
          <LearnStep
            explanation={step.explanation}
            prerequisites={step.prerequisites}
            onContinue={advance}
            busy={advancing}
            error={error}
          />
        ) : step.question ? (
          <div className="px-6 py-6">
            <h1 className="text-lg leading-relaxed font-medium text-balance">
              {step.question.prompt}
            </h1>

            {step.question.options ? (
              <OptionList
                options={step.question.options}
                selected={selected}
                onSelect={setSelected}
                disabled={Boolean(result) || submitting}
                correctIndex={null}
                result={result}
              />
            ) : (
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                disabled={Boolean(result) || submitting}
                rows={5}
                placeholder="Answer in your own words. Wording does not need to match the slides."
                className="mt-5 w-full resize-y rounded-lg border bg-background px-3.5 py-3 text-sm leading-relaxed placeholder:text-muted-foreground focus-visible:border-ring disabled:opacity-70"
              />
            )}

            {!result && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
                <fieldset className="flex items-center gap-2">
                  <legend className="sr-only">How sure are you?</legend>
                  <span className="text-xs text-muted-foreground">How sure?</span>
                  {CONFIDENCE_CHOICES.map((choice) => (
                    <button
                      key={choice.label}
                      type="button"
                      onClick={() => setConfidence(choice.value)}
                      aria-pressed={confidence === choice.value}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-xs transition-colors",
                        confidence === choice.value
                          ? "border-primary bg-accent-soft font-medium text-primary"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {choice.label}
                    </button>
                  ))}
                </fieldset>

                <Button
                  size="lg"
                  onClick={submit}
                  disabled={
                    submitting ||
                    (step.question.options ? selected === null : !text.trim())
                  }
                >
                  {submitting && (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  )}
                  Check answer
                </Button>
              </div>
            )}

            {error && (
              <p role="alert" className="mt-4 text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        ) : null}

        {result && (
          <Feedback
            result={result}
            conceptName={step.concept.name}
            onContinue={advance}
            isLast={step.index + 1 >= step.total}
          />
        )}
      </article>
    </SessionFrame>
  );
}

/* ------------------------------------------------------------------ pieces */

function SessionFrame({
  courseId,
  courseName,
  onExit,
  children,
  progress,
  lives,
  xp,
}: {
  courseId: string;
  courseName: string;
  onExit: () => void;
  children: React.ReactNode;
  progress?: { index: number; total: number };
  lives?: number | null;
  xp?: number;
}) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-4 px-4">
          <Link
            href={`/course/${courseId}`}
            onClick={(event) => {
              event.preventDefault();
              onExit();
            }}
            className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
            <span className="hidden sm:inline">End session</span>
          </Link>

          <span className="truncate text-sm text-muted-foreground">
            {courseName}
          </span>

          <div className="ml-auto flex items-center gap-3">
            {typeof lives === "number" && (
              <span className="flex items-center gap-1" aria-label={`${lives} lives left`}>
                {Array.from({ length: 3 }, (_, i) => (
                  <Heart
                    key={i}
                    className={cn(
                      "size-3.5",
                      i < lives
                        ? "fill-mastery-weak text-mastery-weak"
                        : "text-muted-foreground/40"
                    )}
                    aria-hidden
                  />
                ))}
              </span>
            )}
            {typeof xp === "number" && xp > 0 && (
              <span className="text-xs font-medium text-muted-foreground tnum">
                +{xp} XP
              </span>
            )}
          </div>
        </div>

        {progress && (
          <div className="mx-auto max-w-2xl px-4 pb-3">
            <div
              className="h-1 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={progress.index}
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-label="Session progress"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${(progress.index / progress.total) * 100}%` }}
              />
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">{children}</main>
    </div>
  );
}

function OptionList({
  options,
  selected,
  onSelect,
  disabled,
  result,
}: {
  options: string[];
  selected: number | null;
  onSelect: (index: number) => void;
  disabled: boolean;
  correctIndex: number | null;
  result: AnswerResult | null;
}) {
  return (
    <ul className="mt-5 space-y-2">
      {options.map((option, index) => {
        const isSelected = selected === index;
        // After marking, the chosen option is the only one annotated. The
        // correct answer is explained in prose rather than by highlighting.
        const marked = result !== null && isSelected;
        const wasRight = marked && result.verdict.correct;
        const wasWrong = marked && !result.verdict.correct;

        return (
          <li key={index}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelect(index)}
              aria-pressed={isSelected}
              className={cn(
                "flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors",
                !disabled && "hover:border-primary/50 hover:bg-muted/50",
                isSelected && !marked && "border-primary bg-accent-soft",
                wasRight && "border-mastery-mastered bg-mastery-mastered-soft",
                wasWrong && "border-mastery-weak bg-mastery-weak-soft",
                disabled && !marked && "opacity-60"
              )}
            >
              <span
                className={cn(
                  "mt-px flex size-5 shrink-0 items-center justify-center rounded-full border text-xs font-medium",
                  isSelected && !marked && "border-primary bg-primary text-primary-foreground",
                  wasRight && "border-mastery-mastered bg-mastery-mastered text-background",
                  wasWrong && "border-mastery-weak bg-mastery-weak text-background"
                )}
                aria-hidden
              >
                {wasRight ? (
                  <Check className="size-3" />
                ) : wasWrong ? (
                  <X className="size-3" />
                ) : (
                  String.fromCharCode(65 + index)
                )}
              </span>
              <span className="leading-relaxed">{option}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function LearnStep({
  explanation,
  prerequisites,
  onContinue,
  busy,
  error,
}: {
  explanation: Explanation;
  prerequisites: string[];
  onContinue: () => void;
  busy?: boolean;
  error?: string | null;
}) {
  const layers = [
    { key: "beginner", title: "The idea", body: explanation.beginner },
    { key: "technical", title: "Precisely", body: explanation.technical },
    { key: "example", title: "Worked through", body: explanation.workedExample },
    { key: "application", title: "Why it matters", body: explanation.application },
    { key: "contrast", title: "What it is not", body: explanation.contrast },
  ].filter((layer) => layer.body.trim().length > 0);

  const [open, setOpen] = useState<string>(layers[0]?.key ?? "");

  return (
    <div className="px-6 py-6">
      <p className="text-lg leading-relaxed font-medium text-balance">
        {explanation.oneLiner}
      </p>

      {prerequisites.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Builds on {prerequisites.join(", ")}
        </p>
      )}

      <div className="mt-6 divide-y border-t">
        {layers.map((layer) => {
          const expanded = open === layer.key;
          return (
            <div key={layer.key}>
              <button
                type="button"
                onClick={() => setOpen(expanded ? "" : layer.key)}
                aria-expanded={expanded}
                className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm font-medium transition-colors hover:text-primary"
              >
                {layer.title}
                <span
                  className={cn(
                    "text-muted-foreground transition-transform",
                    expanded && "rotate-90"
                  )}
                  aria-hidden
                >
                  <ArrowRight className="size-3.5" />
                </span>
              </button>
              {expanded && (
                <div className="pb-4">
                  <Markdown content={layer.body} className="max-w-[62ch]" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {explanation.sourceRefs.length > 0 && (
        <p className="mt-5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Lightbulb className="size-3.5" aria-hidden />
          From your material
          {explanation.sourceRefs
            .filter((ref) => ref.page || ref.section)
            .slice(0, 3)
            .map((ref, index) => (
              <span key={index} className="rounded bg-muted px-1.5 py-0.5">
                {ref.section || `page ${ref.page}`}
              </span>
            ))}
        </p>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="mt-6 border-t pt-5">
        <Button size="lg" onClick={onContinue} disabled={busy}>
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <ArrowRight className="size-4" aria-hidden />
          )}
          Practise this
        </Button>
      </div>
    </div>
  );
}

function Feedback({
  result,
  conceptName,
  onContinue,
  isLast,
}: {
  result: AnswerResult;
  conceptName: string;
  onContinue: () => void;
  isLast: boolean;
}) {
  const { verdict, masteryBefore, masteryAfter } = result;
  const delta = Math.round((masteryAfter.score - masteryBefore.score) * 100);

  return (
    <div
      className={cn(
        "border-t px-6 py-5",
        verdict.correct ? "bg-mastery-mastered-soft/40" : "bg-mastery-weak-soft/40"
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "flex size-6 items-center justify-center rounded-full",
            verdict.correct
              ? "bg-mastery-mastered text-background"
              : "bg-mastery-weak text-background"
          )}
          aria-hidden
        >
          {verdict.correct ? <Check className="size-3.5" /> : <X className="size-3.5" />}
        </span>
        <p className="font-medium">{verdict.headline}</p>
        {result.totalXpEarned > 0 && (
          <span className="ml-auto text-xs font-medium text-muted-foreground tnum">
            +{result.totalXpEarned} XP
          </span>
        )}
      </div>

      <Markdown content={verdict.why} className="mt-3 max-w-[62ch]" />

      {/* Naming the misconception is what turns a miss into a repair. */}
      {verdict.misconception && (
        <div className="mt-4 rounded-lg border border-mastery-shaky/30 bg-background px-4 py-3">
          <p className="text-xs font-medium tracking-wide text-mastery-shaky uppercase">
            What went wrong
          </p>
          <p className="mt-1.5 text-sm">{verdict.misconception}</p>
        </div>
      )}

      {verdict.followUp && (
        <div className="mt-3 rounded-lg border bg-background px-4 py-3">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Quick check
          </p>
          <p className="mt-1.5 text-sm">{verdict.followUp}</p>
        </div>
      )}

      {result.recovered && (
        <p className="mt-3 text-sm text-mastery-mastered">
          You had this wrong earlier in the session and fixed it. That is the
          most durable kind of learning there is.
        </p>
      )}

      {result.bossCleared && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-primary">
          <Swords className="size-4" aria-hidden />
          Checkpoint cleared. You held {conceptName} across every level.
        </p>
      )}

      {result.unlockedAchievements.map((achievement) => (
        <p
          key={achievement.key}
          className="mt-3 flex items-center gap-1.5 text-sm text-mastery-shaky"
        >
          <Sparkles className="size-4" aria-hidden />
          {achievement.title}
        </p>
      ))}

      <div className="mt-5 border-t pt-4">
        <div className="flex items-center justify-between gap-4">
          <span className="text-xs text-muted-foreground">
            {conceptName} mastery
          </span>
          {delta !== 0 && (
            <span
              className={cn(
                "text-xs font-medium tnum",
                delta > 0 ? "text-mastery-mastered" : "text-mastery-weak"
              )}
            >
              {delta > 0 ? "+" : ""}
              {delta}%
            </span>
          )}
        </div>
        <MasteryBar mastery={masteryAfter} animate className="mt-2" />
      </div>

      <div className="mt-5">
        <Button size="lg" onClick={onContinue}>
          {isLast ? "Finish session" : "Continue"}
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
