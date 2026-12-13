import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

import { AREA_LABELS, drillArea } from "@/components/practice/drill-picks";
import { Badge, ButtonLink, Card, InkCard, PageHero } from "@/components/ui/primitives";
import * as repo from "@/lib/db/repo";
import { practiceTest } from "@/lib/practice/tests";
import { DRILLS_BY_ID } from "@/lib/seed/drills";
import { latestSwingPicks } from "@/lib/swing/picks";
import { CLUB_LABELS, labelize } from "@/types/golf";

export const metadata: Metadata = { title: "Drill" };
export const dynamic = "force-dynamic";

const list = new Intl.ListFormat("en", { type: "conjunction" });

/**
 * One drill that isn't a scored test - mostly the swing drills - on its own
 * page: why it was picked for you, how to run it, what to count, and a way to
 * put it in today's session.
 */
export default async function DrillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Scored tests have their own screen with a tracker.
  if (practiceTest(id)) redirect(`/practice/tests/${id}`);
  const drill = DRILLS_BY_ID.get(id);
  if (!drill) notFound();
  const user = await repo.currentUser();
  if (!user) return null;

  const area = drillArea(drill);
  const picks = area === "swing" ? await latestSwingPicks(user.id, await repo.getSwingSessions(user.id)) : [];
  const why = picks.find((pick) => pick.drill.id === drill.id)?.reason ?? null;
  const target = Math.ceil(drill.recommended_reps * drill.success_threshold);
  const clubs = drill.clubs.slice(0, 2).map((club) => CLUB_LABELS[club]).join(" / ");

  return (
    <div className="space-y-5">
      <PageHero
        art="range"
        size="sm"
        eyebrow={`${AREA_LABELS[area]} drill · ${labelize(drill.skill_trained)}`}
        title={drill.name}
        description={`${drill.recommended_duration} min · ${drill.recommended_reps} reps${clubs ? ` · ${clubs}` : ""}`}
        topLeft={
          <ButtonLink href="/practice/drills" variant="onHero" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All drills
          </ButtonLink>
        }
      />

      <div className="space-y-4">
        {why ? (
          <InkCard className="p-5">
            <h2 className="dsp text-[12px] tracking-[0.1em] text-gold">Why it&apos;s for you</h2>
            <p className="mt-2 text-[15px] leading-relaxed">{why}</p>
          </InkCard>
        ) : null}

        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">{labelize(drill.difficulty)}</Badge>
            <Badge>{AREA_LABELS[area]}</Badge>
          </div>
          <p className="text-[14px] leading-relaxed">{drill.description}</p>

          <section aria-labelledby="how" className="space-y-2">
            <h2 id="how" className="text-[15px] font-semibold">How to run it</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-[14px] leading-relaxed">
              {drill.instructions.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ol>
          </section>

          <dl className="grid gap-3 border-t border-border pt-4 text-[14px] sm:grid-cols-2">
            <div>
              <dt className="text-[12px] font-semibold text-fg-subtle">Count</dt>
              <dd className="mt-0.5 leading-snug">
                {drill.metric_to_track}. Aim for {target} of {drill.recommended_reps}.
              </dd>
            </div>
            {drill.equipment_required.length ? (
              <div>
                <dt className="text-[12px] font-semibold text-fg-subtle">You need</dt>
                <dd className="mt-0.5 leading-snug">{list.format(drill.equipment_required)}</dd>
              </div>
            ) : null}
          </dl>
        </Card>

        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/practice/start?goal=${drill.id}`}>Add to a session</ButtonLink>
          {area === "swing" ? (
            <ButtonLink href="/swing" variant="secondary">
              Film a swing to check it
            </ButtonLink>
          ) : null}
        </div>
      </div>
    </div>
  );
}
