// Thresholds and weights of the 100-point swing score. `npm run calibrate:swing -- --write`
// rewrites this file from the coach-scored clips in calibration/swings.

/** Each check scores 100 through `free`, falling linearly to 0 at `severe` (in the
 * check's own unit; for tempo, ratio points outside 2:1 to 4:1). Weights are relative.
 * A check the video cannot measure counts in the total at its `missing` score. */
export type CheckRubric = { weight: number; free: number; severe: number; missing: number };
export type ScoreCheckId = "head" | "height" | "posture" | "hip_depth" | "tempo";
export type ScoreRubric = Record<ScoreCheckId, CheckRubric>;

export const SCORE_RUBRIC: ScoreRubric = {
  "head": { "weight": 16, "free": 12, "severe": 40, "missing": 70 },
  "height": { "weight": 16, "free": 2.5, "severe": 15, "missing": 70 },
  "posture": { "weight": 45, "free": 6, "severe": 25, "missing": 70 },
  "hip_depth": { "weight": 30, "free": 1, "severe": 12, "missing": 70 },
  "tempo": { "weight": 30, "free": 0.1, "severe": 1, "missing": 70 }
};
