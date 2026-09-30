import { strict as assert } from "node:assert";
import { describe, it } from "node:test";

import { chooseSigns, liftFrames } from "./lift";
import { LM, analysePose, findImagePhases, type PoseFrame } from "./pose";
import { ASPECT, DOWN_THE_LINE, FACE_ON, MAIN_LENS, PHASES, film, zoomed } from "./swing.fixture";

/**
 * Does the rebuilt body read the numbers the golfer was built with? The
 * golfer and the phone that films it are in swing.fixture.ts.
 */

const TURNS = ["chest_turn_top", "pelvis_turn_top", "chest_turn_impact", "pelvis_turn_impact"];

function read(frames: PoseFrame[], translations: boolean) {
  const analysis = analysePose(frames, "right", PHASES, { translations });
  assert.ok(analysis, "the swing should analyse");
  return {
    value: (metric: string) => analysis.readings.find((row) => row.metric === metric)?.value,
    skipped: analysis.skipped.map((item) => item.metric),
  };
}

function meanError(a: ReturnType<typeof read>, b: ReturnType<typeof read>, metrics: string[]) {
  const errors = metrics.map((metric) => {
    const x = a.value(metric);
    const y = b.value(metric);
    return x === undefined || y === undefined ? 90 : Math.abs(x - y);
  });
  return errors.reduce((sum, e) => sum + e, 0) / errors.length;
}

const BENDS = ["chest_bend_address", "pelvis_bend_address"];

/**
 * How close each view gets, across several takes. Down the line the turns
 * are well conditioned throughout; face on they are at the top, but at
 * impact the shoulder and hip lines sit 30-40 degrees out of the picture,
 * where neither the geometry nor the detector's depth pins them down, and
 * the limit is looser. That is a property of one camera, not a bug.
 */
const VIEWS = [
  {
    name: "face on",
    camera: FACE_ON,
    turnLimit: { chest_turn_top: 9, pelvis_turn_top: 9, chest_turn_impact: 18, pelvis_turn_impact: 18 } as Record<string, number>,
    inPicture: ["pelvis_sway_top", "pelvis_sway_impact", "head_sway_impact", "pelvis_lift_top"],
    outOfPicture: ["pelvis_thrust_impact"],
  },
  {
    name: "down the line",
    camera: DOWN_THE_LINE,
    turnLimit: { chest_turn_top: 7, pelvis_turn_top: 7, chest_turn_impact: 7, pelvis_turn_impact: 7 } as Record<string, number>,
    inPicture: ["pelvis_thrust_impact", "pelvis_lift_top"],
    outOfPicture: ["pelvis_sway_top", "pelvis_sway_impact"],
  },
];
const TAKES = [7, 8, 9];

for (const view of VIEWS) {
  describe(`rebuilding a swing filmed ${view.name}`, () => {
    const takes = TAKES.map((seed) => {
      const { truth, detected } = film(view.camera, seed);
      const lifted = liftFrames(detected, ASPECT);
      assert.ok(lifted);
      return { actual: read(truth, true), rebuilt: read(lifted, true), raw: read(detected, false) };
    });

    it("recovers the body exactly when the detector is perfect", () => {
      const perfect = film(view.camera, 1, MAIN_LENS, { image: 0, world: 0, depth: 0, squash: 1, oversize: 1 });
      const actual = read(perfect.truth, true);
      const rebuilt = read(liftFrames(perfect.detected, ASPECT)!, true);
      for (const metric of [...BENDS, ...TURNS]) {
        assert.ok(Math.abs(rebuilt.value(metric)! - actual.value(metric)!) <= 3, `${metric}: ${rebuilt.value(metric)} vs ${actual.value(metric)}`);
      }
    });

    it("reads the turns within the view's limit, and closer than the detector's own depth", () => {
      for (const { actual, rebuilt, raw } of takes) {
        for (const metric of TURNS) {
          const error = Math.abs(rebuilt.value(metric)! - actual.value(metric)!);
          assert.ok(error <= view.turnLimit[metric]!, `${metric}: rebuilt ${rebuilt.value(metric)} vs true ${actual.value(metric)}`);
        }
        assert.ok(meanError(rebuilt, actual, TURNS) < meanError(raw, actual, TURNS));
      }
    });

    it("keeps the bends at address within 4 degrees", () => {
      for (const { actual, rebuilt } of takes) {
        for (const metric of BENDS) {
          assert.ok(Math.abs(rebuilt.value(metric)! - actual.value(metric)!) <= 4, `${metric}: ${rebuilt.value(metric)} vs ${actual.value(metric)}`);
        }
      }
    });

    it("measures the movements the camera can see, to about half an inch", () => {
      for (const { actual, rebuilt } of takes) {
        for (const metric of view.inPicture) {
          const value = rebuilt.value(metric);
          assert.ok(value !== undefined, `${metric} should be measured ${view.name}`);
          assert.ok(Math.abs(value - actual.value(metric)!) <= 0.6, `${metric}: ${value} vs ${actual.value(metric)}`);
        }
      }
    });

    it("leaves out the movements that run along the lens", () => {
      for (const metric of view.outOfPicture) assert.ok(takes[0]!.rebuilt.skipped.includes(metric), metric);
    });
  });
}

