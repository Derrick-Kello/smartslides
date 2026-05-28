"use client";

import { FileText, Zap, BookOpen, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FunLoader } from "./FunLoader";
import { MarkdownRenderer } from "./MarkdownRenderer";

type SummaryType = "quick" | "detailed" | "exam-prep";

interface Props {
  slideText: string;
  summaries: Record<string, string>;
  setSummaries: (v: Record<string, string>) => void;
  activeSummaryType: SummaryType;
  setActiveSummaryType: (v: SummaryType) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}

const TYPES = [
  { type: "quick" as SummaryType, icon: Zap, label: "Quick Summary", desc: "Key points in bullets" },
  { type: "detailed" as SummaryType, icon: BookOpen, label: "Detailed Summary", desc: "Comprehensive breakdown" },
  { type: "exam-prep" as SummaryType, icon: GraduationCap, label: "Exam Prep Sheet", desc: "Cheat sheet format" },
];

export function SummaryView({
  slideText, summaries, setSummaries,
  activeSummaryType, setActiveSummaryType,
  loading, setLoading,
}: Props) {
  const generateSummary = async (type: SummaryType) => {
    setActiveSummaryType(type);
    if (summaries[type]) return; // already cached
    setLoading(true);
    try {
      const res = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: slideText, type }),
      });
      if (!res.ok) throw new Error("Summary failed");
      const data = await res.json();
      setSummaries({ ...summaries, [type]: data.summary });
    } catch {
      // leave empty
    } finally {
      setLoading(false);
    }
  };

  const currentSummary = summaries[activeSummaryType];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <FileText className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-semibold">Smart Summary</h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {TYPES.map(({ type, icon: Icon, label, desc }) => (
          <Button
            key={type}
            variant={activeSummaryType === type && currentSummary ? "default" : "outline"}
            className="h-auto flex flex-col items-start p-4 gap-1"
            onClick={() => generateSummary(type)}
            disabled={loading}
          >
            <Icon className="w-4 h-4" />
            <span className="font-medium text-sm">{label}</span>
            <span className="text-xs opacity-70 font-normal">{desc}</span>
          </Button>
        ))}
      </div>

      {loading && <FunLoader subtitle="Generating your summary..." />}

      {currentSummary && !loading && (
        <Card className="overflow-hidden">
          <CardContent className="pt-6 pb-8">
            <MarkdownRenderer content={currentSummary} />
          </CardContent>
        </Card>
      )}

      {!currentSummary && !loading && (
        <div className="text-center py-16 text-muted-foreground">
          <FileText className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p>Choose a summary type above to get started</p>
        </div>
      )}
    </div>
  );
}
