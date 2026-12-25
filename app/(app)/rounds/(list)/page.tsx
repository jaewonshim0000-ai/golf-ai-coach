import Link from "next/link";
import type { Metadata } from "next";
import { Flag } from "lucide-react";

import { Suspense } from "react";

import { CountBars, DivergingBars, TrendLine } from "@/components/charts";
import { AddHandicap } from "@/components/stats/add-handicap";
import { UpgradePrompt } from "@/components/billing/plan";
import { hasStrokesGained } from "@/lib/billing/plans";
import { DrillTiles } from "@/components/practice/drill-picks";
import { RoundMap } from "@/components/rounds/round-map";
import { RelativeDay } from "@/components/ui/local-date";
import { rankPracticeDrills } from "@/lib/practice/drill-priorities";
import { roundPicks } from "@/lib/practice/recommend";
import { StatsFilters } from "@/components/stats/filters";
import { HoleArt, SceneCard } from "@/components/ui/scene";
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
  rebaseSegment,
  rebaseSummary,
} from "@/lib/golf/baselines";
import { summarizeRound } from "@/lib/golf/strokes-gained";
import { classicStats, classicTrends, holeLines } from "@/lib/analytics/classic";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { golferLike, simpleView } from "@/lib/simple-view";
import { cn, signed, toParLabel } from "@/lib/utils";

export const metadata: Metadata = { title: "Play" };
export const dynamic = "force-dynamic";

