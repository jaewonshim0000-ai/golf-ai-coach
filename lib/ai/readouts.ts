import { createHash } from "node:crypto";

import { baselineForHandicap, rebaseRound } from "../golf/baselines";
import type { SwingComparison } from "../golf/swing-comparison";
import { coachComparison, comparisonFingerprint } from "./comparison-coach";
import { summarizePracticeSession, summarizeRound } from "./insights";
import { getProvider } from "./provider";
import { cachedCoach } from "./reconstruction-coach";

/**
 * The coaching that pages show beside their numbers: written by Claude on
 * the server, the same round or session reading the same until it changes.
 * The website renders them in streamed server components; the phone app
 * asks for them by id through app/readout-actions.ts.
 */

const fingerprint = (parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");

/**
 * `tourStats` as summarizeRound scores them. The read-out compares with the
 * player's own level, like the page's numbers do by default, and stays there
 * when the page's "Compare to" is changed, so a tap never asks Claude again.
 */
export function roundReadout(owner: string, tourStats: Parameters<typeof summarizeRound>[0], holes: Parameters<typeof summarizeRound>[1], handicap: number | null) {
  const baseline = baselineForHandicap(handicap);
  const stats = rebaseRound(tourStats, baseline);
  return cachedCoach(owner, fingerprint(["round_summary", getProvider().model, baseline.id, stats, holes]), () => summarizeRound(stats, holes, baseline));
}

export type PracticeReadoutInput = Parameters<typeof summarizePracticeSession>[0];

export function practiceReadout(owner: string, input: PracticeReadoutInput) {
  // Drills are reference data shipped with the app, so they stay out of the key.
  return cachedCoach(owner, fingerprint(["practice_summary", getProvider().model, input.session, input.attempts, input.trends, input.earlierSessions]),
    () => summarizePracticeSession(input));
}

export function comparisonAdvice(owner: string, comparison: SwingComparison, club: string) {
  return cachedCoach(owner, comparisonFingerprint(comparison, club, getProvider().model), () => coachComparison(comparison, club));
}
