# Single-Camera Swing Accuracy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make one-camera swing readings more accurate (face-on impact turns 10.5° → 5.4° mean on the simulated golfer), check each recording for the problems that ruin a reading, and give every pose reading a confidence the player can see.

**Architecture:** `lib/golf/lift.ts` chooses each bone's depth direction over the whole clip (Viterbi) and reads the shoulder and hip line lengths from their longest run in the picture. A new `lib/golf/quality.ts` assesses the recording from the joints already detected, holds a fixture-derived expected-error table, and turns that into per-metric confidence; `measureWithQuality` composes it with `analysePose`, which gains a confidence callback and skip reasons. The server action stores the quality report and skip reasons on the existing JSON model; the UI shows a checklist, a confidence level per pose row and why each metric was not measured.

**Tech Stack:** TypeScript, Next.js 15 server actions, React 19, Three.js, `node:test` + `node:assert` via `tsx`, MediaPipe Tasks Vision (browser).

**Spec:** `docs/superpowers/specs/2026-09-29-single-camera-accuracy-design.md`

## Global Constraints

- No new dependencies. No database migration: the model is stored in `swing_sessions.pose_model` (JSON, < 256 KB check) and `pose` confidence stays ≤ 0.8 (`POSE_CONFIDENCE_CAP`, database-enforced).
- Compute stays in the browser (detection) and Next.js server code (reconstruction, measurement). No GPU service.
- Tests use `node:test` and `node:assert`; `npm test` runs `node --import tsx --test "lib/**/*.test.ts"`. Run one file with `node --import tsx --test <path>`.
- Also run `npm run typecheck` before every commit; run `npm run build` in Tasks 5-7.
- Comments follow the files' existing voice: plain prose explaining why, no JSDoc tags. Mark a deliberate shortcut with a known ceiling with a `ponytail:` comment.
- Player-facing copy is exactly as written in this plan (it comes from the spec).
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Work in the worktree `C:\Users\New Owner\Desktop\golf\.claude\worktrees\untitled-session-599909` on branch `claude/golf-skeleton-architecture-89778e`.

## Review Focus

1. **Browser that cannot report real frame times** (no `requestVideoFrameCallback`, or its callback times out): the frame rate must be `null` ("frame rate unknown"), never the 120 fps sampling rate passed off as the clip's. Pinned in Task 4 (`estimateFps` needs four exact times; `seek` marks fallback times inexact).
2. **Models saved before this change** (no `quality`, no `skipped`, no picture landmarks) when the phases are moved or the page is drawn: retime still works, the view still comes from the 3D body, the picture checks are left out rather than faked, and no confidence level is drawn for old rows. Pinned in Task 3 ("leaves the picture checks out…", "reuses the stored assessment…") and Task 6 (levels only when `quality` exists).
3. **Left-handed player:** the view and the checks read a mirrored clip the same way. Pinned in Task 3 ("reads a left-hander's mirrored clip…").
4. **Feet hidden at address** (a net, tall grass, a crop at the shins): the player is not sized from invisible ankles and no "move closer" advice is invented. Pinned in Task 3 ("does not size a player whose ankles…").
5. **A low-confidence reading as the headline:** the "Biggest issue" card can pick a face-on impact turn marked Low. The card must say so rather than present it as certain. Pinned in Task 6 (the level is shown on the card; checked in the browser step).

---

### Task 1: Choose each bone's depth direction over the whole clip

**Files:**
- Modify: `lib/golf/lift.ts` (constants after `const SEEN = 0.5;`; header comment; everything from the `A bone's length` comment to the end of the file)
- Test: `lib/golf/lift.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces: `export function chooseSigns(magnitude: number[], detector: number[], seen: boolean[], step: number[], variance: number): number[]` (each entry `1` or `-1`). `liftFrames(frames, aspect)` keeps its signature.

- [ ] **Step 1: Write the failing tests**

In `lib/golf/lift.test.ts`, change the import on line 4 to:

```ts
import { chooseSigns, liftFrames } from "./lift";
```

Append to the end of the file:

```ts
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --import tsx --test lib/golf/lift.test.ts`
Expected: FAIL. The file errors on the missing `chooseSigns` export (`does not provide an export named 'chooseSigns'`).

- [ ] **Step 3: Add the constants and update the header comment**

In `lib/golf/lift.ts`, replace:

```ts
/** Below this the image position of a joint is a guess about a hidden limb. */
const SEEN = 0.5;
```

with:

```ts
/** Below this the image position of a joint is a guess about a hidden limb. */
const SEEN = 0.5;

/** The hip and shoulder half-lines, by index in BONES: they turn right through the picture plane. */
const LINES = new Set([0, 1, 11, 12]);
/** Samples in the run a line's length is read over (see trueLength). */
const LINE_WINDOW = 9;
/** Fastest a bone swings round, in radians a second: the arms through impact. */
const MAX_SPIN = 15;
```

Replace:

```ts
 *   each weighted by the error it is likely to carry on this clip - measured
 *   from the clip's own jitter. The detector always decides which way.
```

with:

```ts
 *   each weighted by the error it is likely to carry on this clip - measured
 *   from the clip's own jitter. The detector decides which way, over the
 *   whole clip at once (`chooseSigns`), so noise cannot flip one frame.
```

- [ ] **Step 4: Replace the length, sign and placement code**

In `lib/golf/lift.ts`, delete everything from the comment that starts `  /*\n    A bone's length: what the rigidity fit says` (directly after `const detectorVariance = ...;`) to the end of the file, and put this in its place:

```ts
  /*
    A bone's length: what the rigidity fit says, unless the picture shows it
    longer. Depth noise pulls the fit short, and most bones lie flat in the
    picture at some point in a swing - the hips face on at address, the
    shoulders down the line at the top - when their picture length is their
    real length. The 80th percentile keeps image noise from inflating that.

    The shoulder and hip lines turn right through the picture plane, so they
    may lie flat for less than a fifth of the clip and the 80th percentile
    misses it: face on it put the shoulders 6% short, which read impact about
    five degrees closed. For them the length is the longest the line looks
    over any nine sampled frames in a row, less the one standard deviation of
    picture noise that picking the longest of many averages adds.
  */
  const backProject = backProjectWith(focal);
  const trueLength = symmetric(
    lengthsAt(gain, focal).map((lengths, b) => {
      const [from, to] = BONES[b]!;
      const flatLengths = frames.flatMap((_, index) => {
        if (!bothSeen(image[index]!, [from, to])) return [];
        const a = backProject(index, from, gain * steadyDepth[index]![from]!);
        const c = backProject(index, to, gain * steadyDepth[index]![to]!);
        return [Math.hypot(c.x - a.x, c.y - a.y)];
      });
      const fitted =
        quantile(lengths, 0.5) ?? quantile(world.map((points) => norm(sub(points[to]!, points[from]!))), 0.5)!;
      if (!LINES.has(b)) return Math.max(fitted, quantile(flatLengths, 0.8) ?? 0);
      let longest = 0;
      for (let k = 0; k + LINE_WINDOW <= flatLengths.length; k += 1) {
        const run = flatLengths.slice(k, k + LINE_WINDOW);
        longest = Math.max(longest, run.reduce((sum, value) => sum + value, 0) / LINE_WINDOW);
      }
      return Math.max(fitted, longest - Math.sqrt((2 * imageVariance) / LINE_WINDOW));
    }),
  );

  const nearDepth = world.map((_, index) =>
    world[index]!.map((__, joint) => {
      const near = world.slice(Math.max(0, index - 1), index + 2);
      return near.reduce((sum, points) => sum + points[joint]!.z, 0) / near.length;
    }),
  );

  type Reading = {
    seen: boolean;
    /** The bone's in-picture part, in metres. */
    dx: number;
    dy: number;
    /** How far it points out of the picture, without a sign. */
    magnitude: number;
    /** The detector's signed depth for it, at the body's length. */
    detector: number;
    guess: V3;
    guessDepth: number;
    guessLength: number;
  };

  /** Read every bone of one frame, back-projecting each joint at the given depth. */
  function readBones(index: number, depths: number[]): Reading[] {
    const w = world[index]!;
    const i = image[index]!;
    const across = (joint: number) => {
      const reach = (distance + (depths[joint] ?? 0)) / focal;
      return { x: i[joint]!.x * reach, y: i[joint]!.y * reach };
    };
    return BONES.map(([from, to], bone) => {
      const bodyLength = trueLength[bone]!;
      const guess = sub(w[to]!, w[from]!);
      const guessDepth = (nearDepth[index]![to]! - nearDepth[index]![from]!) * gain;
      const guessLength = Math.hypot(guess.x, guess.y, guessDepth) || 1;
      const a = across(from);
      const b = across(to);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const flat = Math.hypot(dx, dy);
      /*
        Two answers for how far it points out of the picture, each weighted by
        how wrong it is likely to be. Geometry's error is the picture's error
        magnified by flat / depth, so it is excellent for a steep bone and
        useless for a flat one; the detector's is the same everywhere.
      */
      const fromGeometry = Math.sqrt(Math.max(0, bodyLength * bodyLength - flat * flat));
      const fromDetector = Math.abs(guessDepth) * (bodyLength / guessLength);
      const geometryVariance = (2 * imageVariance * flat * flat) / Math.max(fromGeometry * fromGeometry, 1e-6);
      const weight = (1 / geometryVariance) / (1 / geometryVariance + 1 / (2 * detectorVariance));
      return {
        seen: seen(i[to]) && seen(i[from]),
        dx,
        dy,
        magnitude: weight * fromGeometry + (1 - weight) * fromDetector,
        detector: guessDepth * (bodyLength / guessLength),
        guess,
        guessDepth,
        guessLength,
      };
    });
  }

  /*
    Which way each bone points in depth is decided once for the whole clip,
    from the first pass. A bone swings round at most about fifteen radians a
    second, which sets how far its depth can move between two samples.
  */
  const firstDepths = world.map((points) => points.map((point) => point.z * gain));
  const firstReadings = frames.map((_, index) => readBones(index, firstDepths[index]!));
  const signs = BONES.map((_, bone) => {
    const track = firstReadings.map((readings) => readings[bone]!);
    const step = frames.map((frame, index) =>
      index === 0 ? 0 : trueLength[bone]! * MAX_SPIN * Math.max(1e-3, frame.t - frames[index - 1]!.t),
    );
    return chooseSigns(
      track.map((reading) => reading.magnitude),
      track.map((reading) => reading.detector),
      track.map((reading) => reading.seen),
      step,
      2 * detectorVariance,
    );
  });

  /** Place every joint of one frame, given each joint's depth from the last pass. */
  function place(index: number, depths: number[]): V3[] {
    const w = world[index]!;
    const i = image[index]!;
    const readings = readBones(index, depths);
    const reach = (distance + (depths[ROOT] ?? 0)) / focal;
    const placed: V3[] = [];
    placed[ROOT] = { x: i[ROOT]!.x * reach, y: i[ROOT]!.y * reach, z: 0 };

    BONES.forEach(([from, to], bone) => {
      const parent = placed[from]!;
      const reading = readings[bone]!;
      if (!reading.seen) {
        // Hidden in the picture: trust the detector's direction, at the right length.
        const k = trueLength[bone]! / reading.guessLength;
        placed[to] = {
          x: parent.x + reading.guess.x * k,
          y: parent.y + reading.guess.y * k,
          z: parent.z + reading.guessDepth * k,
        };
        return;
      }
      placed[to] = {
        x: parent.x + reading.dx,
        y: parent.y + reading.dy,
        z: parent.z + signs[bone]![index]! * reading.magnitude,
      };
    });

    for (const [point, anchor] of CARRIED) {
      const offset = sub(w[point]!, w[anchor]!);
      const base = placed[anchor]!;
      placed[point] = { x: base.x + offset.x, y: base.y + offset.y, z: base.z + offset.z * gain };
    }
    return placed;
  }

  return frames.map((frame, index) => {
    // Two passes: the second back-projects each joint at the depth the first found.
    const first = place(index, firstDepths[index]!);
    const placed = place(index, first.map((point) => point.z));
    return {
      t: frame.t,
      landmarks: frame.landmarks.map((point, joint) => ({
        ...placed[joint]!,
        visibility: frame.imageLandmarks![joint]?.visibility ?? point.visibility,
      })),
      imageLandmarks: frame.imageLandmarks,
    };
  });
}

