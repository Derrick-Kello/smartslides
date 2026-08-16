"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SessionMode } from "@/lib/types";

export function StartSessionButton({
  courseId,
  mode,
  conceptId,
  label,
  variant = "default",
  className,
}: {
  courseId: string;
  mode: SessionMode;
  conceptId?: string;
  label: string;
  variant?: "default" | "outline";
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/courses/${courseId}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, conceptId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not start a session");
      router.push(`/course/${courseId}/study/${data.session.id}`);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not start a session"
      );
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <Button
        size="lg"
        variant={variant}
        onClick={start}
        disabled={busy}
        className={className}
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Play className="size-4" aria-hidden />
        )}
        {label}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
