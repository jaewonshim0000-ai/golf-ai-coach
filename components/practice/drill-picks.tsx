import Link from "next/link";
import { ChevronRight } from "lucide-react";

import type { Drill } from "@/types/practice";
import { SWING_DRILL_CATEGORIES, drillHref, type DrillPick } from "@/lib/practice/recommend";
import { practiceTest, type TestGroup } from "@/lib/practice/tests";
import { cn } from "@/lib/utils";

export type DrillArea = TestGroup | "swing";

export const AREA_LABELS: Record<DrillArea, string> = { swing: "Swing", range: "Range", chipping: "Chipping", putting: "Putting" };

/** Where a drill is practised: a test's own group, the swing drills, or the area its category needs. */
export function drillArea(drill: Drill): DrillArea {
  const test = practiceTest(drill.id);
  if (test) return test.group;
  if ((SWING_DRILL_CATEGORIES as readonly string[]).includes(drill.category)) return "swing";
  if (drill.category === "putting") return "putting";
  if (["chipping", "pitching", "bunker"].includes(drill.category)) return "chipping";
  return "range";
}

/* One small picture per practice area, in the icon circle of each row. */
export function AreaIcon({ area }: { area: DrillArea }) {
  const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
  if (area === "putting") {
    return (
      <svg {...common}>
        <path d="M9 18V4l6 2.5L9 9" />
        <circle cx="9" cy="19.5" r="1.5" />
      </svg>
    );
  }
  if (area === "chipping") {
    return (
      <svg {...common}>
        <path d="M4 19c4-1 9-5 13-12" />
        <circle cx="18.5" cy="6" r="1.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (area === "swing") {
    // A club swinging through an arc.
    return (
      <svg {...common}>
        <path d="M5 8a9 9 0 0 0 14 9" strokeDasharray="2 3" />
        <path d="M12 3l3 13" />
        <path d="M15 16l3.5-.5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    </svg>
  );
}

const SOURCE: Record<DrillPick["source"], { label: string; className: string }> = {
  swing: { label: "From your swing", className: "bg-info-soft text-info" },
  rounds: { label: "From your rounds", className: "bg-accent-soft text-accent-strong" },
  round: { label: "From this round", className: "bg-accent-soft text-accent-strong" },
};

/**
 * Drills chosen for this player, each with where the choice came from and
 * why, one tap from the drill itself. Every tab ends in one of these.
 */
export function DrillPicks({
  picks,
  title = "Drills for you",
  description,
  id = "drills-for-you",
  className,
}: {
  picks: DrillPick[];
  title?: string;
  description?: string;
  id?: string;
  className?: string;
}) {
  if (picks.length === 0) return null;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("flex scroll-mt-6 flex-col gap-2.5", className)}>
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="dsp text-[24px] leading-none">
          {title}
        </h2>
        {description ? <p className="text-[13px] leading-snug text-fg-muted">{description}</p> : null}
      </div>
      <ol className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {picks.map(({ drill, source, reason }, index) => {
          const test = practiceTest(drill.id);
          return (
            <li key={drill.id}>
              <Link
                href={drillHref(drill.id)}
                className="press-lg flex h-full items-start gap-3.5 rounded-[22px] bg-surface p-3.5 shadow-[var(--shadow-card)]"
              >
                <span
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-full",
                    index === 0 ? "bg-accent text-white" : "bg-surface-2 text-fg",
                  )}
                >
                  <AreaIcon area={drillArea(drill)} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-bold", SOURCE[source].className)}>
                    {SOURCE[source].label}
                  </span>
                  <span className="text-[16px] font-bold leading-[1.25]">{drill.name}</span>
                  <span className="line-clamp-3 text-[13px] leading-snug text-fg-muted">{reason}</span>
                  <span className="text-[12px] font-semibold text-fg-subtle">
                    {drill.recommended_duration} min · {test ? "Scored test" : `${drill.recommended_reps} reps`}
                  </span>
                </span>
                <ChevronRight className="mt-3 h-5 w-5 shrink-0 text-fg-muted" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