/**
 * Which way a bone points in depth in every frame: +1 away from the lens, -1
 * toward it. Chosen over the whole clip at once (Viterbi over the two
 * answers) rather than frame by frame, because frame by frame a noisy
 * detector flips a bone that is well out of the picture - face on, one frame
 * in twenty-five around impact.
 *
 * Each frame pays for disagreeing with the detector's signed depth. Changing
 * answer between frames pays for the jump in depth it implies, against how
 * far the depth can plausibly move in that time: nearly free while the bone
 * lies flat in the picture, which is the only place it really crosses over,
 * and dear when it points well out of it. Frames where the bone is hidden
 * cost nothing either way and do not link to their neighbours.
 *
 * `magnitude` is how far the bone points out of the picture (>= 0), `detector`
 * the detector's signed depth, `step` how far the depth can move since the
 * previous frame, `variance` the detector's depth variance. All in metres.
 */
export function chooseSigns(
  magnitude: number[],
  detector: number[],
  seen: boolean[],
  step: number[],
  variance: number,
): number[] {
  const count = magnitude.length;
  if (count === 0) return [];
  const SIGN = [1, -1] as const;
  const emission = (t: number, s: 0 | 1) =>
    seen[t] ? (SIGN[s] * magnitude[t]! - detector[t]!) ** 2 / (2 * variance) : 0;

  let cost: [number, number] = [emission(0, 0), emission(0, 1)];
  const from: [0 | 1, 0 | 1][] = [[0, 0]];
  for (let t = 1; t < count; t += 1) {
    const linked = seen[t] && seen[t - 1];
    // No plausible move is smaller than the detector's own noise.
    const spread = Math.max(step[t]!, Math.sqrt(variance));
    const next: [number, number] = [0, 0];
    const back: [0 | 1, 0 | 1] = [0, 0];
    for (const s of [0, 1] as const) {
      let best = Infinity;
      for (const p of [0, 1] as const) {
        const jump = SIGN[s] * magnitude[t]! - SIGN[p] * magnitude[t - 1]!;
        const total = cost[p] + (linked ? (jump * jump) / (2 * spread * spread) : 0);
        if (total < best) [best, back[s]] = [total, p];
      }
      next[s] = best + emission(t, s);
    }
    cost = next;
    from.push(back);
  }

  const signs: number[] = new Array(count);
  let state: 0 | 1 = cost[0] <= cost[1] ? 0 : 1;
  for (let t = count - 1; t >= 0; t -= 1) {
    signs[t] = SIGN[state];
    state = from[t]![state];
  }
  return signs;
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `node --import tsx --test lib/golf/lift.test.ts`
Expected: PASS, 22 tests (14 existing + 8 new).

Run: `npm run typecheck`
Expected: no output, exit 0.

- [ ] **Step 6: Commit**

```bash
git add lib/golf/lift.ts lib/golf/lift.test.ts
git commit -m "feat: choose each bone's depth direction over the whole clip" -m "Face on, deciding frame by frame flipped the shoulder or hip line in 167 of 3,930 frames, clustered at impact. A Viterbi pass over the clip cuts that to 9. The shoulder and hip lines also take their length from their longest run in the picture, which the 80th percentile missed. Face-on impact turns fall from 10.5 and 7.6 degrees mean error to 5.4 and 6.7 over thirty simulated takes; nothing else moves by more than 0.3." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Say why a position was left out, and let the caller set confidence

**Files:**
- Modify: `lib/golf/pose.ts` (`IN_PICTURE`, `PoseAnalysis`, `AnalyseOptions`, the address window in `analysePose`, `push`, `moved`)
- Modify: `lib/golf/lift.test.ts:15-22` (the `read` helper)
- Test: `lib/golf/pose.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces (all exported from `lib/golf/pose.ts`):
  - `IN_PICTURE: number` (0.82)
  - `type SkipReason = "hidden" | "along_lens" | "camera_moved" | "uncertain" | "implausible" | "no_rebuild"`
  - `SKIP_REASON_LABELS: Record<SkipReason, string>`
  - `type SkippedMetric = { metric: string; reason: SkipReason }`
  - `PoseAnalysis.skipped: SkippedMetric[]` (was `string[]`)
  - `AnalyseOptions = { translations?: boolean; cameraMoved?: boolean; confidence?: (metric: string, visibility: number) => number | null }`
  - `steadyAddress(frames: PoseFrame[], index: number): PoseFrame`, which averages `landmarks`, and `imageLandmarks` when every frame in the window has them.

- [ ] **Step 1: Write the failing tests**

In `lib/golf/pose.test.ts`, change the import block at the top to:

```ts
import {
  LM,
  SKIP_REASON_LABELS,
  analysePose,
  findPhases,
  golfFrame,
  modelSpace,
  packFrames,
  steadyAddress,
  unpackFrames,
  type Landmark,
  type PoseFrame,
} from "./pose";
```

In the test `does not invent translations from a skeleton re-centred on every frame`, replace:

```ts
    assert.ok(unsupported.every((metric) => analysis?.skipped.includes(metric)));
```

with:

```ts
    for (const metric of unsupported) {
      assert.deepEqual(
        analysis?.skipped.find((item) => item.metric === metric),
        { metric, reason: "no_rebuild" },
      );
    }
```

In the test `skips a position whose landmarks the detector could not see`, replace:

```ts
    assert.ok(analysis!.skipped.includes("head_sway_impact"));
```

with:

```ts
    assert.ok(analysis!.skipped.some((item) => item.metric === "head_sway_impact"));
```

Append to the end of the file:

```ts
describe("why a position was left out", () => {
  it("says a hidden landmark was hidden", () => {
    const frames = swing();
    frames[4]!.landmarks = frames[4]!.landmarks.map((point, index) =>
      index === LM.leftShoulder || index === LM.rightShoulder ? { ...point, visibility: 0.1 } : point,
    );
    const analysis = analysePose(frames, "right");
    assert.deepEqual(
      analysis!.skipped.find((item) => item.metric === "chest_turn_impact"),
      { metric: "chest_turn_impact", reason: "hidden" },
    );
  });

  it("leaves out a reading the caller cannot trust, and keeps the confidence it gives the rest", () => {
    const analysis = analysePose(swing(), "right", undefined, {
      confidence: (metric) => (metric === "chest_turn_top" ? null : 0.5),
    });
    assert.deepEqual(
      analysis!.skipped.find((item) => item.metric === "chest_turn_top"),
      { metric: "chest_turn_top", reason: "uncertain" },
    );
    assert.ok(analysis!.readings.length > 0);
    assert.ok(analysis!.readings.every((row) => row.confidence === 0.5));
  });

  it("leaves movements out when the camera moved, and says which ran along the lens", () => {
    // These frames are in golf axes: the target line lies in the "picture", the ball-ward line along the lens.
    const analysis = analysePose(swing(), "right", undefined, { translations: true, cameraMoved: true });
    const reason = (metric: string) => analysis!.skipped.find((item) => item.metric === metric)?.reason;
    assert.equal(reason("pelvis_sway_top"), "camera_moved");
    assert.equal(reason("pelvis_sway_impact"), "camera_moved");
    assert.equal(reason("pelvis_thrust_impact"), "along_lens");
  });

  it("has words for every reason", () => {
    for (const label of Object.values(SKIP_REASON_LABELS)) assert.ok(label.length > 5);
  });
});

describe("the steady address pose", () => {
  it("averages the frames within a tenth of a second, picture points included", () => {
    const at = (t: number, x: number): PoseFrame => ({
      t,
      landmarks: Array.from({ length: 33 }, () => ({ x, y: 0, z: 0, visibility: 1 })),
      imageLandmarks: Array.from({ length: 33 }, () => ({ x, y: 0, z: 0, visibility: 1 })),
    });
    const steady = steadyAddress([at(0, 0), at(0.05, 1), at(0.1, 2), at(0.5, 100)], 0);
    assert.equal(steady.landmarks[0]!.x, 1);
    assert.equal(steady.imageLandmarks![0]!.x, 1);
  });

  it("leaves the picture points out when a frame has none", () => {
    const steady = steadyAddress(swing(), 0);
    assert.equal(steady.imageLandmarks, undefined);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --import tsx --test lib/golf/pose.test.ts`
Expected: FAIL. The file errors on the missing exports `SKIP_REASON_LABELS` and `steadyAddress`.

- [ ] **Step 3: Implement in `lib/golf/pose.ts`**

Replace:

```ts
export type PoseAnalysis = {
  phases: SwingPhases;
  readings: PoseReading[];
  /** Metric ids that were skipped because the landmarks were not visible. */
  skipped: string[];
};
```

with:

```ts
/** Why a position was left unmeasured, so the page can say so. */
export type SkipReason = "hidden" | "along_lens" | "camera_moved" | "uncertain" | "implausible" | "no_rebuild";

export const SKIP_REASON_LABELS: Record<SkipReason, string> = {
  hidden: "hidden in the picture",
  along_lens: "runs along the lens in this view",
  camera_moved: "the camera moved",
  uncertain: "this view can't pin it down",
  implausible: "the reading was outside what a body can do",
  no_rebuild: "the body could not be rebuilt from the picture",
};

export type SkippedMetric = { metric: string; reason: SkipReason };

export type PoseAnalysis = {
  phases: SwingPhases;
  readings: PoseReading[];
  /** The positions left unmeasured, and why. */
  skipped: SkippedMetric[];
};
```

Replace:

```ts
const IN_PICTURE = 0.82;

export type AnalyseOptions = {
  /**
   * The frames carry the body's real movement through the picture (they were
   * rebuilt by `liftFrames`), in camera axes with z pointing away from the
   * lens. Detector world landmarks are pinned between the hips and cannot.
   */
  translations?: boolean;
};
```

with:

```ts
export const IN_PICTURE = 0.82;

export type AnalyseOptions = {
  /**
   * The frames carry the body's real movement through the picture (they were
   * rebuilt by `liftFrames`), in camera axes with z pointing away from the
   * lens. Detector world landmarks are pinned between the hips and cannot.
   */
  translations?: boolean;
  /** The camera moved during the swing, so movement through the picture is not the body's. */
  cameraMoved?: boolean;
  /**
   * The confidence of a reading, given the mean visibility of its landmarks.
   * Null leaves it out as more uncertain than its band is wide. Without it,
   * the visibility is the confidence.
   */
  confidence?: (metric: string, visibility: number) => number | null;
};

/**
 * The address pose averaged over the frames within 100 ms of it. The player
 * is still at address, so the average keeps the pose and loses most of the
 * detector's noise - which matters for everything built on it, like the
 * player's axes. Picture points are averaged too when every frame has them.
 */
export function steadyAddress(frames: PoseFrame[], index: number): PoseFrame {
  const centre = frames[index]!.t;
  const window = frames.filter((frame, k) => k === index || Math.abs(frame.t - centre) <= 0.1);
  const average = (pick: (frame: PoseFrame) => Landmark[], joint: number): Landmark => {
    const points = window.map((frame) => pick(frame)[joint]!);
    const mean = (of: (point: Landmark) => number) => points.reduce((sum, point) => sum + of(point), 0) / points.length;
    return {
      x: mean((point) => point.x),
      y: mean((point) => point.y),
      z: mean((point) => point.z),
      visibility: mean((point) => point.visibility ?? 1),
    };
  };
  const pictured = window.every((frame) => frame.imageLandmarks && frame.imageLandmarks.length > 0);
  return {
    t: centre,
    landmarks: frames[index]!.landmarks.map((_, joint) => average((frame) => frame.landmarks, joint)),
    ...(pictured
      ? { imageLandmarks: frames[index]!.imageLandmarks!.map((_, joint) => average((frame) => frame.imageLandmarks!, joint)) }
      : {}),
  };
}
```

In `analysePose`, replace:

```ts
  // Address is still, so it is averaged into one steady reference body.
  const addressWindow = around(phases.address, 0.1);
  const addressFrame: PoseFrame = {
    t: frames[phases.address]!.t,
    landmarks: frames[phases.address]!.landmarks.map((_, joint) => {
      const points = addressWindow.map((frame) => frame.landmarks[joint]!);
      const mean = (pick: (point: Landmark) => number) =>
        points.reduce((sum, point) => sum + pick(point), 0) / points.length;
      return {
        x: mean((point) => point.x),
        y: mean((point) => point.y),
        z: mean((point) => point.z),
        visibility: mean((point) => point.visibility ?? 1),
      };
    }),
  };
```

with:

```ts
  // Address is still, so it is averaged into one steady reference body.
  const addressFrame = steadyAddress(frames, phases.address);
```

Replace:

```ts
  const readings: PoseReading[] = [];
  const skipped: string[] = [];
```

with:

```ts
  const readings: PoseReading[] = [];
  const skipped: SkippedMetric[] = [];
```

In `push`, replace:

```ts
    const value =
      seen >= MIN_VISIBILITY && values.length > 0
        ? values.length % 2
          ? values[(values.length - 1) / 2]!
          : (values[values.length / 2 - 1]! + values[values.length / 2]!) / 2
        : null;
    const range = PLAUSIBLE_POSE_RANGE[metric];
    if (
      value === null ||
      !Number.isFinite(value) ||
      (range && (value < range[0] || value > range[1]))
    ) {
      skipped.push(metric);
      return;
    }
    readings.push({ metric, value: Math.round(value * 10) / 10, confidence: seen });
```

with:

```ts
    if (seen < MIN_VISIBILITY || values.length === 0) {
      skipped.push({ metric, reason: "hidden" });
      return;
    }
    const value =
      values.length % 2
        ? values[(values.length - 1) / 2]!
        : (values[values.length / 2 - 1]! + values[values.length / 2]!) / 2;
    const range = PLAUSIBLE_POSE_RANGE[metric];
    if (!Number.isFinite(value) || (range && (value < range[0] || value > range[1]))) {
      skipped.push({ metric, reason: "implausible" });
      return;
    }
    const confidence = options.confidence ? options.confidence(metric, seen) : seen;
    if (confidence === null) {
      skipped.push({ metric, reason: "uncertain" });
      return;
    }
    readings.push({ metric, value: Math.round(value * 10) / 10, confidence });
```

In `moved`, replace:

```ts
    const direction = base[axis];
    if (!options.translations || Math.hypot(direction.x, direction.y) < IN_PICTURE) {
      skipped.push(metric);
      return;
    }
```

with:

```ts
    const direction = base[axis];
    if (!options.translations) {
      skipped.push({ metric, reason: "no_rebuild" });
      return;
    }
    if (Math.hypot(direction.x, direction.y) < IN_PICTURE) {
      skipped.push({ metric, reason: "along_lens" });
      return;
    }
    if (options.cameraMoved) {
      skipped.push({ metric, reason: "camera_moved" });
      return;
    }
```

- [ ] **Step 4: Update the lift tests for the new `skipped` shape**

In `lib/golf/lift.test.ts`, in the `read` helper, replace:

```ts
    skipped: analysis.skipped,
```

with:

```ts
    skipped: analysis.skipped.map((item) => item.metric),
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `node --import tsx --test lib/golf/pose.test.ts lib/golf/lift.test.ts`
Expected: PASS, all tests.

Run: `npm run typecheck`
Expected: exit 0. `app/actions.ts` still compiles: it only reads `analysis.skipped.length`.

- [ ] **Step 6: Commit**

```bash
git add lib/golf/pose.ts lib/golf/pose.test.ts lib/golf/lift.test.ts
git commit -m "feat: say why a swing position was left unmeasured" -m "analysePose now reports a reason with every skipped metric, takes a confidence callback that can leave a reading out as too uncertain, and leaves movements out when the camera moved. The steady address pose is shared so the recording check can use it." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Check the recording and turn expected error into confidence

**Files:**
- Create: `lib/golf/quality.ts`
- Create: `lib/golf/quality.test.ts`
- Modify: `lib/golf/swing.fixture.ts` (`film` gains `every`)
- Modify: `lib/golf/pose.ts` (`PoseModel` gains `quality` and `skipped`)

**Interfaces:**
- Consumes (from Task 2): `IN_PICTURE`, `steadyAddress`, `analysePose` with `{ translations, cameraMoved, confidence }`, `type PoseAnalysis`, `type SkippedMetric`; plus existing `LM`, `POSE_CONFIDENCE_CAP`, `findPhases`, `golfFrame`, `type Landmark`, `type PoseFrame`, `type SwingPhases` from `./pose`; `METRICS_BY_ID` from `./swing-metrics`.
- Produces (exported from `lib/golf/quality.ts`):
  - `type View = "face_on" | "down_the_line" | "angled" | "unknown"`
  - `type QualityCode = "low_fps" | "fps_unknown" | "body_cut_off" | "small" | "camera_moved" | "angled_view"`
  - `type QualityIssue = { code: QualityCode; message: string }`
  - `type Quality = { view: View; fps: number | null; bodyInFrame: number | null; bodyHeight: number | null; cameraDrift: number | null; issues: QualityIssue[] }`
  - `assessQuality(frames: PoseFrame[], phases: SwingPhases, handedness: "right" | "left", fps: number | null, aspect: number, lifted: boolean): Quality`
  - `EXPECTED_ERROR`, `expectedError(metric: string, quality: Quality): number | null`
  - `confidenceFor(metric: string, visibility: number, quality: Quality): number | null`
  - `type ConfidenceLevel = "High" | "Moderate" | "Low"`, `confidenceLevel(confidence: number): ConfidenceLevel`
  - `qualitySummary(quality: Quality): string`
  - `type Measured = { analysis: PoseAnalysis; quality: Quality }`
  - `measureWithQuality(input: { frames: PoseFrame[]; handedness: "right" | "left"; lifted: boolean; phases?: SwingPhases; fps?: number | null; aspect?: number; quality?: Quality }): Measured | null`
- Produces (in `lib/golf/pose.ts`): `PoseModel.quality?: Quality`, `PoseModel.skipped?: SkippedMetric[]`.
- Produces (in `lib/golf/swing.fixture.ts`): `film(camera, seed, focal = MAIN_LENS, errors = DETECTOR, every = 1)`, which keeps every `every`-th frame of the 60 fps swing.

- [ ] **Step 1: Let the fixture film at a lower frame rate**

In `lib/golf/swing.fixture.ts`, replace:

```ts
export function film(camera: Camera, seed: number, focal = MAIN_LENS, errors = DETECTOR) {
```

with:

```ts
/** `every` keeps one frame in that many: 2 films the 60 fps swing at 30 fps. */
export function film(camera: Camera, seed: number, focal = MAIN_LENS, errors = DETECTOR, every = 1) {
```

and replace:

```ts
  swing().forEach((joints, index) => {
    const t = index / 60;
```

with:

```ts
  swing().forEach((joints, index) => {
    if (index % every !== 0) return;
    const t = index / 60;
```

- [ ] **Step 2: Write the failing tests**

Create `lib/golf/quality.test.ts`:

```ts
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
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `node --import tsx --test lib/golf/quality.test.ts`
Expected: FAIL with `Cannot find module` for `./quality`.

- [ ] **Step 4: Create `lib/golf/quality.ts`**

```ts
import {
  IN_PICTURE,
  LM,
  POSE_CONFIDENCE_CAP,
  analysePose,
  findPhases,
  golfFrame,
  steadyAddress,
  type Landmark,
  type PoseAnalysis,
  type PoseFrame,
  type SwingPhases,
} from "./pose";
import { METRICS_BY_ID } from "./swing-metrics";

/**
 * How far a recording, and each number read from it, can be trusted.
 *
 * Everything here is read off the joints the detector already found, so it
 * costs no second pass over the video. It does two jobs: tell the player what
 * to change about the next recording, and give every reading a confidence
 * that reflects what this camera view can really pin down. From one camera
 * that varies far more from metric to metric than the detector's own
 * visibility scores suggest: face on, a turn at impact is a guess to within
 * ten degrees while a sway is good to half an inch.
 *
 * Nothing is refused. A clip with problems is still measured; the problems
 * are named with what to change, and they lower the confidence of, or leave
 * out, the readings they affect.
 */

export type View = "face_on" | "down_the_line" | "angled" | "unknown";
export type QualityCode = "low_fps" | "fps_unknown" | "body_cut_off" | "small" | "camera_moved" | "angled_view";
export type QualityIssue = { code: QualityCode; message: string };

export type Quality = {
  view: View;
  /** Frames a second, or null when the browser could not tell. */
  fps: number | null;
  /** Share of frames with the whole body visible and inside the picture; null without picture points. */
  bodyInFrame: number | null;
  /** Nose to ankles at address, in picture heights; null when that was not seen. */
  bodyHeight: number | null;
  /** How far the planted feet move in the picture from address to impact, in body heights. */
  cameraDrift: number | null;
  issues: QualityIssue[];
};

/** Below this the downswing is only a handful of frames. */
const SLOW_FPS = 50;
const MIN_IN_FRAME = 0.9;
/** A player shorter than this share of the picture carries proportionally more picture noise. */
const SMALL = 0.4;
const MAX_DRIFT = 0.05;
/** Margin inside the picture edge, as a share of the picture. */
const EDGE = 0.02;
const SEEN = 0.5;

const WHOLE_BODY = [
  LM.leftShoulder, LM.rightShoulder, LM.leftWrist, LM.rightWrist,
  LM.leftHip, LM.rightHip, LM.leftKnee, LM.rightKnee,
  LM.leftAnkle, LM.rightAnkle, LM.leftHeel, LM.rightHeel, LM.leftFootIndex, LM.rightFootIndex,
];
const FEET = [LM.leftAnkle, LM.rightAnkle, LM.leftHeel, LM.rightHeel, LM.leftFootIndex, LM.rightFootIndex];

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/**
 * Check a recording. `aspect` is the video's width over its height, because
 * picture x and y are fractions of different lengths. `lifted` says the
 * frames were rebuilt from the picture (`liftFrames`) and so are in camera
 * axes, which is what the view is read from.
 */
export function assessQuality(
  frames: PoseFrame[],
  phases: SwingPhases,
  handedness: "right" | "left",
  fps: number | null,
  aspect: number,
  lifted: boolean,
): Quality {
  const address = steadyAddress(frames, phases.address);

  /*
    The view comes from the player's own axes at address, in camera axes:
    face on, the target line runs across the picture; down the line, the line
    toward the ball does. The address is averaged first, because from a
    single frame the target line can swing twenty degrees at an angle.
  */
  let view: View = "unknown";
  const axes = lifted ? golfFrame(address, handedness) : null;
  if (axes) {
    const across = (axis: { x: number; y: number }) => Math.hypot(axis.x, axis.y);
    view =
      across(axes.target) >= IN_PICTURE
        ? "face_on"
        : across(axes.ballward) >= IN_PICTURE
          ? "down_the_line"
          : "angled";
  }

  // A stored model carries no picture points; those checks were made when it was first measured.
  let bodyInFrame: number | null = null;
  let bodyHeight: number | null = null;
  let cameraDrift: number | null = null;
  const still = address.imageLandmarks;
  const impact = frames[phases.impact]?.imageLandmarks;
  if (still && impact && frames.every((frame) => frame.imageLandmarks && frame.imageLandmarks.length >= 33)) {
    const inside = (point: Landmark) =>
      (point.visibility ?? 1) >= SEEN &&
      point.x >= EDGE && point.x <= 1 - EDGE && point.y >= EDGE && point.y <= 1 - EDGE;
    bodyInFrame =
      frames.filter((frame) => WHOLE_BODY.every((joint) => inside(frame.imageLandmarks![joint]!))).length /
      frames.length;

    const [nose, ankleL, ankleR] = [still[LM.nose]!, still[LM.leftAnkle]!, still[LM.rightAnkle]!];
    if ([nose, ankleL, ankleR].every((point) => (point.visibility ?? 1) >= SEEN)) {
      bodyHeight = Math.abs((ankleL.y + ankleR.y) / 2 - nose.y);
      // The feet stay planted from address to impact, so where they move in the picture, the camera moved.
      if (bodyHeight > 0) {
        const moves = FEET.map((joint) =>
          Math.hypot((impact[joint]!.x - still[joint]!.x) * aspect, impact[joint]!.y - still[joint]!.y),
        );
        cameraDrift = median(moves) / bodyHeight;
      }
    }
  }

  const issues: QualityIssue[] = [];
  if (fps === null) {
    issues.push({
      code: "fps_unknown",
      message: "This browser could not report the frame rate, so impact is treated as less certain.",
    });
  } else if (fps < SLOW_FPS) {
    issues.push({
      code: "low_fps",
      message: `Filmed at about ${fps} fps, so impact is less certain. Film in slow motion (120 or 240 fps).`,
    });
  }
  if (bodyInFrame !== null && bodyInFrame < MIN_IN_FRAME) {
    issues.push({
      code: "body_cut_off",
      message: "Part of your body leaves the picture. Step back so head to feet stay in frame.",
    });
  }
  if (bodyHeight !== null && bodyHeight < SMALL) {
    issues.push({ code: "small", message: "You fill under 40% of the picture height. Move the camera closer." });
  }
  if (cameraDrift !== null && cameraDrift > MAX_DRIFT) {
    issues.push({
      code: "camera_moved",
      message: "The camera moved during the swing, so sway, lift and thrust were not measured. Prop the phone up or use a tripod.",
    });
  }
  if (view === "angled") {
    issues.push({ code: "angled_view", message: "The camera is at an angle. Square it to face on or down the line." });
  }
  return { view, fps, bodyInFrame, bodyHeight, cameraDrift, issues };
}

type Band = "fast" | "slow";

/**
 * How wrong each reading is likely to be, by view and frame rate: the error
 * nine simulated takes in ten stay within (thirty takes of swing.fixture.ts
 * through lift.ts), rounded up to half a unit, in the metric's own unit.
 * `slow` is the same swing filmed at 30 fps. quality.test.ts recomputes it
 * and fails if the rebuild ever does worse than an entry claims. A missing
 * entry is a metric that view does not measure.
 *
 * ponytail: measured on a simulated detector whose noise is random frame to
 * frame. A real detector's errors are partly systematic, so these are best
 * cases; the two-camera project can measure them on real swings.
 */
export const EXPECTED_ERROR: Record<"face_on" | "down_the_line", Record<Band, Partial<Record<string, number>>>> = {
  face_on: {
    fast: {
      pelvis_bend_address: 2.5, chest_bend_address: 5, pelvis_turn_top: 9, chest_turn_top: 6,
      pelvis_sway_top: 0.5, pelvis_lift_top: 0.5, chest_side_bend_top: 2.5, pelvis_turn_impact: 12.5,
      chest_turn_impact: 10.5, pelvis_sway_impact: 0.5, head_sway_impact: 1,
    },
    slow: {
      pelvis_bend_address: 3.5, chest_bend_address: 5.5, pelvis_turn_top: 9, chest_turn_top: 6.5,
      pelvis_sway_top: 0.5, pelvis_lift_top: 0.5, chest_side_bend_top: 3, pelvis_turn_impact: 15,
      chest_turn_impact: 14.5, pelvis_sway_impact: 0.5, head_sway_impact: 1,
    },
  },
  down_the_line: {
    fast: {
      pelvis_bend_address: 1, chest_bend_address: 3, pelvis_turn_top: 6.5, chest_turn_top: 7.5,
      pelvis_lift_top: 0.5, chest_side_bend_top: 2.5, pelvis_turn_impact: 5, chest_turn_impact: 4.5,
      pelvis_thrust_impact: 1,
    },
    slow: {
      pelvis_bend_address: 1.5, chest_bend_address: 3.5, pelvis_turn_top: 9.5, chest_turn_top: 10.5,
      pelvis_lift_top: 0.5, chest_side_bend_top: 3.5, pelvis_turn_impact: 6, chest_turn_impact: 4.5,
      pelvis_thrust_impact: 1,
    },
  },
};

/**
 * The error a reading is likely to carry on this recording. An angled or
 * unknown view takes the worse of the two views; a small player scales it up,
 * since the detector's picture noise stays the same size as the body shrinks.
 */
export function expectedError(metric: string, quality: Quality): number | null {
  const band: Band = quality.fps !== null && quality.fps >= SLOW_FPS ? "fast" : "slow";
  const views =
    quality.view === "face_on" || quality.view === "down_the_line"
      ? [quality.view]
      : (["face_on", "down_the_line"] as const);
  const values = views
    .map((view) => EXPECTED_ERROR[view][band][metric])
    .filter((value): value is number => value !== undefined);
  if (values.length === 0) return null;
  const small =
    quality.bodyHeight !== null && quality.bodyHeight < SMALL ? SMALL / Math.max(quality.bodyHeight, 0.05) : 1;
  return Math.max(...values) * small;
}

/**
 * Confidence in a reading: its landmarks' visibility, capped for a pose
 * reading, scaled down by how much of its band the expected error covers.
 * Null when the error covers the whole band, because then the reading
 * cannot tell a good position from a bad one.
 */
export function confidenceFor(metric: string, visibility: number, quality: Quality): number | null {
  const definition = METRICS_BY_ID.get(metric);
  const error = expectedError(metric, quality);
  const seen = Math.min(POSE_CONFIDENCE_CAP, visibility);
  if (!definition || error === null) return seen;
  const width = definition.max - definition.min;
  if (error >= width) return null;
  return seen * (1 - error / width);
}

export type ConfidenceLevel = "High" | "Moderate" | "Low";

export function confidenceLevel(confidence: number): ConfidenceLevel {
  return confidence >= 0.6 ? "High" : confidence >= 0.35 ? "Moderate" : "Low";
}

const VIEW_LABELS: Record<View, string> = {
  face_on: "Face on",
  down_the_line: "Down the line",
  angled: "Angled camera",
  unknown: "View unknown",
};
/** Issues the view and frame rate do not already say. */
const ISSUE_LABELS: Partial<Record<QualityCode, string>> = {
  body_cut_off: "body leaves the picture",
  small: "player small in the picture",
  camera_moved: "camera moved",
};

/** One line for the 3D model card, e.g. "Face on · about 60 fps · camera moved". */
export function qualitySummary(quality: Quality): string {
  return [
    VIEW_LABELS[quality.view],
    quality.fps === null ? "frame rate unknown" : `about ${quality.fps} fps`,
    ...quality.issues.flatMap((issue) => ISSUE_LABELS[issue.code] ?? []),
  ].join(" · ");
}

export type Measured = { analysis: PoseAnalysis; quality: Quality };

/**
 * Measure a swing with the recording in mind: find the phases (unless the
 * player set them), check the recording (unless it was checked when the
 * model was first stored, which is the only time the picture points are
 * there), and read the positions with the confidence it supports.
 */
export function measureWithQuality(input: {
  frames: PoseFrame[];
  handedness: "right" | "left";
  lifted: boolean;
  phases?: SwingPhases;
  fps?: number | null;
  aspect?: number;
  quality?: Quality;
}): Measured | null {
  const phases = input.phases ?? findPhases(input.frames, input.handedness);
  if (!phases || !input.frames[phases.address] || !input.frames[phases.impact]) return null;
  const quality =
    input.quality ??
    assessQuality(input.frames, phases, input.handedness, input.fps ?? null, input.aspect ?? 1, input.lifted);
  const analysis = analysePose(input.frames, input.handedness, phases, {
    translations: input.lifted,
    cameraMoved: quality.issues.some((issue) => issue.code === "camera_moved"),
    confidence: (metric, visibility) => confidenceFor(metric, visibility, quality),
  });
  return analysis ? { analysis, quality } : null;
}
```

- [ ] **Step 5: Add the stored fields to `PoseModel`**

In `lib/golf/pose.ts`, add at the top of the file, after the existing `import type { SwingPhase } from "./swing-metrics";`:

```ts
import type { Quality } from "./quality";
```

and in `PoseModel`, replace:

```ts
  lifted?: boolean;
};
```

with:

```ts
  lifted?: boolean;
  /** The recording check, made when the model was first measured. */
  quality?: Quality;
  /** The positions left unmeasured on the last measurement, and why. */
  skipped?: SkippedMetric[];
};
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `node --import tsx --test lib/golf/quality.test.ts`
Expected: PASS, 25 tests.

