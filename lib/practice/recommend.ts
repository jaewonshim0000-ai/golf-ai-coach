import type { Drill } from "../../types/practice";
import type { RankedPracticeDrill } from "./drill-priorities";
import { practiceTest } from "./tests";

/**
 * Every part of the app ends in drills: the swing review picks some for the
 * swing, the rounds pick some for where strokes go. A pick is one drill with
 * where it came from and why, in the player's words.
 */
export type DrillPick = { drill: Drill; source: "swing" | "rounds" | "round"; reason: string };

/** Categories of the drills that train the swing itself (the swing review picks from these). */
export const SWING_DRILL_CATEGORIES = ["contact", "face_control", "tempo", "transition"] as const;

/** Where a drill opens: a scored test has its own screen, every other drill its page. */
export function drillHref(drillId: string): string {
  return practiceTest(drillId) ? `/practice/tests/${drillId}` : `/practice/drills/${drillId}`;
}

/**
 * The ranked drills the rounds actually point at, most needed first: the best
 * drill for each weakness before a second drill for any of them.
 */
export function roundPicks(ranked: RankedPracticeDrill[], limit = 3, source: "rounds" | "round" = "rounds"): DrillPick[] {
  const needed = ranked.filter((entry): entry is RankedPracticeDrill & { reason: string } => Boolean(entry.reason));
  // One drill per weakness, costliest first, so the strokes on the cards read in order.
  const firsts = needed.filter((entry, index) => needed.findIndex((other) => other.reason === entry.reason) === index)
    .sort((a, b) => (b.lost ?? 0) - (a.lost ?? 0));
  return [...new Set([...firsts, ...needed])]
    .slice(0, limit)
    // One round is one round: its losses aren't an average.
    .map(({ drill, reason }) => ({ drill, source, reason: source === "round" ? reason.replace(" per round", " in this round") : reason }));
}

/** Swing and course picks taken in turn, so neither hides the other; a drill shows once. */
export function mergePicks(swing: DrillPick[], rounds: DrillPick[], limit = 4): DrillPick[] {
  const picks: DrillPick[] = [];
  for (let index = 0; index < Math.max(swing.length, rounds.length); index++) {
    for (const pick of [swing[index], rounds[index]]) {
      if (pick && picks.length < limit && !picks.some((other) => other.drill.id === pick.drill.id)) picks.push(pick);
    }
  }
  return picks;
}
