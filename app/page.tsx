"use client";

import { useState, useCallback } from "react";
import {
  Upload,
  FileText,
  Brain,
  MessageSquare,
  ClipboardList,
  Sparkles,
  X,
  Loader2,
} from "lucide-react";
import { AnalysisView } from "./components/AnalysisView";
import { SummaryView } from "./components/SummaryView";
import { useRotatingWord } from "./components/FunLoader";
import { ChatView } from "./components/ChatView";
import { QuizView } from "./components/QuizView";

type Tab = "analysis" | "summary" | "chat" | "quiz";

interface SlideData {
  text: string;
  pageCount: number;
  fileName: string;
}

export default function Home() {
  const [slideData, setSlideData] = useState<SlideData | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("analysis");
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const funWord = useRotatingWord();

  const handleUpload = useCallback(async (file: File) => {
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
      const res = await fetch("/api/upload", { method: "POST", body: formData });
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
      setActiveTab("analysis");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleUpload(file);
    },
    [handleUpload]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleUpload(file);
    },
    [handleUpload]
  );

  const resetSlides = () => {
    setSlideData(null);
    setActiveTab("analysis");
    setError(null);
  };

  // Landing / Upload screen
  if (!slideData) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center px-4">
        <div className="w-full max-w-2xl text-center">
          <div className="flex items-center justify-center gap-3 mb-2">
            <Sparkles className="w-10 h-10 text-blue-600" />
            <h1 className="text-4xl font-bold tracking-tight">SmartSlides</h1>
          </div>
          <p className="text-lg text-zinc-500 dark:text-zinc-400 mb-10">
            Upload your lecture slides. AI extracts what actually matters for
            your exam.
          </p>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center w-full h-64 border-2 border-dashed rounded-2xl cursor-pointer transition-all ${
              dragOver
                ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                : "border-zinc-300 dark:border-zinc-700 hover:border-blue-400 hover:bg-zinc-50 dark:hover:bg-zinc-900"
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
              <>
                <Loader2 className="w-12 h-12 text-blue-500 animate-spin mb-4" />
                <p className="text-zinc-600 dark:text-zinc-400 text-lg">
                  {funWord}...
                </p>
                <p className="text-sm text-zinc-400 mt-1">Extracting text from slides</p>
              </>
            ) : (
              <>
                <Upload className="w-12 h-12 text-zinc-400 mb-4" />
                <p className="text-lg font-medium mb-1">
                  Drop your PDF slides here
                </p>
                <p className="text-sm text-zinc-500">or click to browse (max 50MB)</p>
              </>
            )}
          </label>

          {error && (
            <div className="mt-4 p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-12">
            {[
              { icon: Brain, label: "Smart Analysis", desc: "Find what matters" },
              { icon: FileText, label: "Summaries", desc: "Concise key points" },
              { icon: MessageSquare, label: "Ask Questions", desc: "Chat with slides" },
              { icon: ClipboardList, label: "Quizzes", desc: "Test yourself" },
            ].map(({ icon: Icon, label, desc }) => (
              <div
                key={label}
                className="flex flex-col items-center p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
              >
                <Icon className="w-6 h-6 text-blue-600 mb-2" />
                <p className="font-medium text-sm">{label}</p>
                <p className="text-xs text-zinc-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Main study interface
  const tabs: { id: Tab; label: string; icon: typeof Brain }[] = [
    { id: "analysis", label: "Analysis", icon: Brain },
    { id: "summary", label: "Summary", icon: FileText },
    { id: "chat", label: "Ask Questions", icon: MessageSquare },
    { id: "quiz", label: "Quiz", icon: ClipboardList },
  ];

  return (
    <div className="flex flex-col flex-1 h-screen">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
        <div className="flex items-center gap-3">
          <Sparkles className="w-6 h-6 text-blue-600" />
          <h1 className="text-lg font-semibold">SmartSlides</h1>
          <span className="text-sm text-zinc-500 dark:text-zinc-400 hidden sm:inline">
            — {slideData.fileName} ({slideData.pageCount} pages)
          </span>
        </div>
        <button
          onClick={resetSlides}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <X className="w-4 h-4" />
          New file
        </button>
      </header>

      {/* Tabs */}
      <nav className="flex gap-1 px-4 pt-3 pb-0 shrink-0">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
              activeTab === id
                ? "bg-zinc-100 dark:bg-zinc-800 text-blue-600"
                : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            }`}
          >
            <Icon className="w-4 h-4" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        ))}
      </nav>

      {/* Content */}
      <div className="flex-1 bg-zinc-100 dark:bg-zinc-800 rounded-tr-lg overflow-hidden">
        <div className="h-full overflow-y-auto custom-scrollbar p-6">
          {activeTab === "analysis" && <AnalysisView slideText={slideData.text} />}
          {activeTab === "summary" && <SummaryView slideText={slideData.text} />}
          {activeTab === "chat" && <ChatView slideText={slideData.text} />}
          {activeTab === "quiz" && <QuizView slideText={slideData.text} />}
        </div>
      </div>
    </div>
  );
}