Run: `npm test`
Expected: PASS, every file.

Run: `npm run typecheck`
Expected: exit 0.

- [ ] **Step 7: Commit**

```bash
git add lib/golf/quality.ts lib/golf/quality.test.ts lib/golf/swing.fixture.ts lib/golf/pose.ts
git commit -m "feat: check the recording and give each reading a real confidence" -m "The check reads the view, the player's size, whether the whole body stays in the picture and whether the camera moved off the joints already detected. Confidence comes from an expected-error table measured on the simulated golfer, recomputed by its test so it cannot flatter itself; a reading whose expected error covers its whole band is left out." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Measure the clip's frame rate in the browser

**Files:**
- Modify: `lib/pose-runner.ts` (`seek`, `readSwing`, new `estimateFps`)
- Modify: `lib/validation/schemas.ts` (`poseModelSchema`)
- Modify: `app/actions.ts` (`savePoseModelAction` input type only)
- Modify: `components/swing/swing-video.tsx` (the `readSwing` call and the `savePoseModelAction` call)
- Test: `lib/pose-runner.test.ts`, `lib/validation/schemas.test.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces:
  - `estimateFps(times: number[]): number | null`, exported from `lib/pose-runner.ts`.
  - `readSwing(...)` returns `Promise<{ frames: PoseFrame[]; fps: number | null }>` (was `Promise<PoseFrame[]>`).
  - `poseModelSchema` accepts `fps?: number | null` (1-1000).
  - `savePoseModelAction` input accepts `fps?: number | null`. Task 5 uses it.

