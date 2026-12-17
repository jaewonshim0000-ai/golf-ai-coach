import Link from "next/link";
import type { Metadata } from "next";
import { Flag } from "lucide-react";

import { Suspense } from "react";

import { CountBars, DivergingBars, TrendLine } from "@/components/charts";
import { BaselinePicker } from "@/components/stats/baseline-picker";
import { RoundAnalysisToggle } from "@/components/rounds/round-analysis-toggle";
import { UpgradePrompt } from "@/components/billing/plan";
import { hasStrokesGained } from "@/lib/billing/plans";
import { DrillPicks } from "@/components/practice/drill-picks";
import { rankPracticeDrills } from "@/lib/practice/drill-priorities";
import { roundPicks } from "@/lib/practice/recommend";
import { StatsFilters } from "@/components/stats/filters";
import { ShowMore } from "@/components/ui/show-more";
import { Disclosure } from "@/components/ui/disclosure";
import {
  Badge,
  ButtonLink,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  MiniCard,
  PageHero,
  SectionHeading,
  Skeleton,
  Stat,
} from "@/components/ui/primitives";
import type { Club, Lie, SGCategory, ShotType } from "@/types/golf";
import { SG_CATEGORIES, SG_CATEGORY_LABELS, bandStart, labelize } from "@/types/golf";
import type { StatsFilters as Filters } from "@/types/analytics";
import {
  applyFilters,
  buildSegments,
  missBreakdown,
  summarizeStrokesGained,
} from "@/lib/analytics/aggregate";
import {
  getBaseline,
  rebaseRound,
  rebaseSegment,
  rebaseSummary,
} from "@/lib/golf/baselines";
import { summarizeRound } from "@/lib/golf/strokes-gained";
import { classicStats, classicTrends, holeLines } from "@/lib/analytics/classic";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { PLAIN_CATEGORY, simpleView } from "@/lib/simple-view";
import { cn, formatDate, signed, toParLabel } from "@/lib/utils";
import { RelativeDay } from "@/components/ui/local-date";

export const metadata: Metadata = { title: "Play" };
export const dynamic = "force-dynamic";

type Search = {
  baseline?: string;
  range?: string;
  category?: string;
  club?: string;
  lie?: string;
  shot_type?: string;
  distance?: string;
};

function toFilters(search: Search): Filters {
  const filters: Filters = {};
  if (search.range) {
    const days = Number(search.range);
    if (Number.isFinite(days)) {
      filters.from = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    }
  }
  if (search.category) filters.categories = [search.category as SGCategory];
  if (search.club) filters.clubs = [search.club as Club];
  if (search.lie) filters.lies = [search.lie as Lie];
  if (search.shot_type) filters.shotTypes = [search.shot_type as ShotType];
  if (search.distance) {
    const [min, max] = search.distance.split("-").map(Number);
    if (Number.isFinite(min)) filters.minDistance = min;
    if (Number.isFinite(max)) filters.maxDistance = max;
  }
  return filters;
}

