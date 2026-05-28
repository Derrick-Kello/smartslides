"use client";

import {
  useState,
  useCallback,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
} from "react";
import {
  Presentation,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ZoomIn,
  ZoomOut,
  FileWarning,
  Maximize2,
  Minimize2,
  Sparkles,
  Highlighter,
  Loader2,
  Trash2,
  MessageCircle,
  X,
  Search,
} from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { cn } from "@/lib/utils";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

export interface SlidesDeckViewProps {
  pdfFile: File;
  fileName: string;
  reportedPageCount: number;
  slideText: string;
}

const ZOOM_STEPS = [0.75, 1, 1.25, 1.5, 2] as const;

const HIGHLIGHT_SWATCHES: { color: string; label: string }[] = [
  { color: "rgba(250, 204, 21, 0.42)", label: "Yellow" },
  { color: "rgba(74, 222, 128, 0.42)", label: "Green" },
  { color: "rgba(96, 165, 250, 0.42)", label: "Blue" },
  { color: "rgba(244, 114, 182, 0.42)", label: "Pink" },
];

type PctRect = { left: number; top: number; width: number; height: number };

type PageHighlight = {
  id: string;
  page: number;
  color: string;
  rects: PctRect[];
};

type ActiveSelection = {
  text: string;
  page: number;
  rects: PctRect[];
};

type ToolbarAnchor = { x: number; y: number; selectionTop: number };

function isArrowNavBlockedTarget(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.closest("[contenteditable=true]")) return true;
  return false;
}

