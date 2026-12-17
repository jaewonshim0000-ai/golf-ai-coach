import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { focalLength, project, unproject, type Guide } from "./aim-guide";

const guide: Guide = { f: 600, height: 1.5, distance: 150, target: { x: 200, y: 400 } };
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≉ ${b}`);

describe("aim guide", () => {
  it("puts the target where it was tapped and a wider miss further out", () => {
    assert.deepEqual(project(guide, 0, 150), { x: 200, y: 400 });
    assert.equal(project(guide, 10, 150).x, 240);
    assert.ok(project(guide, 0, 100).y > 400); // nearer is lower on screen
  });

  it("reads a tap back as left/right and short/long", () => {
    for (const [side, depth] of [[-8, 140], [12, 165], [0, 150]] as const) {
      const [x, y] = unproject(guide, project(guide, side, depth))!;
      close(x, side);
      close(y, depth - 150);
    }
    assert.equal(unproject(guide, { x: 200, y: 390 }), null); // above the horizon
  });

  it("sizes the lens to the drawn video", () => {
    // A portrait 3:4 stream filling a phone screen: the long side spans the height.
    close(focalLength({ width: 1080, height: 1440 }, { width: 390, height: 844 }), 844 / 2 / Math.tan((34.5 * Math.PI) / 180));
  });
});