- [ ] **Step 1: Write the failing tests**

In `lib/pose-runner.test.ts`, replace the import line with:

```ts
import { estimateFps, nextVideoTimestamp } from "./pose-runner";
```

and append:

```ts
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
```

In `lib/validation/schemas.test.ts`, inside `describe("3D swing model validation", …)`, add after the `accepts a skeleton per frame` test:

```ts
  it("accepts a frame rate, or none, and rejects an impossible one", () => {
    const three = model([frame(), frame(), frame()]);
    assert.equal(poseModelSchema.safeParse({ ...three, fps: 60 }).success, true);
    assert.equal(poseModelSchema.safeParse({ ...three, fps: null }).success, true);
    assert.equal(poseModelSchema.safeParse({ ...three, fps: 0 }).success, false);
    assert.equal(poseModelSchema.safeParse({ ...three, fps: 5000 }).success, false);
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --import tsx --test lib/pose-runner.test.ts lib/validation/schemas.test.ts`
Expected: FAIL. `estimateFps` is not exported, and `fps: 5000` parses (Zod strips unknown keys, so the rejection assertion fails).

- [ ] **Step 3: Implement `estimateFps` and exact frame times in `lib/pose-runner.ts`**

`PoseFrame` is already imported from `./golf/pose` on line 3. Replace the whole `seek` function and its comment with:

