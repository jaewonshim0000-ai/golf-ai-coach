import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { estimateFps, nextVideoTimestamp, probeFrameRate } from "./pose-runner";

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

describe("timing the clip's frames", () => {
  /** A clip at `fps` whose frame callbacks report the time of the frame each seek landed on. */
  const clip = (fps: number) => async (time: number) => ({ time: Math.floor(time * fps) / fps, exact: true });

  it("reads the frame rate from its own run of seeks, however sparse the detection was", async () => {
    assert.equal(await probeFrameRate(clip(25), 2), 25);
    assert.equal(await probeFrameRate(clip(30), 2), 30);
    assert.equal(await probeFrameRate(clip(60), 2), 60);
    assert.equal(await probeFrameRate(clip(240), 2), 120);
  });

  it("gives up quickly without the frames' own times", async () => {
    let seeks = 0;
    const blind = async (time: number) => {
      seeks += 1;
      return { time, exact: false };
    };
    assert.equal(await probeFrameRate(blind, 2), null);
    assert.ok(seeks <= 4, `${seeks} seeks`);
  });
});
