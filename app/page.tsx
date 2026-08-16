import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CalendarClock,
  Check,
  CircleDot,
  Flame,
  GraduationCap,
  Map,
  MessagesSquare,
  MonitorPlay,
  Play,
  Repeat,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Wand2,
  Zap,
} from "lucide-react";
import { ThemeToggle } from "@/app/components/theme-toggle";
import { DashboardPanel, LandingDemo } from "@/app/components/landing-demo";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "Turn lecture PDFs into exam readiness",
  description:
    "Upload your course material once. Get a concept map, adaptive practice, a grounded AI tutor, and a spaced review schedule built around your exam date.",
};

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
  { href: "#modes", label: "Practice modes" },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh scroll-smooth bg-[#eef2f6] font-sans dark:bg-background">
      <LandingNav />
      <main className="space-y-6 px-4 pb-6 sm:px-6">
        <Hero />
        <BentoStats />
        <DemoSection />
        <Features />
        <HowItWorks />
        <Modes />
        <ScienceBand />
        <FinalCta />
      </main>
      <LandingFooter />

      <style>{`
        @keyframes floaty { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
        @keyframes demo-fade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .demo-fade { animation: demo-fade 0.25s ease both; }
      `}</style>
    </div>
  );
}

/* ---------------------------------------------------------------- nav */

function LandingNav() {
  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-white/80 backdrop-blur-md dark:bg-background/80">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-sm">
            <GraduationCap className="size-4" aria-hidden />
          </span>
          SmartSlides
        </Link>

        <nav
          aria-label="Landing page sections"
          className="ml-6 hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Link
            href="/library"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
          >
            Open the app
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  );
}

/* ---------------------------------------------------------------- hero */

