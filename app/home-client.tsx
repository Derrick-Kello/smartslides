"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Upload,
  Brain,
  FileText,
  MessageSquare,
  ClipboardList,
  Layers,
  Network,
  Presentation,
  Table2,
  Sparkles,
  Loader2,
  Plus,
  BookOpen,
  History,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useRotatingWord } from "./components/FunLoader";
import { StudyIndexingLoader } from "./components/StudyIndexingLoader";
import { AnalysisView } from "./components/AnalysisView";
import { SummaryView } from "./components/SummaryView";
import { ChatView } from "./components/ChatView";
import { QuizView } from "./components/QuizView";
import { FlashcardsView } from "./components/FlashcardsView";
import { MindMapView } from "./components/MindMapView";
import { DataTableView } from "./components/DataTableView";
import type { QuizQuestion } from "@/lib/quiz-types";
import { isValidQuizQuestions } from "@/lib/quiz-types";
import { cn } from "@/lib/utils";

const SlidesDeckView = dynamic(
  () =>
    import("./components/SlidesDeckView").then((m) => ({
      default: m.SlidesDeckView,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[min(400px,calc(100dvh-200px))] items-center justify-center rounded-2xl border bg-muted/30">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    ),
  }
);

const LAST_STUDY_KEY = "smartslides-last-study-id";

type Tab =
  | "analysis"
  | "summary"
  | "chat"
  | "quiz"
  | "flashcards"
  | "mindmap"
  | "slides"
  | "datatable";

interface SlideData {
  text: string;
  pageCount: number;
  fileName: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface Flashcard {
  id: number;
  front: string;
  back: string;
  category: string;
  page_reference: string;
  study_hint?: string;
}

interface MindMapNode {
  id: string;
  label: string;
  children: MindMapNode[];
}

interface MindMapData {
  title: string;
  nodes: MindMapNode[];
}

interface StudyListItem {
  id: string;
  fileName: string;
  pageCount: number;
  updatedAt: string;
}

interface StudyApiPayload {
  id: string;
  fileName: string;
  pageCount: number;
  slideText: string;
  studyIndex: string;
  quickSummary: string;
  chatMessages: ChatMessage[];
  analysis: string | null;
  summaries: Record<string, string>;
  quizQuestions: QuizQuestion[];
  flashcards: Flashcard[];
  mindmap: unknown | null;
  hasPdf: boolean;
}

const TABS: { id: Tab; label: string; icon: typeof Brain; group: "ai" | "tools" }[] = [
  { id: "analysis", label: "Analysis", icon: Brain, group: "ai" },
  { id: "summary", label: "Summary", icon: FileText, group: "ai" },
  { id: "chat", label: "Chat", icon: MessageSquare, group: "ai" },
  { id: "quiz", label: "Quiz", icon: ClipboardList, group: "ai" },
  { id: "flashcards", label: "Flashcards", icon: Layers, group: "ai" },
  { id: "mindmap", label: "Mind Map", icon: Network, group: "ai" },
  { id: "slides", label: "Slides", icon: Presentation, group: "tools" },
  { id: "datatable", label: "Data Table", icon: Table2, group: "tools" },
];

function isMindMapData(v: unknown): v is MindMapData {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return typeof o.title === "string" && Array.isArray(o.nodes);
}

export function HomeClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const studyParam = searchParams.get("study");

  const [slideData, setSlideData] = useState<SlideData | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [studyIndex, setStudyIndex] = useState("");
  const [activeTab, setActiveTab] = useState<Tab>("chat");
  const [uploading, setUploading] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [workspaceBusy, setWorkspaceBusy] = useState(true);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const funWord = useRotatingWord();

  const [studyList, setStudyList] = useState<StudyListItem[]>([]);

  const [analysis, setAnalysis] = useState<string | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  const [summaries, setSummaries] = useState<Record<string, string>>({});
  const [activeSummaryType, setActiveSummaryType] = useState<
    "quick" | "detailed" | "exam-prep"
  >("quick");
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizLoading, setQuizLoading] = useState(false);

  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [flashcardsLoading, setFlashcardsLoading] = useState(false);

  const [mindmap, setMindmap] = useState<MindMapData | null>(null);
  const [mindmapLoading, setMindmapLoading] = useState(false);

  const [allowPersist, setAllowPersist] = useState(false);
  const persistSkipRef = useRef(true);
  const hydrateGenRef = useRef(0);

  const refreshStudyList = useCallback(async () => {
    try {
      const lr = await fetch("/api/studies");
      if (!lr.ok) return;
      const lj = (await lr.json()) as { studies?: StudyListItem[] };
      setStudyList(lj.studies ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  const applyStudyPayload = useCallback(async (study: StudyApiPayload) => {
    setSlideData({
      text: study.slideText,
      pageCount: study.pageCount,
      fileName: study.fileName,
    });
    setStudyIndex(study.studyIndex ?? "");
    setAnalysis(study.analysis);
    const merged: Record<string, string> = {
      ...(study.summaries && typeof study.summaries === "object" ? study.summaries : {}),
    };
    if (study.quickSummary?.trim()) {
      merged.quick = study.quickSummary;
    }
    setSummaries(merged);
    setChatMessages(Array.isArray(study.chatMessages) ? study.chatMessages : []);
    setQuizQuestions(
      isValidQuizQuestions(study.quizQuestions) ? study.quizQuestions : []
    );
    setFlashcards(Array.isArray(study.flashcards) ? study.flashcards : []);
    setMindmap(isMindMapData(study.mindmap) ? study.mindmap : null);

    setAnalysisLoading(false);
    setSummaryLoading(false);
    setQuizLoading(false);
    setFlashcardsLoading(false);
    setMindmapLoading(false);

    if (study.hasPdf) {
      try {
        const fr = await fetch(`/api/study/${study.id}/file`);
        if (fr.ok) {
          const blob = await fr.blob();
          setPdfFile(
            new File([blob], study.fileName, { type: "application/pdf" })
          );
        } else {
          setPdfFile(null);
        }
      } catch {
        setPdfFile(null);
      }
    } else {
      setPdfFile(null);
    }
  }, []);

  useEffect(() => {
    const gen = ++hydrateGenRef.current;

    async function run() {
      setWorkspaceBusy(true);
      persistSkipRef.current = true;
      setAllowPersist(false);

      try {
        let id = studyParam;
        if (!id) {
          const cached = localStorage.getItem(LAST_STUDY_KEY);
          if (cached) {
            const check = await fetch(`/api/study/${cached}`);
            if (check.ok) id = cached;
          }
        }
        if (!id) {
          const lr = await fetch("/api/studies");
          const lj = (await lr.json()) as { studies?: StudyListItem[] };
          const list = lj.studies ?? [];
          if (gen === hydrateGenRef.current) setStudyList(list);
          if (!list[0]?.id) {
            if (gen === hydrateGenRef.current) {
              setSlideData(null);
              setPdfFile(null);
              setStudyIndex("");
              setAnalysis(null);
              setSummaries({});
              setChatMessages([]);
              setQuizQuestions([]);
              setFlashcards([]);
              setMindmap(null);
            }
            return;
          }
          id = list[0].id;
        }

        if (!studyParam && id) {
          router.replace(`/?study=${id}`);
        }

        const res = await fetch(`/api/study/${id}`);
        if (!res.ok) {
          localStorage.removeItem(LAST_STUDY_KEY);
          if (gen === hydrateGenRef.current) {
            setSlideData(null);
            setPdfFile(null);
          }
          return;
        }
        const study = (await res.json()) as StudyApiPayload;
        if (gen !== hydrateGenRef.current) return;
        await applyStudyPayload(study);
        localStorage.setItem(LAST_STUDY_KEY, study.id);
        await refreshStudyList();
      } finally {
        if (gen === hydrateGenRef.current) {
          setWorkspaceBusy(false);
          persistSkipRef.current = false;
        }
      }
    }

    void run();
  }, [studyParam, router, applyStudyPayload, refreshStudyList]);

  useEffect(() => {
    if (workspaceBusy || !slideData || !studyParam) {
      setAllowPersist(false);
      return;
    }
    const t = window.setTimeout(() => setAllowPersist(true), 500);
    return () => window.clearTimeout(t);
  }, [workspaceBusy, slideData, studyParam]);

  useEffect(() => {
    if (!allowPersist || persistSkipRef.current || !studyParam || !slideData) {
      return;
    }
    const t = window.setTimeout(() => {
      void fetch(`/api/study/${studyParam}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatMessages,
          analysis,
          summaries,
          quizQuestions,
          flashcards,
          mindmap,
        }),
      }).catch(() => {});
    }, 900);
    return () => window.clearTimeout(t);
  }, [
    allowPersist,
    studyParam,
    slideData,
    chatMessages,
    analysis,
    summaries,
    quizQuestions,
    flashcards,
    mindmap,
  ]);

  const handleUpload = useCallback(
    async (file: File) => {
      if (file.type !== "application/pdf") {
        setError("Please upload a PDF file.");
        return;
      }
      if (file.size > 50 * 1024 * 1024) {
        setError("File too large. Max 50MB.");
        return;
      }

      setUploading(true);
      setError(null);

      const formData = new FormData();
      formData.append("file", file);

      try {
        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "Upload failed");
        }
        const data = await res.json();

        setSlideData({
          text: data.text,
          pageCount: data.pageCount,
          fileName: file.name,
        });
        setPdfFile(file);
        setStudyIndex("");
        setAnalysis(null);
        setAnalysisLoading(false);
        setSummaries({});
        setSummaryLoading(false);
        setChatMessages([]);
        setQuizQuestions([]);
        setQuizLoading(false);
        setFlashcards([]);
        setFlashcardsLoading(false);
        setMindmap(null);
        setMindmapLoading(false);
        setActiveTab("chat");
        setUploading(false);
        setIsIndexing(true);

        let nextIndex = "";
        let nextQuick = "";
        try {
          const ing = await fetch("/api/ingest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: data.text }),
          });
          if (ing.ok) {
            const payload = await ing.json();
            nextIndex =
              typeof payload.studyIndex === "string" ? payload.studyIndex : "";
            nextQuick =
              typeof payload.quickSummary === "string"
                ? payload.quickSummary
                : "";
            setStudyIndex(nextIndex);
            if (nextQuick) {
              setSummaries((prev) => ({ ...prev, quick: nextQuick }));
            }
          }
        } catch {
          /* optional ingest */
        } finally {
          setIsIndexing(false);
        }

        const saveFd = new FormData();
        saveFd.append("fileName", file.name);
        saveFd.append("pageCount", String(data.pageCount));
        saveFd.append("slideText", data.text);
        saveFd.append("studyIndex", nextIndex);
        saveFd.append("quickSummary", nextQuick);
        saveFd.append("file", file);

        const cr = await fetch("/api/study", { method: "POST", body: saveFd });
        if (!cr.ok) {
          const errBody = await cr.json().catch(() => ({}));
          throw new Error(
            typeof errBody.error === "string"
              ? errBody.error
              : "Could not save study to library"
          );
        }
        const { id } = (await cr.json()) as { id: string };
        localStorage.setItem(LAST_STUDY_KEY, id);
        await refreshStudyList();
        router.replace(`/?study=${id}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setUploading(false);
      }
    },
    [router, refreshStudyList]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer.files[0];
      if (f) void handleUpload(f);
    },
    [handleUpload]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      if (f) void handleUpload(f);
    },
    [handleUpload]
  );

  if (workspaceBusy) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 bg-background">
        <div className="relative">
          <div className="absolute inset-0 rounded-2xl bg-primary/20 blur-xl animate-pulse" />
          <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-violet-600 text-primary-foreground shadow-lg">
            <Loader2 className="h-7 w-7 animate-spin opacity-90" />
          </div>
        </div>
        <p className="text-sm font-medium text-foreground">Loading your library…</p>
        <p className="text-xs text-muted-foreground text-center max-w-xs">
          Restoring your last study session from SQLite.
        </p>
      </div>
    );
  }

  if (!slideData) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center px-4 min-h-screen">
        <div className="w-full max-w-2xl text-center">
          <div className="flex items-center justify-center gap-3 mb-3">
            <div className="w-11 h-11 rounded-xl bg-primary flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-primary-foreground" />
            </div>
            <h1 className="text-4xl font-bold tracking-tight">SmartSlides</h1>
          </div>
          <p className="text-muted-foreground text-lg mb-10">
            Upload your lecture slides. AI extracts what actually matters for your exam.
          </p>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center w-full h-56 border-2 border-dashed rounded-2xl cursor-pointer transition-all ${
              dragOver
                ? "border-primary bg-primary/5"
                : "border-border hover:border-primary/50 hover:bg-accent/50"
            }`}
          >
            <input
              type="file"
              accept=".pdf"
              onChange={handleFileInput}
              className="hidden"
              disabled={uploading}
            />
            {uploading ? (
              <div className="relative flex flex-col items-center py-2">
                <div className="pointer-events-none absolute inset-0 flex justify-center">
                  <div className="h-32 w-32 rounded-full bg-primary/15 blur-2xl animate-pulse" />
                </div>
                <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-violet-600 text-primary-foreground shadow-lg">
                  <Loader2 className="h-7 w-7 animate-spin opacity-90" />
                </div>
                <p className="text-foreground font-medium relative">{funWord}…</p>
                <p className="text-sm text-muted-foreground mt-1 relative">
                  Reading your PDF
                </p>
              </div>
            ) : (
              <>
                <Upload className="w-10 h-10 text-muted-foreground/50 mb-3" />
                <p className="font-medium">Drop your PDF slides here</p>
                <p className="text-sm text-muted-foreground mt-1">
                  or click to browse (max 50MB)
                </p>
              </>
            )}
          </label>

          {error && (
            <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive text-sm">
              {error}
            </div>
          )}

          {studyList.length > 0 && (
            <div className="mt-8 text-left w-full max-w-md mx-auto">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                Recent studies
              </p>
              <div className="rounded-xl border bg-card divide-y max-h-48 overflow-y-auto">
                {studyList.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className="w-full text-left px-3 py-2.5 text-sm hover:bg-accent/60 transition-colors truncate"
                    onClick={() => router.push(`/?study=${s.id}`)}
                  >
                    {s.fileName}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-10">
            {[
              { icon: Brain, label: "Smart Analysis", desc: "Find what matters" },
              { icon: ClipboardList, label: "Quizzes", desc: "Test yourself" },
              { icon: Layers, label: "Flashcards", desc: "Quick review" },
              { icon: Network, label: "Mind Maps", desc: "See connections" },
            ].map(({ icon: Icon, label, desc }) => (
              <Card key={label} className="text-center">
                <CardContent className="pt-5 pb-4">
                  <Icon className="w-5 h-5 text-primary mx-auto mb-2" />
                  <p className="font-medium text-sm">{label}</p>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const aiTabs = TABS.filter((t) => t.group === "ai");
  const toolTabs = TABS.filter((t) => t.group === "tools");
  const showBootstrapOverlay = Boolean(slideData && (uploading || isIndexing));

  return (
    <div className="flex h-screen min-h-0 relative">
      {showBootstrapOverlay && (
        <StudyIndexingLoader
          phase={uploading ? "extract" : "index"}
          fileName={slideData?.fileName}
        />
      )}
      <aside className="w-60 border-r bg-card flex flex-col shrink-0 min-h-0">
        <div className="p-4 flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-semibold text-sm">SmartSlides</span>
        </div>

        <Separator />

        <div className="p-3">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-2 px-1">
            Source
          </p>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-accent/50 text-sm">
            <BookOpen className="w-4 h-4 text-primary shrink-0" />
            <div className="min-w-0">
              <p className="font-medium truncate text-xs">{slideData.fileName}</p>
              <p className="text-[10px] text-muted-foreground">
                {slideData.pageCount} pages
              </p>
            </div>
          </div>
          <label className="mt-2 flex items-center justify-center gap-1.5 p-1.5 rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-accent/50 cursor-pointer transition-colors">
            <input
              type="file"
              accept=".pdf"
              onChange={handleFileInput}
              className="hidden"
            />
            <Plus className="w-3 h-3" /> New file
          </label>
        </div>

        <Separator />

        <div className="p-3 shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-2 px-1 flex items-center gap-1">
            <History className="w-3 h-3" />
            History
          </p>
          <div className="max-h-36 overflow-y-auto space-y-0.5 pr-1">
            {studyList.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => router.push(`/?study=${s.id}`)}
                className={cn(
                  "w-full text-left rounded-md px-2 py-1.5 text-[11px] truncate transition-colors",
                  studyParam === s.id
                    ? "bg-accent text-accent-foreground font-medium"
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                )}
              >
                {s.fileName}
              </button>
            ))}
          </div>
        </div>

        <Separator />

        <ScrollArea className="flex-1 min-h-0">
          <nav className="p-3 space-y-1">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-2 px-1">
              AI Features
            </p>
            {aiTabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                  activeTab === id
                    ? "bg-accent text-accent-foreground font-medium"
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </button>
            ))}

            <Separator className="my-3" />

            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-2 px-1">
              Tools
            </p>
            {toolTabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                  activeTab === id
                    ? "bg-accent text-accent-foreground font-medium"
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </button>
            ))}
          </nav>
        </ScrollArea>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="h-12 border-b flex items-center justify-between px-4 shrink-0">
          <div className="flex items-center gap-2">
            {TABS.find((t) => t.id === activeTab) &&
              (() => {
                const tab = TABS.find((t) => t.id === activeTab)!;
                const Icon = tab.icon;
                return (
                  <>
                    <Icon className="w-4 h-4 text-primary" />
                    <h1 className="font-semibold text-sm">{tab.label}</h1>
                  </>
                );
              })()}
          </div>
          <Badge variant="outline" className="text-[10px]">
            {slideData.fileName}
          </Badge>
        </header>

        <div
          className={`flex-1 min-h-0 p-6 ${
            activeTab === "chat"
              ? "flex flex-col overflow-hidden overscroll-contain"
              : "overflow-y-auto overscroll-contain"
          }`}
        >
          <div
            className={`max-w-5xl mx-auto min-h-0 w-full ${
              activeTab === "chat" ? "flex flex-1 flex-col min-h-0" : ""
            }`}
          >
            {activeTab === "analysis" && (
              <AnalysisView
                slideText={slideData.text}
                analysis={analysis}
                setAnalysis={setAnalysis}
                loading={analysisLoading}
                setLoading={setAnalysisLoading}
              />
            )}
            {activeTab === "summary" && (
              <SummaryView
                slideText={slideData.text}
                summaries={summaries}
                setSummaries={setSummaries}
                activeSummaryType={activeSummaryType}
                setActiveSummaryType={setActiveSummaryType}
                loading={summaryLoading}
                setLoading={setSummaryLoading}
              />
            )}
            {activeTab === "chat" && (
              <ChatView
                slideText={slideData.text}
                studyIndex={studyIndex}
                messages={chatMessages}
                setMessages={setChatMessages}
              />
            )}
            {activeTab === "quiz" && (
              <QuizView
                slideText={slideData.text}
                questions={quizQuestions}
                setQuestions={setQuizQuestions}
                loading={quizLoading}
                setLoading={setQuizLoading}
              />
            )}
            {activeTab === "flashcards" && (
              <FlashcardsView
                slideText={slideData.text}
                cards={flashcards}
                setCards={setFlashcards}
                loading={flashcardsLoading}
                setLoading={setFlashcardsLoading}
              />
            )}
            {activeTab === "mindmap" && (
              <MindMapView
                slideText={slideData.text}
                mindmap={mindmap}
                setMindmap={setMindmap}
                loading={mindmapLoading}
                setLoading={setMindmapLoading}
              />
            )}
            {activeTab === "slides" && pdfFile && (
              <SlidesDeckView
                pdfFile={pdfFile}
                fileName={slideData.fileName}
                reportedPageCount={slideData.pageCount}
                slideText={slideData.text}
              />
            )}
            {activeTab === "datatable" && (
              <DataTableView
                slideText={slideData.text}
                pageCount={slideData.pageCount}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
