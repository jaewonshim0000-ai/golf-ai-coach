import type { PracticeMetricTrend, RoundSummaryStats, TrendPoint } from "../../types/analytics";
import type { HoleResult } from "../../types/rounds";
import type { Drill, DrillAttempt, PracticeSession } from "../../types/practice";
import { SG_CATEGORY_LABELS } from "../../types/golf";
import { TOUR, type Baseline } from "../golf/baselines";
import { measuredTest, practiceTest, testResultLabel } from "../practice/tests";
import { COACH_SYSTEM_PROMPT, getProvider, type AIResult } from "./provider";
import {
  practiceSummarySchema,
  roundSummarySchema,
  trendAnalysisSchema,
  type PracticeSummaryOutput,
  type RoundSummaryOutput,
  type TrendAnalysisOutput,
} from "./schemas";

/** Per-round, per-session and trend narration. Each is an independent service. */

/** `stats` are against `baseline`; every hole and shot figure stays against tour players, as strokes gained scores them. */
export async function summarizeRound(
  stats: RoundSummaryStats,
  holes: HoleResult[],
  baseline: Baseline = TOUR,
): Promise<AIResult<RoundSummaryOutput>> {
  const provider = getProvider();
  const facts = roundFacts(stats, holes, baseline);

  return provider.generate({
    name: "round_summary",
    system: COACH_SYSTEM_PROMPT,
    maxTokens: 900,
    prompt: `Summarise this round for the player. Every number below is already computed - use these and nothing else. strokesGained compares with ${versus(baseline)}; holeAndShotStrokesGained compares with tour players. Say which one whenever you give a strokes figure, and never set one against the other.

${JSON.stringify(facts, null, 1)}

Return JSON matching:
{ "headline": string, "what_went_well": string[], "what_cost_you": string[], "takeaway": string }`,
    schema: roundSummarySchema,
    fallback: () => ruleBasedRoundSummary(stats, holes, baseline),
  });
}

/** "a 10 handicap" or "tour players": who the numbers compare with, mid-sentence. */
const versus = (baseline: Baseline) =>
  baseline.id === "tour" ? "tour players" : baseline.id === "scratch" ? "a scratch golfer" : `a ${baseline.handicap} handicap`;

function roundFacts(stats: RoundSummaryStats, holes: HoleResult[], baseline: Baseline) {
  return {
    course: stats.course_name,
    date: stats.played_on,
    score: stats.score,
    toPar: stats.to_par,
    holesPlayed: stats.holes_played,
    strokesGained: { comparedWith: versus(baseline), total: stats.sg_total, byCategory: stats.sg_by_category },
    fairways: `${stats.fairways_hit}/${stats.fairway_opportunities}`,
    greensInRegulation: `${stats.greens_in_regulation}/${stats.holes_played}`,
    putts: stats.putts,
    penalties: stats.penalties,
    upAndDowns: `${stats.up_and_downs}/${stats.up_and_down_opportunities}`,
    sandSaves: `${stats.sand_saves}/${stats.sand_save_opportunities}`,
    holeAndShotStrokesGained: {
      comparedWith: versus(TOUR),
      biggestGain: stats.best_hole,
      biggestLoss: stats.worst_hole,
      worstShots: holes
        .flatMap((h) => h.shots)
        .sort((a, b) => a.strokes_gained - b.strokes_gained)
        .slice(0, 3)
        .map((s) => ({
          hole: s.hole_number,
          club: s.club,
          from: `${Math.round(s.starting_distance)} ${s.starting_unit} ${s.starting_location}`,
          to: s.ending_location,
          strokesGained: s.strokes_gained,
        })),
    },
  };
}