```ts
/**
 * Seek and wait for the frame to be there, or give up on that sample.
 * Resolves with the time of the frame actually on screen: a seek lands on the
 * nearest real frame, not the time asked for, and the analysis should know
 * which moment it is looking at. `exact` says the browser reported that
 * frame's own time; without frame callbacks, or when one never comes, the
 * time is only the one asked for.
 */
function seek(video: FrameCallbackVideo, time: number): Promise<{ time: number; exact: boolean }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (at: number, exact: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      resolve({ time: at, exact });
    };
    const timer = window.setTimeout(() => finish(video.currentTime, false), 2000);
    const onSeeked = () => {
      if (!video.requestVideoFrameCallback) return finish(video.currentTime, false);
      const fallback = window.setTimeout(() => finish(video.currentTime, false), 150);
      video.requestVideoFrameCallback((_, meta) => {
        window.clearTimeout(fallback);
        finish(meta.mediaTime, true);
      });
    };
    video.addEventListener("seeked", onSeeked);
    video.currentTime = time;
  });
}

/**
 * The clip's frame rate, from the times of the distinct frames the dense pass
 * landed on: neighbouring distinct frames are one frame apart, so the typical
 * gap is one frame. Only times the browser reported for the frame it showed
 * may be passed in; a requested time says nothing about the frame rate, and
 * with fewer than four there is no answer. A clip faster than the sampling
 * reads as the sampling rate, which is still fast enough for every use of
 * the number.
 */
export function estimateFps(times: number[]): number | null {
  const distinct = [...new Set(times.map((time) => Math.round(time * 100_000)))].sort((a, b) => a - b);
  if (distinct.length < 4) return null;
  const gaps = distinct
    .slice(1)
    .map((time, k) => (time - distinct[k]!) / 100_000)
    .sort((a, b) => a - b);
  const typical = gaps[Math.floor(gaps.length / 2)]!;
  return typical > 0 ? Math.round(1 / typical) : null;
}
```

