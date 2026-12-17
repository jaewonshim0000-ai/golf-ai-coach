/**
 * Ground-plane perspective for the camera aim guide: the phone is held level,
 * standing behind the ball, at `height` above the ground. The player taps the
 * target, which fixes where the target line sits on screen and (from its
 * distance) where the horizon is. Everything else follows from a pinhole
 * camera: a ground point `side` units off the target line and `depth` units
 * ahead appears at x = target.x + f·side/depth, y = horizon + f·height/depth.
 */
export type Screen = { x: number; y: number };
export type Guide = { f: number; height: number; distance: number; target: Screen };

/** Eye-level phone height, in the goal's unit. */
export const PHONE_HEIGHT = { yards: 1.5, feet: 4.5 } as const;

// ponytail: one field of view for every phone (an iPhone main camera's long
// side, ~69°). Real lenses vary ±10%, which scales the pillars' spacing by the
// same; add a per-device calibration if players report the gap looks off.
const LONG_SIDE_FOV = (69 * Math.PI) / 180;

/** Focal length in CSS pixels for a video drawn with object-fit: cover into a box. */
export function focalLength(video: { width: number; height: number }, box: { width: number; height: number }): number {
  const scale = Math.max(box.width / video.width, box.height / video.height);
  const longSide = Math.max(video.width, video.height) * scale;
  return longSide / 2 / Math.tan(LONG_SIDE_FOV / 2);
}

const horizon = (g: Guide) => g.target.y - (g.f * g.height) / g.distance;

/** Where a ground point (side: + right of the line; depth: ahead of the player) appears. */
export function project(g: Guide, side: number, depth: number): Screen {
  return { x: g.target.x + (g.f * side) / depth, y: horizon(g) + (g.f * g.height) / depth };
}

/**
 * The ground point under a tap, as [left/right, short/long] from the target,
 * the chart's own coordinates. Null above the horizon, where there is no ground.
 */
export function unproject(g: Guide, tap: Screen): [number, number] | null {
  const below = tap.y - horizon(g);
  if (below <= 0) return null;
  const depth = (g.f * g.height) / below;
  return [((tap.x - g.target.x) * depth) / g.f, depth - g.distance];
}
