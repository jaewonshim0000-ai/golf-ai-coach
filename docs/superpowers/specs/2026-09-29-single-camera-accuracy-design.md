# Single-camera swing accuracy

Date: 2026-09-29
Status: approved; revised 2026-09-30 after prototyping the reconstruction
(see Revisions at the end)

## Goal

Make the numbers read off a one-camera swing video more accurate, and make each
number say how far it can be trusted. This is the first of several projects
drawn from the "3D skeleton as source of truth" architecture; the others are
listed under Out of scope.

## Decisions already made

- **Compute stays where it is.** Detection runs in the browser (MediaPipe
  pose, heavy model); reconstruction and measurement run in the existing
  Next.js server code. No GPU service, no new model files, no per-swing cost.
  The video never leaves the device for analysis.
- **This project covers:** the reconstruction in `lib/golf/lift.ts`, a
  recording quality check, and per-metric confidence.
- **Approach A with a gate** (see Reconstruction). If A misses the gate, work
  stops and the global skeleton fit (approach B) gets its own design.
- **Bad recordings are measured, not refused.** The check names each problem
  and its fix, and lowers confidence or skips the metrics it affects.
- **Confidence is shown as a level** (High / Moderate / Low), not as ± error.

## Current state and diagnosis

The pipeline today:

1. `lib/pose-runner.ts` samples 64-128 frames in the browser and returns the
   detector's picture landmarks and its hip-centred "world" skeleton.
2. `lib/golf/lift.ts` rebuilds a metric 3D body: in-picture bone components
   back-projected through an assumed phone lens, one depth gain per clip, and
   each bone's depth blended between geometry (Taylor 2000) and the detector.
3. `lib/golf/pose.ts` measures twelve positions at address, top and impact.
4. Claude reads six JPEGs only when no body is found (`lib/ai/vision.ts`).

Measured over 30 simulated takes (`lib/golf/swing.fixture.ts`, default
detector errors), error of the rebuild against the true body:

| Metric | Face on mean / p90 / max | Down the line mean / p90 / max |
|---|---|---|
| chest_turn_top | 5.4 / 9.7 / 12.2° | 5.6 / 8.1 / 8.7° |
| pelvis_turn_top | 5.8 / 9.1 / 12.2° | 3.4 / 7.2 / 8.2° |
| chest_turn_impact | 10.5 / 16.5 / 19.4° | 1.8 / 3.8 / 7.0° |
| pelvis_turn_impact | 7.6 / 15.8 / 17.2° | 2.3 / 4.9 / 5.9° |
| chest_bend_address | 2.5 / 4.7 / 5.8° | 1.8 / 4.7 / 6.0° |
| movements the view can see | ≤ 0.9 in max | ≤ 0.8 in max |

The existing tests use three takes (seeds 7-9); across 30, face-on
chest_turn_top reaches 12.2° against a test limit of 9°.

Isolating the detector's error sources shows that depth noise causes almost
all of the face-on turn error. With picture noise alone, every turn is within
about 1°. The error is a bias, not scatter: face-on chest turn at impact reads
10.5° low on average. Two causes:

- **Sign flips.** Each frame decides on its own whether each bone points
  toward or away from the lens. Face on, 167 of 3,930 frames with a shoulder or
  hip line more than 5 cm out of the picture get it wrong, clustered around
  impact; down the line, none do. The two halves of the shoulder line
  (chest→left, chest→right) choose separately, so one can flip alone and kink
  the line.
- **Shoulder line too short.** A bone's length is the larger of a rigidity
  fit and the 80th percentile of its in-picture length. The shoulder line lies
  flat in the picture for less than a fifth of a face-on clip, so both miss
  it: the half-shoulder comes out 6% short, and geometry then reads the line
  3.7 cm too shallow at impact (true 7.9 cm). The fitted depth gain is also
  13% low (1.52 against 1.75), which pulls the detector's side short too.

The placed body is also about 2.3 cm long per bone, but that is the fixture's
detector drawing everything 5% too big: a uniform scale that leaves every
angle unchanged.

Using geometry for magnitude and the detector only for sign made face-on impact
worse (chest 13.6° mean, 27.4° max): without a sound length and a sound sign,
neither source alone fixes it.

## Reconstruction (`lib/golf/lift.ts`)