In `readSwing`, change its signature and return type:

```ts
export async function readSwing(
  video: HTMLVideoElement,
  from: number,
  to: number,
  onProgress?: PoseProgress,
): Promise<{ frames: PoseFrame[]; fps: number | null }> {
```

replace:

```ts
  if (!Number.isFinite(span) || span <= 0) return [];
```

with:

```ts
  if (!Number.isFinite(span) || span <= 0) return { frames: [], fps: null };
```

replace the `readAt` helper with:

```ts
  /** Detect the body at one moment, unless that video frame was already read; returns the frame shown. */
  const readAt = async (time: number) => {
    const shown = await seek(video, time);
    const key = Math.round(shown.time * 1000);
    if (seenFrames.has(key)) return shown;
    seenFrames.add(key);
    // The graph is cached across measurements, so this must remain strictly
    // increasing across separate runs as well as within this loop.
    const result = landmarker.detectForVideo(video, nextVideoTimestamp());
    const landmarks = result.worldLandmarks?.[0];
    const imageLandmarks = result.landmarks?.[0];
    if (landmarks && landmarks.length >= 33) {
      frames.push({
        t: shown.time,
        landmarks: landmarks.map((point) => ({ ...point })),
        imageLandmarks: imageLandmarks?.map((point) => ({ ...point })),
      });
    }
    return shown;
  };
  /** Times of the frames the dense pass landed on, as the browser reported them. */
  const denseTimes: number[] = [];
```

in the dense loop, replace:

```ts
        if (!frames.some((frame) => Math.abs(frame.t - time) < 0.5 / DENSE_RATE)) await readAt(time);
```

with:

```ts
        if (!frames.some((frame) => Math.abs(frame.t - time) < 0.5 / DENSE_RATE)) {
          const shown = await readAt(time);
          if (shown.exact) denseTimes.push(shown.time);
        }
```

and replace the final return:

```ts
  return smoothFrames(frames.sort((a, b) => a.t - b.t));
```

with:

```ts
  return { frames: smoothFrames(frames.sort((a, b) => a.t - b.t)), fps: estimateFps(denseTimes) };
```

- [ ] **Step 4: Accept `fps` in the schema and the action**

In `lib/validation/schemas.ts`, inside `poseModelSchema`'s object, after the `aspect` line add:

```ts
    // Frames a second, measured in the browser; null when it could not tell.
    fps: z.number().finite().min(1).max(1000).nullable().optional(),
```

In `app/actions.ts`, in the `savePoseModelAction` input type, after `aspect?: number;` add:

```ts
  /** The clip's frame rate, measured in the browser; null when it could not tell. */
  fps?: number | null;
```

- [ ] **Step 5: Send it from `components/swing/swing-video.tsx`**

Replace:

```ts
      let posed: Awaited<ReturnType<typeof readSwing>> = [];
      try {
        posed = await readSwing(element, span[0], span[1], (done, total) =>
          setProgress(`Looking for your body: ${Math.round((done / total) * 100)}%`),
        );
      } catch {
```

with:

```ts
      let posed: PoseFrame[] = [];
      let fps: number | null = null;
      try {
        ({ frames: posed, fps } = await readSwing(element, span[0], span[1], (done, total) =>
          setProgress(`Looking for your body: ${Math.round((done / total) * 100)}%`),
        ));
      } catch {
```

and replace:

```ts
          // Picture x and y are fractions of different lengths; the rebuild needs both.
          aspect: element.videoWidth / element.videoHeight,
        });
```

with:

```ts
          // Picture x and y are fractions of different lengths; the rebuild needs both.
          aspect: element.videoWidth / element.videoHeight,
          fps,
        });
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `node --import tsx --test lib/pose-runner.test.ts lib/validation/schemas.test.ts`
Expected: PASS.

Run: `npm run typecheck`
Expected: exit 0.

- [ ] **Step 7: Commit**

```bash
git add lib/pose-runner.ts lib/pose-runner.test.ts lib/validation/schemas.ts lib/validation/schemas.test.ts app/actions.ts components/swing/swing-video.tsx
git commit -m "feat: measure the clip's frame rate while reading the swing" -m "The dense downswing pass already lands on every distinct frame; the typical gap between them is one frame. Only frame times the browser reported count, so a browser without frame callbacks says it does not know rather than reporting the sampling rate." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Measure and store with the recording check, and show the checklist

**Files:**
- Modify: `app/actions.ts` (imports; `PoseState`; `savePoseModelAction`; `retimeSwingAction`; `measureAndStore`)
- Modify: `components/swing/swing-video.tsx` (issues state and list)

**Interfaces:**
- Consumes (Task 3): `measureWithQuality`, `type Quality`, `type QualityIssue` from `@/lib/golf/quality`; `PoseModel.quality`, `PoseModel.skipped`.
- Produces: `PoseState.issues?: QualityIssue[]`. Stored models carry `quality` and `skipped`, which Task 6 reads.

- [ ] **Step 1: Wire `measureWithQuality` into `app/actions.ts`**

In the import block from `@/lib/golf/pose`, delete the line `  analysePose,`. After `import { liftFrames } from "@/lib/golf/lift";` add:

```ts
import { measureWithQuality, type Quality, type QualityIssue } from "@/lib/golf/quality";
```

Replace the `PoseState` type:

```ts
export type PoseState = ActionState & {
  measurements?: number;
  skipped?: number;
  /** No swing was found in the skeleton, so there is nothing to keep. */
  noSwing?: boolean;
};
```

with:

```ts
export type PoseState = ActionState & {
  measurements?: number;
  skipped?: number;
  /** No swing was found in the skeleton, so there is nothing to keep. */
  noSwing?: boolean;
  /** What to change about the recording, from the check made when it was measured. */
  issues?: QualityIssue[];
};
```

In `savePoseModelAction`, replace:

```ts
  return measureAndStore(user.id, session.id, profile?.dominant_hand ?? "right", lifted ?? detected, {
    t: parsed.data.t,
    lifted: lifted !== null,
    phases: parsed.data.phases,
  });
```

with:

```ts
  return measureAndStore(user.id, session.id, profile?.dominant_hand ?? "right", lifted ?? detected, {
    t: parsed.data.t,
    lifted: lifted !== null,
    phases: parsed.data.phases,
    fps: parsed.data.fps ?? null,
    aspect: parsed.data.aspect,
  });
```

In `retimeSwingAction`, replace:

```ts
  return measureAndStore(user.id, parsed.data.swing_session_id, model.handedness, unpackFrames(model), {
    t: model.t,
    lifted: model.lifted === true,
    phases: parsed.data.phases,
  });
```

with:

```ts
  // The recording was checked when the model was first stored; the stored model has no picture points to check again.
  return measureAndStore(user.id, parsed.data.swing_session_id, model.handedness, unpackFrames(model), {
    t: model.t,
    lifted: model.lifted === true,
    phases: parsed.data.phases,
    quality: model.quality,
  });
```

Replace `measureAndStore`'s signature and its first lines:

```ts
async function measureAndStore(
  userId: string,
  sessionId: string,
  handedness: "right" | "left",
  frames: PoseFrame[],
  options: { t: number[]; lifted: boolean; phases?: SwingPhases },
): Promise<PoseState> {
  const analysis = analysePose(frames, handedness, options.phases, { translations: options.lifted });
  if (!analysis || analysis.readings.length === 0) {
    return { ok: false, noSwing: true, message: "No swing could be found in that body." };
  }
```

with:

```ts
async function measureAndStore(
  userId: string,
  sessionId: string,
  handedness: "right" | "left",
  frames: PoseFrame[],
  options: {
    t: number[];
    lifted: boolean;
    phases?: SwingPhases;
    fps?: number | null;
    aspect?: number;
    quality?: Quality;
  },
): Promise<PoseState> {
  const measured = measureWithQuality({
    frames,
    handedness,
    lifted: options.lifted,
    phases: options.phases,
    fps: options.fps,
    aspect: options.aspect,
    quality: options.quality,
  });
  if (!measured || measured.analysis.readings.length === 0) {
    return { ok: false, noSwing: true, message: "No swing could be found in that body." };
  }
  const { analysis, quality } = measured;
```

In the same function, replace:

```ts
      frames: packFrames(frames).frames,
      ...(options.lifted ? { lifted: true } : {}),
    });
```

with:

```ts
      frames: packFrames(frames).frames,
      ...(options.lifted ? { lifted: true } : {}),
      quality,
      skipped: analysis.skipped,
    });
```

and replace the final return:

```ts
  return {
    ok: true,
    measurements: rows.length,
    skipped: heldBack,
    message:
      rows.length === 0
        ? "Built the 3D model."
        : `Built the 3D model and measured ${rows.length} reliable position${rows.length === 1 ? "" : "s"}.${unavailable ? ` ${unavailable} ${unavailable === 1 ? "was" : "were"} left unmeasured because this camera view could not support ${unavailable === 1 ? "it" : "them"}.` : ""}`,
  };
```

with:

```ts
  return {
    ok: true,
    measurements: rows.length,
    skipped: heldBack,
    issues: quality.issues,
    message:
      rows.length === 0
        ? "Built the 3D model."
        : `Built the 3D model and measured ${rows.length} position${rows.length === 1 ? "" : "s"}.${unavailable ? ` ${unavailable} ${unavailable === 1 ? "was" : "were"} left unmeasured; "Not measured" below says why.` : ""}`,
  };
```

- [ ] **Step 2: Show the checklist in `components/swing/swing-video.tsx`**

Add to the imports:

```ts
import type { QualityIssue } from "@/lib/golf/quality";
```

After `const [trackingPreview, setTrackingPreview] = useState<TrackingPreview | null>(null);` add:

```ts
  const [issues, setIssues] = useState<QualityIssue[]>([]);
```

In `analyse()`, after `setTrackingPreview(null);` add:

```ts
    setIssues([]);
```

and replace:

```ts
        if (!saved.noSwing) {
          setAnalysis(saved);
```

with:

```ts
        if (!saved.noSwing) {
          setAnalysis(saved);
          setIssues(saved.issues ?? []);
```

Directly after the closing `) : null}` of the `{analysis ? ( <p role="status" …> … </p> ) : null}` block, and before `{trackingPreview ? <TrackingOverlay preview={trackingPreview} /> : null}`, add:

```tsx
          {issues.length > 0 ? (
            <ul className="mt-2 space-y-1" aria-label="Recording check">
              {issues.map((issue) => (
                <li key={issue.code} className="flex gap-2 text-[11.5px] leading-[1.5] text-fg-muted">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-gold" aria-hidden />
                  <span>{issue.message}</span>
                </li>
              ))}
            </ul>
          ) : null}
```

- [ ] **Step 3: Verify**

Run: `npm run typecheck`
Expected: exit 0.

Run: `npm test`
Expected: PASS, every file.

Run: `npm run build`
Expected: the build completes with no type or lint errors.

- [ ] **Step 4: Commit**

```bash
git add app/actions.ts components/swing/swing-video.tsx
git commit -m "feat: measure with the recording check and show what to change" -m "The server action measures through measureWithQuality, stores the check and the skip reasons on the model, and returns the issues; moving the phases reuses the stored check. The reader lists each issue with its fix under the result." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Show confidence levels, skip reasons and the recording line

**Files:**
- Modify: `components/swing/diagnostic.tsx`
- Modify: `components/swing/swing-model.tsx`
- Modify: `app/(app)/swing/[id]/page.tsx`

**Interfaces:**
- Consumes: `confidenceLevel`, `qualitySummary`, `type Quality` from `@/lib/golf/quality`; `SKIP_REASON_LABELS`, `type SkippedMetric` from `@/lib/golf/pose`; `PoseModel.quality`, `PoseModel.skipped`.
- Produces: `SwingDiagnostic` props gain `quality?: Quality | null` and `skipped?: SkippedMetric[]`.

- [ ] **Step 1: `components/swing/diagnostic.tsx`**

Add to the imports:

```ts
import { SKIP_REASON_LABELS, type SkippedMetric } from "@/lib/golf/pose";
import { confidenceLevel, type Quality } from "@/lib/golf/quality";
```

Replace the component's signature:

```ts
export function SwingDiagnostic({
  session,
  measurements,
}: {
  session: SwingSession | null;
  measurements: SwingMeasurement[];
}) {
```

with:

```ts
export function SwingDiagnostic({
  session,
  measurements,
  quality = null,
  skipped = [],
}: {
  session: SwingSession | null;
  measurements: SwingMeasurement[];
  /** The recording check on the stored model. Levels are drawn only when there is one. */
  quality?: Quality | null;
  /** Why each unmeasured position was left out, from the stored model. */
  skipped?: SkippedMetric[];
}) {
```

Replace the pose explanation text:

```tsx
              A pose detector found your skeleton and measured it here on your device. One camera
              has to infer depth, so the turns are the softest numbers; type over anything that
              looks wrong. The bands are general references, not rules.
```

with:

```tsx
              A pose detector found your skeleton here on your device and rebuilt it in 3D. Each
              reading says how far this camera view lets it be trusted; type over anything that
              looks wrong. The bands are general references, not rules.
```

Replace:

```tsx
                  {rows.map((reading) => (
                    <MetricRow key={reading.metric.id} reading={reading} />
                  ))}
```

with:

```tsx
                  {rows.map((reading) => (
                    <MetricRow key={reading.metric.id} reading={reading} showLevel={quality !== null} />
                  ))}
```

Replace the body of the "Not measured" card:

```tsx
          <CardContent>
            <div className="flex flex-wrap gap-1.5">
              {diagnostic.missing.map((metric) => (
                <Badge key={metric.id} tone="neutral">
                  {metric.label} · {PHASE_LABELS[metric.phase].toLowerCase()}
                </Badge>
              ))}
            </div>
          </CardContent>
```

with:

```tsx
          <CardContent>
            <ul className="space-y-1.5">
              {diagnostic.missing.map((metric) => {
                const reason = skipped.find((item) => item.metric === metric.id)?.reason;
                return (
                  <li key={metric.id} className="flex flex-wrap items-baseline gap-x-2 text-[12px]">
                    <span className="text-fg">
                      {metric.label} · {PHASE_LABELS[metric.phase].toLowerCase()}
                    </span>
                    {reason ? <span className="text-fg-subtle">{SKIP_REASON_LABELS[reason]}</span> : null}
                  </li>
                );
              })}
            </ul>
          </CardContent>
```

Replace `MetricRow`'s signature and the source tags:

```tsx
function MetricRow({ reading }: { reading: MetricReading }) {
```

with:

```tsx
function MetricRow({ reading, showLevel }: { reading: MetricReading; showLevel: boolean }) {
```

and:

```tsx
          ) : reading.source === "pose" ? (
            <span className="dsp ml-1.5 text-[9px] tracking-[0.14em] text-fg-subtle">pose</span>
          ) : null}
```

with:

```tsx
          ) : reading.source === "pose" ? (
            <span className="dsp ml-1.5 text-[9px] tracking-[0.14em] text-fg-subtle">pose</span>
          ) : null}
          {showLevel && reading.source === "pose" ? <Level confidence={reading.confidence} /> : null}
```

Append to the end of the file:

```tsx
const LEVEL_MARK = { High: "●", Moderate: "◐", Low: "○" } as const;