export function ruleBasedRoundSummary(
  stats: RoundSummaryStats,
  holes: HoleResult[],
  baseline: Baseline = TOUR,
): RoundSummaryOutput {
  // The headline names the comparison; hole and shot figures say so when theirs is a different one.
  const tour = baseline.id === "tour" ? "" : " against tour players";
  if (stats.holes_played === 0) {
    return {
      headline: "No shots recorded for this round yet",
      what_went_well: [],
      what_cost_you: [],
      takeaway: "Add shots to this round and the analysis will populate automatically.",
    };
  }

  const categories = Object.entries(stats.sg_by_category).sort((a, b) => b[1] - a[1]);
  const best = categories[0];
  const worst = categories[categories.length - 1];

  const wentWell: string[] = [];
  if (best && best[1] > 0) {
    wentWell.push(
      `${SG_CATEGORY_LABELS[best[0] as keyof typeof SG_CATEGORY_LABELS]} gained you ${best[1].toFixed(2)} strokes.`,
    );
  }
  if (stats.fairway_opportunities > 0 && stats.fairways_hit / stats.fairway_opportunities >= 0.6) {
    wentWell.push(`You found ${stats.fairways_hit} of ${stats.fairway_opportunities} fairways.`);
  }
  if (stats.up_and_down_opportunities > 0 && stats.up_and_downs / stats.up_and_down_opportunities >= 0.5) {
    wentWell.push(`${stats.up_and_downs} of ${stats.up_and_down_opportunities} up and downs saved.`);
  }

  const costYou: string[] = [];
  if (worst && worst[1] < 0) {
    costYou.push(
      `${SG_CATEGORY_LABELS[worst[0] as keyof typeof SG_CATEGORY_LABELS]} cost you ${Math.abs(worst[1]).toFixed(2)} strokes.`,
    );
  }
  if (stats.penalties > 0) {
    costYou.push(`${stats.penalties} penalty stroke${stats.penalties === 1 ? "" : "s"}.`);
  }
  /*
    The weakest hole of the round is only a cost if it actually lost strokes.
    On a good round it is still the lowest of a set of gains, and listing it
    under "what cost you" turns a birdie into a fault.
  */
  if (stats.worst_hole && stats.worst_hole.strokes_gained < 0) {
    costYou.push(
      `Hole ${stats.worst_hole.hole_number} cost you ${Math.abs(stats.worst_hole.strokes_gained).toFixed(2)} strokes${tour}.`,
    );
  }

  const weakestShot = holes
    .flatMap((h) => h.shots)
    .sort((a, b) => a.strokes_gained - b.strokes_gained)[0];
  // Same rule one level down: a shot that gained is not an expensive shot.
  const biggestMiss = weakestShot && weakestShot.strokes_gained < 0 ? weakestShot : null;

  return {
    headline:
      stats.to_par !== null
        ? `${stats.score} at ${stats.course_name} (${stats.to_par >= 0 ? "+" : ""}${stats.to_par}), ${stats.sg_total >= 0 ? "+" : ""}${stats.sg_total.toFixed(1)} strokes gained vs ${versus(baseline)}`
        : `${stats.holes_played} holes at ${stats.course_name}`,
    what_went_well: wentWell.slice(0, 3),
    what_cost_you: costYou.slice(0, 3),
    takeaway: biggestMiss
      ? `The single most expensive shot was on hole ${biggestMiss.hole_number} from ${Math.round(biggestMiss.starting_distance)} ${biggestMiss.starting_unit} (${biggestMiss.strokes_gained.toFixed(2)} strokes${tour}). One round is a small sample, so treat this as one data point rather than a verdict.`
      : "No single shot stood out as costly. One round is a small sample, so treat this as one data point rather than a verdict.",
  };
}

export type PracticeSessionFacts = {
  session: PracticeSession;
  attempts: DrillAttempt[];
  drills: Drill[];
  trends: PracticeMetricTrend[];
  /** Completed sessions before this one, so the coach never calls an old hand's session their first. */
  earlierSessions?: number;
};

const pct = (value: number | null | undefined) => (value === null || value === undefined ? null : `${Math.round(value * 100)}%`);

