import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { liftFrames } from "./lift";
import { analysePose, type PoseFrame, type SwingPhases } from "./pose";
import {
  EXPECTED_ERROR,
  assessQuality,
  confidenceFor,
  confidenceLevel,
  expectedError,
  measureWithQuality,
  qualitySummary,
  type Quality,
} from "./quality";
import { ASPECT, DETECTOR, DOWN_THE_LINE, FACE_ON, MAIN_LENS, PHASES, film } from "./swing.fixture";
import { SWING_METRICS } from "./swing-metrics";

/**
 * The recording check and the confidence it feeds, on the simulated golfer
 * from swing.fixture.ts filmed well and filmed badly.
 */

type P = { x: number; y: number; z: number };
/** The face-on phone, walked round the player by the given angle. */
const turned = (degrees: number) => (p: P): P => {
  const angle = (degrees * Math.PI) / 180;
  const x = p.x * Math.cos(angle) - p.z * Math.sin(angle);
  const z = p.x * Math.sin(angle) + p.z * Math.cos(angle);
  return { x, y: -(p.y - 1), z: 2.6 - z };
};
/** The face-on phone, 2.7 m further back. */
const far = (p: P): P => {
  const near = FACE_ON(p);
  return { ...near, z: near.z + 2.7 };
};
/** The fixture's phases on its 30 fps film: every other frame, impact one 60 fps frame late. */
const SLOW_PHASES: SwingPhases = { address: 0, top: 24, impact: 32 };

function lift(detected: PoseFrame[]): PoseFrame[] {
  const frames = liftFrames(detected, ASPECT);
  assert.ok(frames, "the clip should rebuild");
  return frames;
}
const codes = (quality: Quality) => quality.issues.map((issue) => issue.code);
/** The picture drifting sideways, as it does when the phone is hand-held. */
function panned(detected: PoseFrame[]): PoseFrame[] {
  return detected.map((frame, k) => ({
    ...frame,
    imageLandmarks: frame.imageLandmarks!.map((point) => ({ ...point, x: point.x + 0.002 * k })),
  }));
}

describe("checking a recording", () => {
  it("passes a clean clip in either view, and names the view", () => {
    const faceOn = assessQuality(lift(film(FACE_ON, 3).detected), PHASES, "right", 60, ASPECT, true);
    assert.equal(faceOn.view, "face_on");
    assert.deepEqual(codes(faceOn), []);
    const line = assessQuality(lift(film(DOWN_THE_LINE, 3).detected), PHASES, "right", 60, ASPECT, true);
    assert.equal(line.view, "down_the_line");
    assert.deepEqual(codes(line), []);
  });

  it("calls a camera turned 45 degrees angled, on every take", () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const quality = assessQuality(lift(film(turned(45), seed).detected), PHASES, "right", 60, ASPECT, true);
      assert.equal(quality.view, "angled", `seed ${seed}`);
      assert.ok(codes(quality).includes("angled_view"));
    }
  });

  it("flags a slow or unknown frame rate", () => {
    const frames = lift(film(FACE_ON, 3).detected);
    const slow = assessQuality(frames, PHASES, "right", 30, ASPECT, true);
    assert.deepEqual(codes(slow), ["low_fps"]);
    assert.match(slow.issues[0]!.message, /about 30 fps/);
    assert.deepEqual(codes(assessQuality(frames, PHASES, "right", null, ASPECT, true)), ["fps_unknown"]);
  });

  it("treats a clip saved to play in slow motion as slow motion, whatever the file's frame rate", () => {
    // Filmed at 240 fps and saved to play at 30: every moment lasts eight times as long.
    const slowed = lift(film(FACE_ON, 3).detected).map((frame) => ({ ...frame, t: frame.t * 8 }));
    const quality = assessQuality(slowed, PHASES, "right", 30, ASPECT, true);
    assert.equal(quality.slowMotion, true);
    assert.deepEqual(codes(quality), []);
    assert.equal(expectedError("pelvis_turn_impact", quality), 12.5);
    assert.equal(qualitySummary(quality), "Face on · slow motion");
    assert.equal(assessQuality(lift(film(FACE_ON, 3).detected), PHASES, "right", 30, ASPECT, true).slowMotion, false);
  });

  it("flags a player too small in the picture", () => {
    const quality = assessQuality(lift(film(far, 3).detected), PHASES, "right", 60, ASPECT, true);
    assert.ok(quality.bodyHeight! < 0.4);
    assert.deepEqual(codes(quality), ["small"]);
  });

  it("flags a body that leaves the picture", () => {
    const { detected } = film(FACE_ON, 3);
    const cropped = detected.map((frame, k) =>
      k % 3 !== 1
        ? frame
        : {
            ...frame,
            imageLandmarks: frame.imageLandmarks!.map((point, joint) => (joint >= 27 ? { ...point, y: 1.05 } : point)),
          },
    );
    const quality = assessQuality(lift(cropped), PHASES, "right", 60, ASPECT, true);
    assert.ok(quality.bodyInFrame! < 0.9);
    assert.ok(codes(quality).includes("body_cut_off"));
  });

  it("judges framing over the swing, not the walk into the shot", () => {
    const { detected } = film(FACE_ON, 3);
    // A second of walking in beforehand, feet hidden.
    const walkIn = detected.slice(0, 20).map((frame, k) => ({
      ...frame,
      t: -0.5 + k * 0.02,
      imageLandmarks: frame.imageLandmarks!.map((point, joint) => (joint >= 27 ? { ...point, visibility: 0.1 } : point)),
    }));
    const phases: SwingPhases = { address: 20, top: 20 + PHASES.top, impact: 20 + PHASES.impact };
    const quality = assessQuality(lift([...walkIn, ...detected]), phases, "right", 60, ASPECT, true);
    assert.equal(quality.bodyInFrame, 1);
    assert.deepEqual(codes(quality), []);
  });

  it("flags a camera that moved, from the feet that should stay planted", () => {
    const quality = assessQuality(lift(panned(film(FACE_ON, 3).detected)), PHASES, "right", 60, ASPECT, true);
    assert.ok(quality.cameraDrift! > 0.05);
    assert.ok(codes(quality).includes("camera_moved"));
  });

  it("reads a left-hander's mirrored clip the same way", () => {
    const mirrored = film(FACE_ON, 3).detected.map((frame) => ({
      ...frame,
      landmarks: frame.landmarks.map((point) => ({ ...point, x: -point.x })),
      imageLandmarks: frame.imageLandmarks!.map((point) => ({ ...point, x: 1 - point.x })),
    }));
    const quality = assessQuality(lift(mirrored), PHASES, "left", 60, ASPECT, true);
    assert.equal(quality.view, "face_on");
    assert.deepEqual(codes(quality), []);
  });

  it("leaves the picture checks out when a stored model has no picture points", () => {
    const bare = lift(film(FACE_ON, 3).detected).map(({ t, landmarks }) => ({ t, landmarks }));
    const quality = assessQuality(bare, PHASES, "right", 60, ASPECT, true);
    assert.equal(quality.view, "face_on");
    assert.equal(quality.bodyInFrame, null);
    assert.equal(quality.bodyHeight, null);
    assert.equal(quality.cameraDrift, null);
  });

  it("does not size a player whose ankles it cannot see at address", () => {
    const frames = lift(film(far, 3).detected).map((frame) => ({
      ...frame,
      imageLandmarks: frame.imageLandmarks!.map((point, joint) =>
        joint === 27 || joint === 28 ? { ...point, visibility: 0.1 } : point,
      ),
    }));
    const quality = assessQuality(frames, PHASES, "right", 60, ASPECT, true);
    assert.equal(quality.bodyHeight, null);
    assert.ok(!codes(quality).includes("small"));
  });

  it("does not know the view of a body that was not rebuilt from the picture", () => {
    const quality = assessQuality(film(FACE_ON, 3).detected, PHASES, "right", 60, ASPECT, false);
    assert.equal(quality.view, "unknown");
    assert.ok(!codes(quality).includes("angled_view"));
  });
});