type Search = {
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
  const rounds = perRound.map(({ round, lines }) => {
    const { score, to_par, holes_played } = summarizeRound(round, state.shotsByRound.get(round.id) ?? []);
    return {
      round,
      lines,
      score,
      holes: holes_played,
      toPar: to_par ?? (lines.length ? lines.reduce((sum, line) => sum + line.score - line.par, 0) : null),
    };
  });
  const latest = rounds[0];

  const { baseline } = state;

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

  // Trends and the strokes-gained breakdown, behind a tap.
  const detailed = (
    <>
          <Card>
            <CardContent className="grid grid-cols-3 gap-x-3 gap-y-4 p-5 lg:grid-cols-6">
              <Stat label="Sand saves" value={pct(classic.sandSaves.pct)} sub={`${classic.sandSaves.made}/${classic.sandSaves.chances}`} />
              <Stat label="Three-putts" value={one(classic.threePuttsPerRound)} sub="a round" />
              <Stat label="Penalties" value={one(classic.penaltiesPerRound)} sub="a round" />
              {([3, 4, 5] as const).map((par) => <Stat key={par} label={`Par ${par}s`} value={one(classic.parAverage[par])} sub="average" />)}
            </CardContent>
          </Card>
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
            description={`Compared with ${golferLike(baseline.label)}`}
          />

          {state.profile?.handicap_index == null ? <AddHandicap /> : null}
          <p className="text-[13px] leading-relaxed text-fg-muted">SG is strokes gained: + is better than that golfer, − is worse.</p>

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
              message="See where you gain and lose shots."
            />
          )}
    </>
  );

  return (
    <div className="space-y-10">
      <PageHero
        art="play"
        title="Play"
        action={latest ? (
          <ButtonLink href="/rounds/new" size="sm">
            <Flag className="h-3.5 w-3.5" /> Add round
          </ButtonLink>
        ) : undefined}
      />

      {!latest ? (
        <SceneCard label="Your rounds" title="Your first round" art={<HoleArt />}>
          <h3 className="dsp text-[28px] leading-[1.02]">Log a round</h3>
          <p className="mb-7 mt-2.5 text-[15px] leading-snug text-ink-fg/85">See every hole here, and where your shots go.</p>
          <ButtonLink href="/rounds/new" size="lg"><Flag className="h-4 w-4" aria-hidden /> Add round</ButtonLink>
        </SceneCard>
      ) : (
        <>
          <RoundMap
            round={{
              id: latest.round.id,
              course: latest.round.course_name,
              day: latest.round.played_on,
              // A live scorecard has no total yet: the strokes so far.
              score: latest.score ?? (latest.lines.length ? latest.lines.reduce((sum, line) => sum + line.score, 0) : null),
              toPar: latest.toPar,
              playing: latest.round.status === "in_progress",
            }}
            holes={latest.lines}
          />

          <section className="space-y-4">
            <SectionHeading title="Your rounds" count={rounds.length} />
            <Card className="space-y-5 p-4">
              {state.scoringTrend.length > 1 ? <div className="px-1 pt-1"><TrendLine points={state.scoringTrend} height={110} invert /></div> : null}
              <ShowMore as="ul" limit={3} className="space-y-3">
                {rounds.map(({ round, score, holes, toPar }) => (
                  <li key={round.id}>
                    <Link href={`/rounds/${round.id}`} className={cn("press flex min-h-[76px] items-center gap-4 rounded-2xl border border-border bg-surface-2 p-3 pr-4", round.excluded_from_analysis && "opacity-60")}>
                      <span className="font-display tabular flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[20px] text-accent-strong">{score ?? "—"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold">{round.course_name}</span>
                        <span className="mt-0.5 block text-[12px] text-fg-subtle">
                          <RelativeDay day={round.played_on} />
                          {holes > 0 && holes < 18 ? ` · ${holes} hole${holes === 1 ? "" : "s"}` : ""}
                        </span>
                      </span>
                      {round.status === "in_progress" ? <Badge tone="warn">Playing</Badge>
                        : round.excluded_from_analysis ? <Badge tone="neutral">Not counted</Badge>
                        : toPar !== null ? <span className="tabular text-[14px] font-bold text-fg-muted">{toParLabel(toPar)}</span> : null}
                    </Link>
                  </li>
                ))}
              </ShowMore>
            </Card>
          </section>

          <section className="space-y-4">
            <SectionHeading title="Your numbers" />
            <Card className="space-y-7 p-5">
              <div className="grid grid-cols-4 gap-2">
                <Ring label="Fairways" part={classic.fairways.pct} />
                <Ring label="Greens" part={classic.greens.pct} />
                <Ring label={simple ? "Par saves" : "Scrambling"} part={classic.scrambling.pct} />
                <Ring label="Putts" part={null} value={one(classic.puttsPerRound)} />
              </div>
              {classic.holes > 0 ? <ScoreMix mix={classic.mix} /> : null}
            </Card>
          </section>

          <DrillTiles title="Practice next" picks={roundPicks(rankPracticeDrills(state.drills, state))} />

          {/* Open when a link or a filter asked for a cut of the shots. */}
          <Disclosure title="Detailed stats" defaultOpen={Object.keys(search).length > 0}>
            <div className="space-y-5">{detailed}</div>
          </Disclosure>
        </>
      )}
    </div>
  );
}

const pct = (value: number | null) => (value === null ? "—" : `${Math.round(value * 100)}%`);
const one = (value: number | null) => (value === null ? "—" : value.toFixed(1));

/** A share as a ring that fills, or a plain ring around a number. */
function Ring({ label, part, value }: { label: string; part: number | null; value?: string }) {
  const length = 2 * Math.PI * 27;
  return (
    <div className="flex min-w-0 flex-col items-center gap-2">
      <span className="relative flex h-16 w-16 items-center justify-center">
        <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="32" cy="32" r="27" fill="none" stroke="var(--c-track)" strokeWidth="6" />
          {part ? <circle cx="32" cy="32" r="27" fill="none" stroke="var(--c-good)" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${part * length} ${length}`} /> : null}
        </svg>
        <span className="font-display tabular relative text-[17px] leading-none">{value ?? pct(part)}</span>
      </span>
      <span className="text-[12px] font-semibold text-fg-muted">{label}</span>
    </div>
  );
}

/** Where the holes finished against par, as one stacked bar. */
function ScoreMix({ mix }: { mix: { under: number; par: number; bogey: number; double: number } }) {
  const total = mix.under + mix.par + mix.bogey + mix.double;
  const parts = [
    { label: "Birdie or better", value: mix.under, className: "bg-good" },
    { label: "Par", value: mix.par, className: "bg-fg" },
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
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2.5 text-[12px] text-fg-muted">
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