/** How far to trust a pose reading, in a word as well as a mark. */
function Level({ confidence }: { confidence: number }) {
  const level = confidenceLevel(confidence);
  return (
    <span className="ml-1.5 text-[10.5px] text-fg-muted">
      <span aria-hidden>{LEVEL_MARK[level]}</span> {level}
      <span className="sr-only"> confidence</span>
    </span>
  );
}
```

- [ ] **Step 2: `components/swing/swing-model.tsx`**

Add to the imports:

```ts
import { qualitySummary } from "@/lib/golf/quality";
```

Replace:

```tsx
        <p className="text-[11px] leading-[1.5] text-fg-subtle">
          Built from one camera, so depth is inferred: turns are the softest numbers. The club is
          not tracked.
        </p>
```

with:

```tsx
        {model.quality ? (
          <p className="text-[11px] leading-[1.5] text-fg-muted">{qualitySummary(model.quality)}</p>
        ) : null}
        <p className="text-[11px] leading-[1.5] text-fg-subtle">
          Built from one camera, so depth is inferred: turns are the softest numbers. The club is
          not tracked.
        </p>
```

- [ ] **Step 3: `app/(app)/swing/[id]/page.tsx`**

Add to the imports:

```ts
import { confidenceLevel } from "@/lib/golf/quality";
```

Replace:

```tsx
                  <p className="tabular mt-2 text-[13px] text-gold">
                    {formatMetricValue(worst.value, worst.metric.unit)} &middot; band{" "}
                    {formatMetricValue(worst.metric.min, worst.metric.unit)} to{" "}
                    {formatMetricValue(worst.metric.max, worst.metric.unit)}
                  </p>
```

with:

```tsx
                  <p className="tabular mt-2 text-[13px] text-gold">
                    {formatMetricValue(worst.value, worst.metric.unit)} &middot; band{" "}
                    {formatMetricValue(worst.metric.min, worst.metric.unit)} to{" "}
                    {formatMetricValue(worst.metric.max, worst.metric.unit)}
                    {worst.source === "pose" && model?.quality ? (
                      <> &middot; {confidenceLevel(worst.confidence)} confidence</>
                    ) : null}
                  </p>
```

Replace:

```tsx
      <SwingDiagnostic session={session} measurements={measurements} />
```

with:

```tsx
      <SwingDiagnostic
        session={session}
        measurements={measurements}
        quality={model?.quality ?? null}
        skipped={model?.skipped ?? []}
      />
```

- [ ] **Step 4: Typecheck and build**

Run: `npm run typecheck`
Expected: exit 0.

Run: `npm run build`
Expected: completes with no errors.

- [ ] **Step 5: Check it in the browser with a simulated swing (temporary, not committed)**

Create `.env.local` in the worktree root (gitignored) with:

```
ENABLE_DEMO_MODE=true
```

Temporarily seed the face-on demo swing (`swing_2`) with a model measured from the simulated golfer at 30 fps. In `lib/db/demo-store.ts`, add these imports at the top:

```ts
// TEMPORARY: browser check only. Do not commit.
import { liftFrames } from "../golf/lift";
import { packFrames } from "../golf/pose";
import { measureWithQuality } from "../golf/quality";
import { METRICS_BY_ID } from "../golf/swing-metrics";
import { ASPECT, DETECTOR, FACE_ON, MAIN_LENS, film } from "../golf/swing.fixture";
```

(`SwingMeasurement` is already imported at the top of the file.)

and, inside `create()`, replace:

```ts
    swingMeasurements: [...data.swingMeasurements],
    swingModels: {},
```

with:

```ts
    ...(() => {
      const frames = liftFrames(film(FACE_ON, 3, MAIN_LENS, DETECTOR, 2).detected, ASPECT)!;
      const { analysis, quality } = measureWithQuality({
        frames, handedness: "right", lifted: true, phases: { address: 0, top: 24, impact: 32 }, fps: 30, aspect: ASPECT,
      })!;
      const rows: SwingMeasurement[] = analysis.readings.map((reading, k) => ({
        id: `check_${k}`,
        swing_session_id: "swing_2",
        phase: METRICS_BY_ID.get(reading.metric)!.phase,
        metric: reading.metric,
        value: reading.value,
        unit: METRICS_BY_ID.get(reading.metric)!.unit,
        confidence: Math.min(0.8, reading.confidence),
        source: "pose",
      }));
      return {
        swingMeasurements: [...data.swingMeasurements.filter((row) => row.swing_session_id !== "swing_2"), ...rows],
        swingModels: {
          swing_2: {
            v: 1 as const, handedness: "right" as const, phases: analysis.phases, t: frames.map((frame) => frame.t),
            frames: packFrames(frames).frames, lifted: true, quality, skipped: analysis.skipped,
          },
        },
      };
    })(),
```

Start the dev server with the preview tool (`preview_start` with name `golf-ai-coach`), open `/swing/swing_2`, and confirm with `read_page` / `get_page_text`:
- the 3D model card shows `Face on · about 30 fps`;
- pose rows in the Address / Top / Impact cards show a level word (`High`, `Moderate` or `Low`);
- "Not measured" lists `Pelvis turn · impact` with `this view can't pin it down`, and the movement metrics down the line with `runs along the lens in this view` where applicable;
- if the "Biggest issue" card shows a pose reading, its line ends with `· <Level> confidence`;
- `read_console_messages` with `onlyErrors: true` shows no errors.

Resize to `mobile` and confirm the "Not measured" list wraps without horizontal scroll. Take a screenshot as proof.

Then revert the temporary changes:

```bash
git checkout lib/db/demo-store.ts
rm .env.local
git status --short
```

Expected: `git status --short` lists only the three files of this task.

- [ ] **Step 6: Commit**

```bash
git add components/swing/diagnostic.tsx components/swing/swing-model.tsx "app/(app)/swing/[id]/page.tsx"
git commit -m "feat: show how far each swing reading can be trusted" -m "Pose rows carry a High, Moderate or Low level, in words as well as a mark; Not measured says why each position was left out; the 3D card names the view and frame rate; and the Biggest issue card says when its reading is a low-confidence one." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: README

**Files:**
- Modify: `README.md` (the "Reading a swing from video" section)

**Interfaces:** none.

- [ ] **Step 1: Update the rebuild description**

In `README.md`, replace:

```md
- Depth is blended with the geometric depth a known bone length implies (Taylor 2000). Each source is weighted by the error it carries on that clip, measured from the clip's own jitter.
```

with:

```md
- Depth is blended with the geometric depth a known bone length implies (Taylor 2000). Each source is weighted by the error it carries on that clip, measured from the clip's own jitter.
- Which way each bone points in depth is chosen over the whole clip at once (a Viterbi pass), not frame by frame: changing direction is cheap only where the bone lies flat in the picture. Face on, deciding frame by frame flipped the shoulder or hip line in one frame in twenty-five around impact.
- The shoulder and hip lines take their length from their longest run in the picture, since they can lie flat for less than a fifth of a clip.
```

- [ ] **Step 2: Replace the accuracy paragraph**

Replace the block starting `**Accuracy, checked against a simulated golfer**` through the line `- **Zoomed (2×) clips:** read as well as main-lens ones.` with:

```md
**Accuracy, checked against a simulated golfer** (`lib/golf/lift.test.ts`, `swing.fixture.ts`). The simulation is a rigid-boned body with a realistic tempo, filmed by a phone at about 2.6 m. The detector is given about 1 cm of picture jitter, 3 cm of depth jitter, depth squashed to 60% and a 5% size error. Mean error over thirty takes:

| | Face on | Down the line |
|---|---|---|
| Chest turn, top | 2.9° | 4.0° |
| Pelvis turn, top | 5.1° | 3.4° |
| Chest turn, impact | 5.4° | 2.1° |
| Pelvis turn, impact | 6.7° | 2.3° |
| Bends at address | 2.5° or better | 1.1° or better |
| Movements the view can see | about half an inch | about half an inch |

Face-on impact turns are the weakest: the shoulder and hip lines sit 30-40° out of the picture there, where one camera is least certain. With a perfect detector the rebuild is within 3° everywhere, and zoomed (2×) clips read as well as main-lens ones. The simulated detector's noise is random frame to frame; a real one's is partly systematic, so treat these as best cases.

### Recording check and confidence

Every read checks the recording from the joints already found: the camera view (face on, down the line, or angled), the frame rate, whether the whole body stays in the picture, how much of the picture the player fills, and whether the camera moved (the planted feet drift in the picture). Each problem is listed under **Measure swing** with what to change. Nothing is refused: a movement the camera moved during is left out, and the rest get lower confidence.

Each pose reading's confidence comes from the error that reading is likely to carry in that view at that frame rate (`EXPECTED_ERROR` in `lib/golf/quality.ts`, measured on the simulated golfer and re-checked by its test), against the width of its reference band. The diagnostic shows it as High, Moderate or Low. A reading whose likely error is as wide as its band is left out, and **Not measured** says why for every position. Face on, impact turns read Low; from a clip under 50 fps, face-on pelvis turn at impact is left out.
```

- [ ] **Step 3: Verify and commit**

Run: `npm test`
Expected: PASS.

```bash
git add README.md
git commit -m "docs: describe the recording check, confidence and new accuracy" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