function rangeToPctRects(range: Range, container: HTMLElement): PctRect[] {
  const cr = container.getBoundingClientRect();
  if (cr.width < 1 || cr.height < 1) return [];
  const out: PctRect[] = [];
  for (const r of Array.from(range.getClientRects())) {
    if (r.width < 1 || r.height < 1) continue;
    out.push({
      left: ((r.left - cr.left) / cr.width) * 100,
      top: ((r.top - cr.top) / cr.height) * 100,
      width: (r.width / cr.width) * 100,
      height: (r.height / cr.height) * 100,
    });
  }
  return out;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

/** Same page boundaries as DataTableView — maps extracted text to 1-based page indexes. */
function splitSlideTextByPages(
  slideText: string,
  pageCount: number
): { page: number; text: string }[] {
  let splits = slideText.split(/\f|\n{4,}|(?=\n\s*(?:Slide|Page)\s*\d)/i);
  if (splits.length < 2) {
    const chunkSize = Math.ceil(slideText.length / Math.max(pageCount, 1));
    splits = [];
    for (let i = 0; i < slideText.length; i += chunkSize) {
      splits.push(slideText.slice(i, i + chunkSize));
    }
  }
  return splits
    .map((text, i) => ({ page: i + 1, text: text.trim() }))
    .filter((p) => p.text.length > 0);
}

/** Plain number or "page 3" / "p12" → page index; otherwise null (use word search). */
function parsePageJump(query: string): number | null {
  const t = query.trim();
  if (!t) return null;
  if (/^\d+$/.test(t)) {
    const n = parseInt(t, 10);
    return Number.isFinite(n) ? n : null;
  }
  const m = t.match(/^p(?:age)?\.?\s*#?\s*(\d+)\s*$/i);
  if (m) return parseInt(m[1], 10);
  return null;
}

export function SlidesDeckView({
  pdfFile,
  fileName,
  reportedPageCount,
  slideText,
}: SlidesDeckViewProps) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [zoomIndex, setZoomIndex] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mainWidth, setMainWidth] = useState(720);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [highlights, setHighlights] = useState<PageHighlight[]>([]);
  const [activeSelection, setActiveSelection] = useState<ActiveSelection | null>(
    null
  );
  const [toolbarAnchor, setToolbarAnchor] = useState<ToolbarAnchor | null>(null);
  const [highlightMenuOpen, setHighlightMenuOpen] = useState(false);
  /** Inline AI panel (Ctrl+I–style), not full-screen */
  const [inlineAiOpen, setInlineAiOpen] = useState(false);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [slideSearchQuery, setSlideSearchQuery] = useState("");

  const mainScrollRef = useRef<HTMLDivElement>(null);
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const pageWrapRef = useRef<HTMLDivElement>(null);
  const inlineWidgetRef = useRef<HTMLDivElement>(null);

  const zoom = ZOOM_STEPS[zoomIndex];
  const pageWidth = Math.max(240, Math.floor(mainWidth * zoom));

  const highlightsOnPage = highlights.filter((h) => h.page === page);

  const pageTextChunks = useMemo(() => {
    const count = numPages ?? reportedPageCount;
    return splitSlideTextByPages(slideText, count);
  }, [slideText, numPages, reportedPageCount]);

  const parsedJumpPage = useMemo(
    () => parsePageJump(slideSearchQuery),
    [slideSearchQuery]
  );

  const wordMatchPages = useMemo(() => {
    const q = slideSearchQuery.trim();
    if (q.length < 2) return [];
    if (parsePageJump(q) !== null) return [];
    const low = q.toLowerCase();
    return pageTextChunks
      .filter((p) => p.text.toLowerCase().includes(low))
      .map((p) => p.page);
  }, [slideSearchQuery, pageTextChunks]);

  const jumpOutOfRange =
    parsedJumpPage !== null &&
    numPages != null &&
    (parsedJumpPage < 1 || parsedJumpPage > numPages);

  const runSlideSearch = useCallback(() => {
    if (!numPages) return;
    const jump = parsePageJump(slideSearchQuery);
    if (jump !== null && jump >= 1 && jump <= numPages) {
      setPage(jump);
      setSlideSearchQuery("");
      return;
    }
    const q = slideSearchQuery.trim();
    if (q.length < 2 || jump !== null) return;
    const low = q.toLowerCase();
    const hits = pageTextChunks
      .filter((p) => p.text.toLowerCase().includes(low))
      .map((p) => p.page);
    if (hits.length > 0) setPage(hits[0]);
  }, [numPages, slideSearchQuery, pageTextChunks]);

  const updateToolbarAnchor = useCallback(() => {
    if (!activeSelection || activeSelection.page !== page) {
      setToolbarAnchor(null);
      return;
    }
    const wrap = pageWrapRef.current;
    if (!wrap) {
      setToolbarAnchor(null);
      return;
    }
    const wr = wrap.getBoundingClientRect();
    let maxBottom = 0;
    let minTop = Infinity;
    let sumCx = 0;
    let n = 0;
    for (const r of activeSelection.rects) {
      const top = wr.top + (r.top / 100) * wr.height;
      const bottom = wr.top + ((r.top + r.height) / 100) * wr.height;
      const cx = wr.left + ((r.left + r.width / 2) / 100) * wr.width;
      minTop = Math.min(minTop, top);
      if (bottom >= maxBottom) maxBottom = bottom;
      sumCx += cx;
      n += 1;
    }
    const cx = n ? sumCx / n : wr.left + wr.width / 2;
    const margin = 8;
    const x = clamp(cx, margin, window.innerWidth - margin);
    const y = clamp(maxBottom + margin, margin, window.innerHeight - margin);
    const selTop = Number.isFinite(minTop) ? minTop : maxBottom;
    setToolbarAnchor({ x, y, selectionTop: selTop });
  }, [activeSelection, page]);

  useLayoutEffect(() => {
    updateToolbarAnchor();
  }, [updateToolbarAnchor, pageWidth, zoomIndex]);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const onScroll = () => updateToolbarAnchor();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [updateToolbarAnchor]);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el || !numPages) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      setMainWidth(Math.max(280, Math.floor(w - 48)));
    };
    measure();
    const ro = new ResizeObserver(() => {
      measure();
      updateToolbarAnchor();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [numPages, updateToolbarAnchor]);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [page]);

  useEffect(() => {
    setActiveSelection(null);
    setToolbarAnchor(null);
    setHighlightMenuOpen(false);
    setInlineAiOpen(false);
    window.getSelection()?.removeAllRanges();
  }, [page]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === fullscreenRef.current);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (mainScrollRef.current?.contains(t)) return;
      if (inlineWidgetRef.current?.contains(t)) return;
      setActiveSelection(null);
      setToolbarAnchor(null);
      setHighlightMenuOpen(false);
      setInlineAiOpen(false);
      window.getSelection()?.removeAllRanges();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (inlineAiOpen) {
        setInlineAiOpen(false);
        setAiLoading(false);
        return;
      }
      if (highlightMenuOpen) {
        setHighlightMenuOpen(false);
        return;
      }
      if (!activeSelection) return;
      if (isArrowNavBlockedTarget(e.target)) return;
      setActiveSelection(null);
      setToolbarAnchor(null);
      window.getSelection()?.removeAllRanges();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeSelection, inlineAiOpen, highlightMenuOpen]);

  const toggleFullscreen = useCallback(async () => {
    const el = fullscreenRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  const onDocumentLoadSuccess = useCallback((loaded: PDFDocumentProxy) => {
    setNumPages(loaded.numPages);
    setLoadError(null);
    setPage(1);
  }, []);

  const onDocumentLoadError = useCallback((err: unknown) => {
    console.error(err);
    const message =
      err instanceof Error ? err.message : typeof err === "string" ? err : null;
    setLoadError(message || "Could not open this PDF.");
    setNumPages(null);
  }, []);

  const goPrev = () => setPage((p) => Math.max(1, p - 1));
  const goNext = () =>
    setPage((p) => Math.min(numPages ?? p, p + 1));

  useEffect(() => {
    if (!numPages || loadError) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isArrowNavBlockedTarget(e.target)) return;

      e.preventDefault();
      if (e.key === "ArrowUp") {
        setPage((p) => Math.max(1, p - 1));
      } else {
        setPage((p) => Math.min(numPages, p + 1));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [numPages, loadError]);

  const zoomIn = () =>
    setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1));
  const zoomOut = () => setZoomIndex((i) => Math.max(0, i - 1));

  const handleViewerMouseUp = useCallback(() => {
    requestAnimationFrame(() => {
      const sel = window.getSelection();
      const wrap = pageWrapRef.current;
      if (!wrap) return;

      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        return;
      }

      const range = sel.getRangeAt(0);
      if (!wrap.contains(range.commonAncestorContainer)) {
        return;
      }

      const text = sel.toString().replace(/\s+/g, " ").trim();
      if (text.length < 2) {
        return;
      }

      const rects = rangeToPctRects(range, wrap);
      if (rects.length === 0) {
        return;
      }

      setAiAnswer(null);
      setAiError(null);
      setInlineAiOpen(false);
      setHighlightMenuOpen(false);
      setActiveSelection({ text, page, rects });
    });
  }, [page]);

  useLayoutEffect(() => {
    if (activeSelection) {
      updateToolbarAnchor();
    }
  }, [activeSelection, updateToolbarAnchor]);

  const addHighlight = useCallback((color: string) => {
    setActiveSelection((cur) => {
      if (!cur) return cur;
      setHighlights((prev) => [
        ...prev,
        {
          id:
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `h-${Date.now()}`,
          page: cur.page,
          color,
          rects: cur.rects,
        },
      ]);
      window.getSelection()?.removeAllRanges();
      setHighlightMenuOpen(false);
      return null;
    });
    setToolbarAnchor(null);
  }, []);

  const runSlideAi = useCallback(async () => {
    if (!activeSelection) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/slide-selection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slideText,
          selectedText: activeSelection.text,
          question: aiQuestion.trim(),
          pageNumber: activeSelection.page,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Request failed");
      }
      setAiAnswer(data.reply as string);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "Something went wrong");
      setAiAnswer(null);
    } finally {
      setAiLoading(false);
    }
  }, [activeSelection, aiQuestion, slideText]);

  const clearHighlightsOnPage = useCallback(() => {
    setHighlights((prev) => prev.filter((h) => h.page !== page));
  }, [page]);

  const openInlineAi = useCallback(() => {
    setHighlightMenuOpen(false);
    setInlineAiOpen(true);
    setAiAnswer(null);
    setAiError(null);
  }, []);

  const closeInlineAi = useCallback(() => {
    setInlineAiOpen(false);
    setAiLoading(false);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "i") return;
      if (!activeSelection || !toolbarAnchor) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (
        isArrowNavBlockedTarget(e.target) &&
        !el?.closest("[data-slide-inline-ai]")
      ) {
        return;
      }
      e.preventDefault();
      setHighlightMenuOpen(false);
      setInlineAiOpen(true);
      setAiAnswer(null);
      setAiError(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeSelection, toolbarAnchor]);

  const panelPlacement = useMemo(() => {
    if (!toolbarAnchor) return null;
    const estOpenH = 360;
    const margin = 10;
    const open = inlineAiOpen;
    const needH = open ? estOpenH : 52;
    const belowFits = toolbarAnchor.y + needH <= window.innerHeight - margin;
    const aboveFits =
      toolbarAnchor.selectionTop > needH + margin;

    if (!belowFits && aboveFits) {
      return {
        left: toolbarAnchor.x,
        bottom: window.innerHeight - toolbarAnchor.selectionTop + margin,
        top: undefined as number | undefined,
        transform: "translateX(-50%)" as const,
      };
    }
    return {
      left: toolbarAnchor.x,
      top: toolbarAnchor.y,
      bottom: undefined as number | undefined,
      transform: "translateX(-50%)" as const,
    };
  }, [toolbarAnchor, inlineAiOpen]);

  return (
    <div
      ref={fullscreenRef}
      className={cn(
        "flex min-h-0 flex-col gap-4",
        isFullscreen &&
          "box-border h-full max-h-[100dvh] w-full overflow-hidden bg-background p-4 sm:p-5"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Presentation className="h-5 w-5 shrink-0 text-primary" />
          <h2 className="text-lg font-semibold truncate">Original PDF</h2>
          <Badge variant="secondary" className="shrink-0 tabular-nums">
            {numPages != null
              ? `${numPages} pages`
              : `~${reportedPageCount} pages`}
          </Badge>
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <p className="text-xs text-muted-foreground truncate max-w-[min(100%,200px)] sm:max-w-md">
            {fileName}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            title={isFullscreen ? "Exit fullscreen (Esc)" : "Fullscreen"}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Exit</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Fullscreen</span>
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 shrink-0 rounded-xl border border-border/80 bg-card/60 px-3 py-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative flex min-w-[min(100%,240px)] max-w-md flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-2.5 h-4 w-4 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={slideSearchQuery}
            onChange={(e) => setSlideSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                runSlideSearch();
              }
            }}
            placeholder="Page #, page 4, or search words…"
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            disabled={!numPages || !!loadError}
            aria-label="Search slides by page or text"
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="shrink-0"
          onClick={runSlideSearch}
          disabled={!numPages || !!loadError}
        >
          Go
        </Button>
        {parsedJumpPage !== null && numPages && !jumpOutOfRange && (
          <p className="text-xs text-muted-foreground">
            Opens page {parsedJumpPage}
          </p>
        )}
        {jumpOutOfRange && (
          <p className="text-xs text-destructive">
            No page {parsedJumpPage} (1–{numPages})
          </p>
        )}
        {wordMatchPages.length > 0 && (
          <div className="flex max-w-full flex-wrap items-center gap-1.5 sm:ml-1">
            <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Pages
            </span>
            {wordMatchPages.map((p) => (
              <Badge
                key={p}
                variant={p === page ? "default" : "secondary"}
                className="cursor-pointer tabular-nums text-xs hover:opacity-90"
                role="button"
                tabIndex={0}
                onClick={() => setPage(p)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setPage(p);
                  }
                }}
              >
                {p}
              </Badge>
            ))}
          </div>
        )}
        {slideSearchQuery.trim().length >= 2 &&
          parsePageJump(slideSearchQuery) === null &&
          wordMatchPages.length === 0 &&
          numPages && (
            <p className="w-full text-xs text-muted-foreground sm:w-auto">
              No matches in extracted slide text
            </p>
          )}
      </div>

      {loadError && (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <FileWarning className="h-5 w-5 shrink-0 text-destructive" />
          <div>
            <p className="font-medium text-destructive">Could not display PDF</p>
            <p className="text-muted-foreground mt-1">{loadError}</p>
          </div>
        </div>
      )}

      <Document
        file={pdfFile}
        onLoadSuccess={onDocumentLoadSuccess}
        onLoadError={onDocumentLoadError}
        className="flex min-h-0 flex-1 flex-col"
      >
        {!numPages && !loadError && (
          <div className="rounded-xl border bg-muted/40 p-10 text-center text-sm text-muted-foreground">
            Opening PDF…
          </div>
        )}
        {numPages && !loadError ? (
          <div
            className={cn(
              "grid min-h-0 grid-cols-1 gap-4 lg:grid-cols-[200px_1fr] lg:gap-5",
              isFullscreen &&
                "min-h-0 flex-1 lg:max-h-none lg:grid-rows-1 lg:items-stretch [align-content:stretch]"
            )}
          >
            <div
              className={cn(
                "flex min-h-0 flex-col gap-2 lg:max-h-[min(calc(100dvh-220px),820px)]",
                isFullscreen && "lg:max-h-none lg:min-h-0 lg:flex-1"
              )}
            >
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground shrink-0">
                Pages
              </p>
              <ScrollArea
                className={cn(
                  "h-[200px] rounded-xl border bg-muted/20 lg:h-full",
                  isFullscreen && "min-h-0 lg:min-h-0 lg:flex-1"
                )}
              >
                <div className="space-y-2 p-2">
                  {Array.from({ length: numPages! }, (_, i) => {
                    const n = i + 1;
                    const active = n === page;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setPage(n)}
                        className={cn(
                          "relative w-full overflow-hidden rounded-lg border bg-background transition-shadow",
                          active
                            ? "ring-2 ring-primary ring-offset-2 ring-offset-background shadow-md"
                            : "opacity-90 hover:opacity-100 hover:shadow-sm"
                        )}
                      >
                        <span className="absolute left-1.5 top-1.5 z-10 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums shadow-sm">
                          {n}
                        </span>
                        <Page
                          pageNumber={n}
                          width={168}
                          renderTextLayer={false}
                          renderAnnotationLayer={false}
                          className="!bg-white"
                        />
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            </div>

            <div
              className={cn(
                "flex min-h-0 min-w-0 flex-col rounded-2xl border bg-gradient-to-b from-muted/40 to-background shadow-inner",
                isFullscreen && "min-h-0 flex-1"
              )}
            >
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-card/80 px-3 py-2 backdrop-blur-sm">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={goPrev}
                    disabled={page <= 1}
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="min-w-[5.5rem] text-center text-xs tabular-nums text-muted-foreground">
                    {page} / {numPages}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={goNext}
                    disabled={page >= numPages!}
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={zoomOut}
                    disabled={zoomIndex <= 0}
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </Button>
                  <span className="w-12 text-center text-xs tabular-nums text-muted-foreground">
                    {Math.round(zoom * 100)}%
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={zoomIn}
                    disabled={zoomIndex >= ZOOM_STEPS.length - 1}
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 gap-1 px-2 text-xs text-muted-foreground"
                    onClick={clearHighlightsOnPage}
                    disabled={highlightsOnPage.length === 0}
                    title="Remove colored highlights on this page"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Highlights</span>
                  </Button>
                  {isFullscreen && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="ml-1 h-8 gap-1 px-2"
                      onClick={toggleFullscreen}
                      aria-label="Exit fullscreen"
                    >
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline text-xs">Exit full</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="relative min-h-0 flex-1 overflow-hidden">
                <div
                  ref={mainScrollRef}
                  onMouseUp={handleViewerMouseUp}
                  className="pdf-slide-viewer absolute inset-0 overflow-auto p-4 lg:p-6"
                >
                  <div className="flex justify-center">
                    <div
                      ref={pageWrapRef}
                      className="relative inline-block rounded-lg shadow-lg ring-1 ring-black/5"
                    >
                      <Page
                        pageNumber={page}
                        width={pageWidth}
                        className="!bg-white"
                      />
                      {highlightsOnPage.map((h) =>
                        h.rects.map((r, i) => (
                          <div
                            key={`${h.id}-${i}`}
                            className="pointer-events-none absolute z-[1] rounded-[1px]"
                            style={{
                              left: `${r.left}%`,
                              top: `${r.top}%`,
                              width: `${r.width}%`,
                              height: `${r.height}%`,
                              backgroundColor: h.color,
                              mixBlendMode: "multiply",
                            }}
                            aria-hidden
                          />
                        ))
                      )}
                      {activeSelection && activeSelection.page === page
                        ? activeSelection.rects.map((r, i) => (
                            <div
                              key={`sel-${i}`}
                              className="pointer-events-none absolute z-[2] rounded-[1px] ring-1 ring-primary/60"
                              style={{
                                left: `${r.left}%`,
                                top: `${r.top}%`,
                                width: `${r.width}%`,
                                height: `${r.height}%`,
                                backgroundColor:
                                  "color-mix(in oklab, var(--primary) 22%, transparent)",
                              }}
                              aria-hidden
                            />
                          ))
                        : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </Document>

      {activeSelection && toolbarAnchor && panelPlacement && (
        <div
          ref={inlineWidgetRef}
          data-slide-inline-ai
          role={inlineAiOpen ? "dialog" : undefined}
          aria-label={inlineAiOpen ? "Inline AI about selection" : undefined}
          className={cn(
            "fixed z-[100] border bg-popover/98 shadow-2xl backdrop-blur-md",
            inlineAiOpen
              ? "flex w-[min(92vw,22rem)] max-h-[min(58dvh,440px)] flex-col gap-2 overflow-hidden rounded-xl p-2.5"
              : "flex flex-row items-center gap-0.5 rounded-full p-1"
          )}
          style={{
            left: panelPlacement.left,
            transform: panelPlacement.transform,
            ...(panelPlacement.top !== undefined
              ? { top: panelPlacement.top }
              : {}),
            ...(panelPlacement.bottom !== undefined
              ? { bottom: panelPlacement.bottom }
              : {}),
          }}
        >
          {inlineAiOpen ? (
            <>
              <div className="flex shrink-0 items-center gap-1 border-b border-border/60 pb-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  onClick={closeInlineAi}
                  aria-label="Minimize"
                  title="Minimize"
                >
                  <ChevronUp className="h-4 w-4" />
                </Button>
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="truncate text-xs font-semibold">
                    Ask about selection
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
                  onClick={() => {
                    setActiveSelection(null);
                    setToolbarAnchor(null);
                    setInlineAiOpen(false);
                    setHighlightMenuOpen(false);
                    window.getSelection()?.removeAllRanges();
                  }}
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
                <p className="line-clamp-3 rounded-md border bg-muted/40 px-2 py-1.5 text-[11px] leading-snug text-muted-foreground">
                  {activeSelection.text}
                </p>
                <textarea
                  rows={2}
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                  placeholder="Optional question…"
                  className="w-full resize-none rounded-md border border-input bg-background px-2.5 py-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button
                  type="button"
                  size="sm"
                  className="h-8 w-full gap-1.5 text-xs"
                  disabled={aiLoading}
                  onClick={runSlideAi}
                >
                  {aiLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Get answer
                </Button>
                {aiError && (
                  <p className="text-[11px] text-destructive">{aiError}</p>
                )}
                {aiAnswer && (
                  <div className="rounded-md border bg-muted/30 p-2 text-xs">
                    <MarkdownRenderer content={aiAnswer} />
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-9 w-9 rounded-full"
                onClick={openInlineAi}
                aria-label="Ask AI (⌘I / Ctrl+I)"
                title="Ask AI"
              >
                <MessageCircle className="h-4 w-4" />
              </Button>
              <div className="relative">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-9 w-9 rounded-full"
                  onClick={() => setHighlightMenuOpen((o) => !o)}
                  aria-label="Highlight"
                  title="Highlight"
                >
                  <Highlighter className="h-4 w-4" />
                </Button>
                {highlightMenuOpen && (
                  <div
                    className={cn(
                      "absolute z-[110] flex gap-1.5 rounded-xl border bg-popover p-2 shadow-xl",
                      panelPlacement.bottom !== undefined
                        ? "left-1/2 top-full mt-2 -translate-x-1/2"
                        : "bottom-full left-1/2 mb-2 -translate-x-1/2"
                    )}
                  >
                    {HIGHLIGHT_SWATCHES.map(({ color, label }) => (
                      <button
                        key={label}
                        type="button"
                        title={label}
                        aria-label={`${label} highlight`}
                        onClick={() => addHighlight(color)}
                        className="h-8 w-8 shrink-0 rounded-lg border border-border/60 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
