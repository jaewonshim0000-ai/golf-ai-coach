import { strict as assert } from "node:assert";
import { it } from "node:test";

import { aboutShots, golferLike, plainStrokes, simpleView } from "./simple-view";

it("follows experience until the player chooses", () => {
  assert.equal(simpleView({ simpleView: null }, { experience_level: "beginner" }), true);
  assert.equal(simpleView({ simpleView: null }, { experience_level: "advanced" }), false);
  assert.equal(simpleView({ simpleView: false }, { experience_level: "beginner" }), false);
  assert.equal(simpleView({ simpleView: true }, null), true);
});

it("says strokes gained in plain words", () => {
  assert.equal(aboutShots(0.2), null);
  assert.equal(aboutShots(-0.4), "about half a shot");
  assert.equal(aboutShots(1.1), "about 1 shot");
  assert.equal(aboutShots(-1.3), "about 1.5 shots");
  assert.equal(golferLike("10 handicap"), "a 10-handicap golfer");
  assert.equal(golferLike("11.8 handicap"), "an 11.8-handicap golfer");
  assert.equal(golferLike("+2 handicap"), "a +2-handicap golfer");
  assert.equal(golferLike("Scratch golfer"), "a scratch golfer");
  assert.equal(golferLike("PGA Tour"), "a PGA Tour player");
  assert.equal(plainStrokes("approach", -1.28), "Shots into the green cost you about 1.5 shots");
  assert.equal(plainStrokes("putting", 0.1), "Putting: about the same");
  assert.equal(plainStrokes("off_the_tee", 0.6), "Tee shots gained you about half a shot");
});