describe("the expected error table", () => {
  const CAMERAS = { face_on: FACE_ON, down_the_line: DOWN_THE_LINE } as const;
  for (const view of ["face_on", "down_the_line"] as const) {
    for (const [band, every, phases] of [["fast", 1, PHASES], ["slow", 2, SLOW_PHASES]] as const) {
      it(`never claims better than the rebuild does: ${view}, ${band}`, () => {
        const errors: Record<string, number[]> = {};
        for (let seed = 1; seed <= 30; seed += 1) {
          const { truth, detected } = film(CAMERAS[view], seed, MAIN_LENS, DETECTOR, every);
          const actual = analysePose(truth, "right", phases, { translations: true })!;
          const rebuilt = analysePose(lift(detected), "right", phases, { translations: true })!;
          for (const reading of rebuilt.readings) {
            const truthValue = actual.readings.find((row) => row.metric === reading.metric)?.value;
            if (truthValue !== undefined) (errors[reading.metric] ??= []).push(Math.abs(reading.value - truthValue));
          }
        }
        for (const metric of SWING_METRICS) {
          const measured = errors[metric.id];
          const claimed = EXPECTED_ERROR[view][band][metric.id];
          assert.equal(measured === undefined, claimed === undefined, `${metric.id}: the table and the view disagree on whether it is measured`);
          if (!measured) continue;
          // The 27th of 30: the error nine takes in ten stay within.
          const p90 = [...measured].sort((a, b) => a - b)[26]!;
          assert.ok(p90 <= claimed!, `${metric.id}: p90 ${p90.toFixed(2)} is worse than the table's ${claimed}`);
        }
      });
    }
  }
});

