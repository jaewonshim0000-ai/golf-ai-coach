import type { PlayerProfile } from "../../types/player";
import type { Drill, PracticeBlock } from "../../types/practice";
import type { Round, ScoredShot } from "../../types/rounds";
import { buildSegments } from "../analytics/aggregate";
import { identifyWeaknesses } from "../analytics/weaknesses";
import { baselineForHandicap, rebaseSegment } from "../golf/baselines";
import { goalForWeakness, practiceGoal, type GoalId } from "./goals";
import { isPersonalDrillId } from "./personal-drill";
import { PRACTICE_TEST_IDS, practiceTest, testInBand } from "./tests";

/** The 30 supplied range, chipping and putting tests, in reference order. */
export const PRACTICE_DRILL_IDS = PRACTICE_TEST_IDS;

const catalog = new Set<string>(PRACTICE_DRILL_IDS);

/** Metadata is a preference, never a permission or an unvalidated drill id. */
export function cleanDrillPriorities(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && catalog.has(id)))];
}

export function goalsForDrill(drill: Drill): GoalId[] {
  const test = practiceTest(drill.id);
  if (test) {
    if (test.group === "putting") return ["putting_conversion"];
    if (test.group === "chipping") return ["chip_accuracy"];
    if (test.category === "driver") return ["driver_accuracy"];
    return [test.focus === "50–100 yd" ? "wedge_accuracy" : "iron_accuracy"];
  }
  const quick = practiceGoal(drill.id);
  if (quick) return [quick.id];
  if (["chipping", "pitching", "bunker"].includes(drill.category) ||
      ["chipping_proximity", "pitching_proximity", "bunker_technique"].includes(drill.skill_trained)) {
    return ["chip_accuracy"];
  }
  if (drill.clubs.length > 0 && drill.clubs.every((club) => club === "putter")) {
    return ["putting_conversion"];
  }
  const goals: GoalId[] = [];
  if (drill.clubs.includes("driver") || drill.category === "driver") goals.push("driver_accuracy");
  if (drill.clubs.some((club) => club.includes("iron") || club.includes("wood") || club.includes("hybrid"))) {
    goals.push("iron_accuracy");
  }
  if (drill.category === "wedges" || drill.clubs.some((club) => ["pw", "gw", "sw", "lw"].includes(club))) {
    goals.push("wedge_accuracy");
  }
  return goals;
}

/** Keep a selected drill in the part of the plan its exercise is designed for. */
export function blocksForDrill(drill: Drill): PracticeBlock[] {
  const test = practiceTest(drill.id);
  // Only a test with a consequence for a miss is a pressure test.
  if (test) return test.kind === "spiral" || test.kind === "up_down" ? ["pressure"] : ["technical", "variable"];
  // A personal drill is always scored, so even a full-swing one is a work block.
  if (practiceGoal(drill.id) || (drill.category === "full_swing" && !isPersonalDrillId(drill.id))) return [];
  if (drill.category === "pressure_practice" || drill.category === "course_simulation") return ["pressure"];
  if (drill.category === "random_practice") return ["variable"];
  return ["technical", "variable"];
}

export type RankedPracticeDrill = {
  drill: Drill;
  score: number;
  reason: string | null;
  signal: "rounds" | "early" | null;
  /** Strokes a round lost by the weakness behind the reason; 0 for scorecard counts. */
  lost?: number;
};

