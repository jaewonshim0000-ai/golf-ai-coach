import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Play, Sparkles } from "lucide-react";

import { deleteDrillAction } from "@/app/personal-drill-actions";
import { PlanMessage, UpgradePrompt } from "@/components/billing/plan";
import { DrillMap, DrillRunner } from "@/components/practice/drill-runner";
import { ChangeDrillForm } from "@/components/practice/personal-drill-forms";
import { PRO_DRILLS_PITCH } from "@/components/practice/personal-drills";
import { Badge, Button, ButtonLink, Card, InkCard, PageHero } from "@/components/ui/primitives";
import { isPro, limitMessage, remaining } from "@/lib/billing/plans";
import * as repo from "@/lib/db/repo";
import { DIFFICULTY_LABELS, PLACE_LABELS } from "@/lib/practice/personal-drill";
import { drillHref } from "@/lib/practice/recommend";
import { practiceTest } from "@/lib/practice/tests";
import { CLUB_LABELS, labelize } from "@/types/golf";

export const metadata: Metadata = { title: "Personal drill" };
export const dynamic = "force-dynamic";
// Changing the drill asks the coach, which takes about a minute.
export const maxDuration = 300;

const list = new Intl.ListFormat("en", { type: "conjunction" });

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[12px] font-semibold text-fg-subtle">{label}</dt>
      <dd className="mt-0.5 text-[14px] leading-snug">{children}</dd>
    </div>
  );
}

/** A drill the coach designed for this player: why, how to run it, how to score it, and a way to change it. */
export default async function PersonalDrillPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ made?: string; changed?: string }>;
}) {
  const user = await repo.currentUser();
  if (!user) return null;
  const [{ id }, { made, changed }] = await Promise.all([params, searchParams]);
  const [saved, billing] = await Promise.all([repo.getPersonalDrill(user.id, id), repo.getBilling(user.id)]);
  if (!saved) notFound();
  const { drill } = saved;
  const retest = drill.retest_id ? practiceTest(drill.retest_id) : undefined;
  const left = remaining(billing, "drill");
  const kit = [...drill.clubs.map((club) => CLUB_LABELS[club]), ...drill.equipment];

  return (
    <div className="space-y-5">
      <PageHero
        art="range"
        size="sm"
        eyebrow={`Personal drill · ${labelize(drill.skill)}`}
        title={drill.name}
        description={`${drill.minutes} min · ${PLACE_LABELS[drill.where]} · ${drill.scoring.reps} reps`}
        topLeft={
          <ButtonLink href="/practice/drills/mine" variant="onHero" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> My drills
          </ButtonLink>
        }
      />

      {made || changed ? (
        <p role="status" className="rounded-lg bg-surface-2 p-3 text-sm">
          {changed ? "Your coach changed this drill the way you asked." : "Your coach designed this drill for you. It's saved here and on the Practice tab."}
        </p>
      ) : null}

      <InkCard className="p-5">
        <h2 className="dsp text-[12px] tracking-[0.1em] text-gold">Why it&apos;s for you</h2>
        <ul className="mt-2 space-y-2 text-[15px] leading-relaxed">
          {drill.why_for_you.map((line, index) => <li key={index}>{line}</li>)}
        </ul>
      </InkCard>

      <Card className="space-y-5 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="accent">{DIFFICULTY_LABELS[drill.difficulty].name}</Badge>
          <Badge>{PLACE_LABELS[drill.where]}</Badge>
          <Badge>{drill.minutes} min</Badge>
        </div>
        <p className="text-[14px] leading-relaxed">{drill.summary}</p>
        {drill.layout ? <DrillMap layout={drill.layout} /> : null}
        <dl className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
          <Fact label="How often">{drill.dose}</Fact>
          <Fact label="Is it working?">{drill.check}</Fact>
        </dl>
      </Card>

      <DrillRunner id={saved.id} drill={drill} kit={kit} />

      <Card className="space-y-4 p-5">
        <section aria-labelledby="mistakes" className="space-y-2">
          <h2 id="mistakes" className="text-[15px] font-semibold">If it goes wrong</h2>
          <ul className="space-y-2 text-[14px] leading-relaxed">
            {drill.mistakes.map(({ mistake, fix }, index) => (
              <li key={index}><strong className="font-semibold">{mistake}</strong> {fix}</li>
            ))}
          </ul>
        </section>

        <dl className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
          <Fact label="Too hard?">{drill.easier}</Fact>
          <Fact label="Too easy?">{drill.harder}</Fact>
        </dl>
      </Card>

      {isPro(billing.plan) || retest ? (
        <div className="flex flex-wrap gap-2">
          {/* Putting a drill in a session is Pro's, and doesn't use one of the month's personal drills. */}
          {isPro(billing.plan) ? (
            <ButtonLink href={`/practice/start?goal=${saved.id}`}>
              <Play className="h-3.5 w-3.5" aria-hidden /> Add to a session
            </ButtonLink>
          ) : null}
          {retest ? <ButtonLink href={drillHref(retest.id)} variant="secondary">Measure it: {retest.name}</ButtonLink> : null}
          {isPro(billing.plan) && left !== 0 ? (
            <ButtonLink href="/practice/drills/mine/new" variant="secondary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> Make another drill
            </ButtonLink>
          ) : null}
        </div>
      ) : null}

      <Card className="space-y-3 p-5">
        <h2 className="text-[15px] font-semibold">Change this drill</h2>
        {!isPro(billing.plan) ? (
          <UpgradePrompt title="Change your drills" message={PRO_DRILLS_PITCH} plan="pro" />
        ) : left === 0 ? (
          <p className="text-[14px] leading-relaxed"><PlanMessage text={limitMessage(billing.plan, "drill")} /></p>
        ) : (
          <ChangeDrillForm id={saved.id} left={left} />
        )}
        {saved.requests.length ? (
          <details className="text-[13px] text-fg-muted">
            <summary className="cursor-pointer">What you asked for</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              {saved.requests.map((request, index) => <li key={index}>{request}</li>)}
            </ol>
          </details>
        ) : null}
      </Card>

      <details className="text-[13px] text-fg-muted">
        <summary className="cursor-pointer">Delete this drill</summary>
        <form action={deleteDrillAction} className="mt-2 flex items-center gap-3">
          <input type="hidden" name="id" value={saved.id} />
          <span>It can&apos;t be brought back, and the drill it used stays used.</span>
          <Button type="submit" size="sm" variant="secondary">Delete it</Button>
        </form>
      </details>
    </div>
  );
}
