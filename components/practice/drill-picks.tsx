import Link from "next/link";
import { ChevronRight } from "lucide-react";

import type { Drill } from "@/types/practice";
import { Badge, Card, SectionHeading } from "@/components/ui/primitives";
import { SWING_DRILL_CATEGORIES, drillHref, type DrillPick } from "@/lib/practice/recommend";
import { practiceTest, type TestGroup } from "@/lib/practice/tests";
import { cn } from "@/lib/utils";

export type DrillArea = TestGroup | "swing";

export const AREA_LABELS: Record<DrillArea, string> = { range: "Range", chipping: "Chipping", putting: "Putting", swing: "Swing" };

/** Where a drill is practised: a test's own group, the swing drills, or the area its category needs. */
export function drillArea(drill: Drill): DrillArea {
  const test = practiceTest(drill.id);
  if (test) return test.group;
  if ((SWING_DRILL_CATEGORIES as readonly string[]).includes(drill.category)) return "swing";
  if (drill.category === "putting") return "putting";
  if (["chipping", "pitching", "bunker"].includes(drill.category)) return "chipping";
  return "range";
}

/** Each area's picture from /public/landing and its green, as on Home's tiles. */
const AREA_ART: Record<DrillArea, { src: string; bg: string }> = {
  range: { src: "iron", bg: "#4f6b2b" },
  chipping: { src: "ob-green", bg: "#5c7a2a" },
  putting: { src: "putting-lane", bg: "#465e1f" },
  swing: { src: "pose-top", bg: "#3e5426" },
};

function drillArt(drill: Drill): { src: string; bg: string } {
  const art = AREA_ART[drillArea(drill)];
  if (drill.category === "driver") return { ...art, src: "ob-driver" };
  if (drill.category === "tempo") return { ...art, src: "ob-timer" };
  if (drill.category === "contact") return { ...art, src: "pose-impact" };
  // Long putts get the whole green, short ones the lane.
  if (drill.skill_trained === "lag_putting") return { ...art, src: "green-small" };
  return art;
}

const SOURCE: Record<DrillPick["source"], { label: string; tone: "info" | "accent" }> = {
  swing: { label: "From your swing", tone: "info" },
  rounds: { label: "From your rounds", tone: "accent" },
  round: { label: "From this round", tone: "accent" },
};

/** The same drills as picture tiles, two across. Where a pick came from is only said when they differ. */
export function DrillTiles({ picks, title = "Drills for you" }: { picks: DrillPick[]; title?: string }) {
  if (picks.length === 0) return null;
  const mixed = new Set(picks.map((pick) => pick.source)).size > 1;
  return (
    <section id="drills-for-you" aria-label={title} className="scroll-mt-6 space-y-4">
      <SectionHeading title={title} />
      <ol className="grid grid-cols-2 gap-4 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {picks.map(({ drill, source }) => {
          const art = drillArt(drill);
          return (
            // An odd last tile takes the whole row on a phone.
            <li key={drill.id} className="max-lg:last:odd:col-span-2">
              <Link
                href={drillHref(drill.id)}
                className="press relative flex h-full min-h-[160px] flex-col justify-between overflow-hidden rounded-[var(--radius-card)] p-4 text-white"
                style={{ background: art.bg }}
              >
                <img src={`/landing/${art.src}.png`} alt="" aria-hidden className="absolute right-3 top-3 h-[84px] w-[84px] object-contain" />
                <span className="dsp relative self-start rounded-full bg-[#141612]/70 px-2.5 py-1.5 text-[11px] leading-none tracking-[0.04em]">
                  {drill.recommended_duration} min
                </span>
                <span className="relative mt-14 block">
                  <span className="line-clamp-3 text-[15px] font-bold leading-tight">{drill.name}</span>
                  {mixed ? <span className="mt-1 block text-[12px] font-medium text-white/85">{SOURCE[source].label}</span> : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Drills chosen for this player, each with where the choice came from and
 * why, one tap from the drill itself. Every tab ends in one of these.
 */
export function DrillPicks({
  picks,
  title = "Drills for you",
  id = "drills-for-you",
  className,
}: {
  picks: DrillPick[];
  title?: string;
  id?: string;
  className?: string;
}) {
  if (picks.length === 0) return null;
  return (
    <section id={id} aria-label={title} className={cn("scroll-mt-6 space-y-4", className)}>
      <SectionHeading title={title} count={picks.length} />
      <ol className="grid gap-3 md:grid-cols-2">
        {picks.map(({ drill, source, reason }) => (
          <li key={drill.id}>
            <Link href={drillHref(drill.id)} className="group block h-full rounded-[var(--radius-card)]">
              <Card className="flex h-full items-start gap-3 border border-transparent p-4 transition-colors group-hover:border-accent">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Badge tone={SOURCE[source].tone}>{SOURCE[source].label}</Badge>
                  <h3 className="text-[15px] font-semibold leading-snug">{drill.name}</h3>
                  <p className="line-clamp-2 text-[13px] leading-relaxed text-fg-muted">{reason}</p>
                  <p className="text-[12px] text-fg-subtle">
                    {AREA_LABELS[drillArea(drill)]} · {drill.recommended_duration} min ·{" "}
                    {practiceTest(drill.id) ? "scored test" : `${drill.recommended_reps} reps`}
                  </p>
                </div>
                <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-fg-subtle" aria-hidden />
              </Card>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
