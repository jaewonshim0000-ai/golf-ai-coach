"use client";

import { findImagePhases, smoothFrames, type PoseFrame } from "./golf/pose";

/**
 * Running the pose detector over a swing, in the browser.
 *
 * The detection happens on the player's own device: the video never leaves it,
 * there is no per-use cost, and it works without an API key. What leaves the
 * device afterwards is thirty-three points per frame, which is what the
 * measurements are computed from.
 *
 * ponytail: the model and the wasm come from the public CDNs MediaPipe
 * publishes them on, so there is no build step and no binary in the repo. They
 * are fetched once and then cached by the browser. Self-hosting is a change of
 * these two constants plus copying `node_modules/@mediapipe/tasks-vision/wasm`
 * into `public/`; worth doing if the app ever needs to work offline.
 */

const VERSION = "1.0.1";
const WASM_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
/*
  The heavy model rather than full or lite: the 3D model is only as good as
  the depth the detector infers, so this deliberately spends more download
  size and processing time for the best model Google ships for this task.
*/
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task";

/**
 * How many frames to sample across the swing.
 *
 * The downswing takes about a quarter of a second, so impact is a narrow
 * target. Short clips start at 64 samples and longer clips scale to 120;
 * trimming still produces the tightest spacing and most accurate phases.
 */
export const POSE_SAMPLES = 64;
/** The first pass stops here, leaving room for the downswing pass. */
const COARSE_SAMPLES_MAX = 96;
/** What the server accepts in one model. */
const MAX_POSE_SAMPLES = 128;
/**
 * Samples a second of video time through the downswing. A 30 or 60 fps clip
 * has fewer real frames than this and the repeats are skipped; a slow-motion
 * clip has more, and this is where they pay off.
 */
const DENSE_RATE = 120;

type DetectedLandmark = { x: number; y: number; z: number; visibility?: number };

type Landmarker = {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number,
  ) => { worldLandmarks: DetectedLandmark[][]; landmarks: DetectedLandmark[][] };
  close: () => void;
};

let cached: Promise<Landmarker> | null = null;
let lastVideoTimestamp = -1;

/**
 * MediaPipe keeps timestamp state inside a cached graph, so a second analysis
 * cannot restart at zero. The browser clock also survives hot reloads; the
 * previous value is the guard for multiple frames read within one millisecond.
 */
export function nextVideoTimestamp(now = performance.now()): number {
  lastVideoTimestamp = Math.max(lastVideoTimestamp + 1, Math.floor(now));
  return lastVideoTimestamp;
}

async function loadLandmarker(): Promise<Landmarker> {
  if (!cached) {
    cached = (async () => {
      const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
      const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
      return (await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.65,
        minPosePresenceConfidence: 0.65,
        minTrackingConfidence: 0.65,
      })) as unknown as Landmarker;
    })().catch((error) => {
      // A failed load must not poison every later attempt.
      cached = null;
      throw error;
    });
  }
  return cached;
}

type FrameCallbackVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (now: number, meta: { mediaTime: number }) => void) => number;
};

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
 * The clip's frame rate, from the times of the distinct frames a run of seeks
 * landed on: with seeks closer together than the frames, neighbouring
 * distinct frames are one frame apart, so the typical gap is one frame. Only
 * times the browser reported for the frame it showed may be passed in; a
 * requested time says nothing about the frame rate, and with fewer than four
 * there is no answer. A clip faster than the seeks reads as their rate.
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

/** Seeks in the timing run, 1/120 s apart: about 0.2 s, four frames even at 24 fps. */
const PROBE_SEEKS = 24;
const PROBE_STEP = 1 / 120;

/**
 * Time the clip's frames with a run of seeks that detect nothing. It is kept
 * apart from the detection passes because their spacing depends on how long
 * the downswing is and how many samples are left, and a thin pass read a 60
 * fps clip as 30. Stops early when the browser cannot say which frame it
 * showed.
 */
export async function probeFrameRate(
  seekTo: (time: number) => Promise<{ time: number; exact: boolean }>,
  from: number,
): Promise<number | null> {
  const times: number[] = [];
  for (let k = 0; k < PROBE_SEEKS; k += 1) {
    const shown = await seekTo(from + k * PROBE_STEP);
    if (shown.exact) times.push(shown.time);
    if (k === 3 && times.length === 0) return null;
  }
  return estimateFps(times);
}

export type PoseProgress = (done: number, total: number) => void;

/**
 * Walk the clip and return one skeleton per sample. Frames where no body was
 * found are dropped rather than filled in, so a clip that only shows a player
 * for part of its length still yields the part it does show.
 */
export async function readSwing(
  video: HTMLVideoElement,
  from: number,
  to: number,
  onProgress?: PoseProgress,
): Promise<{ frames: PoseFrame[]; fps: number | null }> {
  const landmarker = await loadLandmarker();
  const span = to > from ? to - from : video.duration;
  const start = to > from ? from : 0;
  if (!Number.isFinite(span) || span <= 0) return { frames: [], fps: null };

  const wasTime = video.currentTime;
  const wasPaused = video.paused;
  video.pause();

  const frames: PoseFrame[] = [];
  const seenFrames = new Set<number>();
  /** Detect the body at one moment, unless that video frame was already read. */
  const readAt = async (time: number) => {
    const shown = await seek(video, time);
    const key = Math.round(shown.time * 1000);
    if (seenFrames.has(key)) return;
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
  };
  let fps: number | null = null;
  try {
    // First pass: the whole clip, evenly, to find the swing in it.
    const coarse = Math.min(COARSE_SAMPLES_MAX, Math.max(POSE_SAMPLES, Math.ceil(span * 20)));
    // The second pass has not been sized yet; count it as a quarter-second downswing.
    const expected = coarse + 24;
    for (let index = 0; index < coarse; index += 1) {
      await readAt(start + (span * (index + 0.5)) / coarse);
      onProgress?.(index + 1, expected);
    }

    /*
      Second pass: the downswing, at up to 120 samples a second. It lasts about a quarter of
      a second and the body turns several hundred degrees a second through
      impact, so the even first pass lands tens of degrees either side of it.
      Reading every frame from just before the top to just after impact puts
      impact within a frame.
    */
    const found = findImagePhases([...frames].sort((a, b) => a.t - b.t));
    if (found) {
      const ordered = [...frames].sort((a, b) => a.t - b.t);
      const from = ordered[found.top]!.t - 0.05;
      const until = ordered[found.impact]!.t + 0.12;
      const room = MAX_POSE_SAMPLES - frames.length;
      const steps = Math.min(room, Math.ceil((until - from) * DENSE_RATE));
      for (let index = 0; index < steps; index += 1) {
        const time = from + ((until - from) * index) / Math.max(1, steps - 1);
        // Skip times the first pass already covered.
        if (!frames.some((frame) => Math.abs(frame.t - time) < 0.5 / DENSE_RATE)) await readAt(time);
        onProgress?.(coarse + index + 1, coarse + steps);
      }
    }

    // Timed last, in the middle of the clip, apart from the detection budget.
    const middle = start + Math.max(0, span / 2 - (PROBE_SEEKS * PROBE_STEP) / 2);
    fps = await probeFrameRate((time) => seek(video, time), middle);
  } finally {
    video.currentTime = wasTime;
    if (!wasPaused) void video.play().catch(() => undefined);
  }

  return { frames: smoothFrames(frames.sort((a, b) => a.t - b.t)), fps };
}
