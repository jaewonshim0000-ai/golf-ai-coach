import type { SGCategory } from "../../types/golf";
import { SG_CATEGORIES } from "../../types/golf";
import type { CategorySG, RoundSummaryStats, SGSummary, Segment } from "../../types/analytics";

/**
 * Comparison baselines.
 *
 * Every strokes-gained number in this app is computed against the PGA Tour
 * expected-strokes tables, which is the only baseline the shot-level maths
 * knows about. That is the correct place to compute it and the wrong place to
 * read it: an 11-handicap is not trying to beat the Tour, and "-10.7 a round"
 * tells them nothing about whether they are ahead of their own level.
 *
 * Rebasing is subtraction, not a second engine. If a 10-handicap averages
 * -4.3 a round on approach against Tour, then this player's approach against a
 * 10-handicap is simply their Tour figure minus that. So the shot-level
 * calculation, and every test of it, is untouched - this is a display
 * transform applied at the edge.
 *
 * The gaps below are rounded approximations of the published strokes-gained-by
 * -handicap figures (Broadie). They are reference data of the same kind as the
 * expected-strokes tables, and they are deliberately held to one decimal: they
 * are accurate enough to answer "am I ahead of my level?" and not precise
 * enough to pretend to be anything more. The UI says "approx." for that reason.
 */

export type Baseline = {
  id: string;
  label: string;
  short: string;
  /** The handicap index it stands for. Null for Tour. */
  handicap: number | null;
  /** Strokes gained per round this level averages against the Tour baseline. */
  gap: Record<SGCategory, number>;
};

export const BASELINES: Baseline[] = [
  {
    id: "tour",
    label: "PGA Tour",
    short: "Tour",
    handicap: null,
    gap: { off_the_tee: 0, approach: 0, around_the_green: 0, putting: 0 },
  },
  {
    id: "scratch",
    label: "Scratch golfer",
    short: "Scratch",
    handicap: 0,
    gap: { off_the_tee: -0.7, approach: -1.1, around_the_green: -0.5, putting: -0.4 },
  },
  {
    id: "hcp_5",
    label: "5 handicap",
    short: "5 hcp",
    handicap: 5,
    gap: { off_the_tee: -1.7, approach: -2.7, around_the_green: -1.4, putting: -1.2 },
  },
  {
    id: "hcp_10",
    label: "10 handicap",
    short: "10 hcp",
    handicap: 10,
    gap: { off_the_tee: -2.6, approach: -4.3, around_the_green: -2.3, putting: -1.8 },
  },
  {
    id: "hcp_15",
    label: "15 handicap",
    short: "15 hcp",
    handicap: 15,
    gap: { off_the_tee: -3.5, approach: -5.8, around_the_green: -3.2, putting: -2.5 },
  },
  {
    id: "hcp_20",
    label: "20 handicap",
    short: "20 hcp",
    handicap: 20,
    gap: { off_the_tee: -4.4, approach: -7.3, around_the_green: -4.1, putting: -3.2 },
  },
];

export const TOUR = BASELINES[0]!;

const round2 = (value: number) => Math.round(value * 100) / 100;

/** The levels with a handicap, lowest first. */
const LEVELS = BASELINES.filter((baseline): baseline is Baseline & { handicap: number } => baseline.handicap !== null);

/**
 * The player's exact handicap as a level: between two listed levels, the point
 * between their gaps.
 *
 * ponytail: above 20 and below scratch there are no published gaps here, so the
 * nearest pair's slope carries on (about 0.8 strokes a round per handicap
 * stroke above 20), never better than Tour. Add listed levels if figures for
 * higher handicaps turn up.
 */
export function baselineForHandicap(handicap: number | null | undefined): Baseline {
  if (handicap === null || handicap === undefined) return TOUR;
  const listed = LEVELS.find((level) => level.handicap === handicap);
  if (listed) return listed;
  const above = LEVELS.findIndex((level) => level.handicap > handicap);
  const index = above === -1 ? LEVELS.length - 1 : Math.max(1, above);
  const low = LEVELS[index - 1]!;
  const high = LEVELS[index]!;
  const share = (handicap - low.handicap) / (high.handicap - low.handicap);
  const gap = {} as Record<SGCategory, number>;
  for (const category of SG_CATEGORIES) {
    gap[category] = Math.min(0, round2(low.gap[category] + (high.gap[category] - low.gap[category]) * share));
  }
  // Better than scratch is written with a plus.
  const written = handicap < 0 ? `+${-handicap}` : `${handicap}`;
  return { id: `hcp_${handicap}`, label: `${written} handicap`, short: `${written} hcp`, handicap, gap };
}

