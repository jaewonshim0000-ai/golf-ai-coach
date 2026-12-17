import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { DRILLS_BY_ID } from "../seed/drills";
import { PRACTICE_GOALS, earnedTolerance, goalForWeakness, missPattern } from "./goals";
import { asDrill } from "./personal-drill";
import { PLAN_LENGTHS, buildPlan, planLengthFor } from "./plan";
import { PRACTICE_DRILL_IDS } from "./drill-priorities";
import { practiceTest } from "./tests";

const goal = (id: string) => PRACTICE_GOALS.find((candidate) => candidate.id === id)!;

describe("practice plans", () => {
  it("starts at the longest plan that fits the player's usual session", () => {
    assert.equal(planLengthFor(45), 30);
    assert.equal(planLengthFor(60), 60);
    assert.equal(planLengthFor(120), 60);
    assert.equal(planLengthFor(10), 15);
    assert.equal(planLengthFor(null), 30);
  });

  it("fills the time asked for, with real drills, none twice", () => {
    for (const minutes of PLAN_LENGTHS) {
      for (const { id } of PRACTICE_GOALS) {
        const plan = buildPlan(minutes, id);
        assert.equal(plan.items.reduce((sum, item) => sum + item.duration, 0), minutes);
        assert.ok(plan.items.every((item) => DRILLS_BY_ID.has(item.drill_id)), `${id} ${minutes}`);
        assert.equal(new Set(plan.items.map((item) => item.drill_id)).size, plan.items.length);
        assert.ok(plan.items.some((item) => item.block === "skill" && item.drill_id === `drill_${id}`));
      }
    }
  });

  it("warms up first and ends under pressure once there is time for it", () => {
    const plan = buildPlan(60, "iron_accuracy");
    assert.equal(plan.items[0]!.block, "warm_up");
    assert.equal(plan.items.at(-1)!.block, "pressure");
    assert.equal(buildPlan(15, "iron_accuracy").items.length, 2);
  });

  it("uses matching saved drills without replacing the goal test or repeating exercises", () => {
    const plan = buildPlan(60, "driver_accuracy", null, ["test_putt_gate", "test_driver_distance", "test_driver_accuracy"]);
    assert.ok(plan.items.some((item) => item.drill_id === "test_driver_distance"));
    assert.ok(plan.items.some((item) => item.drill_id === "test_driver_accuracy"));
    assert.ok(!plan.items.some((item) => item.drill_id === "test_putt_gate"));
    assert.ok(plan.items.some((item) => item.block === "skill" && item.drill_id === "drill_driver_accuracy"));
    assert.equal(new Set(plan.items.map((item) => item.drill_id)).size, plan.items.length);
    assert.equal(plan.items.reduce((sum, item) => sum + item.duration, 0), 60);
  });

  it("always includes the swing drill the player came for, and only in its own goal", () => {
    for (const minutes of PLAN_LENGTHS) {
      const plan = buildPlan(minutes, "iron_accuracy", null, [], [DRILLS_BY_ID.get("drill_half_swing_contact")!]);
      const item = plan.items.find((entry) => entry.drill_id === "drill_half_swing_contact");
      assert.ok(item, `${minutes} min`);
      assert.equal(item.block, minutes === 15 ? "warm_up" : "technical");
      assert.equal(plan.items.reduce((sum, entry) => sum + entry.duration, 0), minutes);
      assert.ok(plan.items.some((entry) => entry.block === "skill" && entry.drill_id === "drill_iron_accuracy"));
    }
    const putting = buildPlan(30, "putting_conversion", null, [], [DRILLS_BY_ID.get("drill_half_swing_contact")!]);
    assert.ok(!putting.items.some((entry) => entry.drill_id === "drill_half_swing_contact"));
  });

  it("puts a personal drill in every goal's plan, scored on its own pass mark", () => {
    // A tempo drill trains none of the five goals, and a library full-swing drill would get no work block.
    const mine = asDrill({ id: "pdrill_tempo", drill: {
      name: "Metronome Sevens", summary: "Seven-iron swings to a beat.", why_for_you: ["Your tempo drifts late in rounds."],
      skill: "tempo", category: "full_swing", where: "range", difficulty: "intermediate", minutes: 20,
      equipment: [], clubs: ["7_iron"], setup: ["Set a metronome to 60 beats a minute."],
      steps: ["Swing back on one beat and through on the next.", "Count the swings that stay on the beat."],
      scoring: { success: "A swing that stays on the beat.", reps: 20, target: 14 },
      feel: ["Smooth"], mistakes: [{ mistake: "Rushing.", fix: "Wait for the beat." }],
      easier: "Slow the beat.", harder: "Speed it up.", dose: "Twice a week.", check: "Steadier contact.", retest_id: null, layout: null,
    } });
    assert.equal(mine.success_threshold, 0.7);
    assert.deepEqual(mine.instructions.slice(0, 2), ["Set a metronome to 60 beats a minute.", "Swing back on one beat and through on the next."]);
    for (const minutes of PLAN_LENGTHS) {
      for (const { id } of PRACTICE_GOALS) {
        const plan = buildPlan(minutes, id, null, [], [mine]);
        const item = plan.items.find((entry) => entry.drill_id === mine.id);
        assert.ok(item, `${id} ${minutes}`);
        assert.equal(item.block, minutes === 15 ? "warm_up" : "technical");
        assert.equal(plan.items.reduce((sum, entry) => sum + entry.duration, 0), minutes);
      }
    }
    const technical = buildPlan(60, "iron_accuracy", null, [], [mine]).items.find((entry) => entry.drill_id === mine.id)!;
    assert.equal(technical.objective, "A swing that stays on the beat: 11 of 15.");

    // Several of them fill the free work blocks in order; the rest wait for a longer plan.
    const second = { ...mine, id: "pdrill_second", name: "Second" };
    const pressure = { ...mine, id: "pdrill_pressure", name: "Pressure", category: "pressure_practice" as const };
    const blocks = (minutes: 15 | 30 | 60) =>
      buildPlan(minutes, "wedge_accuracy", null, [], [mine, second, pressure]).items.flatMap((item) => item.drill_id.startsWith("pdrill_") ? [`${item.block}:${item.drill_id}`] : []);
    assert.deepEqual(blocks(15), ["warm_up:pdrill_tempo"]);
    assert.deepEqual(blocks(30), ["technical:pdrill_tempo", "pressure:pdrill_pressure"]);
    assert.deepEqual(blocks(60), ["technical:pdrill_tempo", "variable:pdrill_second", "pressure:pdrill_pressure"]);
  });

  it("works at the yardage the rounds lose strokes from", () => {
    const plan = buildPlan(30, "iron_accuracy", null, [], undefined, "150-175");
    assert.equal(plan.items.find((item) => item.block === "technical")!.drill_id, "test_dispersion_150_200");
    assert.match(plan.items.find((item) => item.block === "skill")!.objective, /150–175 yd/);
    assert.match(plan.title, /150–175 yd/);
  });

  it("ends on a drill with a consequence, never another plain test, and leaves the warm-up unscored", () => {
    for (const { id } of PRACTICE_GOALS) {
      const plan = buildPlan(60, id, null, [...PRACTICE_DRILL_IDS]);
      const test = practiceTest(plan.items.at(-1)!.drill_id);
      assert.ok(!test || test.kind === "spiral" || test.kind === "up_down", id);
      assert.match(plan.items[0]!.objective, /No score/);
    }
  });

  it("keeps every selected-drill combination valid across all goals and lengths", () => {
    for (const minutes of PLAN_LENGTHS) {
      for (const { id } of PRACTICE_GOALS) {
        for (const selected of [PRACTICE_DRILL_IDS, [...PRACTICE_DRILL_IDS].reverse(), ...PRACTICE_DRILL_IDS.map((drill) => [drill])]) {
          const plan = buildPlan(minutes, id, null, [...selected]);
          assert.ok(plan.items.every((item) => DRILLS_BY_ID.has(item.drill_id)));
          assert.equal(new Set(plan.items.map((item) => item.drill_id)).size, plan.items.length);
          assert.equal(plan.items.reduce((sum, item) => sum + item.duration, 0), minutes);
        }
      }
    }
  });
});

