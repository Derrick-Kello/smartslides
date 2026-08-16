"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  FileText,
  Loader2,
  RefreshCw,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Material, MaterialStatus } from "@/lib/types";

const STAGE_LABELS: Record<MaterialStatus, string> = {
  queued: "Queued",
  extracting: "Reading the document",
  chunking: "Indexing sections",
  concepts: "Finding the concepts",
  relationships: "Mapping how they connect",
  questions: "Writing practice questions",
  completed: "Ready",
  failed: "Failed",
};

const MAX_BYTES = 50 * 1024 * 1024;

export function MaterialsPanel({
  courseId,
  materials: initial,
}: {
  courseId: string;
  materials: Material[];
}) {
  const router = useRouter();
  const [materials, setMaterials] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const processing = materials.some(
    (m) => m.status !== "completed" && m.status !== "failed"
  );

  // Poll only while something is actually in flight.
  useEffect(() => {
    if (!processing) return;
    const timer = setInterval(async () => {
      try {
        const response = await fetch(`/api/courses/${courseId}/materials`);
        if (!response.ok) return;
        const data = (await response.json()) as { materials: Material[] };
        setMaterials(data.materials);
        const stillGoing = data.materials.some(
          (m) => m.status !== "completed" && m.status !== "failed"
        );
        // The concept map only exists once ingestion lands, so refresh the
        // server-rendered dashboard around it.
        if (!stillGoing) router.refresh();
      } catch {
        /* transient, next tick will retry */
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [processing, courseId, router]);

  const retry = useCallback(
    async (material: Material) => {
      setRetrying(material.id);
      setError(null);
      try {
        const response = await fetch(`/api/materials/${material.id}/retry`, {
          method: "POST",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Retry failed");
        setMaterials((prev) =>
          prev.map((m) =>
            m.id === material.id
              ? { ...m, status: "extracting", progress: 0.1, error: null }
              : m
          )
        );
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Retry failed");
      } finally {
        setRetrying(null);
      }
    },
    []
  );

  const upload = useCallback(
    async (file: File) => {
      if (file.type !== "application/pdf") {
        setError("Only PDF files are supported right now.");
        return;
      }
      if (file.size > MAX_BYTES) {
        setError("That file is over the 50MB limit.");
        return;
      }

      setUploading(true);
      setError(null);
      try {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch(`/api/courses/${courseId}/materials`, {
          method: "POST",
          body,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Upload failed");
        setMaterials((prev) => [...prev, data.material]);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Upload failed");
      } finally {
        setUploading(false);
        if (inputRef.current) inputRef.current.value = "";
      }
    },
    [courseId]
  );

  return (
    <section aria-labelledby="materials" className="rounded-xl border bg-card">
      <div className="border-b px-5 py-3.5">
        <h2 id="materials" className="text-sm font-medium">
          Course material
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Read once, then reused for every explanation, question, and tutor answer.
        </p>
      </div>

      {materials.length > 0 && (
        <ul className="divide-y">
          {materials.map((material) => (
            <li key={material.id} className="flex items-center gap-3 px-5 py-3.5">
              <FileText
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{material.fileName}</p>
                <p className="mt-0.5 text-xs text-muted-foreground tnum">
                  {material.pageCount} pages · {STAGE_LABELS[material.status]}
                </p>
                {material.status !== "completed" && material.status !== "failed" && (
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-700"
                      style={{ width: `${Math.max(4, material.progress * 100)}%` }}
                    />
                  </div>
                )}
                {material.status === "failed" && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {material.error && (
                      <p className="text-xs text-destructive">{material.error}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => void retry(material)}
                      disabled={retrying === material.id}
                      className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      {retrying === material.id ? (
                        <Loader2
                          className="size-3 animate-spin"
                          aria-hidden
                        />
                      ) : (
                        <RefreshCw className="size-3" aria-hidden />
                      )}
                      Retry
                    </button>
                  </div>
                )}
              </div>
              <StatusIcon status={material.status} />
            </li>
          ))}
        </ul>
      )}

      <div className="p-5">
        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (file) void upload(file);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center transition-colors",
            dragging ? "border-primary bg-accent-soft" : "hover:bg-muted/50",
            uploading && "pointer-events-none opacity-60"
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            disabled={uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
            }}
          />
          {uploading ? (
            <>
              <Loader2
                className="size-5 animate-spin text-muted-foreground"
                aria-hidden
              />
              <p className="mt-2.5 text-sm">Reading your PDF</p>
            </>
          ) : (
            <>
              <Upload className="size-5 text-muted-foreground" aria-hidden />
              <p className="mt-2.5 text-sm font-medium">
                Drop a PDF here, or click to choose one
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Lecture slides, notes, or a textbook chapter. Up to 50MB.
              </p>
            </>
          )}
        </label>

        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

function StatusIcon({ status }: { status: MaterialStatus }) {
  if (status === "completed") {
    return (
      <span
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-mastery-mastered-soft text-mastery-mastered"
        title="Ready"
      >
        <Check className="size-3.5" aria-hidden />
        <span className="sr-only">Ready</span>
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive"
        title="Failed"
      >
        <AlertCircle className="size-3.5" aria-hidden />
        <span className="sr-only">Failed</span>
      </span>
    );
  }
  return (
    <Loader2
      className="size-4 shrink-0 animate-spin text-muted-foreground"
      aria-label="Processing"
    />
  );
}
