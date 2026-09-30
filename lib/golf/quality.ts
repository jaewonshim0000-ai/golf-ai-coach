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
  /**
   * Filmed in slow motion and saved to play slowed: the file's frame rate
   * understates how many frames the downswing has. Missing on older models.
   */
  slowMotion?: boolean;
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
/** Seconds. No real downswing takes this long; one that does is slow-motion playback. */
const SLOWED_DOWNSWING = 0.6;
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
    // Over the swing only: walking into the shot or a finish out of frame measures nothing.
    const swing = frames.slice(phases.address, phases.impact + 1);
    bodyInFrame =
      swing.filter((frame) => WHOLE_BODY.every((joint) => inside(frame.imageLandmarks![joint]!))).length /
      swing.length;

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

  // A slow-motion clip has plenty of frames through the downswing, whatever rate the file plays at.
  const slowMotion = frames[phases.impact]!.t - frames[phases.top]!.t > SLOWED_DOWNSWING;

  const issues: QualityIssue[] = [];
  if (!slowMotion && fps === null) {
    issues.push({
      code: "fps_unknown",
      message: "This browser could not report the frame rate, so impact is treated as less certain.",
    });
  } else if (!slowMotion && fps !== null && fps < SLOW_FPS) {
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
  return { view, fps, slowMotion, bodyInFrame, bodyHeight, cameraDrift, issues };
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
  const band: Band = quality.slowMotion || (quality.fps !== null && quality.fps >= SLOW_FPS) ? "fast" : "slow";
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
    quality.slowMotion ? "slow motion" : quality.fps === null ? "frame rate unknown" : `about ${quality.fps} fps`,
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
