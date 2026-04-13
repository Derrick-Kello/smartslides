"use client";

import { useState } from "react";
import { FileText, Zap, BookOpen, GraduationCap } from "lucide-react";
import { FunLoader } from "./FunLoader";

type SummaryType = "quick" | "detailed" | "exam-prep";

export function SummaryView({ slideText }: { slideText: string }) {
  const [summary, setSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summaryType, setSummaryType] = useState<SummaryType>("quick");

  const prompts: Record<SummaryType, string> = {
    quick: `Summarize these lecture slides in a concise bullet-point format. Focus only on the key takeaways a student needs to know. Skip any filler or common-sense content. Keep it under 500 words.

SLIDES:
${slideText}`,
    detailed: `Create a detailed study summary of these lecture slides. Organize by topic. Include definitions, key concepts, and important relationships between ideas. Reference page numbers. Skip obvious/filler content.

SLIDES:
${slideText}`,
    "exam-prep": `Create an exam preparation cheat sheet from these lecture slides. Format it as:

1. **Must-Know Definitions** — key terms with concise definitions
2. **Core Concepts** — the main ideas explained in 1-2 sentences each
3. **Key Comparisons** — any important distinctions or comparisons
4. **Potential Exam Questions** — likely questions based on the material
5. **Quick-Review Mnemonics** — memory aids for complex topics

Skip all filler/common-sense content. Only include what could appear on a test.

SLIDES:
${slideText}`,
  };

  const generateSummary = async (type: SummaryType) => {
    setSummaryType(type);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: prompts[type] }),
      });
      if (!res.ok) throw new Error("Summary failed");
      const data = await res.json();
      setSummary(data.analysis);
    } catch {
      setError("Failed to generate summary. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <FileText className="w-5 h-5 text-blue-600" />
        <h2 className="text-xl font-semibold">Smart Summary</h2>
      </div>

      {/* Summary type selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {[
          {
            type: "quick" as SummaryType,
            icon: Zap,
            label: "Quick Summary",
            desc: "Key points in bullet form",
          },
          {
            type: "detailed" as SummaryType,
            icon: BookOpen,
            label: "Detailed Summary",
            desc: "Comprehensive topic breakdown",
          },
          {
            type: "exam-prep" as SummaryType,
            icon: GraduationCap,
            label: "Exam Prep Sheet",
            desc: "Cheat sheet with definitions & questions",
          },
        ].map(({ type, icon: Icon, label, desc }) => (
          <button
            key={type}
            onClick={() => generateSummary(type)}
            disabled={loading}
            className={`flex flex-col items-start p-4 rounded-xl border transition-all text-left ${
              summaryType === type && summary
                ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                : "border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-blue-300"
            } disabled:opacity-50`}
          >
            <Icon className="w-5 h-5 text-blue-600 mb-2" />
            <p className="font-medium text-sm">{label}</p>
            <p className="text-xs text-zinc-500 mt-0.5">{desc}</p>
          </button>
        ))}
      </div>

      {loading && (
        <FunLoader subtitle="Generating your summary..." />
      )}

      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-lg text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {summary && !loading && (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-700 p-6 prose">
          <SummaryContent content={summary} />
        </div>
      )}

      {!summary && !loading && !error && (
        <div className="text-center py-16 text-zinc-500">
          <FileText className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>Choose a summary type above to get started</p>
        </div>
      )}
    </div>
  );
}

function SummaryContent({ content }: { content: string }) {
  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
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
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("## ")) {
      flushList(`l-h2-${i}`);
      elements.push(<h2 key={i} dangerouslySetInnerHTML={{ __html: formatInline(line.slice(3)) }} />);
    } else if (line.startsWith("### ")) {
      flushList(`l-h3-${i}`);
      elements.push(<h3 key={i} dangerouslySetInnerHTML={{ __html: formatInline(line.slice(4)) }} />);
    } else if (line.match(/^[-*] /)) {
      listItems.push(line.slice(2));
    } else if (line.match(/^\d+\.\s/)) {
      listItems.push(line.replace(/^\d+\.\s/, ""));
    } else {
      flushList(`l-p-${i}`);
      if (line.trim()) {
        elements.push(<p key={i} dangerouslySetInnerHTML={{ __html: formatInline(line) }} />);
      }
    }
  }
  flushList("end");
  return <>{elements}</>;
}

function formatInline(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`(.+?)`/g, "<code>$1</code>");
}