describe("finding the phases in the picture", () => {
  it("puts address, top and impact within two frames, in either view", () => {
    for (const view of VIEWS) {
      for (const seed of TAKES) {
        const found = findImagePhases(film(view.camera, seed).detected);
        assert.ok(found, `${view.name} ${seed}`);
        for (const phase of ["address", "top", "impact"] as const) {
          assert.ok(Math.abs(found[phase] - PHASES[phase]) <= 2, `${view.name} ${phase}: ${found[phase]} vs ${PHASES[phase]}`);
        }
      }
    }
  });
});

describe("a zoomed-in clip", () => {
  it("reads as well as one from the main lens, though the lens is not the one assumed", () => {
    for (const view of VIEWS) {
      const { truth, detected } = film(zoomed(view.camera), 13, MAIN_LENS * 2);
      const actual = read(truth, true);
      const rebuilt = read(liftFrames(detected, ASPECT)!, true);
      for (const metric of TURNS) {
        const error = Math.abs(rebuilt.value(metric)! - actual.value(metric)!);
        assert.ok(error <= view.turnLimit[metric]!, `${view.name} ${metric}: ${rebuilt.value(metric)} vs ${actual.value(metric)}`);
      }
    }
  });
});

describe("what the raw detector skeleton can support", () => {
  it("measures no movement, because it is pinned between the hips", () => {
    const raw = read(film(FACE_ON, 3).detected, false);
    assert.ok(raw.skipped.includes("pelvis_sway_top"));
    assert.ok(raw.skipped.includes("head_sway_impact"));
  });

  it("will not rebuild without the picture landmarks", () => {
    const { detected } = film(FACE_ON, 5);
    assert.equal(liftFrames(detected.map(({ t, landmarks }) => ({ t, landmarks })), ASPECT), null);
  });
});

/**
 * The gate the rebuild was accepted on. Over thirty takes per view, no turn or
 * bend may average more than half a degree worse than the previous rebuild
 * did, and face-on impact turns must average under eight degrees. Each
 * ceiling is the previous rebuild's mean (seeds 1-30) plus 0.5, rounded down.
 */
const CEILINGS: Record<string, Record<string, number>> = {
  "face on": {
    chest_turn_top: 5.9,
    pelvis_turn_top: 6.3,
    chest_turn_impact: 8,
    pelvis_turn_impact: 8,
    chest_bend_address: 3.0,
    pelvis_bend_address: 1.6,
    chest_side_bend_top: 1.7,
  },
  "down the line": {
    chest_turn_top: 6.0,
    pelvis_turn_top: 3.8,
    chest_turn_impact: 2.2,
    pelvis_turn_impact: 2.7,
    chest_bend_address: 2.2,
    pelvis_bend_address: 1.3,
    chest_side_bend_top: 1.6,
  },
};

const seedRange = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => from + k);

function meanErrors(camera: (typeof VIEWS)[number]["camera"], seeds: number[]) {
  const means: Record<string, number> = {};
  for (const seed of seeds) {
    const { truth, detected } = film(camera, seed);
    const actual = read(truth, true);
    const rebuilt = read(liftFrames(detected, ASPECT)!, true);
    for (const metric of [...TURNS, ...BENDS, "chest_side_bend_top"]) {
      means[metric] = (means[metric] ?? 0) + Math.abs(rebuilt.value(metric)! - actual.value(metric)!) / seeds.length;
    }
  }
  return means;
}

