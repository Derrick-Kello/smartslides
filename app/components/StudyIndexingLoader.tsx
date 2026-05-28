"use client";

import { useEffect, useState } from "react";
import { BookMarked, Brain, FileSearch, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

type Phase = "extract" | "index";

const STEPS_EXTRACT = [
  { id: "pdf", label: "Reading your PDF", icon: FileSearch },
  { id: "text", label: "Pulling text from every page", icon: BookMarked },
];

const STEPS_INDEX = [
  { id: "read", label: "Reading slide structure", icon: FileSearch },
  { id: "think", label: "Building a study index", icon: Brain },
  { id: "ctx", label: "Wiring context for your tutor", icon: Sparkles },
];

export function StudyIndexingLoader({
  phase,
  fileName,
}: {
  phase: Phase;
  fileName?: string;
}) {
  const steps = phase === "extract" ? STEPS_EXTRACT : STEPS_INDEX;
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    setActiveStep(0);
    const t = window.setInterval(() => {
      setActiveStep((i) => (i + 1) % steps.length);
    }, phase === "extract" ? 1400 : 1800);
    return () => window.clearInterval(t);
  }, [phase, steps.length]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md px-4">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-1/4 top-1/4 h-[420px] w-[420px] rounded-full bg-primary/15 blur-3xl animate-pulse" />
        <div className="absolute -right-1/4 bottom-1/4 h-[380px] w-[380px] rounded-full bg-violet-500/10 blur-3xl animate-pulse [animation-delay:400ms]" />
      </div>

      <Card className="relative w-full max-w-md border shadow-lg shadow-primary/5">
        <CardContent className="pt-8 pb-8 px-8">
          <div className="flex justify-center mb-6">
            <div className="relative">
              <div className="absolute inset-0 rounded-2xl bg-primary/20 blur-xl animate-pulse" />
              <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-violet-600 text-primary-foreground shadow-lg">
                <Sparkles className="h-8 w-8 animate-[spin_8s_linear_infinite]" />
              </div>
            </div>
          </div>

          <h2 className="text-center text-xl font-semibold tracking-tight">
            {phase === "extract" ? "Opening your slides" : "Studying your slides"}
          </h2>
          <p className="text-center text-sm text-muted-foreground mt-2 mb-8">
            {phase === "extract"
              ? "Extracting text so we can understand your deck."
              : "Indexing topics and key ideas so the chat knows your material inside out."}
            {fileName ? (
              <span className="block mt-1 font-medium text-foreground/80 truncate">
                {fileName}
              </span>
            ) : null}
          </p>

          <div className="space-y-3">
            {steps.map((step, i) => {
              const Icon = step.icon;
              const isActive = i === activeStep;
              return (
                <div
                  key={step.id}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all duration-500 ${
                    isActive
                      ? "border-primary/40 bg-primary/5 shadow-sm"
                      : "border-border/60 bg-muted/20 opacity-70"
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${isActive ? "animate-pulse" : ""}`} />
                  </div>
                  <p
                    className={`text-sm font-medium ${
                      isActive ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {step.label}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-8 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="study-indexing-progress h-full w-2/5 rounded-full bg-gradient-to-r from-primary via-violet-500 to-primary" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
