import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { DRILLS_BY_ID } from "../seed/drills";
import type { SwingSession } from "../../types/practice";
import type { SwingResult } from "./result";
import { swingPicks } from "./score-trend";

describe("swing drill picks", () => {
  it("gives each library drill the weakness it trains, and nothing without a result", () => {
    const newest = { id: "s1", club: "7_iron", camera_angle: "face_on", clip_start: 0, clip_end: null, created_at: "2026-12-01" } as SwingSession;
    const result: SwingResult = {
      score: 6.2,
      reason: null,
      checks: ["Head", "Tempo"],
      weaknesses: [
        { id: "tempo", issue: "Your downswing is rushed.", evidence: "" },
        { id: "head", issue: "Your head shifts sideways.", evidence: "" },
      ],
      drills: ["drill_three_to_one_tempo", "drill_half_swing_contact"].map((id) => DRILLS_BY_ID.get(id)!),
    };
    const picks = swingPicks({ sessions: [newest], newest, results: new Map([["s1", result]]), models: new Map(), trend: [] });
    assert.deepEqual(picks.map((pick) => [pick.drill.id, pick.source, pick.reason]), [
      ["drill_three_to_one_tempo", "swing", "Your downswing is rushed."],
      ["drill_half_swing_contact", "swing", "Your head shifts sideways."],
    ]);
    assert.deepEqual(swingPicks({ sessions: [newest], newest, results: new Map([["s1", null]]), models: new Map(), trend: [] }), []);
  });
});
