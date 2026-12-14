import type { Drill, PracticeBlock, PracticeItem } from "../../types/practice";
import { DRILLS, DRILLS_BY_ID } from "../seed/drills";
import { GOAL_SHORT, PRACTICE_GOALS, earnedTolerance, goalForWeakness, type GoalId } from "./goals";
import { blocksForDrill, goalsForDrill } from "./drill-priorities";
import { isPersonalDrillId } from "./personal-drill";
import { practiceTest, testObjective, testsForBand, yardBand } from "./tests";

/**
 * A practice plan: warm up, fix it, test it, then prove it under pressure.
 *
 * The skill block is always the goal's ten-ball test, scored against a band
 * the player earned last time, so every plan produces a number comparable
 * with the one before. Matching saved drills fill the other work blocks,
 * with a fixed set of defaults when the player hasn't chosen one.
 */

export const PLAN_LENGTHS = [15, 30, 60] as const;
export type PlanLength = (typeof PLAN_LENGTHS)[number];

/** The longest plan that fits the player's usual session, never shorter than the shortest plan. */
export function planLengthFor(minutes: number | null | undefined): PlanLength {
  return [...PLAN_LENGTHS].reverse().find((length) => length <= (minutes ?? 30)) ?? PLAN_LENGTHS[0];
}

const LAYOUT: Record<PlanLength, [PracticeBlock, number][]> = {
  15: [
    ["warm_up", 5],
    ["skill", 10],
  ],
  30: [
    ["warm_up", 5],
    ["technical", 10],
    ["skill", 10],
    ["pressure", 5],
  ],
  60: [
    ["warm_up", 10],
    ["technical", 15],
    ["skill", 10],
    ["variable", 10],
    ["pressure", 15],
  ],
};

const LIBRARY: Record<GoalId, Partial<Record<PracticeBlock, string>>> = {
  driver_accuracy: {
    warm_up: "drill_warmup_ladder",
    technical: "test_driver_distance",
    variable: "test_driver_accuracy",
    pressure: "drill_driver_pressure_ladder",
  },
  iron_accuracy: {
    warm_up: "drill_warmup_ladder",
    technical: "test_dispersion_100_150",
    variable: "test_line_150_200",
    pressure: "drill_one_ball_pressure",
  },
  wedge_accuracy: {
    warm_up: "drill_warmup_ladder",
    technical: "test_dispersion_50_100",
    variable: "drill_wedge_random_yardage",
    pressure: "drill_one_ball_pressure",
  },
  chip_accuracy: {
    warm_up: "drill_putting_warmup",
    technical: "test_short_chip",
    variable: "test_mixed_chip",
    pressure: "test_up_and_down",
  },
  putting_conversion: {
    warm_up: "drill_putting_warmup",
    technical: "test_putt_gate",
    variable: "test_lag_20_30",
    pressure: "test_putt_spiral",
  },
};

/** The yardage of the costliest weakness this goal attacks, so its plan works at that distance. */
export function goalBand(weaknesses: { category: string; key: string }[], goalId: GoalId): string | undefined {
  return weaknesses.find((weakness) => goalForWeakness(weakness) === goalId && yardBand(weakness.key))?.key;
}

export type Plan = {
  title: string;
  focus: string;
  items: Omit<PracticeItem, "id" | "session_id">[];
};

export function buildPlan(
  minutes: PlanLength,
  goalId: GoalId,
  lastOffsets?: number[] | null,
  priorityDrillIds: string[] = [],
  /**
   * Drills the player came for (from a swing or a drill page, or their own
   * drills), first to last: each takes the first free block it is made for
   * when it trains this goal. A personal drill was made for this player, so it
   * trains any goal. Drills past the plan's free blocks are left out.
   */
  focus: Drill[] = [],
  /** The yardage band the player loses strokes from, such as "150-175": its tests come first. */
  band?: string,
): Plan {
  const goal = PRACTICE_GOALS.find((candidate) => candidate.id === goalId)!;
  const wanted = focus.filter((drill) => drill.id !== `drill_${goal.id}` && (isPersonalDrillId(drill.id) || goalsForDrill(drill).includes(goalId)));
  const fits = (drill: Drill) =>
    LAYOUT[minutes].some(([block]) => block !== "warm_up" && block !== "skill" && blocksForDrill(drill).includes(block));
  const bandTests = goal.unit === "yards" && goal.id !== "driver_accuracy" ? testsForBand(band) : [];
  const yards = bandTests.length > 0 && band ? band.replace("-", "–") : null;
  const priorities = [...wanted.filter(fits), ...[...bandTests, ...priorityDrillIds].flatMap((id) => {
    const drill = DRILLS_BY_ID.get(id);
    return drill && goalsForDrill(drill).includes(goalId) ? [drill] : [];
  })];
  // A short plan has no work block for a technique drill, so it opens the session instead.
  const warmUp = wanted.find((drill) => !fits(drill) && !practiceTest(drill.id)) ?? DRILLS_BY_ID.get(LIBRARY[goal.id].warm_up!)!;
  // Reserve the warm-up and test, then use each preferred exercise only once.
  const used = new Set([warmUp.id, `drill_${goal.id}`]);
  const items = LAYOUT[minutes].map(([block, duration], order_index) => {
    if (block === "skill") {
      const drill = DRILLS_BY_ID.get(`drill_${goal.id}`)!;
      const tolerance = earnedTolerance(goal, lastOffsets);
      return {
        drill_id: drill.id,
        block,
        order_index,
        duration,
        target_reps: 10,
        target_value: drill.success_threshold,
        tolerance,
        objective:
          (tolerance === null
            ? "Make 7 of 10."
            : `7 of 10 within ${tolerance} ${goal.unit === "feet" ? "ft of the hole" : "yd of your line"}.`) +
          (yards ? ` Hit from ${yards} yd.` : ""),
      };
    }
    const fallback = DRILLS_BY_ID.get(LIBRARY[goal.id][block]!)!;
    const drill = block === "warm_up" ? warmUp :
      priorities.find((candidate) => !used.has(candidate.id) && blocksForDrill(candidate).includes(block)) ??
      (!used.has(fallback.id) ? fallback : DRILLS.find((candidate) =>
        !used.has(candidate.id) && goalsForDrill(candidate).includes(goalId) && blocksForDrill(candidate).includes(block)))!;
    used.add(drill.id);
    // Keep the drill's own structure when there is time for it; shorten it
    // in proportion when there is not.
    const test = practiceTest(drill.id);
    // A warm-up loosens up; it isn't scored.
    if (block === "warm_up" && drill.sub_category === "warm up") {
      return { drill_id: drill.id, block, order_index, duration, target_reps: 1, target_value: 0, tolerance: null,
        objective: "Loosen up and build speed gradually. No score." };
    }
    const scale = Math.min(1, duration / drill.recommended_duration);
    const reps = test ? drill.recommended_reps : Math.max(5, Math.round(drill.recommended_reps * scale));
    return {
      drill_id: drill.id,
      block,
      order_index,
      duration,
      target_reps: reps,
      target_value: drill.success_threshold,
      tolerance: test?.defaultTolerance ?? null,
      objective: test ? testObjective(test) : `${drill.metric_to_track}: ${Math.ceil(drill.success_threshold * reps)} of ${reps}.`,
    };
  });
  return {
    title: `${minutes}-minute ${GOAL_SHORT[goal.id].toLowerCase()} plan${yards ? `, ${yards} yd` : ""}`,
    focus: goal.category,
    items,
  };
}
