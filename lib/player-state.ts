import type { PracticeMetricTrend, Segment, SGSummary, TrendPoint, Weakness } from "./../types/analytics";
import type { HandicapEntry, PlayerProfile } from "./../types/player";
import type { Round, ScoredShot } from "./../types/rounds";
import type {
  Drill,
  DrillAttempt,
  PracticeSession,
  Skill,
  SwingFinding,
  SwingMeasurement,
  SwingSession,
} from "./../types/practice";
import { buildSegments, scoringTrend, sgTrend, summarizeStrokesGained } from "./analytics/aggregate";
import { improvementSummary, practiceTrends, practiceVolume, type ImprovementSummary, type PracticeVolume } from "./analytics/practice-progress";
import { identifyWeaknesses } from "./analytics/weaknesses";
import { scoreShots } from "./golf/strokes-gained";
import { baselineForHandicap, rebaseSegment, rebaseSummary, type Baseline } from "./golf/baselines";
import { suggestSession, type SuggestedSession } from "./practice/session";
import { buildCoachingContext, type CoachingContext } from "./ai/context";
import * as repo from "./db/repo";

/**
 * The player's whole game, assembled once.
 *
 * Every screen needs some slice of "who is this golfer and where are they
 * losing shots", and every slice has to agree with every other one. Building it
 * in one place is what makes the app a single system rather than three tools.
 */
export type PlayerState = {
  userId: string;
  profile: PlayerProfile | null;
  drills: Drill[];
  practiceDrillPriorities: string[];
  /** Every round, in-progress ones included, for the lists. */
  rounds: Round[];
  /** Rounds that are finished and not left out by the player: the only ones counted or analysed. */
  finishedRounds: Round[];
  /** Shots from finished rounds. */
  shots: ScoredShot[];
  shotsByRound: Map<string, ScoredShot[]>;
  /** The level every strokes-gained figure below is measured against: the player's exact handicap, or the Tour without one. */
  baseline: Baseline;
  summary: SGSummary;
  segments: Segment[];
  weaknesses: Weakness[];
  practiceSessions: PracticeSession[];
  drillAttempts: DrillAttempt[];
  practiceTrends: PracticeMetricTrend[];
  improvement: ImprovementSummary;
  volume: PracticeVolume;
  swingSessions: SwingSession[];
  swingFindings: SwingFinding[];
  swingMeasurements: SwingMeasurement[];
  handicapHistory: HandicapEntry[];
  /** Rebuilt on every request from the current ranking, never stored. */
  session: SuggestedSession | null;
  sgTrend: TrendPoint[];
  scoringTrend: TrendPoint[];
  context: CoachingContext | null;
  hasData: boolean;
};

export async function loadPlayerState(userId: string): Promise<PlayerState> {
  const [
    profile,
    rounds,
    rawShots,
    practiceSessions,
    drillAttempts,
    swingSessions,
    storedSwingFindings,
    handicapHistory,
    swingMeasurements,
    practiceDrillPriorities,
  ] = await Promise.all([
    repo.getProfile(userId),
    repo.getRounds(userId),
    repo.getShots(userId),
    repo.getPracticeSessions(userId),
    repo.getDrillAttempts(userId),
    repo.getSwingSessions(userId),
    repo.getSwingFindings(userId),
    repo.getHandicapHistory(userId),
    repo.getSwingMeasurements(userId),
    repo.getPracticeDrillPriorities(userId),
  ]);

  // Retired monocular depth/vision fault guesses must not influence coaching.
  // Keep them in storage, but use only the player's or coach's recorded findings.
  const swingFindings = storedSwingFindings.filter((finding) => finding.source === "manual");
  const drills = repo.getDrills();
  // A round still being played is not evidence yet: its shots and its count
  // join the stats, priorities and coaching once it is finished. A round the
  // player left out (a storm, a scramble) stays listed but counts for nothing.
  const finished = rounds.filter((round) => round.status === "complete" && !round.excluded_from_analysis);
  const finishedIds = new Set(finished.map((round) => round.id));
  const allShots = scoreShots(rawShots);
  const shots = allShots.filter((shot) => finishedIds.has(shot.round_id));

  const shotsByRound = new Map<string, ScoredShot[]>();
  for (const shot of allShots) {
    const list = shotsByRound.get(shot.round_id) ?? [];
    list.push(shot);
    shotsByRound.set(shot.round_id, list);
  }

  // Shots are scored against the Tour; rank and report them against the
  // player's own level, the default Play shows, so every screen agrees.
  const baseline = baselineForHandicap(profile?.handicap_index ?? null);
  const segments = buildSegments(shots).map((segment) => rebaseSegment(segment, baseline));
  const trends = practiceTrends(drillAttempts, drills);
  const weaknesses = profile
    ? identifyWeaknesses({
        segments,
        profile,
        practiceTrends: trends,
        swingFindings,
        totalRounds: finished.length,
      })
    : [];

  const scoring = scoringTrend(finished);

  // A skill counts as met only if every tracked drill for it is meeting its
  // standard, so one strong drill cannot promote the block on its own.
  const met = new Set<Skill>();
  for (const trend of trends) {
    if (trends.filter((t) => t.skill === trend.skill).every((t) => t.meeting_target)) {
      met.add(trend.skill);
    }
  }
  const session = suggestSession(profile, weaknesses, (skill) => met.has(skill));

  const context =
    profile !== null
      ? buildCoachingContext({
          profile,
          rounds: finished,
          shots,
          baseline,
          weaknesses,
          practiceSessions,
          practiceTrends: trends,
          drillAttemptCount: drillAttempts.length,
          swingSessions,
          swingFindings,
          drills,
          scoringTrend: scoring,
        })
      : null;

  return {
    userId,
    profile,
    drills,
    practiceDrillPriorities,
    rounds,
    finishedRounds: finished,
    shots,
    shotsByRound,
    baseline,
    summary: rebaseSummary(summarizeStrokesGained(shots), baseline),
    segments,
    weaknesses,
    practiceSessions,
    drillAttempts,
    practiceTrends: trends,
    improvement: improvementSummary(trends),
    volume: practiceVolume(practiceSessions),
    swingSessions,
    swingFindings,
    swingMeasurements,
    handicapHistory,
    session,
    sgTrend: sgTrend(finished, shotsByRound),
    scoringTrend: scoring,
    context,
    hasData: shots.length > 0 || drillAttempts.length > 0,
  };
}
