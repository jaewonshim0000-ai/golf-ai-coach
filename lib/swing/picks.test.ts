import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { DRILLS_BY_ID } from "../seed/drills";
import type { SwingResult } from "./result";
import { swingPicksFrom } from "./picks";

describe("swing drill picks", () => {
  const result: SwingResult = {
    score: 6.2,
    reason: null,
    measured: [], checks: ["Head", "Tempo"],
    weaknesses: [
      { id: "tempo", issue: "Your downswing is rushed.", evidence: "" },
      { id: "head", issue: "Your head shifts sideways.", evidence: "" },
    ],
    drills: ["drill_three_to_one_tempo", "drill_half_swing_contact"].map((id) => DRILLS_BY_ID.get(id)!),
  };

  it("gives each library drill the weakness it trains", () => {
    assert.deepEqual(swingPicksFrom(result, null).map((pick) => [pick.drill.id, pick.source, pick.reason]), [
      ["drill_three_to_one_tempo", "swing", "Your downswing is rushed."],
      ["drill_half_swing_contact", "swing", "Your head shifts sideways."],
    ]);
  });

  it("prefers the coach's drills and reasons when it wrote some", () => {
    const drill = DRILLS_BY_ID.get("drill_pause_at_top")!;
    const coach = { summary: "", strengths: [], priorities: [], drills: [{ drill, why: "Smooths your transition.", dose: "" }] };
    assert.deepEqual(swingPicksFrom(result, coach), [{ drill, source: "swing", reason: "Smooths your transition." }]);
  });
});
