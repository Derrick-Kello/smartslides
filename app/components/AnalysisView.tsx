"use client";

import { useEffect } from "react";
import { Brain, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FunLoader } from "./FunLoader";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface Props {
  slideText: string;
  analysis: string | null;
  setAnalysis: (v: string | null) => void;
  loading: boolean;
  setLoading: (v: boolean) => void;
}

export function AnalysisView({ slideText, analysis, setAnalysis, loading, setLoading }: Props) {
  const runAnalysis = async () => {
    setLoading(true);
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
      setAnalysis(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!analysis && !loading) runAnalysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) {
    return <FunLoader subtitle="Identifying exam-critical content and filtering filler" />;
  }

  if (!analysis) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <p className="text-muted-foreground">Failed to analyze slides.</p>
        <Button onClick={runAnalysis} variant="outline" size="sm">
          <RefreshCw className="w-4 h-4 mr-2" /> Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">Slide Analysis</h2>
        </div>
        <Button onClick={runAnalysis} variant="ghost" size="sm">
          <RefreshCw className="w-4 h-4 mr-1" /> Re-analyze
        </Button>
      </div>
      <Card className="overflow-hidden">
        <CardContent className="pt-6 pb-8">
          <MarkdownRenderer content={analysis} />
        </CardContent>
      </Card>
    </div>
  );
}