1. **Sign chosen per bone across the clip** (`chooseSigns`, exported for its
   own tests). For each bone, run a two-state Viterbi pass over the frames,
   with states +depth and -depth, on the first pass's readings:
   - Per-frame cost: (s·magnitude - detector)² / (2·variance), where
     magnitude is today's blended out-of-picture depth, detector is the
     detector's signed depth at the body's length, and variance is twice the
     detector depth variance lift.ts already estimates.
   - Change cost: (s·m_t - p·m_{t-1})² / (2·spread²), where spread is the
     bone's length × 15 rad/s × the time between samples, and never less than
     the detector's noise. A change is nearly free when the bone lies flat in
     the picture and dear when it points well out of it.
   - Frames where either end of the bone is hidden cost nothing either way,
     do not link to their neighbours, and are placed along the detector's
     direction, as today.
   
   Face-on sign errors on the shoulder and hip lines fall from 167 of 3,930
   frames to 9.
2. **Shoulder and hip line lengths from their longest run in the picture.**
   For the four half-lines (root→each hip, chest→each shoulder), the length is
   max(fitted, longest − √(2·imageVariance / 9)), where longest is the largest
   mean in-picture length over any 9 consecutive seen samples and the
   subtraction removes the one standard deviation that picking the longest of
   many noisy averages adds. Every other bone keeps today's rule. Applying
   the new rule to every bone moved unrelated metrics (address bends, side
   bend) by up to 0.9°, so it is limited to the lines that turn through the
   picture plane.

The depth magnitude blend (geometry against detector, weighted by measured
noise) stays as it is.

Tried and dropped: making each line's two halves share one depth (no
measurable gain: 4.5° against 4.7° face-on chest impact), noise-correcting
the fitted length (no effect), and the longest-run rule on every bone (see
above). Temporal smoothing of the depth was not tried, because the gate
passes without it.

### Gate

Measured on 30 takes per view (seeds 1-30) with the default detector errors:

- No turn or bend metric's mean error rises by more than 0.5° in either view.
- Face-on `chest_turn_impact` and `pelvis_turn_impact` each average under 8°,
  on seeds 1-30 and on held-out seeds 31-60 (the length window and correction
  were chosen on 1-30).
- `liftFrames` on a 128-frame clip finishes in under one second in Node.
- All existing tests still pass.

Prototype result (mean error, seeds 1-30, today → new):

| Metric | Face on | Down the line |
|---|---|---|
| chest_turn_top | 5.4 → 2.9° | 5.6 → 4.0° |
| pelvis_turn_top | 5.8 → 5.1° | 3.4 → 3.4° |
| chest_turn_impact | 10.5 → 5.4° | 1.8 → 2.1° |
| pelvis_turn_impact | 7.6 → 6.7° | 2.3 → 2.3° |
| chest_bend_address | 2.5 → 2.5° | 1.8 → 1.1° |
| pelvis_bend_address | 1.1 → 1.1° | 0.9 → 0.5° |
| chest_side_bend_top | 1.2 → 1.2° | 1.1 → 1.4° |

Held-out seeds 31-60, face-on impact: chest 9.5 → 5.4°, pelvis 7.8 → 5.4°.
Slowest clip: 73 ms.

If the gate fails, stop, report the numbers, and design approach B (a global
skeleton fit: reprojection, bone length, smoothness, planted feet, joint
limits) separately.

The fixture's detector noise is independent frame to frame. A real detector's
errors are partly systematic, so gains on the fixture are an upper bound.
Checking against real footage needs the two-camera project as ground truth.

## Recording quality check (new `lib/golf/quality.ts`)

`assessQuality(frames, phases, fps)` runs once, when a swing is first
measured, on the lifted frames (which carry picture landmarks). It returns:

```ts
type Quality = {
  view: "face_on" | "down_the_line" | "angled";
  fps: number | null;        // null when the browser cannot report real frame times
  bodyInFrame: number;       // 0-1
  bodyHeight: number;        // picture heights at address
  cameraDrift: number;       // feet drift address→impact, in body heights
  issues: { code: QualityIssue; message: string }[];
};
```