describe("the rebuild over thirty takes", () => {
  for (const view of VIEWS) {
    it(`keeps every turn and bend under its ceiling, ${view.name}`, () => {
      const errors = meanErrors(view.camera, seedRange(1, 30));
      for (const [metric, ceiling] of Object.entries(CEILINGS[view.name]!)) {
        assert.ok(errors[metric]! < ceiling, `${metric}: ${errors[metric]!.toFixed(2)} is not under ${ceiling}`);
      }
    });
  }

  it("keeps face-on impact turns under 8 degrees on takes it was not tuned on", () => {
    const errors = meanErrors(FACE_ON, seedRange(31, 60));
    for (const metric of ["chest_turn_impact", "pelvis_turn_impact"]) {
      assert.ok(errors[metric]! < 8, `${metric}: ${errors[metric]!.toFixed(2)}`);
    }
  });

  it("rebuilds a 128-frame clip in under a second", () => {
    const { detected } = film(FACE_ON, 1);
    const long = [...detected, ...detected].slice(0, 128).map((frame, k) => ({ ...frame, t: k / 60 }));
    const started = performance.now();
    assert.ok(liftFrames(long, ASPECT));
    assert.ok(performance.now() - started < 1000);
  });
});

describe("choosing which way a bone points", () => {
  const steady = (count: number, value: number) => Array.from({ length: count }, () => value);
  const all = (count: number) => Array.from({ length: count }, () => true);

  it("holds a bone well out of the picture on one side through a noisy frame", () => {
    const detector = steady(10, 0.08);
    detector[5] = -0.02;
    assert.deepEqual(chooseSigns(steady(10, 0.08), detector, all(10), steady(10, 0.02), 0.001), steady(10, 1));
  });

  it("lets it cross over where it lies flat in the picture", () => {
    const magnitude = [0.08, 0.05, 0.02, 0, 0.02, 0.05, 0.08];
    const detector = [0.08, 0.05, 0.02, 0, -0.02, -0.05, -0.08];
    assert.deepEqual(chooseSigns(magnitude, detector, all(7), steady(7, 0.02), 0.001), [1, 1, 1, 1, -1, -1, -1]);
  });

  it("does not carry an answer across a frame where the bone was hidden", () => {
    const detector = [0.08, 0.08, 0.08, 0, -0.08, -0.08];
    const seen = [true, true, true, false, true, true];
    assert.deepEqual(chooseSigns(steady(6, 0.08), detector, seen, steady(6, 0.02), 0.001), [1, 1, 1, 1, -1, -1]);
  });

  it("returns nothing for an empty clip", () => {
    assert.deepEqual(chooseSigns([], [], [], [], 0.001), []);
  });
});

describe("a bone that points straight down the lens", () => {
  it("rebuilds every joint of every frame", () => {
    // In frame 20 the detector puts the wrist exactly on the elbow, in the picture and in depth.
    const { detected } = film(DOWN_THE_LINE, 3);
    const frames = detected.map((frame, k) =>
      k !== 20
        ? frame
        : {
            ...frame,
            landmarks: frame.landmarks.map((point, joint) => (joint === LM.leftWrist ? { ...frame.landmarks[13]! } : point)),
            imageLandmarks: frame.imageLandmarks!.map((point, joint) =>
              joint === LM.leftWrist ? { ...frame.imageLandmarks![13]! } : point,
            ),
          },
    );
    const lifted = liftFrames(frames, ASPECT);
    assert.ok(lifted);
    for (const [k, frame] of lifted.entries()) {
      for (const point of frame.landmarks) assert.ok(Number.isFinite(point.x + point.y + point.z), `frame ${k}`);
    }
    // One bad frame must not decide which way the forearm points for the rest of the clip.
    const clean = liftFrames(detected, ASPECT)!;
    const pointing = (frame: PoseFrame) => Math.sign(frame.landmarks[LM.leftWrist]!.z - frame.landmarks[13]!.z);
    const turned = lifted.slice(22).filter((frame, k) => pointing(frame) !== pointing(clean[k + 22]!)).length;
    assert.ok(turned <= 2, `${turned} later frames point the other way`);
  });
});