describe("confidence", () => {
  const quality = (overrides: Partial<Quality>): Quality => ({
    view: "face_on",
    fps: 60,
    bodyInFrame: 1,
    bodyHeight: 0.6,
    cameraDrift: 0,
    issues: [],
    ...overrides,
  });

  it("falls with the error the view carries, against the band", () => {
    // Chest turn at impact face on: 10.5 degrees of error on a 15-degree band.
    assert.ok(Math.abs(confidenceFor("chest_turn_impact", 0.95, quality({}))! - 0.8 * (1 - 10.5 / 15)) < 1e-9);
    assert.equal(confidenceLevel(confidenceFor("chest_turn_impact", 0.95, quality({}))!), "Low");
    assert.equal(confidenceLevel(confidenceFor("chest_turn_impact", 0.95, quality({ view: "down_the_line" }))!), "Moderate");
    assert.equal(confidenceLevel(confidenceFor("pelvis_sway_impact", 0.95, quality({}))!), "High");
  });

  it("skips a metric whose expected error is as wide as its band", () => {
    assert.equal(confidenceFor("pelvis_turn_impact", 0.95, quality({ fps: 30 })), null);
    assert.equal(confidenceFor("pelvis_turn_impact", 0.95, quality({ fps: null })), null);
  });

  it("takes the worse view when the camera is angled or the view unknown", () => {
    for (const view of ["angled", "unknown"] as const) {
      assert.equal(expectedError("chest_turn_top", quality({ view })), 7.5);
      assert.equal(expectedError("chest_turn_impact", quality({ view })), 10.5);
    }
  });

  it("grows the error for a player small in the picture", () => {
    assert.equal(expectedError("chest_turn_top", quality({ bodyHeight: 0.2 })), 12);
  });

  it("keeps the visibility, capped, for a metric the table does not cover", () => {
    assert.equal(confidenceFor("not_a_metric", 0.95, quality({})), 0.8);
  });
});

describe("the one-line summary", () => {
  it("names the view, the frame rate and what went wrong", () => {
    assert.equal(
      qualitySummary({
        view: "face_on",
        fps: 60,
        bodyInFrame: 1,
        bodyHeight: 0.6,
        cameraDrift: 0.2,
        issues: [{ code: "camera_moved", message: "" }],
      }),
      "Face on · about 60 fps · camera moved",
    );
    assert.equal(
      qualitySummary({
        view: "unknown",
        fps: null,
        bodyInFrame: null,
        bodyHeight: null,
        cameraDrift: null,
        issues: [{ code: "fps_unknown", message: "" }],
      }),
      "View unknown · frame rate unknown",
    );
  });
});

describe("measuring with the recording in mind", () => {
  const reading = (measured: ReturnType<typeof measureWithQuality>, metric: string) =>
    measured!.analysis.readings.find((row) => row.metric === metric);
  const skip = (measured: ReturnType<typeof measureWithQuality>, metric: string) =>
    measured!.analysis.skipped.find((item) => item.metric === metric)?.reason;

  it("marks face-on impact turns low and down-the-line ones moderate", () => {
    const faceOn = measureWithQuality({
      frames: lift(film(FACE_ON, 3).detected), handedness: "right", lifted: true, phases: PHASES, fps: 60, aspect: ASPECT,
    });
    assert.equal(confidenceLevel(reading(faceOn, "chest_turn_impact")!.confidence), "Low");
    const line = measureWithQuality({
      frames: lift(film(DOWN_THE_LINE, 3).detected), handedness: "right", lifted: true, phases: PHASES, fps: 60, aspect: ASPECT,
    });
    assert.equal(confidenceLevel(reading(line, "chest_turn_impact")!.confidence), "Moderate");
  });

  it("leaves out face-on pelvis turn at impact from a 30 fps clip, and says why", () => {
    const slow = measureWithQuality({
      frames: lift(film(FACE_ON, 3, MAIN_LENS, DETECTOR, 2).detected),
      handedness: "right", lifted: true, phases: SLOW_PHASES, fps: 30, aspect: ASPECT,
    });
    assert.equal(skip(slow, "pelvis_turn_impact"), "uncertain");
    assert.equal(reading(slow, "pelvis_turn_impact"), undefined);
  });

  it("leaves movements out when the camera moved", () => {
    const moved = measureWithQuality({
      frames: lift(panned(film(FACE_ON, 3).detected)), handedness: "right", lifted: true, phases: PHASES, fps: 60, aspect: ASPECT,
    });
    assert.equal(skip(moved, "pelvis_sway_impact"), "camera_moved");
    assert.equal(skip(moved, "head_sway_impact"), "camera_moved");
  });

  it("reuses the stored assessment when the phases are moved on a stored model", () => {
    const bare = lift(film(FACE_ON, 3).detected).map(({ t, landmarks }) => ({ t, landmarks }));
    const stored: Quality = {
      view: "face_on", fps: 60, bodyInFrame: 1, bodyHeight: 0.5, cameraDrift: 0.2,
      issues: [{ code: "camera_moved", message: "" }],
    };
    const measured = measureWithQuality({ frames: bare, handedness: "right", lifted: true, phases: PHASES, quality: stored });
    assert.equal(measured!.quality, stored);
    assert.equal(skip(measured, "pelvis_sway_impact"), "camera_moved");
  });

  it("returns nothing when there is no swing to find", () => {
    assert.equal(measureWithQuality({ frames: [film(FACE_ON, 3).detected[0]!], handedness: "right", lifted: false }), null);
  });
});
