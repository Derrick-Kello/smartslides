"use client";

import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  FileText,
  Flame,
  ListVideo,
  MessagesSquare,
  MonitorPlay,
  Play,
  Swords,
  Target,
  Trophy,
} from "lucide-react";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* The four mock panels. Each is a miniature of a real screen in the   */
/* app, built with theme tokens so it looks native in either theme.    */
/* ------------------------------------------------------------------ */

export function DashboardPanel() {
  return (
    <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
      <div className="rounded-xl border bg-surface p-4 text-left sm:col-span-2">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-widest text-primary uppercase">
          <Target className="size-3" aria-hidden />
          Best move right now
        </p>
        <p className="mt-2 text-sm font-medium">Binary search review — due today</p>
        <p className="mt-1 text-xs text-muted-foreground">
          You answered 3 of 5 correctly last week. One focused session should
          lock it in.
        </p>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
          Start session
          <ArrowRight className="size-3" aria-hidden />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:grid-cols-1 sm:gap-2">
        <MiniStat value="68%" label="Course mastery" tone="bg-primary" />
        <MiniStat value="4/8" label="Mastered" tone="bg-mastery-mastered" />
        <MiniStat value="2" label="Due today" tone="bg-mastery-shaky" />
      </div>

      <div className="rounded-xl border bg-surface p-4 text-left sm:col-span-2">
        <p className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
          Concepts
        </p>
        <ul className="mt-2 space-y-2.5">
          <ConceptRow name="Arrays" tone="bg-mastery-mastered" width="100%" />
          <ConceptRow name="Binary search" tone="bg-mastery-developing" width="62%" />
          <ConceptRow name="Recursion" tone="bg-mastery-shaky" width="38%" />
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex-1 rounded-xl border bg-surface p-4 text-left">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
            <Swords className="size-3" aria-hidden />
            Today
          </p>
          <p className="mt-1.5 text-xs font-medium">Defeat the Recursion boss</p>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full w-2/3 rounded-full bg-primary" />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl border bg-surface px-4 py-3 text-left">
          <span className="flex items-center gap-1.5 text-xs font-medium">
            <Flame className="size-3.5 text-mastery-shaky" aria-hidden />
            7 day streak
          </span>
          <span className="text-xs text-muted-foreground tnum">L3 · 240 XP</span>
        </div>
      </div>
    </div>
  );
}

