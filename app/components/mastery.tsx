import { cn } from "@/lib/utils";
import type { Mastery } from "@/lib/types";
import { masteryBand } from "@/lib/engine/session";

/**
 * Mastery readouts.
 *
 * Colour never carries the meaning on its own. Every bar and dot is paired
 * with its band name and, where there is room, the number itself.
 */

type Tone = ReturnType<typeof masteryBand>["tone"];

const TONE_BAR: Record<Tone, string> = {
  critical: "bg-mastery-weak",
  warning: "bg-mastery-shaky",
  progress: "bg-mastery-developing",
  good: "bg-mastery-strong",
  excellent: "bg-mastery-mastered",
  neutral: "bg-muted-foreground/35",
};

const TONE_CHIP: Record<Tone, string> = {
  critical: "bg-mastery-weak-soft text-mastery-weak",
  warning: "bg-mastery-shaky-soft text-mastery-shaky",
  progress: "bg-mastery-developing-soft text-mastery-developing",
  good: "bg-mastery-strong-soft text-mastery-strong",
  excellent: "bg-mastery-mastered-soft text-mastery-mastered",
  neutral: "bg-muted text-muted-foreground",
};

export function MasteryBar({
  mastery,
  className,
  animate = false,
  showLabel = true,
}: {
  mastery: Mastery;
  className?: string;
  animate?: boolean;
  showLabel?: boolean;
}) {
  const band = masteryBand(mastery);
  const percent = Math.round(mastery.score * 100);

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Mastery: ${band.label}, ${percent} percent`}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-500",
            TONE_BAR[band.tone],
            animate && "mastery-settle"
          )}
          style={{ width: `${Math.max(percent, mastery.attempts > 0 ? 3 : 0)}%` }}
        />
      </div>
      {showLabel && (
        <span
          className="w-9 shrink-0 text-right text-xs text-muted-foreground tnum"
          aria-hidden
        >
          {percent}%
        </span>
      )}
    </div>
  );
}

export function MasteryChip({
  mastery,
  className,
}: {
  mastery: Mastery;
  className?: string;
}) {
  const band = masteryBand(mastery);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        TONE_CHIP[band.tone],
        className
      )}
    >
      {band.label}
    </span>
  );
}

export function MasteryDot({ mastery }: { mastery: Mastery }) {
  const band = masteryBand(mastery);
  return (
    <span
      className={cn("inline-block size-2 shrink-0 rounded-full", TONE_BAR[band.tone])}
      aria-hidden
    />
  );
}

/** Large single figure, used once per screen at most. */
export function MasteryHeadline({
  value,
  label,
}: {
  value: number;
  label: string;
}) {
  return (
    <div>
      <p className="text-3xl font-semibold tracking-tight tnum">
        {Math.round(value * 100)}
        <span className="text-lg font-normal text-muted-foreground">%</span>
      </p>
      <p className="mt-0.5 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
