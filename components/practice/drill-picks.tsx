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

const SOURCE: Record<DrillPick["source"], { label: string; tone: "info" | "accent" }> = {
  swing: { label: "From your swing", tone: "info" },
  rounds: { label: "From your rounds", tone: "accent" },
  round: { label: "From this round", tone: "accent" },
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
    <section id={id} aria-label={title} className={cn("scroll-mt-6 space-y-3", className)}>
      <SectionHeading title={title} count={picks.length} description={description} />
      <ol className="grid gap-2.5 md:grid-cols-2">
        {picks.map(({ drill, source, reason }) => (
          <li key={drill.id}>
            <Link href={drillHref(drill.id)} className="group block h-full rounded-[var(--radius-card)]">
              <Card className="flex h-full items-start gap-3 border border-transparent p-4 transition-colors group-hover:border-accent">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Badge tone={SOURCE[source].tone}>{SOURCE[source].label}</Badge>
                  <h3 className="text-[15px] font-semibold leading-snug">{drill.name}</h3>
                  <p className="text-[13px] leading-relaxed text-fg-muted">{reason}</p>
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