function MiniStat({
  value,
  label,
  tone,
}: {
  value: string;
  label: string;
  tone: string;
}) {
  return (
    <div className="rounded-xl border bg-surface px-3 py-3 text-left">
      <p className="text-lg font-semibold tracking-tight tnum">{value}</p>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full w-3/4 rounded-full", tone)} />
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}

function ConceptRow({
  name,
  tone,
  width,
}: {
  name: string;
  tone: string;
  width: string;
}) {
  return (
    <li className="flex items-center gap-2.5">
      <span className={cn("size-2 shrink-0 rounded-full", tone)} />
      <span className="w-24 truncate text-xs">{name}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <span className={cn("block h-full rounded-full", tone)} style={{ width }} />
      </span>
      <span className="text-[10px] text-muted-foreground tnum">due</span>
    </li>
  );
}

function TutorPanel() {
  return (
    <div className="flex min-h-[22rem] flex-col justify-end gap-2.5 p-5 sm:p-6">
      <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-accent-soft px-3.5 py-2 text-xs text-foreground">
        Why does binary search need a sorted array?
      </div>
      <div className="max-w-[92%] rounded-2xl rounded-bl-sm border bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
        Because it compares the target against the middle and discards half —
        that comparison only lets you decide the correct half if the halves are
        ordered.
        <span className="mt-1.5 flex flex-wrap gap-1">
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
            [1] Lecture 04 · p.12
          </span>
          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
            [3] Textbook · p.240
          </span>
        </span>
      </div>
      <div className="flex items-center gap-2 pt-1">
        <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <MessagesSquare className="size-3.5" aria-hidden />
        </span>
        <span className="h-8 flex-1 rounded-full border bg-surface px-3 text-xs text-muted-foreground">
          Ask about your course…
        </span>
      </div>
    </div>
  );
}

function GuidePanel() {
  const entries = [
    { n: "01", name: "Arrays", kind: "Structure", line: "Contiguous blocks of memory holding items of one type." },
    { n: "02", name: "Binary search", kind: "Algorithm", line: "Finds an item in sorted data by halving the search space." },
    { n: "03", name: "Recursion", kind: "Process", line: "A function that solves a problem by calling itself on smaller inputs." },
  ];
  return (
    <div className="p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-widest text-primary uppercase">
          <FileText className="size-3" aria-hidden />
          Study guide · CS301
        </p>
        <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
          23 concepts · print ready
        </span>
      </div>
      <ol className="mt-4 space-y-2.5">
        {entries.map((e) => (
          <li
            key={e.n}
            className="flex gap-3 rounded-xl border bg-surface p-3.5 text-left"
          >
            <span className="text-xs font-semibold text-primary tnum">{e.n}</span>
            <span className="min-w-0">
              <span className="flex items-center gap-2">
                <span className="text-xs font-medium">{e.name}</span>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[9px] tracking-wide text-muted-foreground uppercase">
                  {e.kind}
                </span>
              </span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                {e.line}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function VideosPanel() {
  const items = [
    {
      title: "Binary search — NeetCode",
      channel: "NeetCode",
      color: "from-primary/40 to-primary/5",
    },
    {
      title: "Binary search course — freeCodeCamp",
      channel: "freeCodeCamp.org",
      color: "from-mastery-strong/40 to-mastery-strong/5",
    },
    {
      title: "Binary search — Khan Academy",
      channel: "Khan Academy",
      color: "from-mastery-developing/40 to-mastery-developing/5",
    },
  ];
  return (
    <div className="grid gap-3 p-5 sm:grid-cols-3 sm:p-6">
      {items.map((item) => (
        <div
          key={item.title}
          className="overflow-hidden rounded-xl border bg-surface text-left"
        >
          <div
            className={cn(
              "relative flex aspect-video items-center justify-center bg-gradient-to-br",
              item.color
            )}
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-black/50 ring-1 ring-white/30">
              <Play className="ml-0.5 size-3.5 fill-white text-white" aria-hidden />
            </span>
            <span className="absolute right-1.5 bottom-1.5 flex items-center gap-1 rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-medium text-white">
              <MonitorPlay className="size-2.5" aria-hidden />
              inline
            </span>
          </div>
          <div className="p-3">
            <p className="truncate text-[11px] font-medium">{item.title}</p>
            <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
              {item.channel}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ switcher */

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: Target },
  { id: "tutor", label: "AI tutor", icon: MessagesSquare },
  { id: "guide", label: "Study guide", icon: BookOpen },
  { id: "videos", label: "Video lessons", icon: ListVideo },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function LandingDemo() {
  const [tab, setTab] = useState<TabId>("dashboard");

  return (
    <div>
      {/* Feature switcher pills */}
      <div
        role="tablist"
        aria-label="Product views"
        className="mx-auto flex w-fit flex-wrap justify-center gap-1 rounded-full border bg-card p-1 shadow-sm"
      >
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:px-4 sm:text-sm",
              tab === id
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {label}
          </button>
        ))}
      </div>

      {/* Browser frame */}
      <div className="relative mx-auto mt-6 max-w-4xl">
        <div
          aria-hidden
          className="absolute inset-x-8 -bottom-6 top-8 -z-10 rounded-[2rem] bg-primary/15 blur-2xl"
        />
        <div className="overflow-hidden rounded-2xl border bg-card shadow-2xl shadow-primary/10">
          <div className="flex items-center gap-3 border-b bg-surface px-4 py-3">
            <div className="flex gap-1.5">
              <span className="size-2.5 rounded-full bg-destructive/60" />
              <span className="size-2.5 rounded-full bg-mastery-shaky/70" />
              <span className="size-2.5 rounded-full bg-mastery-mastered/70" />
            </div>
            <div className="mx-auto flex h-6 w-64 items-center justify-center gap-1.5 rounded-md bg-muted text-[11px] text-muted-foreground">
              <span className="size-2 rounded-full bg-mastery-mastered/80" />
              smartslides.app/course/cs301
            </div>
            <div className="w-10" />
          </div>
          <div key={tab} className="demo-fade">
            {tab === "dashboard" && <DashboardPanel />}
            {tab === "tutor" && <TutorPanel />}
            {tab === "guide" && <GuidePanel />}
            {tab === "videos" && <VideosPanel />}
          </div>
        </div>
      </div>
    </div>
  );
}
