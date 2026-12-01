import { analyseMotion, rhythmObservation, setupBefore, trustworthyFrames, type MotionReport, type MotionView } from "./motion-analysis";
import { packFrames, slowMotionOf, unpackFrames, type PoseFrame, type PoseModel, type SwingPhases } from "./pose";
import type { CaptureManifest } from "../swing/contracts";
import { frameTime, type GolfPoseProResult } from "../golfposepro/result";

/**
 * Rhythm for a GolfPosePro capture. The stored track is thinned, but GolfPosePro read the wrists on
 * every frame: the top is their highest point and contact their lowest, each within 0.1 s of the
 * track's estimate and seen on the frames either side. The backswing starts at the track's resting setup.
 */
export function golfPoseProRhythm(report: MotionReport, frames: PoseFrame[], aspect: number, view: MotionView,
  gpp: GolfPoseProResult, speed = 1): MotionReport["tempo"] {
  const phases = report.phases, setup = phases ? setupBefore(trustworthyFrames(frames, aspect, view), aspect, view, phases.top) : -1;
  if (!phases || report.timing?.source !== "hands" || setup < 0) return null;
  const y = gpp.wristY, reach = Math.ceil(0.1 * gpp.fps), at = (frame: number) => frameTime(gpp, frame) / speed;
  const extreme = (time: number, highest: boolean) => {
    const guess = Math.round(time * speed * gpp.fps) - gpp.startFrame;
    let best = -1;
    for (let i = Math.max(0, guess - reach); i <= Math.min(y.length - 1, guess + reach); i++)
      if (y[i] !== null && (best < 0 || (highest ? y[i]! < y[best]! : y[i]! > y[best]!))) best = i;
    // An extreme at the window's edge or beside an unseen frame may lie beyond it.
    return best > 0 && Math.abs(best - guess) < reach && y[best - 1] != null && y[best + 1] != null ? best : -1;
  };
  const top = extreme(frames[phases.top]!.t, true), impact = extreme(frames[phases.impact]!.t, false);
  if (top < 0 || impact <= top) return null;
  const start = frames[setup]!.t, half = 0.5 / gpp.fps / speed;
  const a0 = (start + (frames[setup - 1]?.t ?? start)) / 2, a1 = (start + (frames[setup + 1]?.t ?? start)) / 2;
  const backswing = at(top) - start, downswing = at(impact) - at(top), uncertainty = Math.max(half, a1 - start, start - a0);
  if (uncertainty > 0.12 || downswing < 4 * half) return null;
  return { backswing, downswing, ratio: Math.round(backswing / downswing * 10) / 10, uncertainty,
    ratioRange: [(at(top) - half - a1) / (downswing + 2 * half), (at(top) + half - a0) / (downswing - 2 * half)] };
}

export function analyseVideoModel(model: PoseModel) {
  const frames = unpackFrames(model), aspect = model.aspect ?? 0, view = model.cameraAngle ?? "other";
  const report = analyseMotion(frames, aspect, view, model.handedness, model.phasesConfirmed ? model.phases : undefined);
  const gpp = model.golfPosePro;
  if (gpp && report.phases && !model.phasesConfirmed) {
    // Where the wrists blur at contact, keep the track's own timing (it needs the same resting setup).
    report.tempo = golfPoseProRhythm(report, frames, aspect, view, gpp, slowMotionOf(model)) ?? report.tempo;
    report.observations = report.observations.filter((item) => item.title !== "Swing rhythm");
    if (report.tempo) report.observations.push(rhythmObservation(report.tempo));
  }
  if (report.phases || !gpp) return report;
  // Automatic timing failed, but GolfPosePro read every frame and found the swing: time it from its key frames.
  const trusted = trustworthyFrames(frames, aspect, view);
  const at = (phase: string) => {
    const key = gpp.keyFrames.find((frame) => frame.phase === phase);
    if (!key) return -1;
    const time = frameTime(gpp, key.frame);
    return trusted.reduce((best, frame, i) => Math.abs(frame.t - time) < Math.abs(trusted[best]!.t - time) ? i : best, 0);
  };
  const fallback = analyseMotion(frames, aspect, view, model.handedness, { address: at("Address"), top: at("Top"), impact: at("Impact") });
  if (!fallback.usable) return report;
  // GolfPosePro's phases are too coarse to time rhythm, so only body positions are read from them.
  fallback.tempo = null;
  fallback.observations = fallback.observations.filter((item) => item.title !== "Swing rhythm");
  return fallback;
}

/** Save the observed 2D tracks even when timing or displacement is unclear.
 * A quality limitation belongs to its reading, not to the entire recording. */
export function buildVideoModel(frames: PoseFrame[], options: {
  aspect: number; view: MotionView; handedness: "right" | "left"; clip?: [number, number]; phases?: SwingPhases; capture?: CaptureManifest;
  ballSide?: "left" | "right"; slowMotion?: number;
}): PoseModel {
  const report = analyseMotion(frames, options.aspect, options.view, options.handedness, options.phases);
  return {
    v: 1, handedness: options.handedness, ...packFrames(frames), frames: [],
    // Legacy consumers require indices. Unresolved placeholders are never
    // presented as observations; analyseVideoModel recomputes automatic timing.
    phases: report.phases ?? { address: 0, top: Math.floor(frames.length / 2), impact: frames.length - 1 },
    aspect: options.aspect, cameraAngle: options.view, motionVersion: 1, clip: options.clip,
    capture: options.capture,
    ballSide: options.ballSide,
    ...(options.slowMotion && options.slowMotion > 1 ? { slowMotion: options.slowMotion } : {}),
    phasesConfirmed: Boolean(options.phases),
    timingStatus: options.phases ? "confirmed" : report.phases ? "estimated" : "unresolved",
  };
}