/** Recent course performance drives the order; preferences don't hide a need. */
export function rankPracticeDrills(
  drills: Drill[],
  { rounds, shots, profile }: { rounds: Round[]; shots: ScoredShot[]; profile: PlayerProfile | null },
): RankedPracticeDrill[] {
  const recentRounds = [...rounds]
    // Only finished rounds: one still being played is not evidence yet.
    .filter((round) => round.status === "complete")
    .filter((round) => round.holes_played > 0 || shots.some((shot) => shot.round_id === round.id))
    .sort((a, b) => b.played_on.localeCompare(a.played_on) || b.created_at.localeCompare(a.created_at))
    .slice(0, 10);
  const ids = new Set(recentRounds.map((round) => round.id));
  const recentShots = shots.filter((shot) => ids.has(shot.round_id));
  // Against the player's own level, like the Practice recommendations and Play.
  const baseline = baselineForHandicap(profile?.handicap_index ?? null);
  const weaknesses = identifyWeaknesses({
    segments: buildSegments(recentShots).map((segment) => rebaseSegment(segment, baseline)),
    profile,
    totalRounds: new Set(recentShots.map((shot) => shot.round_id)).size,
  });

  // Scorecards can show missed fairways and three-putts. A total score alone
  // cannot tell us which skill caused it. Don't count a shot-tracked round twice.
  const tracked = new Set(recentShots.map((shot) => shot.round_id));
  const cards = recentRounds.filter((round) => !tracked.has(round.id) && round.hole_stats?.some(Boolean));
  const holes = cards.flatMap((round) => round.hole_stats?.filter((hole) => hole !== null) ?? []);
  const fairways = holes.filter((hole) => hole.fairway !== null);
  const missed = fairways.filter((hole) => hole.fairway !== "hit").length;
  const countedPutts = holes.filter((hole) => hole.putts !== null);
  const threePutts = countedPutts.filter((hole) => hole.putts! >= 3).length;

  return drills.filter((drill) => catalog.has(drill.id)).map((drill) => {
    const test = practiceTest(drill.id);
    const goals = goalsForDrill(drill);
    let score = 0;
    let reason: string | null = null;
    let signal: RankedPracticeDrill["signal"] = null;
    let lost = 0;
    for (const weakness of weaknesses) {
      if (!goals.includes(goalForWeakness(weakness))) continue;
      // Bunker work needs evidence from a bunker, rather than general chips.
      if (drill.category === "bunker" && !weakness.key.includes("bunker")) continue;
      const clubMatch = weakness.kind === "club" && drill.clubs.includes(weakness.key as Drill["clubs"][number]);
      const skillMatch = weakness.related_skills.includes(drill.skill_trained);
      // A test at the weakness's own distance beats one at another distance.
      const inBand = test ? testInBand(test, weakness.key) : null;
      const bandFit = inBand === null ? 1 : inBand ? 1.3 : 0.8;
      const candidate = weakness.priority * (clubMatch ? 1.3 : skillMatch ? 1.15 : 1) * bandFit * (test?.kind === "carry" ? 0.9 : 1);
      if (candidate <= score) continue;
      score = candidate;
      reason = `${weakness.title}: ${weakness.strokes_lost_per_round.toFixed(2)} strokes lost per round across ${weakness.sample_size} recorded shots.`;
      signal = weakness.sufficient_sample ? "rounds" : "early";
      lost = weakness.strokes_lost_per_round;
    }
    if (goals.includes("driver_accuracy") && test?.kind !== "carry" && missed > 0) {
      const candidate = missed / (cards.length || 1) * Math.min(1, fairways.length / 14) * 0.1;
      if (candidate > score) {
        score = candidate;
        reason = `${missed} of ${fairways.length} recorded fairways missed in recent scorecards.`;
        signal = fairways.length >= 14 ? "rounds" : "early";
      }
    }
    // About one three-putt a round is normal for a club golfer; only the excess is a need.
    const extraThreePutts = countedPutts.length ? threePutts / (countedPutts.length / 18) - 1 : 0;
    if (goals.includes("putting_conversion") && extraThreePutts > 0) {
      const candidate = extraThreePutts * Math.min(1, countedPutts.length / 18) *
        (["lag_putting", "speed_control"].includes(drill.skill_trained) ? 1.15 : 1);
      if (candidate > score) {
        score = candidate;
        reason = `${threePutts} three-putt hole${threePutts === 1 ? "" : "s"} in ${countedPutts.length} holes with putts recorded.`;
        signal = countedPutts.length >= 18 ? "rounds" : "early";
      }
    }
    return { drill, score, reason, signal, lost };
  }).sort((a, b) => b.score - a.score ||
    PRACTICE_DRILL_IDS.indexOf(a.drill.id as typeof PRACTICE_DRILL_IDS[number]) -
    PRACTICE_DRILL_IDS.indexOf(b.drill.id as typeof PRACTICE_DRILL_IDS[number]));
}
