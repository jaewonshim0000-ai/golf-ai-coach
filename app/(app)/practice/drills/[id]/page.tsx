import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";

import { AREA_LABELS, drillArea } from "@/components/practice/drill-picks";
import { ActionBar, ArtHero, ButtonLink, RoundButton, Sheet, barButton } from "@/components/ui/primitives";
import * as repo from "@/lib/db/repo";
import { practiceTest } from "@/lib/practice/tests";
import { DRILLS_BY_ID } from "@/lib/seed/drills";
import { swingPicks, swingScores } from "@/lib/swing/score-trend";
import { CLUB_LABELS, labelize } from "@/types/golf";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Drill" };
export const dynamic = "force-dynamic";

const list = new Intl.ListFormat("en", { type: "conjunction" });

/**
 * One drill that isn't a scored test - mostly the swing drills - as its own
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
  const swing = area === "swing" ? swingPicks(await swingScores(user.id, await repo.getSwingSessions(user.id))) : [];
  const why = swing.find((pick) => pick.drill.id === drill.id)?.reason ?? null;
  const target = Math.ceil(drill.recommended_reps * drill.success_threshold);
  const words = drill.name.split(" ");
  const tags = [
    AREA_LABELS[area],
    drill.clubs.length ? drill.clubs.slice(0, 2).map((club) => CLUB_LABELS[club]).join(" / ") : null,
    `${drill.recommended_duration} min`,
    `${drill.recommended_reps} reps`,
  ].filter((tag): tag is string => Boolean(tag));

  return (
    <div className="flex flex-col">
      <ArtHero
        art="range"
        height="sm"
        eyebrow={why ? "Picked from your swing" : labelize(drill.skill_trained)}
        title={
          words.length > 2 ? (
            <>
              {words.slice(0, Math.ceil(words.length / 2)).join(" ")}
              <br />
              {words.slice(Math.ceil(words.length / 2)).join(" ")}
            </>
          ) : (
            drill.name
          )
        }
        topLeft={
          <RoundButton href="/practice/drills" tone="hero" label="Back to drills">
            <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </RoundButton>
        }
        className="[&_h1]:text-[40px]"
      />
      <Sheet className="[--bar-fade:var(--c-surface)]">
        <ul className="flex flex-wrap gap-1.5" aria-label="About this drill">
          {tags.map((tag) => (
            <li key={tag} className="inline-flex h-[30px] items-center rounded-full bg-surface-2 px-3 text-[12px] font-semibold">
              {tag}
            </li>
          ))}
          <li className="inline-flex h-[30px] items-center rounded-full bg-accent-soft px-3 text-[12px] font-bold text-accent-strong">
            {labelize(drill.difficulty)}
          </li>
        </ul>

        <section aria-labelledby="why" className="flex flex-col gap-1.5 rounded-[22px] bg-ink p-4 text-white">
          <h2 id="why" className="dsp text-[12px] tracking-[0.1em] text-gold">
            {why ? "Why it's for you" : "What it trains"}
          </h2>
          <p className="text-[15px] leading-[1.45]">{why ?? drill.description}</p>
        </section>

        {why ? <p className="text-[14px] leading-[1.5] text-fg-muted">{drill.description}</p> : null}

        <section aria-labelledby="how" className="flex flex-col gap-2.5">
          <h2 id="how" className="dsp text-[22px] leading-none">
            How to run it
          </h2>
          <ol className="flex flex-col gap-2.5">
            {drill.instructions.map((line, index) => (
              <li key={index} className="flex items-start gap-3">
                <span
                  className={cn(
                    "font-display flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px]",
                    index === 0 ? "bg-accent text-white" : "border-[1.5px] border-fg",
                  )}
                  aria-hidden
                >
                  {index + 1}
                </span>
                <span className="pt-1 text-[14px] leading-[1.45]">{line}</span>
              </li>
            ))}
          </ol>
        </section>

        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex flex-col gap-1 rounded-[22px] bg-surface-2 px-4 py-3.5">
            <dt className="dsp text-[11px] tracking-[0.1em] text-fg-subtle">Count</dt>
            <dd className="text-[14px] leading-snug">
              {drill.metric_to_track}. <strong>Aim for {target} of {drill.recommended_reps}.</strong>
            </dd>
          </div>
          {drill.equipment_required.length ? (
            <div className="flex flex-col gap-1 rounded-[22px] bg-surface-2 px-4 py-3.5">
              <dt className="dsp text-[11px] tracking-[0.1em] text-fg-subtle">You need</dt>
              <dd className="text-[14px] leading-snug">{list.format(drill.equipment_required)}</dd>
            </div>
          ) : null}
        </dl>

        <ActionBar className="[--bar-fade:var(--c-surface)]">
          {area === "swing" ? (
            <ButtonLink href="/swing?record=1" variant="secondary" className={cn(barButton, "bg-surface")}>
              Film a swing
            </ButtonLink>
          ) : null}
          <ButtonLink href={`/practice/start?goal=${drill.id}`} className={barButton}>
            Add to a session
          </ButtonLink>
        </ActionBar>
      </Sheet>
    </div>
  );
}
