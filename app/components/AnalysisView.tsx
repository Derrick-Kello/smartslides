"use client";

import { useState, useEffect } from "react";
import { Brain, RefreshCw } from "lucide-react";
import { FunLoader } from "./FunLoader";

export function AnalysisView({ slideText }: { slideText: string }) {
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: slideText }),
      });
      if (!res.ok) throw new Error("Analysis failed");
      const data = await res.json();
      setAnalysis(data.analysis);
    } catch {
      setError("Failed to analyze slides. Check your API key and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!analysis && !loading) {
      runAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return (
      <FunLoader subtitle="Identifying exam-critical content and filtering filler" />
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-red-500 mb-4">{error}</p>
        <button
          onClick={runAnalysis}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <RefreshCw className="w-4 h-4" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Brain className="w-5 h-5 text-blue-600" />
          <h2 className="text-xl font-semibold">Slide Analysis</h2>
        </div>
        <button
          onClick={runAnalysis}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-zinc-300 dark:border-zinc-600 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Re-analyze
        </button>
      </div>

      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-700 p-6 prose">
        <MarkdownContent content={analysis || ""} />
      </div>
    </div>
  );
}

function MarkdownContent({ content }: { content: string }) {
  // Simple markdown renderer
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];

  let inList = false;
  let listItems: string[] = [];

  const flushList = (key: string) => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={key}>
          {listItems.map((item, i) => (
            <li key={i} dangerouslySetInnerHTML={{ __html: formatInline(item) }} />
          ))}
        </ul>
      );
      listItems = [];
      inList = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith("## ")) {
      flushList(`list-before-h2-${i}`);
      elements.push(
        <h2 key={i} dangerouslySetInnerHTML={{ __html: formatInline(line.slice(3)) }} />
      );
    } else if (line.startsWith("### ")) {
      flushList(`list-before-h3-${i}`);
      elements.push(
        <h3 key={i} dangerouslySetInnerHTML={{ __html: formatInline(line.slice(4)) }} />
      );
    } else if (line.match(/^[-*] /)) {
      inList = true;
      listItems.push(line.slice(2));
    } else if (line.match(/^\d+\. /)) {
      inList = true;
      listItems.push(line.replace(/^\d+\.\s/, ""));
    } else {
      flushList(`list-before-p-${i}`);
      if (line.trim()) {
        elements.push(
          <p key={i} dangerouslySetInnerHTML={{ __html: formatInline(line) }} />
        );
      }
    }
  }
  flushList("list-end");

  return <>{elements}</>;
}

function formatInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`(.+?)`/g, "<code>$1</code>")
    .replace(/🔴/g, '<span style="color:#ef4444">🔴</span>')
    .replace(/🟡/g, '<span style="color:#eab308">🟡</span>')
    .replace(/🟢/g, '<span style="color:#22c55e">🟢</span>');
}
