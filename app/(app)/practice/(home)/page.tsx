import Link from "next/link";
import type { Metadata } from "next";

import { resetDemoAction } from "@/app/actions";
import { DemoNotice } from "@/components/dashboard/sections";
import { PracticeDrillPriorities } from "@/components/practice/drill-priorities";
import { DrillTiles } from "@/components/practice/drill-picks";
import { GameMap } from "@/components/practice/game-map";
import { PracticeHistory } from "@/components/practice/practice-history";
import { HeroPill, MiniCard, PageHero, Progress } from "@/components/ui/primitives";
import { Shortcut } from "@/components/ui/scene";
import { Disclosure } from "@/components/ui/disclosure";
import { isPro } from "@/lib/billing/plans";
import { benchmarkFor, benchmarkNote } from "@/lib/practice/benchmark";
import { rankPracticeDrills } from "@/lib/practice/drill-priorities";
import { gameAreas } from "@/lib/practice/game-map";
import { mergePicks, roundPicks } from "@/lib/practice/recommend";
import { latestSwingPicks } from "@/lib/swing/picks";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { simpleView } from "@/lib/simple-view";

export const metadata: Metadata = { title: "Practice" };
export const dynamic = "force-dynamic";

export default async function PracticePage() {
  const user = await repo.currentUser();
  if (!user) return null;
  const [state, billing] = await Promise.all([loadPlayerState(user.id), repo.getBilling(user.id)]);

  // The best result on every drill already being tracked.
  const best = state.practiceTrends
    .map((trend) => state.drills.find((drill) => drill.id === trend.drill_id))
    .filter((drill): drill is NonNullable<typeof drill> => Boolean(drill))
    .map((drill) => benchmarkFor(drill, state.drillAttempts));

  const name = state.profile?.display_name ?? "";
  const initials = name.split(/\s+/).map((word) => word[0] ?? "").join("").slice(0, 2).toUpperCase();
  const handicap = state.profile?.handicap_index;
  const simple = simpleView(user, state.profile);

  // Everything ends in drills: what the last swing and the recent rounds point at.
  const ranked = rankPracticeDrills(state.drills, state);
  const fromSwing = await latestSwingPicks(user.id, state.swingSessions);
  const picks = mergePicks(fromSwing, roundPicks(ranked));

  return (
    <div className="space-y-10">
      <PageHero
        art="practice"
        title="Practice"
        topRight={
          <Link
            href="/profile"
            aria-label="Profile"
            className="flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-white bg-accent text-[14px] font-bold text-accent-fg md:hidden"
          >
            {initials || "You"}
          </Link>
        }
        pills={
          <>
            {handicap !== null && handicap !== undefined ? <HeroPill tone="solid">{simple ? "Handicap" : "HCP"} {handicap.toFixed(1)}</HeroPill> : null}
            <HeroPill>{state.volume.sessions_completed} sessions</HeroPill>
          </>
        }
      />

      {repo.mode() === "demo" ? <DemoNotice onReset={resetDemoAction} /> : null}

      <GameMap {...gameAreas(state)} versus={state.baseline.label} simple={simple} />

      <DrillTiles picks={picks} />

      <nav aria-label="More practice" className="grid grid-cols-3 gap-4">
        <Shortcut href="/practice/start" art="ob-timer" label="Build a plan" />
        <Shortcut href="/practice/drills" art="target" label="All drills" />
        <Shortcut href={isPro(billing.plan) ? "/practice/drills/mine" : "/practice/drills/mine/new"} art="coach" label="My own drill" />
      </nav>

      <PracticeHistory sessions={state.practiceSessions} streakWeeks={state.volume.streak_weeks} />

      {best.length ? (
        <Disclosure title="Best results" count={best.length}>
          <div className="grid gap-2.5 md:grid-cols-2">
            {best.map((benchmark) => (
              <MiniCard key={benchmark.drill.id} className="space-y-2.5 bg-surface-2 p-3.5">
                <p className="truncate text-[13px] font-semibold">{benchmark.drill.name}</p>
                <Progress value={benchmark.best?.score ?? 0} tone={benchmark.beaten ? "good" : "warn"} label={`${benchmark.drill.name}, best result`} />
                <p className="text-[12px] text-fg-muted">{benchmarkNote(benchmark)}</p>
              </MiniCard>
            ))}
          </div>
        </Disclosure>
      ) : null}

      <PracticeDrillPriorities
        drills={ranked}
        initialSelected={state.practiceDrillPriorities}
      />
    </div>
  );
}
