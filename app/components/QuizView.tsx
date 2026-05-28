"use client";

import { useState, useEffect, useCallback } from "react";
import { ClipboardList, Link2, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FunLoader } from "./FunLoader";
import { QuizSession } from "./QuizSession";
import type { QuizQuestion } from "@/lib/quiz-types";

type Difficulty = "mixed" | "easy" | "medium" | "hard";

interface Props {
  slideText: string;
  questions: QuizQuestion[];
  setQuestions: (v: QuizQuestion[]) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}

function ShareQuizDialog({ questions }: { questions: QuizQuestion[] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyErr, setCopyErr] = useState<string | null>(null);

  const createLink = useCallback(async () => {
    setBusy(true);
    setErr(null);
    setUrl(null);
    try {
      const res = await fetch("/api/quiz/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questions }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create link");
      setUrl(typeof data.url === "string" ? data.url : null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }, [questions]);

  const copy = async () => {
    if (!url) return;
    setCopyErr(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyErr("Could not copy to clipboard");
    }
  };

  useEffect(() => {
    if (!open || url || busy || err) return;
    void createLink();
  }, [open, url, busy, err, createLink]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setUrl(null);
          setErr(null);
          setCopyErr(null);
          setCopied(false);
          setBusy(false);
        }
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <Link2 className="w-4 h-4 mr-1.5" />
        Share
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share this quiz</DialogTitle>
          <DialogDescription>
            Anyone with the link can take the same questions. Answers and
            explanations stay on their device.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {busy && !url && (
            <p className="text-sm text-muted-foreground text-center py-2">
              Creating link…
            </p>
          )}
          {url && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  readOnly
                  className="flex-1 rounded-md border bg-muted/50 px-3 py-2 text-xs"
                  value={url}
                />
                <Button type="button" size="icon" variant="outline" onClick={() => void copy()}>
                  {copied ? (
                    <Check className="w-4 h-4 text-green-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </Button>
              </div>
              {copyErr && (
                <p className="text-sm text-destructive">{copyErr}</p>
              )}
            </div>
          )}
          {err && !busy && (
            <div className="space-y-2">
              <p className="text-sm text-destructive">{err}</p>
              <Button
                className="w-full"
                variant="outline"
                size="sm"
                onClick={() => {
                  setErr(null);
                  void createLink();
                }}
              >
                Try again
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function QuizView({
  slideText,
  questions,
  setQuestions,
  loading,
  setLoading,
}: Props) {
  const [quizRunId, setQuizRunId] = useState(0);
  const [difficulty, setDifficulty] = useState<Difficulty>("mixed");
  const [questionCount, setQuestionCount] = useState(10);

  const generateQuiz = async () => {
    setLoading(true);
    setQuestions([]);
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: slideText, difficulty, count: questionCount }),
      });
      if (!res.ok) throw new Error("Quiz generation failed");
      const data = await res.json();
      if (!data.questions?.length) throw new Error("No questions");
      setQuestions(data.questions);
      setQuizRunId((id) => id + 1);
    } catch {
      // leave empty
    } finally {
      setLoading(false);
    }
  };

  if (questions.length === 0 && !loading) {
    return (
      <div className="max-w-lg mx-auto space-y-4">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">Generate Quiz</h2>
        </div>
        <Card>
          <CardContent className="pt-6 space-y-6">
            <div>
              <label className="text-sm font-medium mb-2 block">Difficulty</label>
              <div className="grid grid-cols-4 gap-2">
                {(["mixed", "easy", "medium", "hard"] as Difficulty[]).map((d) => (
                  <Button
                    key={d}
                    variant={difficulty === d ? "default" : "outline"}
                    size="sm"
                    className="capitalize"
                    onClick={() => setDifficulty(d)}
                  >
                    {d}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Questions</label>
              <div className="grid grid-cols-4 gap-2">
                {[5, 10, 15, 20].map((n) => (
                  <Button
                    key={n}
                    variant={questionCount === n ? "default" : "outline"}
                    size="sm"
                    onClick={() => setQuestionCount(n)}
                  >
                    {n}
                  </Button>
                ))}
              </div>
            </div>
            <Button onClick={() => void generateQuiz()} className="w-full">
              Generate Quiz
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (loading) {
    return (
      <FunLoader
        subtitle={`Creating ${questionCount} questions at ${difficulty} difficulty`}
      />
    );
  }

  return (
    <QuizSession
      key={quizRunId}
      questions={questions}
      onRegenerate={() => void generateQuiz()}
      headerSlot={
        <div className="flex justify-end">
          <ShareQuizDialog questions={questions} />
        </div>
      }
    />
  );
}