| Check | Measured as | Issue when | Message (gist) | Effect |
|---|---|---|---|---|
| Frame rate | In the browser: the smallest gap between distinct video frames in the dense downswing pass. Null without `requestVideoFrameCallback`. | < 50 fps, or unknown | "About N fps; impact is less certain. Film in slow motion (120 or 240 fps)." / "Frame rate unknown." | Uses the < 50 fps error rows |
| Body in frame | Share of frames where shoulders, hips, knees, ankles, heels, toes and wrists have visibility ≥ 0.5 and sit inside the picture (2% margin) | < 0.9 | "Part of you leaves the picture. Step back so head to feet stay in." | None beyond today's visibility skips |
| Player size | Nose-to-ankle-midpoint height at address, in picture heights | < 0.4 | "You fill under 40% of the picture. Move the camera closer." | Scales expected error |
| Camera still | Median drift of the ankle, heel and toe picture points from address to impact, over body height | > 0.05 | "The camera moved. Prop it up or use a tripod." | Skips sway, lift, thrust and head sway |
| View | From the address golf frame in camera axes: target axis in the picture (≥ 0.82, the existing `IN_PICTURE`) → face on; ball-ward axis in the picture → down the line; neither → angled. Frames that were not lifted count as angled. | angled | "The camera is at an angle. Square it to face on or down the line." | Uses the worse view's error rows; movements skipped as today |

Nothing is hard-blocked beyond today's failure (no address pose).

## Confidence (`lib/golf/quality.ts`, used by `analysePose`)

- **Expected error table.** A constant: for each metric × view (face on,
  down the line) × frame-rate band (≥ 50, < 50), the p90 error of the *new*
  reconstruction over 30 fixture takes. The < 50 rows come from the fixture
  filmed at 30 fps: the even-numbered frames of the 60 fps swing, with each
  phase at its nearest kept frame (address 0, top 24, impact 32; impact lands
  one 60 fps frame late, as it would on a real 30 fps clip).
- **Adjustments.** Angled view: the larger of the two views' values. Player
  height under 0.4: multiply by 0.4 / bodyHeight.
- **Confidence** = min(0.8, mean visibility) × (1 - expectedError / bandWidth),
  where bandWidth = metric.max - metric.min from `lib/golf/swing-metrics.ts`.
- **Skip rule.** When expectedError ≥ bandWidth, skip the metric with the
  reason "this view can't pin it down".
- **Movements** (sway, lift, thrust, head sway) have table rows too; they
  are only measured in the view that sees them, as today.

The table, from the prototype (p90 error rounded up to 0.5; ° or in):

| Metric (band width) | Face on ≥ 50 | Face on < 50 | Down the line ≥ 50 | Down the line < 50 |
|---|---|---|---|---|
| pelvis_bend_address (10) | 2.5 | 3.5 | 1 | 1.5 |
| chest_bend_address (12) | 5 | 5.5 | 3 | 3.5 |
| pelvis_turn_top (15) | 9 | 9 | 6.5 | 9.5 |
| chest_turn_top (20) | 6 | 6.5 | 7.5 | 10.5 |
| chest_side_bend_top (15) | 2.5 | 3 | 2.5 | 3.5 |
| pelvis_turn_impact (15) | 12.5 | 15 | 5 | 6 |
| chest_turn_impact (15) | 10.5 | 14.5 | 4.5 | 4.5 |
| pelvis_sway_top (4) | 0.5 | 0.5 | - | - |
| pelvis_lift_top (2.5) | 0.5 | 0.5 | 0.5 | 0.5 |
| pelvis_sway_impact (3.5) | 0.5 | 0.5 | - | - |
| head_sway_impact (3) | 1 | 1 | - | - |
| pelvis_thrust_impact (3) | - | - | 1 | 1 |

So face-on impact turns show Low even after the fix, and face-on pelvis turn
at impact from a clip under 50 fps is skipped. That is the honest reading of
one camera there; the two-camera project is the fix.
- **Storage.** The existing `confidence` column and its database cap of 0.8
  for `pose` rows are unchanged. No migration.

`analysePose` stays independent of `quality.ts`: its options gain
`confidence?: (metric, visibility) => number | null` (null means skip as
uncertain) and `cameraMoved?: boolean`. `measureWithQuality` in `quality.ts`
composes phases, `assessQuality`, `confidenceFor` and `analysePose`, so the
server action only stores what it returns.

`analysePose` returns `skipped: { metric: string; reason: SkipReason }[]`,
where the reason is one of:

- `hidden`: "hidden in the picture"
- `along_lens`: "runs along the lens in this view"
- `camera_moved`: "the camera moved"
- `uncertain`: "this view can't pin it down"
- `implausible`: "the reading was outside what a body can do"
- `no_rebuild`: "the body could not be rebuilt from the picture" (movements
  on a skeleton that was not lifted)

### Display

- `components/swing/diagnostic.tsx`: each `pose` row shows a level with a
  text label: High (≥ 0.6), Moderate (0.35 to 0.6), Low (< 0.35). The level
  is not conveyed by colour alone.