/**
 * Re-express a summary against another level. Totals are recomputed from the
 * rebased per-round figures rather than scaled, so the four categories still
 * sum to the total - the property the strokes-gained tests pin down.
 */
export function rebaseSummary(summary: SGSummary, baseline: Baseline): SGSummary {
  if (baseline.id === "tour") return summary;
  const rounds = Math.max(1, summary.rounds);

  const by_category = {} as Record<SGCategory, CategorySG>;
  let total = 0;
  for (const category of SG_CATEGORIES) {
    const source = summary.by_category[category];
    // No shots, no comparison: an empty category must not inherit the gap.
    const perRound = source.shots > 0 ? round2(source.per_round - baseline.gap[category]) : 0;
    by_category[category] = {
      category,
      per_round: perRound,
      total: round2(perRound * rounds),
      shots: source.shots,
    };
    total += perRound;
  }

  return {
    ...summary,
    by_category,
    per_round: round2(total),
    total: round2(total * rounds),
  };
}

/** Holes in the round the published per-round gaps were measured over. */
const FULL_ROUND_HOLES = 18;

/**
 * Rebase one round's strokes gained.
 *
 * The gap is a whole-round figure, so a round that stopped after three holes
 * carries three holes' worth of it. Charging the full gap to a partial round
 * is how one hole came to read as twelve strokes gained against a 10
 * handicap: a 10-handicap does not lose those strokes in a hole either.
 */
export function rebaseRound(stats: RoundSummaryStats, baseline: Baseline): RoundSummaryStats {
  if (baseline.id === "tour") return stats;
  // Only the holes strokes gained was measured on: a scorecard round has a
  // score for every hole and strokes gained for none, so it owes no gap.
  const share = Math.min(1, Math.max(0, stats.sg_holes / FULL_ROUND_HOLES));
  const by = {} as Record<SGCategory, number>;
  for (const category of SG_CATEGORIES) {
    // No shots, no comparison, as in rebaseSummary: a hole with no chip must
    // not read as strokes gained around the green.
    const played = stats.sg_shots_by_category ? stats.sg_shots_by_category[category] > 0 : true;
    by[category] = round2(stats.sg_by_category[category] - (played ? baseline.gap[category] * share : 0));
  }
  return {
    ...stats,
    sg_total: round2(SG_CATEGORIES.reduce((sum, c) => sum + by[c], 0)),
    sg_by_category: by,
  };
}

/**
 * Rebase a segment. The category gap is a whole-round figure, so it is shared
 * out across the rounds the segment actually appears in - a segment seen in
 * three of eight rounds carries three rounds' worth of it, not eight.
 */
export function rebaseSegment(segment: Segment, baseline: Baseline): Segment {
  if (baseline.id === "tour") return segment;
  const gap = baseline.gap[segment.category];
  const share = segment.shots > 0 ? gap * shareOfCategory(segment) : 0;
  const perRound = round2(segment.sg_per_round - share);
  const rounds = Math.max(1, segment.rounds);
  return {
    ...segment,
    sg_per_round: perRound,
    total_sg: round2(perRound * rounds),
    sg_per_shot: round2((perRound * rounds) / segment.shots),
  };
}

/**
 * How much of its category's round-level gap a segment should carry.
 *
 * ponytail: proportional to shots per round, capped at 1. A segment that is
 * the whole category takes the whole gap; a band that is a fifth of the
 * approach shots takes a fifth. Exact attribution would need per-band tour and
 * amateur distributions, which are not published at that resolution - so this
 * stays a stated approximation rather than a fake precision.
 */
function shareOfCategory(segment: Segment): number {
  if (segment.kind === "category") return 1;
  const perRound = segment.shots / Math.max(1, segment.rounds);
  // Typical shots per round in each category, used only to apportion the gap.
  const typical: Record<SGCategory, number> = {
    off_the_tee: 14,
    approach: 22,
    around_the_green: 10,
    putting: 31,
  };
  return Math.min(1, perRound / typical[segment.category]);
}
