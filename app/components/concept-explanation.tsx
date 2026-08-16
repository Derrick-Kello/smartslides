"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Markdown } from "./markdown";
import { cn } from "@/lib/utils";
import type { Explanation } from "@/lib/types";

/**
 * Layered explanation.
 *
 * Generated on first view and cached server side, so this shows a real loading
 * state the first time and is instant afterwards. Every layer stands alone,
 * which is why they are tabs rather than one long page.
 */
export function ConceptExplanation({ conceptId }: { conceptId: string }) {
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState("beginner");

  useEffect(() => {
    let cancelled = false;
    setExplanation(null);
    setError(null);

    (async () => {
      try {
        const response = await fetch(`/api/concepts/${conceptId}`);
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) throw new Error(data.error ?? "Could not load this");
        setExplanation(data.explanation as Explanation);
      } catch (caught) {
        if (!cancelled) {
          setError(
            caught instanceof Error ? caught.message : "Could not load this"
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conceptId]);

  if (error) {
    return (
      <div className="rounded-xl border border-dashed px-5 py-10 text-center">
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      </div>
    );
  }

  if (!explanation) {
    return (
      <div className="rounded-xl border px-5 py-14 text-center">
        <Loader2
          className="mx-auto size-5 animate-spin text-muted-foreground"
          aria-hidden
        />
        <p className="mt-3 text-sm text-muted-foreground">
          Writing an explanation from your material
        </p>
      </div>
    );
  }

  const layers = [
    { key: "beginner", label: "The idea", body: explanation.beginner },
    { key: "technical", label: "Precisely", body: explanation.technical },
    { key: "example", label: "Worked through", body: explanation.workedExample },
    { key: "application", label: "Why it matters", body: explanation.application },
    { key: "contrast", label: "What it is not", body: explanation.contrast },
  ].filter((layer) => layer.body?.trim());

  const current = layers.find((l) => l.key === active) ?? layers[0];

  return (
    <div>
      <div
        role="tablist"
        aria-label="Explanation layers"
        className="flex flex-wrap gap-1 border-b"
      >
        {layers.map((layer) => (
          <button
            key={layer.key}
            role="tab"
            type="button"
            aria-selected={current?.key === layer.key}
            onClick={() => setActive(layer.key)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm transition-colors",
              current?.key === layer.key
                ? "border-primary font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {layer.label}
          </button>
        ))}
      </div>

      {current && (
        <div role="tabpanel" className="pt-5">
          <Markdown content={current.body} className="max-w-[62ch]" />
        </div>
      )}
    </div>
  );
}
