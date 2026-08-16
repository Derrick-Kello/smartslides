"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Loader2, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Markdown } from "./markdown";
import { cn } from "@/lib/utils";

type Message = { id: string; role: "user" | "assistant"; content: string };
type Source = { index: number; page: number | null; section: string };

export function TutorChat({
  courseId,
  initialMessages,
  suggestions,
}: {
  courseId: string;
  initialMessages: Message[];
  suggestions: string[];
}) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [sources, setSources] = useState<Source[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  async function send(question: string) {
    const trimmed = question.trim();
    if (!trimmed || sending) return;

    setInput("");
    setError(null);
    setSending(true);
    setMessages((prev) => [
      ...prev,
      { id: `local-${Date.now()}`, role: "user", content: trimmed },
    ]);

    try {
      const response = await fetch(`/api/courses/${courseId}/tutor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "The tutor could not reply");
      setMessages((prev) => [...prev, data.assistantMessage as Message]);
      setSources((data.sources ?? []) as Source[]);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "The tutor could not reply"
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-14rem)] max-w-3xl flex-col">
      <div className="flex-1">
        {messages.length === 0 ? (
          <div className="py-14 text-center">
            <span className="mx-auto flex size-11 items-center justify-center rounded-lg bg-accent-soft text-primary">
              <MessagesSquare className="size-5" aria-hidden />
            </span>
            <h1 className="mt-4 font-medium">Ask about your own material</h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Answers come from the documents you uploaded and cite the page they
              came from. If you say you do not understand something, expect a
              question back before an explanation.
            </p>

            {suggestions.length > 0 && (
              <ul className="mt-6 flex flex-wrap justify-center gap-2">
                {suggestions.map((name) => (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => void send(`I do not understand ${name}.`)}
                      className="rounded-full border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      I do not understand {name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <ul className="space-y-6 py-2">
            {messages.map((message) => (
              <li
                key={message.id}
                className={cn(
                  "flex",
                  message.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                {message.role === "user" ? (
                  <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-accent-soft px-4 py-2.5 text-sm leading-relaxed text-foreground">
                    {message.content}
                  </p>
                ) : (
                  <div className="max-w-[90%]">
                    <Markdown content={message.content} />
                  </div>
                )}
              </li>
            ))}

            {sending && (
              <li className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                Reading your material
              </li>
            )}
          </ul>
        )}

        {sources.length > 0 && !sending && (
          <div className="mt-6 border-t pt-4">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Sources used
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {sources.map((source) => (
                <li
                  key={source.index}
                  className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"
                >
                  <span className="font-medium">[{source.index}]</span>{" "}
                  {source.section || "Unlabelled section"}
                  {source.page !== null && ` · page ${source.page}`}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {error && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send(input);
        }}
        className="sticky bottom-4 mt-6 flex items-end gap-2 rounded-2xl border bg-card p-2 shadow-sm"
      >
        <label htmlFor="tutor-input" className="sr-only">
          Ask a question about this course
        </label>
        <textarea
          id="tutor-input"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send(input);
            }
          }}
          rows={1}
          placeholder="Ask about anything in your material"
          className="max-h-40 flex-1 resize-none bg-transparent px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
        />
        <Button
          type="submit"
          size="icon-lg"
          disabled={sending || !input.trim()}
          aria-label="Send question"
        >
          {sending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <ArrowUp className="size-4" aria-hidden />
          )}
        </Button>
      </form>
    </div>
  );
}
