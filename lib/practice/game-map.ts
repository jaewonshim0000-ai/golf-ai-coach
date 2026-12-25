import type { SGSummary, Weakness } from "../../types/analytics";
import { SG_CATEGORIES, type SGCategory } from "../../types/golf";
import { aboutShots } from "../simple-view";
import type { GoalId } from "./goals";

/** One part of the player's game: a spot on the Practice screen's hole. */
export type GameArea = {
  id: SGCategory;
  /** Strokes gained a round here; null with no shots on file. */
  perRound: number | null;
  status: "good" | "bad" | "even" | null;
  /** The weak spot to work on here, when there is one worth naming. */
  weakness: Weakness | null;
  /** What /practice/start?goal= opens with: the weakness, else the area's own goal. */
  goal: string;
};

const AREA_GOAL: Record<SGCategory, GoalId> = {
  off_the_tee: "driver_accuracy",
  approach: "iron_accuracy",
  around_the_green: "chip_accuracy",
  putting: "putting_conversion",
};

/**
 * The four parts of the game, and the one to start with. A part that gains
 * strokes only names a weak spot that costs a noticeable amount, so a
 * strength isn't shown as a problem over a tenth of a stroke.
 */
export function gameAreas({ summary, weaknesses }: { summary: SGSummary; weaknesses: Weakness[] }): {
  areas: GameArea[];
  first: SGCategory | null;
} {
  const areas = SG_CATEGORIES.map((id): GameArea => {
    const { per_round, shots } = summary.by_category[id];
    const perRound = shots > 0 ? per_round : null;
    const status = perRound === null ? null : perRound >= 0.05 ? "good" : perRound <= -0.05 ? "bad" : "even";
    // Weaknesses arrive ranked, so the first here is the one to work on.
    const worst = weaknesses.find((weakness) => weakness.category === id) ?? null;
    const weakness = worst && (worst === weaknesses[0] || status === "bad" || aboutShots(worst.strokes_lost_per_round)) ? worst : null;
    return { id, perRound, status, weakness, goal: weakness?.id ?? AREA_GOAL[id] };
  });
  return { areas, first: weaknesses[0]?.category ?? null };
}
