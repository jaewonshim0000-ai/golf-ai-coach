import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

import { SessionBuilder, type PlanPreview } from "@/components/practice/session-builder";
import { ButtonLink, PageHero } from "@/components/ui/primitives";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { PRACTICE_GOALS, earnedTolerance, goalForWeakness, practiceGoal, type GoalId } from "@/lib/practice/goals";
import { PLAN_LENGTHS, buildPlan, goalBand, planLengthFor } from "@/lib/practice/plan";
import { yardBand } from "@/lib/practice/tests";
import { DRILLS_BY_ID } from "@/lib/seed/drills";
import { goalsForDrill, rankPracticeDrills } from "@/lib/practice/drill-priorities";
import { asDrill, isPersonalDrillId } from "@/lib/practice/personal-drill";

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
  const [state, personal] = await Promise.all([
    loadPlayerState(user.id),
    search.goal && isPersonalDrillId(search.goal) ? repo.getPersonalDrill(user.id, search.goal) : null,
  ]);
  // A drill link (from a swing, a round, a drill page or the player's own drill) puts that drill in the plan.
  const focus = personal ? asDrill(personal) :
    search.goal && DRILLS_BY_ID.has(search.goal) && !practiceGoal(search.goal) ? DRILLS_BY_ID.get(search.goal)! : null;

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
    (focus ? goalsForDrill(focus)[0] : undefined) ??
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

  const previews: Record<string, PlanPreview> = {};
  const bands: Partial<Record<GoalId, string>> = {};
  for (const goal of PRACTICE_GOALS) {
    const last = lastOffsets(goal.id);
    const band = earnedTolerance(goal, last);
    if (band !== null) bands[goal.id] = `${band} ${goal.unit === "feet" ? "ft" : "yd"} band${last ? " earned" : ""}`;
    for (const minutes of PLAN_LENGTHS) {
      const plan = buildPlan(minutes, goal.id, last, priorities.map(({ drill }) => drill.id), focus ?? undefined, yardages[goal.id]);
      previews[`${minutes}:${goal.id}`] = {
        title: plan.title,
        blocks: plan.items.map((item) => ({
          block: item.block,
          duration: item.duration,
          name: (item.drill_id === focus?.id ? focus : DRILLS_BY_ID.get(item.drill_id))?.name ?? item.drill_id,
          objective: item.objective,
          prioritized: state.practiceDrillPriorities.includes(item.drill_id),
          focus: item.drill_id === focus?.id,
        })),
      };
    }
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
        previews={previews}
        bands={bands}
        yardages={yardages}
        priorityNames={priorities.map(({ drill }) => drill.name)}
        focus={focus ? { id: focus.id, name: focus.name } : null}
      />
    </div>
  );
}