export async function summarizePracticeSession(
  facts: PracticeSessionFacts,
): Promise<AIResult<PracticeSummaryOutput>> {
  const provider = getProvider();
  const drillById = new Map(facts.drills.map((d) => [d.id, d]));
  const payload = {
    title: facts.session.title,
    focus: facts.session.focus,
    minutes: facts.session.actual_duration ?? facts.session.planned_duration,
    earlier_sessions: facts.earlierSessions ?? null,
    player_reflection: facts.session.reflection,
    results: facts.attempts.map((a) => {
      const drill = drillById.get(a.drill_id);
      const test = practiceTest(a.drill_id);
      const measured = test && measuredTest(test);
      return {
        drill: drill?.name ?? a.drill_id,
        metric: drill?.metric_to_track ?? "score",
        result: test ? testResultLabel(test, a) : `${a.successes}/${a.attempts}`,
        score: measured ? null : pct(a.score),
        target: measured ? null : pct(drill?.success_threshold),
      };
    }),
    history: facts.trends.filter((trend) => facts.attempts.some((attempt) => attempt.drill_id === trend.drill_id)).map((t) => ({
      drill: t.drill_name,
      first: pct(t.baseline),
      latest: pct(t.latest),
      target: pct(t.target),
      sessions: t.sessions,
    })),
  };

  return provider.generate({
    name: "practice_summary",
    system: COACH_SYSTEM_PROMPT,
    maxTokens: 900,
    prompt: `Summarise this finished practice session. Write percentages as given, never as decimals. "earlier_sessions" is how many sessions the player finished before this one. If the player wrote a reflection, answer it in the headline or next step.

${JSON.stringify(payload, null, 1)}

Return JSON matching:
{ "headline": string, "results": string[], "verdict": "improving"|"holding"|"not_transferring"|"insufficient_data", "next_step": string }`,
    schema: practiceSummarySchema,
    fallback: () => ruleBasedPracticeSummary(facts),
  });
}

export function ruleBasedPracticeSummary(facts: PracticeSessionFacts): PracticeSummaryOutput {
  const drillById = new Map(facts.drills.map((d) => [d.id, d]));

  if (facts.attempts.length === 0) {
    return {
      headline: "Session logged with no drill results",
      results: [],
      verdict: "insufficient_data",
      next_step: "Record a result for each drill and the progress tracking starts working immediately.",
    };
  }

  const lines = facts.attempts.map((a) => {
    const drill = drillById.get(a.drill_id);
    const test = practiceTest(a.drill_id);
    if (test) return `${test.name}: ${testResultLabel(test, a)}.`;
    const trend = facts.trends.find((t) => t.drill_id === a.drill_id);
    const previous = trend && trend.points.length > 1 ? trend.points[trend.points.length - 2]?.value : null;
    const change =
      previous !== null && previous !== undefined
        ? ` (previous ${Math.round(previous * 100)}%, ${a.score >= previous ? "+" : ""}${Math.round((a.score - previous) * 100)} pts)`
        : "";
    return `${drill?.name ?? a.drill_id}: ${a.successes}/${a.attempts} = ${Math.round(a.score * 100)}%${change}, target ${Math.round((drill?.success_threshold ?? 0) * 100)}%.`;
  });

  const withHistory = facts.trends.filter((t) => facts.attempts.some((a) => a.drill_id === t.drill_id) && t.sessions >= 3 && t.delta !== null);
  const improving = withHistory.filter((t) => (t.delta as number) > 0.03);
  const declining = withHistory.filter((t) => (t.delta as number) < -0.03);

  const verdict: PracticeSummaryOutput["verdict"] =
    withHistory.length === 0
      ? "insufficient_data"
      : improving.length > declining.length
        ? "improving"
        : declining.length > 0
          ? "not_transferring"
          : "holding";

  const nextStep: Record<PracticeSummaryOutput["verdict"], string> = {
    improving: "The metric is moving. Hold the drill for one more session, then add variability.",
    holding: "Numbers are steady but not climbing. Give it one more session before changing anything.",
    not_transferring: "This drill is not moving the number. Drop to the regression drill and simplify the task.",
    insufficient_data: "Log at least three practices on this goal before judging a trend.",
  };

  const best = facts.attempts.reduce((a, b) => (b.score > a.score ? b : a));

  return {
    headline: facts.attempts.some((attempt) => practiceTest(attempt.drill_id))
      ? `${facts.attempts.length} practice result${facts.attempts.length === 1 ? "" : "s"} recorded`
      : `${facts.attempts.length} drill${facts.attempts.length === 1 ? "" : "s"} logged, best result ${Math.round(best.score * 100)}% on ${drillById.get(best.drill_id)?.name ?? best.drill_id}`,
    results: lines.slice(0, 5),
    verdict,
    next_step: facts.attempts.every((attempt) => {
      const test = practiceTest(attempt.drill_id);
      return test && measuredTest(test);
    }) ? "Repeat these measurements under similar conditions and compare the recorded values in yards." : nextStep[verdict],
  };
}