export default async function RoundsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await repo.currentUser();
  if (!user) return null;
  const [state, search, courses, billing] = await Promise.all([
    loadPlayerState(user.id),
    searchParams,
    repo.getCourses(user.id),
    repo.getBilling(user.id),
  ]);
  // Strokes gained is the paid reading of a round; the classic numbers stay free.
  const premium = hasStrokesGained(billing.plan);
  const simple = simpleView(user, state.profile);

  // Every round's card gets its own numbers; the classic stats come only from
  // counted rounds (finished, not left out), whichever way they were logged.
  const perRound = state.rounds.map((round) => ({
    round,
    lines: holeLines(
      round,
      courses.find((course) => course.id === round.course_id)?.holes ?? [],
      state.shotsByRound.get(round.id) ?? [],
    ),
  }));
  const countedIds = new Set(state.finishedRounds.map((round) => round.id));
  const counted = perRound.filter(({ round }) => countedIds.has(round.id));
  const classic = classicStats(counted.flatMap(({ lines }) => lines));
  const trends = classicTrends(counted);
  const linesFor = new Map(perRound.map(({ round, lines }) => [round.id, lines]));
  const leftOut = state.rounds.filter((round) => round.status === "complete" && round.excluded_from_analysis).length;
  const leftOutNote = leftOut
    ? simple
      ? ` ${leftOut} round${leftOut === 1 ? " is" : "s are"} not counted.`
      : ` ${leftOut} round${leftOut === 1 ? "" : "s"} left out of the analysis.`
    : "";

  const baseline = search.baseline ? getBaseline(search.baseline) : state.baseline;

  const shots = applyFilters(state.shots, toFilters(search), state.rounds);
  const summary = rebaseSummary(summarizeStrokesGained(shots), baseline);
  const segments = buildSegments(shots).map((segment) => rebaseSegment(segment, baseline));

  const bars = (kind: string, strip = "") =>
    segments
      .filter((segment) => segment.kind === kind)
      .sort((a, b) =>
        kind.endsWith("distance")
          ? bandStart(a.key) - bandStart(b.key)
          : a.sg_per_round - b.sg_per_round,
      )
      .map((segment) => ({ label: segment.label.replace(strip, ""), value: segment.sg_per_round }));

  const misses = missBreakdown(shots).map((miss) => ({
    label: miss.direction === "push" ? "Push (straight right)" : miss.direction === "pull" ? "Pull (straight left)" : labelize(miss.direction),
    value: miss.count,
  }));

  // Trends and the strokes-gained breakdown; the simple view keeps them behind a tap.
  const detailed = (
    <>
          <div className="grid gap-5 md:grid-cols-2">
            <ChartCard title="Fairways hit">
              <TrendLine points={trends.fairways} height={110} unit="%" />
            </ChartCard>
            <ChartCard title="Greens in regulation">
              <TrendLine points={trends.greens} height={110} unit="%" />
            </ChartCard>
            <ChartCard title="Putts per round">
              <TrendLine points={trends.putts} height={110} invert />
            </ChartCard>
            <ChartCard title="Scrambling">
              <TrendLine points={trends.scrambling} height={110} unit="%" />
            </ChartCard>
          </div>

          {premium ? (
          <>
          <div id="breakdown" className="scroll-mt-6" aria-hidden />
          <SectionHeading
            title="Breakdown"
            description={`Every segment of your game, against a ${baseline.label.toLowerCase()}${
              baseline.id === state.baseline.id && state.profile?.handicap_index != null && baseline.handicap !== null
                ? `, the benchmark closest to your ${state.profile.handicap_index} handicap`
                : ""
            }. Pick another benchmark below.`}
          />

          <BaselinePicker current={baseline.id} />

          <Suspense fallback={<Skeleton className="h-9 w-full" />}>
            <StatsFilters
              clubs={[...new Set([...(state.profile?.bag ?? []), ...state.shots.flatMap((shot) => (shot.club ? [shot.club] : []))])]}
            />
          </Suspense>

          {shots.length === 0 ? (
            <EmptyState title="No shots match" message="Widen the filters." />
          ) : (
            <>
              <Card>
                <CardContent className="grid grid-cols-3 gap-x-3 gap-y-4 p-5">
                  <Stat label="Shots" value={summary.shots} sub={`${summary.rounds} rounds`} />
                  <Stat
                    label="SG / round"
                    value={signed(summary.per_round, 2)}
                    tone={summary.per_round >= 0 ? "good" : "bad"}
                  />
                  <Stat
                    label="SG total"
                    value={signed(summary.total, 1)}
                    tone={summary.total >= 0 ? "good" : "bad"}
                  />
                  {SG_CATEGORIES.map((category) => (
                    <Stat
                      key={category}
                      label={SG_CATEGORY_LABELS[category]}
                      value={signed(summary.by_category[category].per_round)}
                      sub={`${summary.by_category[category].shots} shots`}
                      tone={summary.by_category[category].per_round >= 0 ? "good" : "bad"}
                    />
                  ))}
                </CardContent>
              </Card>

              <div className="grid gap-5 lg:grid-cols-2">
                <ChartCard title="By category">
                  <DivergingBars
                    data={SG_CATEGORIES.map((category) => ({
                      label: SG_CATEGORY_LABELS[category],
                      value: summary.by_category[category].per_round,
                    }))}
                  />
                </ChartCard>
                <ChartCard title="Approach by distance">
                  <DivergingBars data={bars("approach_distance", " yd approach")} compact />
                </ChartCard>
                <ChartCard title="Putting by distance">
                  <DivergingBars data={bars("putt_distance", "Putts ")} compact />
                </ChartCard>
                <ChartCard title="By club">
                  <DivergingBars data={bars("club").slice(0, 10)} compact />
                </ChartCard>
                <ChartCard title="By lie">
                  <DivergingBars data={bars("lie")} compact />
                </ChartCard>
                <ChartCard title="Miss directions">
                  <CountBars data={misses} height={150} />
                </ChartCard>
              </div>
            </>
          )}
          </>
          ) : (
            <UpgradePrompt
              title="Strokes-gained breakdown"
              message="See where you gain and lose shots by category, distance, club and lie, against any handicap level."
            />
          )}
    </>
  );

  return (
    <div className="space-y-5">
      <PageHero
        art="course"
        title="Play"
        description="Every round you log, and what the shots say about it."
        action={
          <ButtonLink href="/rounds/new" size="sm">
            <Flag className="h-3.5 w-3.5" /> Add round
          </ButtonLink>
        }
      />

      {state.rounds.length === 0 ? (
        <EmptyState
          title="No rounds yet"
          message="Play your first round to start discovering where you're gaining and losing shots."
          action={
            <ButtonLink href="/rounds/new" size="sm">
              Add round
            </ButtonLink>
          }
        />
      ) : (
        <>
          {/* The hero overlaps whatever comes first; a heading has to clear it. */}
          <section className="space-y-3 pt-12">
            <SectionHeading
              title="Last rounds"
              count={state.rounds.length}
              description={(premium && !simple
                ? "Your scorecards and tracked rounds. SG is strokes gained: + means better than your comparison, − worse. Tee, App (approach), ARG (around the green) and Putt split it by area."
                : "Your scorecards and tracked rounds.") + leftOutNote}
            />
          <ShowMore limit={6} className="grid gap-2.5 md:grid-cols-2">
            {state.rounds.map((round) => {
              const stats = rebaseRound(
                summarizeRound(round, state.shotsByRound.get(round.id) ?? []),
                baseline,
              );
              const lines = linesFor.get(round.id) ?? [];
              const card = classicStats(lines);
              const tracked = stats.sg_holes > 0;
              const toPar = tracked
                ? stats.to_par
                : lines.length
                  ? lines.reduce((sum, line) => sum + line.score - line.par, 0)
                  : null;
              return (
                <MiniCard key={round.id} className="transition-colors hover:border-border-strong">
                  <Link href={`/rounds/${round.id}`} className={cn("block p-3.5", round.excluded_from_analysis && "opacity-60")}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold">
                          {round.course_name}
                          {round.status === "in_progress" ? (
                            <Badge tone="warn" className="ml-2 align-middle">
                              in progress
                            </Badge>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-[11px] text-fg-subtle">
                          {formatDate(round.played_on)} &middot; <RelativeDay day={round.played_on} />
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="tabular text-[20px] font-semibold leading-none">
                          {stats.score ?? "—"}
                        </p>
                        <p className="tabular dsp mt-0.5 text-[10px] tracking-[0.08em] text-fg-subtle">
                          {stats.holes_played < 18
                            ? `${stats.holes_played} hole${stats.holes_played === 1 ? "" : "s"}`
                            : toParLabel(toPar)}
                        </p>
                      </div>
                    </div>

                    {simple ? (
                      tracked && premium ? <PlainRound byCategory={stats.sg_by_category} /> : null
                    ) : tracked && !premium ? (
                      <p className="mt-3 text-[11px] text-fg-subtle">Shot-tracked round · strokes gained with Premium</p>
                    ) : tracked ? (
                      <div className="mt-3 grid grid-cols-5 gap-2">
                        <SGCell label="SG" title="Strokes gained, whole round" value={stats.sg_total} digits={1} />
                        <SGCell label="Tee" title="Strokes gained off the tee" value={stats.sg_by_category.off_the_tee} />
                        <SGCell label="App" title="Strokes gained on approach shots" value={stats.sg_by_category.approach} />
                        <SGCell label="ARG" title="Strokes gained around the green (chips, pitches, bunkers)" value={stats.sg_by_category.around_the_green} />
                        <SGCell label="Putt" title="Strokes gained putting" value={stats.sg_by_category.putting} />
                      </div>
                    ) : (
                      <p className="mt-3 text-[11px] text-fg-subtle">Scorecard round · no strokes gained without shots</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-2.5 text-[11px] text-fg-subtle">
                      <span className="tabular">
                        {simple ? `Fairways ${card.fairways.made} of ${card.fairways.chances}` : `FIR ${card.fairways.made}/${card.fairways.chances}`}
                      </span>
                      <span className="tabular">
                        {simple ? `Greens ${card.greens.made} of ${card.greens.chances}` : `GIR ${card.greens.made}/${card.greens.chances}`}
                      </span>
                      <span className="tabular">
                        Putts {lines.reduce((sum, line) => sum + (line.putts ?? 0), 0)}
                      </span>
                    </div>
                  </Link>
                  {round.status === "complete" ? (
                    <div className="flex items-center justify-between gap-2 border-t border-border px-3.5 py-1.5">
                      {round.excluded_from_analysis ? (
                        <Badge tone="neutral">{simple ? "Not counted" : "Left out of analysis"}</Badge>
                      ) : (
                        <span className="text-[11px] text-fg-subtle">{simple ? "Counted in your stats" : "Counted in analysis"}</span>
                      )}
                      <RoundAnalysisToggle roundId={round.id} excluded={Boolean(round.excluded_from_analysis)} simple={simple} />
                    </div>
                  ) : null}
                </MiniCard>
              );
            })}
          </ShowMore>
          </section>

          <DrillPicks
            title="Practice next"
            description="Your rounds say these drills save the most strokes."
            picks={roundPicks(rankPracticeDrills(state.drills, state))}
          />

          <SectionHeading title="Round statistics" description="Your scoring trends and performance numbers." />
          <Card>
            <CardHeader>
              <CardTitle>Scoring</CardTitle>
            </CardHeader>
            <CardContent>
              <TrendLine points={state.scoringTrend} height={150} invert />
            </CardContent>
          </Card>

          <SectionHeading
            title="Your numbers"
            description={`Across ${classic.holes} holes, from scorecards and shot tracking alike${leftOut ? `, without the ${leftOut} round${leftOut === 1 ? "" : "s"} you left out` : ""}.`}
          />
          <Card>
            <CardContent className="grid grid-cols-3 gap-x-3 gap-y-4 p-5 lg:grid-cols-6">
              <Stat label="Fairways" value={pct(classic.fairways.pct)} sub={`${classic.fairways.made}/${classic.fairways.chances}`} />
              <Stat label="Greens" value={pct(classic.greens.pct)} sub={`${classic.greens.made}/${classic.greens.chances}`} />
              <Stat label="Putts / round" value={one(classic.puttsPerRound)} sub={`${one(classic.threePuttsPerRound)} three-putts`} />
              <Stat label={simple ? "Par saves" : "Scrambling"} value={pct(classic.scrambling.pct)} sub={`${classic.scrambling.made}/${classic.scrambling.chances}`} />
              <Stat label="Sand saves" value={pct(classic.sandSaves.pct)} sub={`${classic.sandSaves.made}/${classic.sandSaves.chances}`} />
              <Stat label="Penalties / round" value={one(classic.penaltiesPerRound)} />
            </CardContent>
            {classic.holes > 0 ? (
              <CardContent className="space-y-3 border-t border-border pt-4">
                <ScoreMix mix={classic.mix} />
                <p className="tabular text-[12px] text-fg-muted">
                  Average score:{" "}
                  {([3, 4, 5] as const).map((par) => `par ${par}s ${one(classic.parAverage[par])}`).join(" · ")}
                </p>
              </CardContent>
            ) : null}
          </Card>

          {simple ? (
            <Disclosure title="Detailed stats" description="Trends, and shots gained and lost by part of your game.">
              <div className="space-y-5">
                {detailed}
              </div>
            </Disclosure>
          ) : (
            detailed
          )}
        </>
      )}
    </div>
  );
}

const pct = (value: number | null) => (value === null ? "—" : `${Math.round(value * 100)}%`);
const one = (value: number | null) => (value === null ? "—" : value.toFixed(1));

/** Where the holes finished against par, as one stacked bar. */
function ScoreMix({ mix }: { mix: { under: number; par: number; bogey: number; double: number } }) {
  const total = mix.under + mix.par + mix.bogey + mix.double;
  const parts = [
    { label: "Birdie or better", value: mix.under, className: "bg-good" },
    { label: "Par", value: mix.par, className: "bg-accent-soft" },
    { label: "Bogey", value: mix.bogey, className: "bg-warn" },
    { label: "Double or worse", value: mix.double, className: "bg-bad" },
  ];
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full" role="img" aria-label={parts.map((part) => `${part.label} ${part.value}`).join(", ")}>
        {parts.map((part) =>
          part.value > 0 ? (
            <span key={part.label} className={part.className} style={{ width: `${(part.value / total) * 100}%` }} />
          ) : null,
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-fg-muted">
        {parts.map((part) => (
          <span key={part.label} className="flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", part.className)} aria-hidden />
            {part.label} <span className="tabular font-medium text-fg">{Math.round((part.value / total) * 100)}%</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function SGCell({ label, title, value, digits = 2 }: { label: string; title: string; value: number; digits?: number }) {
  return (
    <div className="min-w-0" title={title}>
      <p className="dsp text-[10px] tracking-[0.15em] text-fg-subtle">
        <abbr title={title} className="no-underline">{label}</abbr>
      </p>
      <p
        className={cn(
          "tabular mt-0.5 text-[12.5px] font-semibold",
          value > 0.05 ? "text-good" : value < -0.05 ? "text-bad" : "text-fg-muted",
        )}
      >
        {signed(value, digits)}
      </p>
    </div>
  );
}

/** The simple view's line for a shot-tracked round: its best and weakest part in words. */
function PlainRound({ byCategory }: { byCategory: Record<SGCategory, number> }) {
  const ranked = SG_CATEGORIES.map((category) => ({ category, value: byCategory[category] })).sort((a, b) => b.value - a.value);
  return (
    <p className="mt-3 text-[12.5px] leading-relaxed text-fg-muted">
      Best: {PLAIN_CATEGORY[ranked[0]!.category]}. Needs most work: {PLAIN_CATEGORY[ranked.at(-1)!.category]}.
    </p>
  );
}
