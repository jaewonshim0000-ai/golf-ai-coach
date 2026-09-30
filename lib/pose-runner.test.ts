import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { estimateFps, nextVideoTimestamp } from "./pose-runner";

describe("pose detector timestamps", () => {
  it("keep increasing when a later measurement tries to restart its clock", () => {
    const first = nextVideoTimestamp(10_000);
    const second = nextVideoTimestamp(10_000);
    const restarted = nextVideoTimestamp(0);

    assert.ok(second > first);
    assert.ok(restarted > second);
  });
});

describe("the clip's frame rate", () => {
  /** The distinct frames a dense pass at 120 samples a second lands on, repeats included. */
  const landed = (fps: number) =>
    Array.from({ length: 48 }, (_, k) => Math.floor((1 + k / 120) * fps) / fps);

  it("reads 30 and 60 fps clips from the frames the dense pass landed on", () => {
    assert.equal(estimateFps(landed(30)), 30);
    assert.equal(estimateFps(landed(59.94)), 60);
  });

  it("reads a clip faster than the sampling as the sampling rate", () => {
    assert.equal(estimateFps(landed(240)), 120);
  });

  it("will not guess from too few frames", () => {
    assert.equal(estimateFps([]), null);
    assert.equal(estimateFps([1, 1 + 1 / 30, 1 + 2 / 30]), null);
  });
});