describe("the target band", () => {
  it("starts at the goal's default", () => {
    assert.equal(earnedTolerance(goal("iron_accuracy"), null), 10);
    assert.equal(earnedTolerance(goal("putting_conversion"), [1, 2]), null);
  });

  it("tightens when the last session beat the band", () => {
    // Seven of these ten are within 5 yards.
    assert.equal(earnedTolerance(goal("iron_accuracy"), [1, -2, 3, 0, 4, -5, 2, 11, -14, 9]), 5);
  });

  it("gives some back after a bad session, but never past the loosest band", () => {
    assert.equal(earnedTolerance(goal("iron_accuracy"), [13, -12, 11, 0, 14, -9, 2, 30, -24, 19]), 15);
    assert.equal(earnedTolerance(goal("iron_accuracy"), Array(10).fill(40)), 15);
  });
});

describe("reading a tapped session", () => {
  it("scores chips on distance from the hole and names the lean", () => {
    const pattern = missPattern([[3, 4], [0, -2], [1, -8]], goal("chip_accuracy"), 6);
    assert.equal(pattern!.successes, 2);
    assert.match(pattern!.summary, /short/);
  });

  it("scores full swings on the sideways miss only", () => {
    const pattern = missPattern([[4, 30], [-4, -30], [12, 0]], goal("iron_accuracy"), 10);
    assert.equal(pattern!.successes, 2);
  });
});

describe("the goal for a weakness", () => {
  it("follows where the strokes go", () => {
    assert.equal(goalForWeakness({ category: "off_the_tee", key: "driver" }), "driver_accuracy");
    assert.equal(goalForWeakness({ category: "approach", key: "50-75" }), "wedge_accuracy");
    assert.equal(goalForWeakness({ category: "approach", key: "150-175" }), "iron_accuracy");
    assert.equal(goalForWeakness({ category: "putting", key: "3-6" }), "putting_conversion");
  });
});
