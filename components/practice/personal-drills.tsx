import Link from "next/link";
import { ChevronRight, Sparkles } from "lucide-react";

import { UpgradePrompt } from "@/components/billing/plan";
import { ButtonLink, MiniCard, SectionHeading } from "@/components/ui/primitives";
import { isPro, type Plan } from "@/lib/billing/plans";
import { PLACE_LABELS, type PersonalDrill } from "@/lib/practice/personal-drill";

export const PRO_DRILLS_PITCH =
  "Your coach designs new drills just for you.";

/** Pro's own drills on the practice screens, with the button to make another; a Pro prompt for everyone else. */
export function PersonalDrills({ plan, drills, limit = 3 }: { plan: Plan; drills: PersonalDrill[]; limit?: number }) {
  if (!isPro(plan)) return <UpgradePrompt title="Make your own drill" message={PRO_DRILLS_PITCH} plan="pro" />;
  const shown = drills.slice(0, limit);
  return (
    <section className="space-y-3">
      <SectionHeading
        title="Your personal drills"
        count={drills.length}
        action={
          <ButtonLink href="/practice/drills/mine/new" size="sm">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> Make my own drill
          </ButtonLink>
        }
      />
      {shown.length === 0 ? null : (
        <div className="grid gap-2.5 md:grid-cols-2">
          {shown.map(({ id, drill }) => (
            <Link key={id} href={`/practice/drills/mine/${id}`} className="press block rounded-[var(--radius-card)]">
              <MiniCard className="flex items-center gap-3 p-3.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold">{drill.name}</p>
                  <p className="mt-0.5 text-[12px] text-fg-muted">{drill.minutes} min · {PLACE_LABELS[drill.where]}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
              </MiniCard>
            </Link>
          ))}
        </div>
      )}
      {drills.length > shown.length ? (
        <Link href="/practice/drills/mine" className="inline-block text-[13px] font-semibold text-accent underline underline-offset-2">
          All {drills.length} personal drills
        </Link>
      ) : null}
    </section>
  );
}
