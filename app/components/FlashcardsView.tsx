"use client";

import { useState, useEffect, useMemo, useId, useCallback } from "react";
import {
  Layers,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Check,
  X,
  Lightbulb,
  Sparkles,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { FunLoader } from "./FunLoader";
import { cn } from "@/lib/utils";

interface Flashcard {
  id: number;
  front: string;
  back: string;
  category: string;
  page_reference: string;
  study_hint?: string;
}

interface Props {
  slideText: string;
  cards: Flashcard[];
  setCards: (v: Flashcard[]) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}

const CATEGORY_THEME: Record<
  string,
  {
    gradient: string;
    gradientDark: string;
    accent: string;
    mesh: string;
  }
> = {
  concept: {
    gradient: "from-violet-600 via-purple-600 to-indigo-700",
    gradientDark: "dark:from-violet-700 dark:via-purple-800 dark:to-indigo-900",
    accent: "text-violet-100",
    mesh: "from-white/25 via-transparent to-indigo-400/20",
  },
  definition: {
    gradient: "from-sky-500 via-blue-600 to-blue-800",
    gradientDark: "dark:from-sky-700 dark:via-blue-800 dark:to-slate-900",
    accent: "text-sky-50",
    mesh: "from-cyan-200/20 via-transparent to-blue-900/30",
  },
  comparison: {
    gradient: "from-amber-500 via-orange-500 to-rose-600",
    gradientDark: "dark:from-amber-700 dark:via-orange-700 dark:to-rose-900",
    accent: "text-amber-50",
    mesh: "from-yellow-200/25 via-transparent to-rose-700/25",
  },
  process: {
    gradient: "from-emerald-500 via-teal-600 to-cyan-700",
    gradientDark: "dark:from-emerald-800 dark:via-teal-800 dark:to-cyan-950",
    accent: "text-emerald-50",
    mesh: "from-lime-200/15 via-transparent to-teal-900/30",
  },
  fact: {
    gradient: "from-fuchsia-500 via-pink-600 to-rose-700",
    gradientDark: "dark:from-fuchsia-800 dark:via-pink-900 dark:to-rose-950",
    accent: "text-fuchsia-50",
    mesh: "from-pink-200/20 via-transparent to-rose-900/25",
  },
};

function themeFor(category: string) {
  const key = category.toLowerCase().split(/[^a-z]+/)[0] || "";
  return CATEGORY_THEME[key] ?? CATEGORY_THEME.concept;
}

function CardPatternOverlay({ patternId }: { patternId: string }) {
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14] dark:opacity-[0.1]"
      aria-hidden
    >
      <defs>
        <pattern
          id={patternId}
          width="28"
          height="28"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 28 0 L 0 0 0 28"
            fill="none"
            stroke="white"
            strokeWidth="0.6"
          />
        </pattern>
        <pattern
          id={`${patternId}-dots`}
          width="20"
          height="20"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1" fill="white" opacity="0.35" />
          <circle cx="12" cy="11" r="0.8" fill="white" opacity="0.2" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      <rect width="100%" height="100%" fill={`url(#${patternId}-dots)`} />
    </svg>
  );
}

