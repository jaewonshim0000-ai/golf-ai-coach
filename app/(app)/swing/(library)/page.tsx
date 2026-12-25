import Link from "next/link";
import type { Metadata } from "next";

import { InkTrendLine } from "@/components/charts";
import { DrillTiles } from "@/components/practice/drill-picks";
import { AddSwing } from "@/components/swing/add-swing";
import { SwingMap } from "@/components/swing/swing-map";
import { SwingVideo } from "@/components/swing/swing-video";
import { ButtonLink, Card, HeroPill, InkCard, PageHero, SectionHeading } from "@/components/ui/primitives";
import { Shortcut } from "@/components/ui/scene";
import { ShowMore } from "@/components/ui/show-more";
import { CLUB_LABELS } from "@/types/golf";
import { currentSwingModel } from "@/lib/golf/swing-reference";
import { GPP_VERSION } from "@/lib/golfposepro/result";
import { bodyMap } from "@/lib/swing/body-map";
import { swingPicksFrom } from "@/lib/swing/picks";
import { scoreTrend, swingResult, type SwingResult } from "@/lib/swing/result";
import * as repo from "@/lib/db/repo";
import { remaining } from "@/lib/billing/plans";
import { loadPlayerState } from "@/lib/player-state";
import { cn } from "@/lib/utils";
import { LocalDate } from "@/components/ui/local-date";

export const metadata: Metadata = { title: "Swing" };
export const dynamic = "force-dynamic";

/** The score trend reads this many of the latest swings, from one camera side. */
const TREND_SWINGS = 12;

/** How the swing score has moved: the line, and the change on the swings before. The map above has the score itself. */
function ScoreTrend({ points }: { points: { date: string; value: number }[] }) {
  if (points.length < 2) return null;
  const { recent, change } = scoreTrend(points);
  return (
    <section className="space-y-4">
      <SectionHeading title="Your trend" />
      <InkCard className="flex flex-col gap-3 p-5">
        {change !== null && Math.abs(change) >= 0.05 ? (
          <span className={cn("inline-flex h-[30px] items-center self-start rounded-full px-3 text-[12px] font-bold", change > 0 ? "bg-accent text-accent-fg" : "bg-[#3a3f33] text-[#e9a08e]")}>
            {change > 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)} on the {recent === 1 ? "one" : recent} before
          </span>
        ) : null}
        <InkTrendLine label="Swing score" points={points} dates="day" />
      </InkCard>
    </section>
  );
}

export default async function SwingLibraryPage() {
  const user = await repo.currentUser();
  if (!user) return null;
  const [state, billing] = await Promise.all([loadPlayerState(user.id), repo.getBilling(user.id)]);

  const swings = [...state.swingSessions].sort((a, b) => b.created_at.localeCompare(a.created_at));

  // Scores are worked out from each swing's tracks, so the trend always uses
  // today's rubric. Camera sides score different checks, so it keeps to the latest swing's side.
  // ponytail: ~40 KB of tracks a swing per visit; store the score on save if this gets slow.
  const newest = swings[0];
  const sameSide = newest ? swings.filter((session) => session.camera_angle === newest.camera_angle).slice(0, TREND_SWINGS) : [];
  const models = await repo.getSwingModels(user.id, sameSide.map((session) => session.id));
  const scores = new Map<string, number>();
  /** The newest swing with anything measured: the one on the map. */
  let latest: { id: string; result: SwingResult } | null = null;
  /** The newest swing no one has read yet: opening it scores it. */
  let unread: string | null = null;
  const trend: { date: string; value: number }[] = [];
  for (const session of sameSide) {
    const model = models.get(session.id) ?? null;
    // A reference is someone else's swing, so it never counts toward yours.
    if (model?.reference) continue;
    if (!currentSwingModel(model, session) || model.golfPosePro?.version !== GPP_VERSION) {
      unread ??= session.id;
      continue;
    }
    const result = swingResult(model);
    if (result.measured.length) latest ??= { id: session.id, result };
    if (result.score === null) continue;
    scores.set(session.id, result.score);
    trend.unshift({ date: session.created_at, value: result.score });
  }

  const add = (big: boolean) => (
    <AddSwing
      big={big}
      left={remaining(billing, "swing")}
      plan={billing.plan}
      bag={[...new Set([...(state.profile?.bag ?? []), ...state.shots.flatMap((shot) => (shot.club ? [shot.club] : []))])]}
    />
  );
  const open = latest?.id ?? unread;
  const map = latest ? bodyMap(latest.result, newest!.camera_angle) : { parts: [], first: null };

  return (
    <div className="space-y-10">
      <PageHero
        art="swing"
        title="Swing"
        action={open ? add(false) : undefined}
        pills={swings.length ? <HeroPill tone="solid">{swings.length} video{swings.length === 1 ? "" : "s"}</HeroPill> : undefined}
      />

      <SwingMap
        {...map}
        score={latest?.result.score ?? null}
        swingHref={open ? `/swing/${open}` : null}
      >
        {add(true)}
      </SwingMap>

      {latest ? <DrillTiles picks={swingPicksFrom(latest.result, null)} /> : null}

      <nav aria-label="More for your swing" className="grid grid-cols-2 gap-4">
        <Shortcut href="/swing/references" art="pose-finish" label="Compare swings" />
        <Shortcut href="/practice/drills?area=swing" art="cones" label="Swing drills" />
      </nav>

      <ScoreTrend points={trend} />

      {swings.length ? (
        <section className="space-y-4">
          <SectionHeading title="Your swings" count={swings.length} />
          <ShowMore limit={4} className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {swings.map((session) => (
              <Link key={session.id} href={`/swing/${session.id}`} className="press group block">
                <Card className="overflow-hidden">
                  <SwingVideo
                    id={session.id}
                    videoUrl={session.video_url}
                    className="aspect-[3/4] rounded-none transition-opacity group-hover:opacity-90"
                  />
                  {scores.has(session.id) ? (
                    <span className="font-display tabular absolute right-2.5 top-2.5 flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-gold text-[17px] text-[#141612]">
                      <span className="sr-only">Score </span>{scores.get(session.id)!.toFixed(1)}
                    </span>
                  ) : null}
                  <div className="p-3.5">
                    <p className="truncate text-[14px] font-semibold">{CLUB_LABELS[session.club]}</p>
                    <p className="mt-0.5 truncate text-[12px] text-fg-subtle"><LocalDate iso={session.created_at} short /></p>
                  </div>
                </Card>
              </Link>
            ))}
          </ShowMore>
        </section>
      ) : null}

      {/* The calibration page writes into this project, so it exists only under npm run dev. */}
      {process.env.NODE_ENV === "development" ? <ButtonLink href="/swing/calibrate" variant="secondary" size="sm">Score calibration</ButtonLink> : null}
    </div>
  );
}
