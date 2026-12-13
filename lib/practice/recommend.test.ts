import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { DRILLS_BY_ID } from "../seed/drills";
import { drillHref, mergePicks, roundPicks, type DrillPick } from "./recommend";

const pick = (id: string, source: DrillPick["source"]): DrillPick => ({ drill: DRILLS_BY_ID.get(id)!, source, reason: id });

describe("drill picks", () => {
  it("alternates swing and round picks, drops repeats and stops at the limit", () => {
    const swing = [pick("drill_half_swing_contact", "swing"), pick("drill_pause_at_top", "swing"), pick("drill_eyes_closed_tempo", "swing")];
    const rounds = [pick("test_line_100_150", "rounds"), pick("drill_half_swing_contact", "rounds")];
    assert.deepEqual(mergePicks(swing, rounds).map((entry) => entry.drill.id), [
      "drill_half_swing_contact", "test_line_100_150", "drill_pause_at_top", "drill_eyes_closed_tempo",
    ]);
    assert.equal(mergePicks(swing, rounds, 2).length, 2);
    assert.deepEqual(mergePicks([], rounds).map((entry) => entry.source), ["rounds", "rounds"]);
  });

  it("keeps only round drills with a reason", () => {
    const drill = DRILLS_BY_ID.get("test_line_100_150")!;
    const picks = roundPicks([
      { drill, score: 1, reason: "Approach costs strokes.", signal: "rounds" },
      { drill: DRILLS_BY_ID.get("test_putt_gate")!, score: 0, reason: null, signal: null },
    ]);
    assert.deepEqual(picks, [{ drill, source: "rounds", reason: "Approach costs strokes." }]);
  });

  it("covers each weakness once before doubling up on one", () => {
    const entry = (id: string, reason: string) => ({ drill: DRILLS_BY_ID.get(id)!, score: 1, reason, signal: "rounds" as const });
    const picks = roundPicks([
      entry("test_line_100_150", "Approach"), entry("test_line_150_200", "Approach"), entry("test_putt_gate", "Putting"),
    ], 2);
    assert.deepEqual(picks.map((pick) => pick.drill.id), ["test_line_100_150", "test_putt_gate"]);
  });

  it("opens tests on their test screen and other drills on their page", () => {
    assert.equal(drillHref("test_line_100_150"), "/practice/tests/test_line_100_150");
    assert.equal(drillHref("drill_half_swing_contact"), "/practice/drills/drill_half_swing_contact");
  });
});
