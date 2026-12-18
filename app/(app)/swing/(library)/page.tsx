import Link from "next/link";
import type { Metadata } from "next";

import { InkTrendLine } from "@/components/charts";
import { AddSwing } from "@/components/swing/add-swing";
import { SwingVideo } from "@/components/swing/swing-video";
import { Badge, ButtonLink, EmptyState, HeroPill, InkCard, PageHero, SectionHeading } from "@/components/ui/primitives";
import { ShowMore } from "@/components/ui/show-more";
import { CLUB_LABELS, labelize } from "@/types/golf";
import { diagnoseSwing } from "@/lib/golf/swing-metrics";
import { currentSwingModel } from "@/lib/golf/swing-reference";
import { GPP_VERSION } from "@/lib/golfposepro/result";
import { scoreTrend, swingResult } from "@/lib/swing/result";
import * as repo from "@/lib/db/repo";
import { remaining } from "@/lib/billing/plans";
import { loadPlayerState } from "@/lib/player-state";
import { cn } from "@/lib/utils";
import { LocalDate } from "@/components/ui/local-date";

export const metadata: Metadata = { title: "Swing" };
export const dynamic = "force-dynamic";

/** The score trend reads this many of the latest swings, from one camera side. */
const TREND_SWINGS = 12;

/** How the swing score has moved: the recent average, its change, and the line behind it. */
function ScoreTrend({ view, points }: { view: string; points: { date: string; value: number }[] }) {
  const { recent, average, change } = scoreTrend(points);
  if (average === null) return null;
  return (
    <InkCard aria-label="Swing score trend" className="flex flex-col gap-2.5 p-5">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="dsp text-[11px] text-[#c9ccbf]">Swing score · {view}</span>
          <span className="font-display tabular text-[56px] leading-[0.9]">{average.toFixed(1)}</span>
          <span className="text-[12px] text-[#c9ccbf]">
            {recent === 1 ? "Your latest swing" : `Average of your last ${recent}`}
          </span>
        </div>
        {change !== null && Math.abs(change) >= 0.05 ? (
          <span className={cn("inline-flex h-[30px] shrink-0 items-center rounded-full px-3 text-[12px] font-bold", change > 0 ? "bg-accent" : "bg-[#3a3f33] text-[#e9a08e]")}>
            {change > 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)} on the {recent === 1 ? "one" : recent} before
          </span>
        ) : null}
      </div>
      {points.length > 1 ? (
        <InkTrendLine label="Swing score" points={points} dates="day" />
      ) : (
        <p className="text-[13px] text-[#c9ccbf]">Your trend line appears after your next {view.toLowerCase()} swing.</p>
      )}
    </InkCard>
  );
}

export default async function SwingLibraryPage() {
  const user = await repo.currentUser();
  if (!user) return null;
  const [state, billing] = await Promise.all([loadPlayerState(user.id), repo.getBilling(user.id)]);

  const swings = [...state.swingSessions].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((session) => {
    const measurements = state.swingMeasurements.filter((m) => m.swing_session_id === session.id && m.source === "manual");
    return { session, diagnostic: diagnoseSwing(measurements) };
  });

  // Scores are worked out from each swing's tracks, so the trend always uses
  // today's rubric. Camera sides score different checks, so it keeps to the latest swing's side.
  // ponytail: ~40 KB of tracks a swing per visit; store the score on save if this gets slow.
  const newest = swings[0]?.session;
  const sameSide = newest ? swings.map(({ session }) => session).filter((session) => session.camera_angle === newest.camera_angle).slice(0, TREND_SWINGS) : [];
  const models = await repo.getSwingModels(user.id, sameSide.map((session) => session.id));
  const scores = new Map<string, number>();
  const trend = sameSide
    .flatMap((session) => {
      const model = models.get(session.id) ?? null;
      // A reference is someone else's swing, so it never counts toward yours.
      const fresh = currentSwingModel(model, session) && model.golfPosePro?.version === GPP_VERSION && !model.reference;
      const score = fresh ? swingResult(model).score : null;
      if (score !== null) scores.set(session.id, score);
      return score === null ? [] : [{ date: session.created_at, value: score }];
    })
    .reverse();

  return (
    <div className="space-y-5">
      <PageHero
        className="mb-0"
        art="swing"
        size="sm"
        eyebrow="Your swing"
        title="Swing"
        action={<AddSwing left={remaining(billing, "swing")} plan={billing.plan} bag={[...new Set([...(state.profile?.bag ?? []), ...state.shots.flatMap((shot) => (shot.club ? [shot.club] : []))])]} />}
        pills={
          <>
            <HeroPill tone="solid">{swings.length} videos</HeroPill>
            <HeroPill>{state.swingFindings.length} findings</HeroPill>
          </>
        }
      />

      <div className="flex flex-wrap justify-end gap-2">
        {/* The calibration page writes into this project, so it exists only under npm run dev. */}
        {process.env.NODE_ENV === "development" ? <ButtonLink href="/swing/calibrate" variant="secondary" size="sm">Score calibration</ButtonLink> : null}
        <ButtonLink href="/swing/references" variant="secondary" size="sm">Reference library</ButtonLink>
      </div>
      {newest ? <ScoreTrend view={labelize(newest.camera_angle)} points={trend} /> : null}
      {swings.length === 0 ? (
        <EmptyState
          title="No swings yet"
          message="Record or upload one face-on swing. We automatically add video guides and a supported observation."
        />
      ) : (
        <section className="space-y-3">
        <SectionHeading title="Swing recordings" count={swings.length} description="Open a recording to review your swing." />
        <ShowMore limit={8} className="relative grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {swings.map(({ session, diagnostic }) => (
            <Link key={session.id} href={`/swing/${session.id}`} className="group block">
              <SwingVideo
                id={session.id}
                videoUrl={session.video_url}
                className="aspect-[3/4] transition-opacity group-hover:opacity-90"
              />
              <div className="mt-2 space-y-1">
                <p className="truncate text-[12.5px] font-semibold">
                  {CLUB_LABELS[session.club]}
                </p>
                <p className="truncate text-[10.5px] text-fg-subtle">
                  {labelize(session.camera_angle)} &middot;{" "}
                  <LocalDate iso={session.created_at} />
                </p>
                {scores.has(session.id) ? (
                  <Badge tone="accent">Score {scores.get(session.id)!.toFixed(1)} / 10</Badge>
                ) : diagnostic.measured === 0 ? (
                  <Badge tone="neutral">{session.analysis_status === "processed" ? "Review analysis" : "Open swing review"}</Badge>
                ) : (
                  <Badge tone={diagnostic.outOfRange.length > 0 ? "warn" : "good"}>
                    {diagnostic.outOfRange.length > 0
                      ? `${diagnostic.outOfRange.length} check${diagnostic.outOfRange.length === 1 ? "" : "s"} outside the usual range`
                      : "All checks in the usual range"}
                  </Badge>
                )}
              </div>
            </Link>
          ))}
        </ShowMore>
        </section>
      )}
    </div>
  );
}
