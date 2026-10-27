"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Circle, Loader2, RotateCcw, Square, X } from "lucide-react";
import { openFastestCamera } from "@/lib/camera";
import { checkFraming, type Framing } from "@/lib/golf/framing";
import type { MotionView } from "@/lib/golf/motion-analysis";
import { createSwingDetector } from "@/lib/pose-worker-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";

/** Seconds to walk from the phone to address. */
const COUNTDOWN = 5;
/** Setup, swing and finish fit easily; it also keeps the file far under the upload limit. */
const MAX_SECONDS = 12;
/** MP4 plays everywhere; WebM is Chrome's fallback. */
const RECORDER_TYPES = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
/** The take replays in slow motion, like the swing page's replay of a real-speed clip. */
const REVIEW_SPEED = 0.5;

/**
 * A golfer at address, 200 units tall with the feet at the bottom; down the
 * line is right-handed. Head, torso and limbs merge into one outline; the club
 * and ball are drawn on their own.
 */
type Figure = { width: number; head: [number, number, number]; torso: string; limbs: [string, number][]; club: string; ball: [number, number] };
const FACE_ON: Figure = {
  width: 100,
  head: [50, 14, 11],
  torso: "M30 36 Q50 29 70 36 L70 50 Q66 70 64 94 L36 94 Q34 70 30 50 Z",
  limbs: [["M50 22 L50 34", 10], ["M34 42 Q38 72 47 101", 9], ["M66 42 Q62 72 53 101", 9], ["M47 103 L53 103", 10],
    ["M43 94 L38 145 L30 189", 15], ["M57 94 L62 145 L70 189", 15], ["M24 193 L32 193", 8], ["M68 193 L76 193", 8]],
  club: "M51 105 L53 190 L59 191",
  ball: [62, 191],
};
const DOWN_THE_LINE: Figure = {
  width: 120,
  head: [79, 36, 10],
  torso: "M20 94 L54 46 Q68 38 76 54 L48 104 Q34 114 20 108 Q14 101 20 94 Z",
  limbs: [["M66 52 L72 42", 10], ["M66 56 Q66 82 70 106", 9], ["M68 107 L72 108", 10], ["M32 102 L54 146 L46 188", 15], ["M44 193 L62 193", 8]],
  club: "M71 109 L104 190 L111 190",
  ball: [115, 190],
};
/** Where the outline sits in the picture: head room for the club, feet clear of the bottom edge. */
const FIGURE_TOP = 0.2;
const FIGURE_HEIGHT = 0.7;

/**
 * Where to stand, scaled to the camera picture. The SVG letterboxes exactly
 * like the `object-contain` video beneath it, so the outline lands on the same
 * pixels whatever the screen shape.
 */
function GolferOutline({ view, frame, ok }: { view: MotionView; frame: [number, number]; ok: boolean }) {
  const mask = useId().replace(/[^\w-]/g, "");
  const figure = view === "down_the_line" ? DOWN_THE_LINE : FACE_ON;
  const [width, height] = frame;
  const scale = height * FIGURE_HEIGHT / 200;
  const shapes = (paint: string, grow: number) => <>
    <circle cx={figure.head[0]} cy={figure.head[1]} r={figure.head[2] + grow} fill={paint} />
    <path d={figure.torso} fill={paint} stroke={paint} strokeWidth={grow * 2} strokeLinejoin="round" />
    {figure.limbs.map(([d, thickness]) => <path key={d} d={d} fill="none" stroke={paint} strokeWidth={thickness + grow * 2} strokeLinecap="round" strokeLinejoin="round" />)}
  </>;
  return (
    <svg aria-hidden viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet"
      className={cn("pointer-events-none absolute inset-0 h-full w-full transition-colors", ok ? "text-good" : "text-white/80")}>
      <defs><mask id={mask}>{shapes("white", 1.2)}{shapes("black", 0)}</mask></defs>
      <g transform={`translate(${width / 2 - figure.width / 2 * scale} ${height * FIGURE_TOP}) scale(${scale})`}>
        <g opacity={0.15}>{shapes("currentColor", 0)}</g>
        <rect x={-10} y={-10} width={figure.width + 20} height={220} fill="currentColor" mask={`url(#${mask})`} />
        <path d={figure.club} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={figure.ball[0]} cy={figure.ball[1]} r={2.6} fill="none" stroke="currentColor" strokeWidth={1.2} />
      </g>
    </svg>
  );
}

/** A secure page with a camera and a recorder. Otherwise the phone's own camera app records. */
export function canRecordInApp(): boolean {
  return typeof window !== "undefined" && window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";
}

type Stage = "starting" | "ready" | "countdown" | "recording" | "review" | "error";

