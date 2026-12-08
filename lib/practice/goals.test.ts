import { test } from "node:test";
import assert from "node:assert/strict";
import { dispersion, dispersionOval, goalForWeakness, QUICK_DRILLS } from "./goals";
import { drillAttemptSchema, practiceSessionSchema } from "../validation/schemas";

test("dispersion keeps misses from cancelling out and includes boundary shots", () => {
  assert.deepEqual(dispersion([-10, 10, 0, 15, -5], 10), {
    count: 5, successes: 4, averageMiss: 8, bias: 2, spread: 25,
  });
  assert.equal(dispersion([], 5), null);
  assert.equal(dispersion([NaN], 5), null);
});

test("every quick goal has ten balls, including wedges, chipping and putting", () => {
  assert.ok(["wedges", "chipping", "putting"].every((category) => QUICK_DRILLS.some((drill) => drill.category === category)));
  assert.ok(QUICK_DRILLS.every((drill) => drill.recommended_reps === 10));
});

test("numbered irons are not mistaken for short-distance wedge weaknesses", () => {
  assert.equal(goalForWeakness({ category: "approach", key: "7_iron" }), "iron_accuracy");
  assert.equal(goalForWeakness({ category: "approach", key: "50-75" }), "wedge_accuracy");
  assert.equal(goalForWeakness({ category: "approach", key: "150-175" }), "iron_accuracy");
  assert.equal(goalForWeakness({ category: "approach", key: "sw" }), "wedge_accuracy");
});

test("practice takes a known goal and length, and rejects invalid shot data", () => {
  const practice = { minutes: "30", goal: "wedge_accuracy", scheduled_for: "2026-09-20" };
  assert.ok(practiceSessionSchema.safeParse(practice).success);
  assert.equal(practiceSessionSchema.safeParse({ ...practice, minutes: "45" }).success, false);
  assert.equal(practiceSessionSchema.safeParse({ ...practice, goal: "drill_x" }).success, false);
  const attempt = { session_id: "practice", drill_id: "drill", attempts: 10, successes: 7, shot_offsets: [Infinity] };
  assert.equal(drillAttemptSchema.safeParse(attempt).success, false);
  assert.equal(drillAttemptSchema.safeParse({ ...attempt, shot_offsets: Array(41).fill(0) }).success, false);
  assert.equal(drillAttemptSchema.safeParse({ ...attempt, shot_offsets: null, shot_points: [[1, 2, 3]] }).success, false);
  assert.ok(drillAttemptSchema.safeParse({ ...attempt, shot_offsets: null, shot_points: [[1, -2]] }).success);
});

test("the dispersion oval follows the shape of the pattern", () => {
  assert.equal(dispersionOval([[1, 1], [2, 2]]), null);
  // Wide misses, little depth: a flat oval along the left-right line, centred on the balls.
  const flat = dispersionOval([[-12, 2], [10, -2], [-6, 0], [14, 1], [0, -1]])!;
  assert.equal(flat.cx, 1.2);
  assert.equal(flat.cy, 0);
  assert.ok(flat.width > 3 * flat.depth);
  assert.ok(Math.abs(flat.angle) < 0.1);
  // Long misses that also go right tilt the oval up to the right.
  const tilted = dispersionOval([[-5, -5], [-2, -3], [0, 0], [3, 2], [5, 6]])!;
  assert.ok(tilted.angle > 0.6 && tilted.angle < 1);
  // Sideways-only estimates still draw an oval, not a line.
  const typed = dispersionOval([[-8, 0], [3, 0], [9, 0]])!;
  assert.equal(typed.ry, 0.5);
  assert.ok(typed.depth > 0);
});
