import assert from "node:assert/strict";
import { it } from "node:test";

import { handicapPath } from "./handicap-path";

it("runs from the player's highest handicap to the next flag", () => {
  const path = handicapPath(11.8, [13.4, 12.6, 12]);
  assert.equal(path.from, 13.4);
  assert.equal(path.next, 10);
  assert.equal(path.down, 1.6);
  assert.ok(Math.abs(path.progress - 1.6 / 3.4) < 1e-9);
});

it("starts from the flag before when nothing has come down", () => {
  assert.deepEqual(handicapPath(24, []), { from: 28, next: 18, progress: 0.4, down: null });
  assert.equal(handicapPath(24, [22]).down, null);
  // Beginners above every flag start from the maximum handicap.
  assert.equal(handicapPath(45, []).from, 54);
  assert.equal(handicapPath(54, []).next, 36);
});

it("moves to a new flag on reaching one, and ends at scratch", () => {
  assert.deepEqual(handicapPath(10, []), { from: 10, next: 5, progress: 0, down: null });
  assert.equal(handicapPath(0, [2]).next, null);
  assert.equal(handicapPath(-1.2, []).progress, 1);
});
