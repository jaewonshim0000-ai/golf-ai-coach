import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

import { SessionBuilder } from "@/components/practice/session-builder";
import { ButtonLink, PageHero } from "@/components/ui/primitives";
import { isPro } from "@/lib/billing/plans";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { PRACTICE_GOALS, earnedTolerance, goalForWeakness, practiceGoal, type GoalId } from "@/lib/practice/goals";
import { goalBand, planLengthFor } from "@/lib/practice/plan";
import { yardBand } from "@/lib/practice/tests";
import { DRILLS_BY_ID } from "@/lib/seed/drills";
import { goalsForDrill, rankPracticeDrills } from "@/lib/practice/drill-priorities";
import { asDrill } from "@/lib/practice/personal-drill";

export const metadata: Metadata = { title: "Start practice" };
export const dynamic = "force-dynamic";

export default async function StartPracticePage({
  searchParams,
}: {
  searchParams: Promise<{ goal?: string }>;
}) {
  const user = await repo.currentUser();
  if (!user) return null;
  const search = await searchParams;
  const [state, billing, personal] = await Promise.all([loadPlayerState(user.id), repo.getBilling(user.id), repo.getPersonalDrills(user.id)]);
  // Personal drills are Pro's: they can go in a plan while the player is on Pro.
  const mine = isPro(billing.plan) ? personal.map(asDrill) : [];
  // A drill link (from a swing, a round or a drill page) puts that drill in the plan; a link from the player's own drill ticks it.
  const focus = search.goal && DRILLS_BY_ID.has(search.goal) && !practiceGoal(search.goal) ? DRILLS_BY_ID.get(search.goal)! : null;
  const linked = mine.find((drill) => drill.id === search.goal);
  const came = focus ?? linked;

  // The last test per goal sets today's band.
  const lastOffsets = (goal: GoalId) =>
    state.drillAttempts
      .filter((attempt) => attempt.drill_id === `drill_${goal}` && attempt.shot_offsets?.length)
      .sort((a, b) => a.completed_at.localeCompare(b.completed_at))
      .at(-1)?.shot_offsets;

  const ranked = rankPracticeDrills(state.drills, state);
  const priorities = ranked.filter(({ drill }) => state.practiceDrillPriorities.includes(drill.id));
  const needed = ranked.find((entry) => entry.reason);
  const recommended = needed ? goalsForDrill(needed.drill)[0]! : goalForWeakness(state.weaknesses[0] ?? null);
  const preferredGoal = priorities[0] ? goalsForDrill(priorities[0].drill)[0] : undefined;
  // Links arrive with a goal, a drill id or a weakness id.
  const asked =
    PRACTICE_GOALS.find((goal) => goal.id === search.goal || `drill_${goal.id}` === search.goal)?.id ??
    (came ? goalsForDrill(came)[0] : undefined) ??
    (state.weaknesses.some((weakness) => weakness.id === search.goal)
      ? goalForWeakness(state.weaknesses.find((weakness) => weakness.id === search.goal)!)
      : undefined);

  // A "Practice this" link names a weakness: its yardage sets the plan's distance.
  const askedWeakness = state.weaknesses.find((weakness) => weakness.id === search.goal);
  const bandFor = (goal: GoalId) =>
    askedWeakness && goalForWeakness(askedWeakness) === goal && yardBand(askedWeakness.key)
      ? askedWeakness.key
      : goalBand(state.weaknesses, goal);
  const yardages = Object.fromEntries(PRACTICE_GOALS.map((goal) => [goal.id, bandFor(goal.id)])) as Partial<Record<GoalId, string>>;

  const lasts: Partial<Record<GoalId, number[] | null>> = {};
  const bands: Partial<Record<GoalId, string>> = {};
  for (const goal of PRACTICE_GOALS) {
    const last = lastOffsets(goal.id);
    lasts[goal.id] = last ?? null;
    const band = earnedTolerance(goal, last);
    if (band !== null) bands[goal.id] = `${band} ${goal.unit === "feet" ? "ft" : "yd"} band${last ? " earned" : ""}`;
  }

  return (
    <div className="space-y-5">
      <PageHero
        art="plain"
        size="sm"
        eyebrow="Build a plan"
        title="Start practice"
        description="Warm up, work on it, test it, then prove it under pressure."
        topLeft={
          <ButtonLink href="/practice" variant="onHero" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Practice
          </ButtonLink>
        }
      />
      <SessionBuilder
        goals={PRACTICE_GOALS.map((goal) => goal.id)}
        recommended={recommended}
        initialGoal={asked ?? preferredGoal ?? recommended}
        initialMinutes={planLengthFor(state.profile?.typical_practice_duration)}
        lastOffsets={lasts}
        bands={bands}
        yardages={yardages}
        priorities={priorities.map(({ drill }) => drill)}
        focus={focus}
        mine={mine}
        initialMine={linked ? [linked.id] : []}
      />
    </div>
  );
}