- The "Not measured" card shows the reason under each metric when the stored
  model has one.
- `components/swing/swing-video.tsx`: after a read, list the quality issues
  under the result message.
- `components/swing/swing-model.tsx`: one line such as
  "Face on · about 60 fps · camera moved".

## Data flow

```
browser  readSwing ─► frames + fps
server   savePoseModelAction
           liftFrames ─► measureWithQuality:
             phases (override or findPhases)
             ─► assessQuality(frames, phases, handedness, fps, aspect, lifted)
             ─► analysePose(frames, handedness, phases,
                            { translations, cameraMoved, confidence })
           ─► measurement rows (confidence from the table)
           ─► saveSwingModel({ …, quality, skipped })
           ─► response carries the issues for the checklist
retime   retimeSwingAction ─► measureWithQuality with the stored model.quality
         (stored models carry no picture landmarks, so quality is not recomputed)
```

`PoseModel` gains optional `quality` and `skipped`. The stored model grows by
about 1 KB, well inside the 256 KB database check. Models saved before this
change have neither field; the page shows no reasons and keeps their stored
confidence.

## Files

| File | Change |
|---|---|
| `lib/golf/lift.ts` | `chooseSigns`; shoulder and hip line lengths |
| `lib/golf/swing.fixture.ts` | `film(..., every)` to film at 30 fps |
| `lib/golf/quality.ts` (new) | `assessQuality`, expected-error table, `confidenceFor`, `measureWithQuality` |
| `lib/golf/pose.ts` | `confidence` and `cameraMoved` options; skipped with reasons; `PoseModel` fields |
| `lib/pose-runner.ts` | Estimate fps from distinct frame times; return it |
| `lib/validation/schemas.ts` | Optional `fps` (1-1000) on `poseModelSchema` |
| `app/actions.ts` | Wire quality through measure and retime; return issues |
| `components/swing/swing-video.tsx` | Send fps; show the checklist |
| `components/swing/swing-model.tsx` | Quality line |
| `components/swing/diagnostic.tsx` | Confidence level; skip reasons |
| `app/(app)/swing/[id]/page.tsx` | Pass the model's skip reasons to the diagnostic |
| `README.md` | New accuracy numbers, quality check, confidence |

## Tests

- `lib/golf/lift.test.ts`: 30 takes per view; the gate as assertions (mean
  errors, face-on impact under 8° on seeds 1-30 and 31-60, runtime);
  `chooseSigns` on its own; the existing perfect-detector, zoomed-lens, phase
  and raw-skeleton tests kept.
- `lib/golf/quality.test.ts` (new), from fixture variants:
  - filmed at 30 fps → low frame rate issue;
  - picture points pushed out of frame → body-in-frame issue;
  - feet drifting across the picture → camera-moved issue, movements skipped;
  - camera twice as far away → small-player issue;
  - camera turned 45° → angled view;
  - clean face-on and down-the-line clips → no issues, correct view.
- Expected-error table: recompute the p90 errors and assert each is at or
  below the table's value, so the table never overstates accuracy.
- `lib/golf/pose.test.ts`: updated for the new `skipped` shape.
- `npm test`, `npm run typecheck`, `npm run build`.
- Browser: the checklist, confidence levels and skip reasons render.
  Detection quality on a real golf swing still cannot be checked without a
  clip of one.

## Out of scope (later projects)

- Two-camera mode: sync on the impact sound, calibration from the body's own
  joints, triangulation. Also the ground truth for validating this project.
- Club tracking (needs a labelled dataset and a trained model).
- RTMPose or MotionBERT, in the browser or on a GPU worker.
- More metrics and the kinematic sequence.
- A live framing guide while recording.
- Showing ± error instead of a level.

## Revisions

2026-09-30, after prototyping the reconstruction against the fixture:

- The "bone lengths too long" cause was the fixture's uniform 5% oversize,
  which does not change angles. The real length problem is the shoulder line
  coming out 6% short face on. The noise-corrected length formula is replaced
  by the longest-run rule for the four half-lines, and the bone-length gate
  item is removed.
- Rigid lines (shared depth for both halves) are dropped: no measurable gain.
- The gate now also checks held-out seeds 31-60.
- `analysePose` takes a confidence callback instead of the quality report,
  so `pose.ts` does not import `quality.ts`; `measureWithQuality` composes
  them. A sixth skip reason, `no_rebuild`, covers movements on a skeleton that
  was not lifted.
- The expected-error table values are filled in.
