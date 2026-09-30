# Single-camera swing accuracy

Date: 2026-09-29
Status: approved in conversation, awaiting written review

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
- **Bone lengths too long.** Lengths come from noisy 3D points, and noise only
  adds length: shoulders +2.9 cm, thighs +2.7 cm, hips +1.8 cm face on.

Using geometry for magnitude and the detector only for sign made face-on impact
worse (chest 13.6° mean, 27.4° max), which confirms that the per-frame sign
decision, not the blend, is the root cause.

## Reconstruction (`lib/golf/lift.ts`)

1. **Rigid shoulder and hip lines.** The two halves of each line share one
   depth unknown: the right half's depth is the negative of the left half's,
   measured from the midpoint. Both halves always choose the same sign.
2. **Sign chosen per bone across the clip.** For each bone (a shoulder or hip
   line counts as one), run a two-state Viterbi pass over the frames, with
   states +depth and -depth:
   - Per-frame cost: the squared disagreement between the detector's depth
     for that bone and each signed geometric depth, over the detector's
     measured depth variance.
   - Flip cost: the squared depth jump a flip implies between neighbouring
     frames, over a plausible frame-to-frame depth change. The cost is small
     when the bone lies nearly flat in the picture, the only place it can
     really cross over, and large when the bone points well out of it.
   - Frames where either end of the bone is hidden keep the detector's
     direction, as today.
3. **Noise-corrected bone lengths.** Replace the fitted length with
   L = sqrt(median(len²) - 2σ²), where σ² is the detector depth variance the
   file already estimates (after the gain). Keep the existing floor: never
   shorter than the 80th percentile of the bone's in-picture length.
4. **Temporal smoothing of each bone's depth** is included only if it lowers
   the 30-take mean turn error by at least 1° and does not move the detected
   phases. Otherwise it is left out.

The depth magnitude blend (geometry against detector, weighted by measured
noise) stays as it is.

### Gate

Measured on 30 takes per view (seeds 1-30) with the default detector errors:

- No turn or bend metric's mean error rises by more than 0.5° in either view.
- Face-on `chest_turn_impact` and `pelvis_turn_impact` each average under 8°.
- Every bone length at address is within 1 cm of the truth on average.
- `liftFrames` on a 128-frame clip finishes in under one second in Node.
- All existing tests still pass.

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
- **Storage.** The existing `confidence` column and its database cap of 0.8
  for `pose` rows are unchanged. No migration.

`analysePose` returns `skipped: { metric: string; reason: SkipReason }[]`,
where the reason is one of:

- `hidden`: "hidden in the picture"
- `along_lens`: "runs along the lens in this view"
- `camera_moved`: "the camera moved"
- `uncertain`: "this view can't pin it down"
- `implausible`: "the reading was outside what a body can do"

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
           liftFrames ─► phases (override or findPhases)
           ─► assessQuality(lifted frames, phases, fps)
           ─► analysePose(frames, handedness, phases, { translations, quality })
           ─► measurement rows (confidence from the table)
           ─► saveSwingModel({ …, quality, skipped })
           ─► response carries the issues for the checklist
retime   retimeSwingAction reuses model.quality ─► analysePose ─► new skipped
```

`PoseModel` gains optional `quality` and `skipped`. The stored model grows by
about 1 KB, well inside the 256 KB database check. Models saved before this
change have neither field; the page shows no reasons and keeps their stored
confidence.

## Files

| File | Change |
|---|---|
| `lib/golf/lift.ts` | Rigid lines, Viterbi sign, noise-corrected lengths |
| `lib/golf/quality.ts` (new) | `assessQuality`, expected-error table, `confidenceFor` |
| `lib/golf/pose.ts` | `analysePose` takes quality; skipped with reasons; `PoseModel` fields |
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
  errors, face-on impact under 8°, bone lengths within 1 cm, runtime); the
  existing perfect-detector, zoomed-lens, phase and raw-skeleton tests kept.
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