/**
 * Records a swing in the browser at the highest frame rate the phone's browser
 * offers (often 30–60 fps; browsers do not expose the camera's slow-motion
 * mode). Clips are stored at real speed, so the analysis treats them as real
 * speed; only the review replays them slowly.
 */
export function SwingCamera({ open, view, onUse, onClose }: {
  open: boolean; view: MotionView; onUse: (file: File, fps: number | null) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timers = useRef<number[]>([]);
  const sound = useRef<AudioContext | null>(null);
  const [stage, setStage] = useState<Stage>("starting");
  const [fps, setFps] = useState<number | null>(null);
  /** The camera picture's width and height, once known. */
  const [frame, setFrame] = useState<[number, number] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [framing, setFraming] = useState<Framing | null>(null);
  const [count, setCount] = useState(0);
  const [take, setTake] = useState<{ file: File; url: string } | null>(null);

  const clearTimers = () => { timers.current.forEach((timer) => window.clearTimeout(timer)); timers.current = []; };
  const later = (ms: number, run: () => void) => { timers.current.push(window.setTimeout(run, ms)); };
  const beep = (frequency: number, seconds = 0.12) => {
    const context = sound.current;
    if (!context) return;
    const tone = context.createOscillator();
    tone.frequency.value = frequency;
    tone.connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + seconds);
  };

  // Open: start the rear camera, asking for the fastest frame rate it will give.
  useEffect(() => {
    if (!open) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    let cancelled = false;
    setStage("starting"); setError(null); setFraming(null); setTake(null); setFps(null);
    (async () => {
      try {
        const media = await openFastestCamera();
        if (cancelled) { media.getTracks().forEach((track) => track.stop()); return; }
        stream.current = media;
        setFps(Math.round(media.getVideoTracks()[0]!.getSettings().frameRate ?? 0) || null);
        if (live.current) { live.current.srcObject = media; await live.current.play().catch(() => undefined); }
        setStage("ready");
      } catch (cause) {
        if (cancelled) return;
        const name = cause instanceof DOMException ? cause.name : "";
        setError(name === "NotAllowedError" ? "Camera access was declined. Allow the camera for this site in your browser settings, or upload a video instead."
          : name === "NotFoundError" ? "No camera was found on this device. Upload a video instead."
            : "The camera could not start. Close other apps using it and try again, or upload a video instead.");
        setStage("error");
      }
    })();
    return () => {
      cancelled = true;
      clearTimers();
      if (recorder.current?.state === "recording") { recorder.current.onstop = null; recorder.current.stop(); }
      recorder.current = null;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      void sound.current?.close().catch(() => undefined);
      sound.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  useEffect(() => () => { if (take) URL.revokeObjectURL(take.url); }, [take]);

  // While aiming, check the framing about once a second. Stops while recording.
  useEffect(() => {
    if (stage !== "ready") return;
    const run = new AbortController();
    const detector = createSwingDetector(run.signal);
    let timer = 0;
    const check = async () => {
      const video = live.current;
      if (run.signal.aborted || !video || video.readyState < 2) { timer = window.setTimeout(check, 500); return; }
      try {
        const result = await detector.detect(video);
        if (!run.signal.aborted) setFraming(checkFraming(result.landmarks));
      } catch {
        if (!run.signal.aborted) setFraming(null);
        return; // No framing help on this device; recording still works.
      }
      if (!run.signal.aborted) timer = window.setTimeout(check, 900);
    };
    void check();
    return () => { run.abort(); detector.close(); window.clearTimeout(timer); };
  }, [stage]);

  function record() {
    const media = stream.current;
    if (!media) return;
    // Created on the tap, because phones only allow sound that starts from a gesture.
    try { sound.current ??= new AudioContext(); void sound.current.resume(); } catch { /* Silent countdown. */ }
    setStage("countdown");
    for (let left = COUNTDOWN; left > 0; left--) {
      later((COUNTDOWN - left) * 1000, () => { setCount(left); beep(660); });
    }
    later(COUNTDOWN * 1000, () => {
      const mimeType = RECORDER_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const chunks: Blob[] = [];
      let next: MediaRecorder;
      try { next = new MediaRecorder(media, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 8_000_000 }); }
      catch { setError("This browser cannot record video. Upload a video instead."); setStage("error"); return; }
      next.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      next.onstop = () => {
        const type = (next.mimeType || mimeType || "video/webm").split(";")[0]!;
        const blob = new Blob(chunks, { type });
        if (!blob.size) { setError("Nothing was recorded. Try again."); setStage("ready"); return; }
        const file = new File([blob], `swing-${new Date().toISOString().replace(/[:.]/g, "-")}.${type === "video/mp4" ? "mp4" : "webm"}`, { type });
        setTake({ file, url: URL.createObjectURL(file) });
        setStage("review");
        beep(440, 0.25);
      };
      recorder.current = next;
      next.start(1000);
      setCount(0);
      setStage("recording");
      beep(990, 0.3);
      for (let second = 1; second <= MAX_SECONDS; second++) later(second * 1000, () => setCount(second));
      later(MAX_SECONDS * 1000, stop);
    });
  }

  function stop() {
    clearTimers();
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  function retake() {
    setTake(null);
    setFraming(null);
    setStage("ready");
  }

  const tip = view === "down_the_line"
    ? "Phone behind you at hand height, pointing along your target line."
    : "Phone at hip height facing your chest, with the ball in the middle of the picture.";

  return (
    <dialog ref={dialog} aria-label="Record your swing" onClose={onClose} onCancel={(event) => { if (stage === "recording") event.preventDefault(); }}
      className="m-0 h-[100svh] max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black">
      <div className="relative flex h-full flex-col">
        <div className="relative min-h-0 flex-1">
          {/* Turning the phone swaps the picture's width and height mid-stream. */}
          <video ref={live} playsInline muted autoPlay className={cn("absolute inset-0 h-full w-full object-contain", take && "hidden")}
            onLoadedMetadata={(event) => setFrame([event.currentTarget.videoWidth, event.currentTarget.videoHeight])}
            onResize={(event) => setFrame([event.currentTarget.videoWidth, event.currentTarget.videoHeight])} />
          {take ? <video src={take.url} playsInline controls autoPlay loop className="absolute inset-0 h-full w-full object-contain"
            onLoadedMetadata={(event) => { event.currentTarget.defaultPlaybackRate = REVIEW_SPEED; event.currentTarget.playbackRate = REVIEW_SPEED; }} /> : null}
          {!take && stage !== "error" && frame?.[0] && frame[1] ? <GolferOutline view={view} frame={frame} ok={Boolean(framing?.ok)} /> : null}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
            <div className="space-y-1.5">
              {fps ? <p className="w-fit rounded-full bg-black/60 px-2.5 py-1 text-[11px] tabular-nums">{fps} fps</p> : null}
              {stage === "ready" && framing ? (
                <p role="status" className={cn("max-w-[260px] rounded-lg px-2.5 py-1.5 text-[12px] leading-snug", framing.ok ? "bg-good text-white" : "bg-black/70")}>{framing.message}</p>
              ) : null}
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label="Close camera" className="text-white hover:bg-white/10"
              disabled={stage === "recording"} onClick={() => dialog.current?.close()}><X className="h-5 w-5" /></Button>
          </div>
          {stage === "countdown" ? <p role="status" className="absolute inset-0 flex items-center justify-center text-[96px] font-semibold tabular-nums drop-shadow">{count}</p> : null}
          {stage === "recording" ? (
            <p role="status" className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-[13px] tabular-nums">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-bad" /> Recording {count}s / {MAX_SECONDS}s
            </p>
          ) : null}
          {stage === "starting" ? <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-[13px]"><Loader2 className="h-4 w-4 animate-spin" /> Starting the camera</p> : null}
          {stage === "error" ? <p role="alert" className="absolute inset-x-6 top-1/3 rounded-xl bg-black/70 p-4 text-center text-[13px] leading-relaxed">{error}</p> : null}
        </div>
        <div className="space-y-3 bg-black px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {stage === "ready" ? <p className="text-center text-[12px] leading-relaxed text-white/75">{tip} Stand inside the outline; it turns green when your whole body is in view. Then tap record, walk to the ball and swing after the beeps. It stops by itself after {MAX_SECONDS} seconds.</p> : null}
          {stage === "review" ? <p className="text-center text-[12px] text-white/75">Playing at half speed. Check the whole swing is in the clip.</p> : null}
          <div className="flex items-center justify-center gap-3">
            {stage === "ready" ? <Button type="button" size="lg" onClick={record}><Circle className="h-4 w-4 fill-current" /> Record</Button> : null}
            {stage === "countdown" ? <Button type="button" variant="secondary" onClick={() => { clearTimers(); setStage("ready"); }}>Cancel</Button> : null}
            {stage === "recording" ? <Button type="button" variant="danger" size="lg" onClick={stop}><Square className="h-4 w-4 fill-current" /> Stop</Button> : null}
            {stage === "review" && take ? <>
              <Button type="button" variant="secondary" onClick={retake}><RotateCcw className="h-4 w-4" /> Retake</Button>
              <Button type="button" size="lg" onClick={() => { onUse(take.file, fps); dialog.current?.close(); }}>Use this video</Button>
            </> : null}
            {stage === "error" ? <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>Close</Button> : null}
          </div>
        </div>
      </div>
    </dialog>
  );
}
