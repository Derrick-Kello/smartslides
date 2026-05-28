"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  MessageSquare,
  Send,
  Loader2,
  Sparkles,
  FileText,
  Zap,
  Compass,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { cn } from "@/lib/utils";

interface Message {
  role: "user" | "assistant";
  content: string;
}

type SuggestionTab = "summary" | "quick" | "explore";

const SUGGESTED_BY_TAB: Record<SuggestionTab, { label: string; icon: typeof FileText; prompts: string[] }> = {
  summary: {
    label: "Summary",
    icon: FileText,
    prompts: [
      "Give me a tight overview of this deck in one short read.",
      "What are the main themes, and how do sections connect?",
      "If I only have 20 minutes, what should I skim vs. study deeply?",
      "Summarize each major section in one sentence with page hints.",
    ],
  },
  quick: {
    label: "Quick study",
    icon: Zap,
    prompts: [
      "List the highest-yield definitions I should memorize verbatim.",
      "Give me 10 rapid-fire facts I can drill before the exam.",
      "What short-answer prompts are most likely from this material?",
      "Build a 5-minute cram checklist from the hardest pages.",
    ],
  },
  explore: {
    label: "Explore",
    icon: Compass,
    prompts: [
      "Explain the hardest idea in these slides in plain language.",
      "What subtle distinctions or comparisons are easy to confuse?",
      "What isn't spelled out but a good student should infer?",
      "Propose one practice exam question and work through the answer.",
    ],
  },
};

interface Props {
  slideText: string;
  studyIndex: string;
  messages: Message[];
  setMessages: (v: Message[]) => void;
}

export function ChatView({ slideText, studyIndex, messages, setMessages }: Props) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestionTab, setSuggestionTab] = useState<SuggestionTab>("summary");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const syncTextareaHeight = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const max = 120;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
  }, []);

  useEffect(() => {
    syncTextareaHeight();
  }, [input, syncTextareaHeight]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async (content: string) => {
    if (!content.trim() || loading) return;
    const userMsg: Message = { role: "user", content: content.trim() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: slideText,
          studyIndex: studyIndex.trim(),
          messages: updated,
        }),
      });
      if (!res.ok) throw new Error("Chat failed");
      const data = await res.json();
      setMessages([...updated, { role: "assistant", content: data.reply }]);
    } catch {
      setMessages([
        ...updated,
        {
          role: "assistant",
          content: "Sorry, I had trouble responding. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  const tabEntries = Object.entries(SUGGESTED_BY_TAB) as [
    SuggestionTab,
    (typeof SUGGESTED_BY_TAB)["summary"],
  ][];

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex flex-col gap-1 mb-3 shrink-0 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-primary" />
          <div>
            <h2 className="text-lg font-semibold leading-tight">Slide tutor</h2>
            <p className="text-xs text-muted-foreground">
              Full deck context{studyIndex.trim() ? " + study index" : ""} — ask anything.
            </p>
          </div>
        </div>
        {studyIndex.trim() ? (
          <div className="flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-[11px] font-medium text-primary">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            Indexed for chat
          </div>
        ) : null}
      </div>

      <ScrollArea className="flex-1 min-h-0 mb-3 overflow-hidden">
        <div className="space-y-3 pr-4">
          {messages.length === 0 && (
            <div className="py-2">
              <p className="text-sm text-muted-foreground mb-3">
                Tap a starter below — grouped by how you want to study.
              </p>

              <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-muted/60 border mb-3">
                {tabEntries.map(([id, { label, icon: Icon }]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSuggestionTab(id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                      suggestionTab === id
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 opacity-80" />
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {SUGGESTED_BY_TAB[suggestionTab].prompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    className="text-left p-3 rounded-xl border bg-card/80 hover:bg-accent hover:border-primary/25 transition-colors text-sm leading-snug"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "bg-card border"
                }`}
              >
                {msg.role === "assistant" ? (
                  <MarkdownRenderer content={msg.content} />
                ) : (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-card border rounded-2xl px-4 py-3 flex items-center gap-3">
                <span className="relative flex h-8 w-8 shrink-0">
                  <span className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
                  <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">Thinking with your slides…</span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>
      </ScrollArea>

      <Card className="p-2 py-2 shrink-0 border-primary/10 shadow-sm gap-0">
        <div className="flex w-full min-w-0 flex-row items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              requestAnimationFrame(() => syncTextareaHeight());
            }}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything about your uploaded slides…"
            rows={1}
            className="min-h-11 min-w-0 max-h-[120px] flex-1 resize-none bg-transparent px-3 py-2.5 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
          />
          <Button
            onClick={() => send(input)}
            disabled={!input.trim() || loading}
            size="icon"
            className="shrink-0"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </Card>
    </div>
  );
}