export async function analyzePerformanceTrend(
  label: string,
  points: TrendPoint[],
  unit = "strokes",
): Promise<AIResult<TrendAnalysisOutput>> {
  const provider = getProvider();

  return provider.generate({
    name: "trend_analysis",
    system: COACH_SYSTEM_PROMPT,
    maxTokens: 800,
    prompt: `Interpret this trend. Do not extrapolate beyond the points given.

Metric: ${label} (${unit})
Points: ${JSON.stringify(points)}

Return JSON matching:
{ "headline": string, "direction": "improving"|"flat"|"declining"|"insufficient_data", "observations": string[], "what_to_do": string }`,
    schema: trendAnalysisSchema,
    fallback: () => ruleBasedTrend(label, points, unit),
  });
}

export function ruleBasedTrend(
  label: string,
  points: TrendPoint[],
  unit: string,
): TrendAnalysisOutput {
  if (points.length < 3) {
    return {
      headline: `Not enough history to read a trend in ${label.toLowerCase()}`,
      direction: "insufficient_data",
      observations: [`${points.length} data point${points.length === 1 ? "" : "s"} recorded. Three is the minimum before a direction means anything.`],
      what_to_do: "Keep logging. The trend line becomes useful at around five entries.",
    };
  }

  const half = Math.floor(points.length / 2);
  const earlier = points.slice(0, half);
  const recent = points.slice(points.length - half);
  const avg = (list: TrendPoint[]) => list.reduce((s, p) => s + p.value, 0) / list.length;
  const delta = avg(recent) - avg(earlier);
  const direction: TrendAnalysisOutput["direction"] =
    Math.abs(delta) < 0.15 ? "flat" : delta > 0 ? "improving" : "declining";

  return {
    headline: `${label}: ${direction === "flat" ? "holding steady" : direction} by ${Math.abs(delta).toFixed(2)} ${unit}`,
    direction,
    observations: [
      `Earlier half averaged ${avg(earlier).toFixed(2)} ${unit}, recent half ${avg(recent).toFixed(2)} ${unit}.`,
      `Best: ${Math.max(...points.map((p) => p.value)).toFixed(2)}. Worst: ${Math.min(...points.map((p) => p.value)).toFixed(2)}.`,
      `${points.length} entries between ${points[0]?.date} and ${points[points.length - 1]?.date}.`,
    ],
    what_to_do:
      direction === "improving"
        ? "Whatever the current block is doing, it is working. Do not change it yet."
        : direction === "declining"
          ? "Worth checking whether the practice work is actually transferring, or whether the drill needs simplifying."
          : "Flat is not failure over a short window, but if it stays flat for another two weeks the block needs changing.",
  };
}