function Hero() {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-border/60 bg-card shadow-sm">
      {/* Soft blue washes + faint grid, HireByte-style. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[28rem] w-[46rem] -translate-x-1/2 rounded-full bg-primary/10 blur-[110px]" />
        <div className="absolute -left-24 top-1/2 size-72 rounded-full bg-mastery-strong/10 blur-[90px]" />
        <div className="absolute -right-24 top-1/2 size-72 rounded-full bg-mastery-developing/10 blur-[90px]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_75%_60%_at_50%_0%,black_15%,transparent_75%)]" />
      </div>

      <div className="relative mx-auto max-w-5xl px-6 pb-16 pt-16 text-center sm:px-8 sm:pt-24">
        <a
          href="#videos"
          className="group inline-flex items-center gap-2 rounded-full border bg-surface px-3.5 py-1.5 text-xs text-muted-foreground shadow-sm transition-colors hover:border-primary/40 hover:text-foreground"
        >
          <Sparkles className="size-3.5 text-primary" aria-hidden />
          Now with inline video lessons for every concept
          <ArrowRight
            className="size-3 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </a>

        <h1 className="mx-auto mt-8 max-w-3xl text-balance text-4xl font-bold leading-[1.05] tracking-tight text-foreground sm:text-6xl lg:text-[4.25rem]">
          Turn lecture PDFs into{" "}
          <span className="bg-gradient-to-r from-primary to-[color-mix(in_oklab,var(--primary)_55%,var(--mastery-strong))] bg-clip-text text-transparent">
            an exam you are ready for.
          </span>
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-balance text-base leading-relaxed text-muted-foreground sm:text-lg">
          Upload your course material once. SmartSlides reads it, maps every
          concept, writes practice questions, and schedules review around your
          exam date — then answers your questions from your own notes, not
          from the internet.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/library"
            className="group inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 text-base font-medium text-primary-foreground shadow-[0_1px_2px_rgba(0,0,0,0.15),0_10px_30px_-8px_color-mix(in_oklab,var(--primary)_60%,transparent)] transition-transform hover:-translate-y-0.5"
          >
            Start studying free
            <ArrowRight
              className="size-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
          <a
            href="#how"
            className="inline-flex h-12 items-center gap-2 rounded-xl border bg-white px-6 text-base font-medium text-foreground shadow-sm transition-colors hover:bg-muted/60 dark:bg-card"
          >
            <Play className="size-4" aria-hidden />
            See how it works
          </a>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          Free · runs on your own Gemini key · no account needed
        </p>

        <HeroShot />
      </div>
    </section>
  );
}

/** Product window with floating notification cards, HireByte-style. */
function HeroShot() {
  return (
    <div className="relative mx-auto mt-16 max-w-4xl" aria-hidden>
      <div className="absolute inset-x-8 -bottom-8 top-8 -z-10 rounded-[2rem] bg-primary/10 blur-2xl" />

      {/* Floating cards around the window */}
      <div
        className="absolute -left-10 top-16 z-10 hidden w-52 rounded-2xl border bg-card p-3.5 text-left shadow-xl lg:block"
        style={{ animation: "floaty 7s ease-in-out infinite" }}
      >
        <span className="flex size-8 items-center justify-center rounded-lg bg-mastery-mastered/15 text-mastery-mastered">
          <Trophy className="size-4" aria-hidden />
        </span>
        <p className="mt-2 text-xs font-semibold">Concept mastered</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Binary search cleared at transfer level
        </p>
        <p className="mt-2 flex items-center gap-1 text-[10px] font-medium text-mastery-mastered">
          <Check className="size-3" aria-hidden /> +40 XP
        </p>
      </div>

      <div
        className="absolute -right-10 bottom-20 z-10 hidden w-52 rounded-2xl border bg-card p-3.5 text-left shadow-xl lg:block"
        style={{ animation: "floaty 8s ease-in-out 1.2s infinite" }}
      >
        <span className="flex size-8 items-center justify-center rounded-lg bg-accent-soft text-primary">
          <CalendarClock className="size-4" aria-hidden />
        </span>
        <p className="mt-2 text-xs font-semibold">Due today</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          Recursion review — 6 questions
        </p>
        <span className="mt-2 inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-[10px] font-medium text-primary-foreground">
          Start session <ArrowRight className="size-2.5" aria-hidden />
        </span>
      </div>

      <div
        className="absolute top-1/2 -left-16 z-10 hidden -translate-y-1/2 rounded-full border bg-card px-3.5 py-2 text-[11px] font-medium shadow-lg xl:block"
        style={{ animation: "floaty 6s ease-in-out 2s infinite" }}
      >
        <Flame className="mr-1 inline size-3.5 text-mastery-shaky" aria-hidden />
        7 day streak
      </div>

      {/* Window */}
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
        <DashboardPanel />
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- bento stats */

function BentoStats() {
  const stats = [
    { icon: Wand2, value: "1 upload", label: "becomes a full course: concept map, question bank, review plan" },
    { icon: Target, value: "6 levels", label: "of cognitive difficulty — recognition through transfer" },
    { icon: Check, value: "100% cited", label: "tutor answers trace to the exact page of your notes" },
    { icon: MonitorPlay, value: "0 tab-switches", label: "video lessons play inline, right where you study" },
  ];
  return (
    <section aria-label="What you get" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map(({ icon: Icon, value, label }) => (
        <div
          key={value}
          className="rounded-2xl border border-border/60 bg-card p-5 text-left shadow-sm"
        >
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" aria-hidden />
          </span>
          <p className="mt-3 text-xl font-bold tracking-tight tnum">{value}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{label}</p>
        </div>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------- demo */

function DemoSection() {
  return (
    <section
      id="videos"
      className="scroll-mt-20 rounded-3xl border border-border/60 bg-card px-6 py-16 shadow-sm sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-2xl text-center">
        <p className="flex items-center justify-center gap-2 text-xs font-semibold tracking-widest text-primary uppercase">
          <Zap className="size-3.5" aria-hidden />
          A look inside
        </p>
        <h2 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          Everything you need, one screen at a time
        </h2>
        <p className="mt-4 text-balance text-base leading-relaxed text-muted-foreground">
          Your course becomes a dashboard that tells you the best move, a tutor
          that answers from your own notes, a study guide you can print, and
          video lessons that play without leaving the page.
        </p>
      </div>
      <div className="mt-12">
        <LandingDemo />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ features */

function Features() {
  return (
    <section
      id="features"
      className="scroll-mt-20 rounded-3xl border border-border/60 bg-card px-6 py-16 shadow-sm sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-2xl text-center">
        <p className="flex items-center justify-center gap-2 text-xs font-semibold tracking-widest text-primary uppercase">
          <CircleDot className="size-3.5" aria-hidden />
          Features
        </p>
        <h2 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          Built to make retrieval the default
        </h2>
        <p className="mt-4 text-balance text-base leading-relaxed text-muted-foreground">
          One upload becomes a complete study system: understand it, practice
          it, review it, and ask about it — all grounded in the material you
          were actually given.
        </p>
      </div>

      <div className="mt-12 grid gap-4 lg:grid-cols-3">
        {/* Concept map — wide */}
        <FeatureCard
          className="lg:col-span-2"
          icon={Map}
          title="A concept map, not a summary"
          body="The engine reads your document, extracts every teachable idea, and orders them by what depends on what. You are never sent at a topic you are not equipped for — locked nodes tell you exactly what to master first."
        >
          <ConceptMapVisual />
        </FeatureCard>

        {/* Highlighted blue card, HireByte-style */}
        <div className="relative flex flex-col overflow-hidden rounded-2xl bg-primary p-6 text-primary-foreground shadow-[0_20px_50px_-20px_color-mix(in_oklab,var(--primary)_70%,transparent)]">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-20 -right-20 size-56 rounded-full bg-white/15 blur-3xl"
          />
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <Wand2 className="size-5" aria-hidden />
          </span>
          <h3 className="mt-4 text-base font-semibold tracking-tight">
            AI that reads your actual material
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-primary-foreground/85">
            Chunks your lecture by meaning, extracts concepts, writes exam
            questions, and grounds every answer in a page of your notes —
            never in the model&apos;s memory.
          </p>
          <div className="mt-6 flex items-center gap-2 text-sm font-medium">
            Built on your own Gemini key
            <span className="ml-auto flex size-8 items-center justify-center rounded-full bg-white text-primary transition-transform group-hover:translate-x-0.5">
              <ArrowRight className="size-4" aria-hidden />
            </span>
          </div>
        </div>

        {/* Tutor */}
        <FeatureCard
          icon={MessagesSquare}
          title="A tutor that reads your notes"
          body="Ask anything about the course and the answer comes from your own uploaded material, cited by page and section."
        >
          <TutorVisual />
        </FeatureCard>

        {/* Adaptive practice */}
        <FeatureCard
          icon={Target}
          title="Practice that adapts to you"
          body="Questions climb six cognitive levels, from recognition to transfer. Wrong answers are diagnosed, not just marked — each option encodes the misconception behind it."
        >
          <LevelsVisual />
        </FeatureCard>

        {/* Spaced review */}
        <FeatureCard
          icon={CalendarClock}
          title="A schedule that respects your exam date"
          body="Every concept gets a spaced-repetition interval and a review slot. The dashboard always knows the single best thing to do next — and how many days are left."
        />

        {/* Study guide */}
        <FeatureCard
          icon={BookOpen}
          title="A study guide you can print"
          body="Every concept assembled as one continuous, print-friendly document with one-liners, definitions, and the full layered explanations."
        />

        {/* Video lessons */}
        <FeatureCard
          icon={MonitorPlay}
          title="Video lessons that play inline"
          body="Each concept suggests the right channels and videos — found with a live web search and embedded right in the page, so you never leave your notes."
        />
      </div>
    </section>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  body,
  children,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-2xl border border-border/60 bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md",
        className
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="mt-4 text-base font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
      {children}
    </div>
  );
}

/** Small node-graph for the concept map card. */
function ConceptMapVisual() {
  return (
    <div className="mt-6 overflow-hidden rounded-xl border bg-surface p-4" aria-hidden>
      <svg viewBox="0 0 400 130" className="w-full" role="presentation">
        <defs>
          <linearGradient id="edge" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="var(--primary)" stopOpacity="0.9" />
            <stop offset="1" stopColor="var(--primary)" stopOpacity="0.25" />
          </linearGradient>
        </defs>
        <g stroke="url(#edge)" strokeWidth="1.5" fill="none">
          <path d="M60 30 C 120 30, 120 100, 190 100" />
          <path d="M60 30 C 110 30, 130 20, 200 20" />
          <path d="M200 20 C 250 20, 250 100, 330 100" />
          <path d="M190 100 C 240 100, 250 30, 330 100" />
        </g>
        <g>
          <circle cx="60" cy="30" r="14" fill="var(--mastery-mastered)" opacity="0.18" />
          <circle cx="60" cy="30" r="6" fill="var(--mastery-mastered)" />
          <circle cx="200" cy="20" r="6" fill="var(--primary)" />
          <circle cx="190" cy="100" r="6" fill="var(--mastery-developing)" />
          <circle cx="330" cy="100" r="6" fill="var(--mastery-shaky)" />
        </g>
      </svg>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-mastery-mastered" /> Mastered
        </span>
        <span className="flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-primary" /> In progress
        </span>
        <span className="flex items-center gap-1">
          <span className="size-1.5 rounded-full bg-mastery-shaky" /> Needs review
        </span>
      </div>
    </div>
  );
}

/** Mini chat for the tutor card. */
function TutorVisual() {
  return (
    <div className="mt-6 space-y-2.5" aria-hidden>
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
    </div>
  );
}

/** Six difficulty chips for the adaptive practice card. */
function LevelsVisual() {
  const levels = ["Recognition", "Recall", "Understanding", "Application", "Analysis", "Transfer"];
  return (
    <div className="mt-6 flex flex-wrap gap-1.5" aria-hidden>
      {levels.map((level, i) => (
        <span
          key={level}
          className={cn(
            "rounded-full px-2 py-1 text-[10px] font-medium",
            i === 5
              ? "bg-primary text-primary-foreground"
              : i > 2
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground"
          )}
        >
          {level}
        </span>
      ))}
    </div>
  );
}

/* --------------------------------------------------------- how it works */

function HowItWorks() {
  const steps = [
    {
      icon: Wand2,
      title: "Drop in your material",
      body: "A lecture PDF, slides, notes, or pasted text. One upload, nothing to format. The engine reads it once and keeps the source forever.",
    },
    {
      icon: Brain,
      title: "The engine builds your course",
      body: "Text is chunked by meaning, concepts are extracted and linked, practice questions are written, and every answer is traceable back to a page.",
    },
    {
      icon: Play,
      title: "Practice, review, and ask",
      body: "Guided sessions climb in difficulty, spaced review keeps weak concepts on the surface, and the tutor answers from your own material.",
    },
  ];

  return (
    <section
      id="how"
      className="scroll-mt-20 rounded-3xl border border-border/60 bg-card px-6 py-16 shadow-sm sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-2xl text-center">
        <p className="flex items-center justify-center gap-2 text-xs font-semibold tracking-widest text-primary uppercase">
          <CircleDot className="size-3.5" aria-hidden />
          How it works
        </p>
        <h2 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          Three steps between you and the exam
        </h2>
        <p className="mt-4 text-balance text-base leading-relaxed text-muted-foreground">
          The whole pipeline runs in the background after a single upload. You
          see progress at every stage.
        </p>
      </div>

      <ol className="mt-12 grid gap-6 md:grid-cols-3">
        {steps.map(({ icon: Icon, title, body }, index) => (
          <li
            key={title}
            className="rounded-2xl border border-border/60 bg-surface p-6 text-left"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="text-xs font-semibold tracking-widest text-muted-foreground tnum">
                STEP {index + 1}
              </span>
            </div>
            <h3 className="mt-4 text-lg font-semibold tracking-tight">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {body}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------------------------------------------------------------- modes */

function Modes() {
  const modes = [
    {
      icon: Play,
      name: "Guided sessions",
      body: "A 10-minute flow: warm-up, one concept, retrieval questions, a challenge, and a boss checkpoint.",
    },
    {
      icon: Repeat,
      name: "Review mode",
      body: "Everything due today, in one sitting. Spaced intervals decide what shows up and when.",
    },
    {
      icon: Swords,
      name: "Boss battles",
      body: "One concept probed across every cognitive level — recall through transfer. Memorising the definition is not enough to win.",
    },
    {
      icon: Shield,
      name: "Survival mode",
      body: "Three lives. A wrong answer names the misconception it revealed and sends you straight into a focused retry.",
    },
  ];

  return (
    <section
      id="modes"
      className="scroll-mt-20 rounded-3xl border border-border/60 bg-card px-6 py-16 shadow-sm sm:px-8 sm:py-20"
    >
      <div className="mx-auto max-w-2xl text-center">
        <p className="flex items-center justify-center gap-2 text-xs font-semibold tracking-widest text-primary uppercase">
          <CircleDot className="size-3.5" aria-hidden />
          Practice modes
        </p>
        <h2 className="mt-4 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          Four ways to make the knowledge stick
        </h2>
        <p className="mt-4 text-balance text-base leading-relaxed text-muted-foreground">
          Every mode exists to force retrieval — the single most evidence-backed
          way to make learning durable.
        </p>
      </div>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {modes.map(({ icon: Icon, name, body }) => (
          <div
            key={name}
            className="group rounded-2xl border border-border/60 bg-surface p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <Icon className="size-5" aria-hidden />
            </span>
            <h3 className="mt-4 font-semibold tracking-tight">{name}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {body}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- science band */

function ScienceBand() {
  return (
    <section className="rounded-3xl border border-border/60 bg-card px-6 py-16 shadow-sm sm:px-8 sm:py-20">
      <div className="mx-auto max-w-3xl text-center">
        <span className="mx-auto flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Brain className="size-5" aria-hidden />
        </span>
        <blockquote className="mt-6 text-balance text-xl font-medium leading-relaxed tracking-tight sm:text-2xl">
          &ldquo;Reading a summary is not the same as knowing it. The engine
          makes you{" "}
          <span className="text-primary">retrieve</span> — then tells you
          exactly where you broke, so a mistake becomes a learning event
          instead of a red cross.&rdquo;
        </blockquote>
        <p className="mt-5 text-sm text-muted-foreground">
          Retrieval practice and spaced repetition are the two most
          evidence-backed study techniques there are. SmartSlides is built
          around them, not decorated with them.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ final CTA */

function FinalCta() {
  return (
    <section className="rounded-3xl bg-primary px-6 py-16 text-center text-primary-foreground shadow-[0_30px_80px_-30px_color-mix(in_oklab,var(--primary)_80%,transparent)] sm:px-12 sm:py-20">
      <div className="relative mx-auto max-w-2xl">
        <p className="mx-auto flex w-fit items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-medium backdrop-blur">
          <Flame className="size-3.5" aria-hidden />
          Exam season is closer than it looks
        </p>
        <h2 className="mt-6 text-balance text-3xl font-bold tracking-tight sm:text-5xl">
          Your next exam, handled.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-balance text-sm leading-relaxed text-primary-foreground/85 sm:text-base">
          Upload your first lecture and watch it become a concept map, a
          question bank, and a review plan in minutes.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/library"
            className="group inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-base font-medium text-primary shadow-lg transition-transform hover:-translate-y-0.5"
          >
            Open the app
            <ArrowRight
              className="size-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
          <a
            href="#features"
            className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/30 px-6 text-base font-medium text-primary-foreground transition-colors hover:bg-white/10"
          >
            Explore features
          </a>
        </div>
        <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-primary-foreground/80">
          {["No credit card", "Runs on your own key", "Material stays on your machine"].map(
            (item) => (
              <li key={item} className="flex items-center gap-1.5">
                <Check className="size-3.5" aria-hidden />
                {item}
              </li>
            )
          )}
        </ul>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- footer */

function LandingFooter() {
  return (
    <footer className="border-t border-border/60 bg-card">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <GraduationCap className="size-3.5" aria-hidden />
          </span>
          <span className="text-sm font-semibold tracking-tight">SmartSlides</span>
          <span className="ml-1 text-xs text-muted-foreground">
            Built for exam season.
          </span>
        </div>
        <nav
          aria-label="Footer"
          className="flex items-center gap-4 text-xs text-muted-foreground"
        >
          <a href="#features" className="transition-colors hover:text-foreground">
            Features
          </a>
          <a href="#how" className="transition-colors hover:text-foreground">
            How it works
          </a>
          <a href="#modes" className="transition-colors hover:text-foreground">
            Modes
          </a>
          <Link href="/library" className="transition-colors hover:text-foreground">
            Open the app
          </Link>
        </nav>
      </div>
    </footer>
  );
}
