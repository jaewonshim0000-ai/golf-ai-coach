import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { SGSummary, Weakness } from "../../types/analytics";
import { SG_CATEGORIES, type SGCategory } from "../../types/golf";
import { gameAreas } from "./game-map";

function summary(perRound: Partial<Record<SGCategory, number>>): SGSummary {
  const by_category = Object.fromEntries(SG_CATEGORIES.map((category) => [
    category,
    { category, total: 0, per_round: perRound[category] ?? 0, shots: category in perRound ? 20 : 0 },
  ])) as SGSummary["by_category"];
  return { total: 0, per_round: 0, rounds: 1, shots: 0, by_category };
}

const weak = (id: string, category: SGCategory, strokes_lost_per_round: number) =>
  ({ id, category, strokes_lost_per_round }) as Weakness;

describe("the practice map", () => {
  it("starts with the top-ranked weakness and marks each part up or down", () => {
    const { areas, first } = gameAreas({
      summary: summary({ off_the_tee: 0.5, approach: -1.2, around_the_green: 0.4, putting: 0.5 }),
      weaknesses: [weak("a", "approach", 1.3), weak("b", "approach", 0.5), weak("p", "putting", 0.46), weak("c", "around_the_green", 0.09)],
    });
    assert.equal(first, "approach");
    assert.deepEqual(areas.map((area) => area.status), ["good", "bad", "good", "good"]);
    // Putting's weak spot costs enough to name; the bunker's tenth of a stroke doesn't.
    assert.deepEqual(areas.map((area) => area.goal), ["driver_accuracy", "a", "chip_accuracy", "p"]);
  });

  it("still offers every part of the game before any round is logged", () => {
    const { areas, first } = gameAreas({ summary: summary({}), weaknesses: [] });
    assert.equal(first, null);
    assert.ok(areas.every((area) => area.status === null && area.weakness === null));
    assert.deepEqual(areas.map((area) => area.goal), ["driver_accuracy", "iron_accuracy", "chip_accuracy", "putting_conversion"]);
  });
});