export function FlashcardsView({
  slideText,
  cards,
  setCards,
  loading,
  setLoading,
}: Props) {
  const patternUid = useId().replace(/:/g, "");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<number>>(new Set());
  const [unknown, setUnknown] = useState<Set<number>>(new Set());
  const [hintOpen, setHintOpen] = useState(false);

  const card = cards[currentIdx];
  const theme = useMemo(
    () => (card ? themeFor(card.category) : themeFor("concept")),
    [card]
  );

  useEffect(() => {
    setHintOpen(false);
  }, [currentIdx]);

  const generate = async () => {
    setLoading(true);
    setCards([]);
    setCurrentIdx(0);
    setFlipped(false);
    setKnown(new Set());
    setUnknown(new Set());
    setHintOpen(false);

    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: slideText, count: 15 }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      if (!data.cards?.length) throw new Error("No cards");
      setCards(data.cards);
    } catch {
      // leave empty
    } finally {
      setLoading(false);
    }
  };

  const shuffleCards = () => {
    const shuffled = [...cards].sort(() => Math.random() - 0.5);
    setCards(shuffled);
    setCurrentIdx(0);
    setFlipped(false);
    setHintOpen(false);
  };

  const markKnown = () => {
    setKnown(new Set([...known, cards[currentIdx].id]));
    setUnknown((prev) => {
      const next = new Set(prev);
      next.delete(cards[currentIdx].id);
      return next;
    });
    goNext();
  };

  const markUnknown = () => {
    setUnknown(new Set([...unknown, cards[currentIdx].id]));
    setKnown((prev) => {
      const next = new Set(prev);
      next.delete(cards[currentIdx].id);
      return next;
    });
    goNext();
  };

  const goNext = useCallback(() => {
    setFlipped(false);
    setCurrentIdx((i) => Math.min(cards.length - 1, i + 1));
  }, [cards.length]);

  const goPrev = () => {
    setFlipped(false);
    setCurrentIdx((i) => Math.max(0, i - 1));
  };

  const toggleFlip = () => setFlipped((f) => !f);

  const hintText = card?.study_hint?.trim();

  if (cards.length === 0 && !loading) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Flashcards</h2>
        </div>
        <Card className="overflow-hidden border-0 bg-gradient-to-br from-violet-600/15 via-background to-cyan-600/10 shadow-lg">
          <CardContent className="space-y-4 pt-8 pb-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow-lg">
              <Sparkles className="h-8 w-8 text-white" />
            </div>
            <p className="text-muted-foreground">
              Generate flashcards from your slides — with nudges when you mark a
              card as still learning.
            </p>
            <Button onClick={generate} className="w-full">
              Generate 15 flashcards
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return <FunLoader subtitle="Creating flashcards from exam-worthy content" />;
  }

  const reviewed = known.size + unknown.size;
  const isLearning = card ? unknown.has(card.id) : false;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Flashcards</h2>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={shuffleCards}>
            <Shuffle className="mr-1 h-4 w-4" /> Shuffle
          </Button>
          <Button variant="ghost" size="sm" onClick={generate}>
            <RotateCcw className="mr-1 h-4 w-4" /> New
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span className="tabular-nums">
          {currentIdx + 1} / {cards.length}
        </span>
        <div className="flex gap-4">
          <span className="text-emerald-600 dark:text-emerald-400">
            Got it: {known.size}
          </span>
          <span className="text-amber-600 dark:text-amber-400">
            Learning: {unknown.size}
          </span>
        </div>
      </div>
      <Progress value={(reviewed / cards.length) * 100} className="h-1.5" />

      <div className="[perspective:1400px]">
        <div
          className={cn(
            "relative min-h-[300px] w-full cursor-pointer transition-transform duration-500 ease-out [transform-style:preserve-3d]",
            flipped && "[transform:rotateY(180deg)]"
          )}
          onClick={toggleFlip}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggleFlip();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label={flipped ? "Show question" : "Show answer"}
        >
          {/* Front */}
          <div
            className={cn(
              "absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-white/20 shadow-2xl ring-1 ring-black/5 [backface-visibility:hidden] dark:ring-white/10",
              "bg-gradient-to-br",
              theme.gradient,
              theme.gradientDark
            )}
          >
            <div
              className={cn(
                "pointer-events-none absolute inset-0 bg-gradient-to-br opacity-90",
                theme.mesh
              )}
            />
            <CardPatternOverlay patternId={`fc-${patternUid}`} />

            <div className="relative z-10 flex min-h-[300px] flex-col p-6 sm:p-8">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <Badge
                  className="border-0 bg-black/20 capitalize text-white backdrop-blur-sm"
                  variant="secondary"
                >
                  {card.category}
                </Badge>
                <span
                  className={cn(
                    "text-[11px] font-medium uppercase tracking-wider",
                    theme.accent,
                    "opacity-90"
                  )}
                >
                  {card.page_reference}
                </span>
                {isLearning && (
                  <Badge className="border-amber-300/50 bg-amber-500/30 text-amber-50 backdrop-blur-sm">
                    Still learning
                  </Badge>
                )}
              </div>

              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <p
                  className={cn(
                    "text-xs font-semibold uppercase tracking-[0.2em]",
                    theme.accent,
                    "mb-3 opacity-80"
                  )}
                >
                  Question
                </p>
                <p
                  className={cn(
                    "text-xl font-bold leading-snug text-white drop-shadow-md sm:text-2xl"
                  )}
                >
                  {card.front}
                </p>
              </div>

              {hintText ? (
                <div
                  className="pointer-events-auto relative z-20 mt-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  {(isLearning || hintOpen) && (
                    <div className="rounded-xl border border-white/25 bg-black/25 p-3 text-left shadow-inner backdrop-blur-md">
                      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-200">
                        <Lightbulb className="h-3.5 w-3.5" />
                        {isLearning ? "Nudge (still learning)" : "Nudge"}
                      </div>
                      <p className="text-sm leading-relaxed text-white/95">
                        {hintText}
                      </p>
                    </div>
                  )}
                  {!isLearning && !hintOpen && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-full border-0 bg-white/20 text-white backdrop-blur-sm hover:bg-white/30"
                      onClick={() => setHintOpen(true)}
                    >
                      <Lightbulb className="mr-2 h-4 w-4" />
                      Show a nudge
                    </Button>
                  )}
                </div>
              ) : null}

              <p
                className={cn(
                  "mt-4 text-center text-xs",
                  theme.accent,
                  "opacity-75"
                )}
              >
                Tap card to reveal answer
              </p>
            </div>
          </div>

          {/* Back */}
          <div
            className={cn(
              "absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-white/20 shadow-2xl ring-1 ring-black/5 [backface-visibility:hidden] [transform:rotateY(180deg)] dark:ring-white/10",
              "bg-gradient-to-br",
              theme.gradient,
              theme.gradientDark
            )}
          >
            <div
              className={cn(
                "pointer-events-none absolute inset-0 bg-gradient-to-br opacity-90",
                theme.mesh
              )}
            />
            <CardPatternOverlay patternId={`fcb-${patternUid}`} />

            <div className="relative z-10 flex min-h-[300px] flex-col p-6 sm:p-8">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <Badge
                  className="border-0 bg-black/20 capitalize text-white backdrop-blur-sm"
                  variant="secondary"
                >
                  {card.category}
                </Badge>
                <span
                  className={cn(
                    "flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider",
                    theme.accent,
                    "opacity-90"
                  )}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Answer
                </span>
              </div>

              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <p className="text-lg font-medium leading-relaxed text-white drop-shadow sm:text-xl">
                  {card.back}
                </p>
              </div>

              {hintText && isLearning && (
                <div
                  className="pointer-events-auto mt-4 rounded-xl border border-amber-300/30 bg-amber-950/40 p-3 text-left backdrop-blur-md"
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-200/90">
                    Remember
                  </p>
                  <p className="text-sm leading-relaxed text-amber-50/95">
                    {hintText}
                  </p>
                </div>
              )}

              <p
                className={cn(
                  "mt-4 text-center text-xs",
                  theme.accent,
                  "opacity-75"
                )}
              >
                Tap to flip back
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="icon"
          onClick={goPrev}
          disabled={currentIdx === 0}
          className="shrink-0"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="flex flex-1 flex-wrap justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              markUnknown();
            }}
            className="border-amber-300/60 text-amber-700 hover:bg-amber-500/10 dark:border-amber-700/50 dark:text-amber-400"
          >
            <X className="mr-1 h-4 w-4" /> Still learning
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              markKnown();
            }}
            className="border-emerald-300/60 text-emerald-700 hover:bg-emerald-500/10 dark:border-emerald-700/50 dark:text-emerald-400"
          >
            <Check className="mr-1 h-4 w-4" /> Got it
          </Button>
        </div>
        <Button
          variant="outline"
          size="icon"
          onClick={goNext}
          disabled={currentIdx === cards.length - 1}
          className="shrink-0"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
