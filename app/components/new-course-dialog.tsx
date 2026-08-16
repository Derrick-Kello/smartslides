"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

const FIELD =
  "w-full rounded-md border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:border-ring";

export function NewCourseDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    if (!name) {
      setError("Give the course a name.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          code: String(form.get("code") ?? ""),
          level: String(form.get("level") ?? ""),
          examDate: String(form.get("examDate") ?? "") || null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not create the course");
      router.push(`/course/${data.course.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the course");
      setSubmitting(false);
    }
  }

  if (!open) {
    return (
      <Button size="lg" onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden />
        New course
      </Button>
    );
  }

  return (
    <div className="w-full max-w-md rounded-xl border bg-card p-5 text-left shadow-sm">
      <h2 className="font-medium">New course</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Only the name is required. The exam date shapes your study plan, so add
        it if you know it.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div>
          <label htmlFor="name" className="mb-1.5 block text-sm font-medium">
            Course name
          </label>
          <input
            id="name"
            name="name"
            autoFocus
            required
            className={FIELD}
            placeholder="Data Structures and Algorithms"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="code" className="mb-1.5 block text-sm font-medium">
              Code
            </label>
            <input id="code" name="code" className={FIELD} placeholder="CS301" />
          </div>
          <div>
            <label htmlFor="level" className="mb-1.5 block text-sm font-medium">
              Level
            </label>
            <input id="level" name="level" className={FIELD} placeholder="Year 3" />
          </div>
        </div>

        <div>
          <label htmlFor="examDate" className="mb-1.5 block text-sm font-medium">
            Exam date
          </label>
          <input id="examDate" name="examDate" type="date" className={FIELD} />
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex gap-2 pt-1">
          <Button type="submit" size="lg" disabled={submitting}>
            {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Create course
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="lg"
            onClick={() => setOpen(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
