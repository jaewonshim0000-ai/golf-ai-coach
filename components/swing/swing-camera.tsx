"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, RotateCcw, SwitchCamera, Upload, X } from "lucide-react";
import { checkFraming, detectView, type Framing } from "@/lib/golf/framing";
import type { MotionView } from "@/lib/golf/motion-analysis";
import { createSwingDetector } from "@/lib/pose-worker-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";

/** Walk from the phone to the ball, set up, swing and finish; still far under the upload limit. */
const MAX_SECONDS = 17;
/** Below this the browser's video is too coarse to call slow motion. */
const SLOW_MOTION_FPS = 60;
/** MP4 plays everywhere; WebM is Chrome's fallback. */
const RECORDER_TYPES = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];

/** A secure page with a camera and a recorder. Otherwise the phone's own camera app records. */
export function canRecordInApp(): boolean {
  return typeof window !== "undefined" && window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";
}

/** Where to put the phone and yourself. Shown before recording or uploading. */
export function FilmingGuide() {
  return <div className="space-y-3 rounded-xl bg-info-soft p-3.5 text-[12px] leading-relaxed text-fg-muted">
    <p className="text-[13px] font-semibold text-fg">How to film for the best analysis</p>
    <svg viewBox="0 0 300 120" role="img" aria-label="Seen from above: the face-on phone faces your chest from across the ball; the down-the-line phone stands behind you on the target line." className="w-full text-fg-muted">
      <defs><marker id="guide-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 8 4 0 8z" fill="currentColor" /></marker></defs>
      <line x1="150" y1="64" x2="282" y2="64" stroke="currentColor" strokeDasharray="4 4" markerEnd="url(#guide-arrow)" />
      <text x="282" y="56" fontSize="10" textAnchor="end" fill="currentColor">Target</text>
      <circle cx="150" cy="64" r="3.5" fill="currentColor" />
      <ellipse cx="150" cy="92" rx="15" ry="9" className="fill-accent/25 stroke-accent" />
      <text x="150" y="114" fontSize="10" textAnchor="middle" fill="currentColor">You</text>
      <g className="text-accent">
        <path d="M150 22 136 84 164 84z" className="fill-accent/10" />
        <rect x="141" y="6" width="18" height="12" rx="2.5" fill="currentColor" />
        <text x="166" y="16" fontSize="10" fill="currentColor">Face on</text>
        <path d="M40 79 132 64 132 100z" className="fill-accent/10" />
        <rect x="22" y="73" width="18" height="12" rx="2.5" fill="currentColor" />
        <text x="18" y="102" fontSize="10" fill="currentColor">Down the line</text>
      </g>
    </svg>
    <ul className="list-disc space-y-1.5 pl-4">
      <li><b className="text-fg">Slow motion.</b> Record here, or use your camera app&apos;s Slo-mo (120 or 240 fps) and upload. The speed is detected for you.</li>
      <li><b className="text-fg">Phone on a stand</b> or propped up, held upright and level at hip height, 3–4 m (10–13 ft) away.</li>
      <li><b className="text-fg">Angle.</b> Face on: across the ball, facing your chest. Down the line: behind your hands, along the target line.</li>
      <li><b className="text-fg">Stand in the middle</b> with your whole body in view and space above your head for the club.</li>
      <li><b className="text-fg">One swing.</b> Start 2 seconds before you swing and stop after your finish.</li>
      <li><b className="text-fg">Bright, even light</b> with the sun behind the phone, and only you in the picture.</li>
    </ul>
  </div>;
}

/** A golfer at address where the body should fit, with room for the club above. */
function GolferOutline({ view, ok }: { view: Exclude<MotionView, "other">; ok: boolean }) {
  return <svg viewBox="0 0 100 160" preserveAspectRatio="xMidYMid meet" aria-hidden
    className={cn("pointer-events-none absolute inset-x-[8%] bottom-[6%] top-[12%] h-[82%] w-[84%] fill-none stroke-[2.5] [stroke-linecap:round] [stroke-linejoin:round]", ok ? "stroke-good" : "stroke-white/60")}>
    {view === "face_on" ? <>
      <circle cx="50" cy="24" r="9" />
      <path d="M33 44h34M50 33v8M36 44l-2 40h32l-2-40M34 84l-4 66M66 84l4 66M36 46l12 46M64 46l-12 46M50 92l-6 54" />
      <circle cx="42" cy="149" r="2.5" />
    </> : <>
      <circle cx="58" cy="24" r="9" />
      <path d="M54 34 36 80M54 38l10 52M36 80l8 30-6 40M36 80l-2 30 4 40M64 90l20 56" />
      <circle cx="87" cy="149" r="2.5" />
    </>}
    <path d="M10 153h80" strokeDasharray="4 5" />
  </svg>;
}

type Stage = "starting" | "ready" | "recording" | "review" | "error";
type Facing = "environment" | "user";
/** Zoom the browser exposes on the camera track (Chrome on Android, recent iPhones); not in TypeScript's DOM types yet. */
type ZoomRange = { min: number; max: number };

/** The crop steps offered: the camera's own zoom where it has one, otherwise a centre crop of the picture. */
function zoomSteps(range: ZoomRange | null): number[] {
  if (!range) return [1, 1.5, 2];
  return [...new Set([range.min, 1, 2, 3].filter((step) => step >= range.min && step <= range.max).map((step) => Math.round(step * 10) / 10))];
}

/**
 * The live picture cropped to its centre 1/zoom, drawn frame by frame onto a
 * canvas the recorder reads. Only for a digital crop: the camera's own zoom
 * crops the track itself and records it directly at full speed.
 * ponytail: a canvas copy can drop frames on a slow phone at 120+ fps; the
 * analysis reads the real frame rate from the file, so it stays honest.
 */
function croppedStream(video: HTMLVideoElement, zoom: number): { stream: MediaStream; stop: () => void } {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const paint = canvas.getContext("2d")!;
  const width = canvas.width / zoom, height = canvas.height / zoom;
  const left = (canvas.width - width) / 2, top = (canvas.height - height) / 2;
  let running = true;
  const draw = () => {
    if (!running) return;
    paint.drawImage(video, left, top, width, height, 0, 0, canvas.width, canvas.height);
    if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(draw);
    else requestAnimationFrame(draw);
  };
  draw();
  const stream = canvas.captureStream();
  return { stream, stop: () => { running = false; stream.getTracks().forEach((track) => track.stop()); } };
}

/**
 * Records a swing at the highest frame rate the phone's browser offers, and
 * replays it in slow motion. Browsers do not expose the camera's own Slo-mo
 * mode, so most give 60 fps; the guide points to the camera app for more.
 * Clips play back in real time, and the analysis detects that. The picture
 * fills the screen, like the phone's camera app; the player can flip to the
 * front camera and crop in or out before recording.
 */
export function SwingCamera({ open, onUse, onClose, onUpload }: {
  open: boolean; onUse: (file: File, fps: number | null) => void; onClose: () => void;
  /** Close the camera and pick a file instead. */
  onUpload?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const crop = useRef<ReturnType<typeof croppedStream> | null>(null);
  const timers = useRef<number[]>([]);
  const sound = useRef<AudioContext | null>(null);
  const [stage, setStage] = useState<Stage>("starting");
  const [fps, setFps] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [framing, setFraming] = useState<Framing | null>(null);
  const [view, setView] = useState<Exclude<MotionView, "other">>("face_on");
  const [count, setCount] = useState(0);
  const [take, setTake] = useState<{ file: File; url: string } | null>(null);
  const [facing, setFacing] = useState<Facing>("environment");
  const [canFlip, setCanFlip] = useState(false);
  /** The camera's own zoom, when the browser exposes it; null means the crop is digital. */
  const [zoomRange, setZoomRange] = useState<ZoomRange | null>(null);
  const [zoom, setZoom] = useState(1);
  const digital = zoomRange === null;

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

  // Open, or flip: start the chosen camera, asking for the fastest frame rate it will give.
  useEffect(() => {
    if (!open) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    let cancelled = false;
    setStage("starting"); setError(null); setFraming(null); setTake(null); setFps(null); setZoom(1); setZoomRange(null);
    (async () => {
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          // Frame rate matters more than pixels: the body model reads a small image anyway.
          video: { facingMode: { ideal: facing }, frameRate: { ideal: 240 }, height: { ideal: 720 } },
        });
        if (cancelled) { media.getTracks().forEach((track) => track.stop()); return; }
        stream.current = media;
        const track = media.getVideoTracks()[0]!;
        const capabilities = track.getCapabilities?.() as (MediaTrackCapabilities & { zoom?: ZoomRange }) | undefined;
        const highest = capabilities?.frameRate?.max;
        if (highest && highest > (track.getSettings().frameRate ?? 0)) {
          // Many phones only reach their top rate at a lower resolution; let it drop.
          await track.applyConstraints({ frameRate: { min: highest } })
            .catch(() => track.applyConstraints({ frameRate: { ideal: highest } })).catch(() => undefined);
        }
        const range = capabilities?.zoom;
        if (range && range.max > range.min) {
          setZoomRange({ min: range.min, max: range.max });
          setZoom((track.getSettings() as MediaTrackSettings & { zoom?: number }).zoom ?? 1);
        }
        setFps(Math.round(track.getSettings().frameRate ?? 0) || null);
        if (live.current) { live.current.srcObject = media; await live.current.play().catch(() => undefined); }
        // Labels and devices are only listed once the camera is allowed.
        const cameras = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((device) => device.kind === "videoinput");
        if (!cancelled) setCanFlip(cameras.length > 1);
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
      crop.current?.stop();
      crop.current = null;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      void sound.current?.close().catch(() => undefined);
      sound.current = null;
    };
  }, [open, facing]);

  useEffect(() => {
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  useEffect(() => () => { if (take) URL.revokeObjectURL(take.url); }, [take]);

  // While aiming, check the framing and the view about once a second. Stops while recording.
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
        if (run.signal.aborted) return;
        // A digital crop records only the middle of the picture, so judge the framing on that part.
        const scale = digital ? zoom : 1;
        const poses = scale === 1 ? result.landmarks
          : result.landmarks.map((pose) => pose.map((point) => ({ ...point, x: (point.x - 0.5) * scale + 0.5, y: (point.y - 0.5) * scale + 0.5 })));
        setFraming(checkFraming(poses));
        const seen = detectView(poses, video.videoWidth / video.videoHeight);
        if (seen) setView(seen);
      } catch {
        if (!run.signal.aborted) setFraming(null);
        return; // No framing help on this device; recording still works.
      }
      if (!run.signal.aborted) timer = window.setTimeout(check, 900);
    };
    void check();
    return () => { run.abort(); detector.close(); window.clearTimeout(timer); };
  }, [stage, digital, zoom]);

  function chooseZoom(next: number) {
    setZoom(next);
    const track = stream.current?.getVideoTracks()[0];
    if (!digital && track) void track.applyConstraints({ advanced: [{ zoom: next } as MediaTrackConstraintSet] }).catch(() => undefined);
  }

  function record() {
    const media = stream.current;
    const video = live.current;
    if (!media || !video) return;
    // Created on the tap, because phones only allow sound that starts from a gesture.
    try { sound.current ??= new AudioContext(); void sound.current.resume(); } catch { /* Record without beeps. */ }
    const mimeType = RECORDER_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const chunks: Blob[] = [];
    crop.current = digital && zoom > 1 ? croppedStream(video, zoom) : null;
    let next: MediaRecorder;
    try { next = new MediaRecorder(crop.current?.stream ?? media, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 8_000_000 }); }
    catch { crop.current?.stop(); crop.current = null; setError("This browser cannot record video. Upload a video instead."); setStage("error"); return; }
    next.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    next.onstop = () => {
      crop.current?.stop();
      crop.current = null;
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

  const slow = fps !== null && fps >= SLOW_MOTION_FPS;
  const aiming = stage === "ready" || stage === "starting";
  // The selfie camera is shown mirrored, as phones do; the recording itself is not.
  const mirror = facing === "user" ? -1 : 1;
  const scale = digital ? zoom : 1;
  const glass = "press flex h-11 w-11 items-center justify-center rounded-full bg-black/40 backdrop-blur-sm disabled:opacity-40";

  return (
    <dialog ref={dialog} aria-label="Record your swing" onClose={onClose} onCancel={(event) => { if (stage === "recording") event.preventDefault(); }}
      className="m-0 h-[100svh] max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black">
      <div className="relative h-full w-full overflow-hidden">
        <video ref={live} playsInline muted autoPlay style={{ transform: `scale(${mirror * scale}, ${scale})` }}
          className={cn("absolute inset-0 h-full w-full object-cover transition-transform duration-200", take && "hidden")} />
        {/* Real-speed recording, watched in slow motion. */}
        {take ? <video src={take.url} playsInline controls autoPlay loop muted className="absolute inset-x-0 top-0 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] w-full bg-black object-contain"
          onLoadedMetadata={(event) => { event.currentTarget.defaultPlaybackRate = event.currentTarget.playbackRate = 0.25; }} /> : null}
        {!take && stage !== "error" ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-[30%] top-[19%]">
            <GolferOutline view={view} ok={Boolean(framing?.ok)} />
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-2 px-5">
              <span className="h-px flex-1 bg-white/70" />
              <span className="dsp text-[10px] text-white/80">Target</span>
            </div>
          </div>
        ) : null}
        {stage === "starting" ? <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-[13px]"><Loader2 className="h-4 w-4 animate-spin" /> Starting the camera</p> : null}
        {stage === "error" ? <p role="alert" className="absolute inset-x-5 top-1/3 rounded-2xl bg-black/60 p-4 text-center text-[13px] leading-relaxed">{error}</p> : null}

        <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-3 bg-gradient-to-b [&>*]:pointer-events-auto from-black/65 via-black/30 to-transparent px-5 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div className="flex items-center justify-between gap-3">
            <button type="button" aria-label="Close camera" disabled={stage === "recording"} onClick={() => dialog.current?.close()} className={glass}>
              <X className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </button>
            {take ? <span /> : (
              <div role="radiogroup" aria-label="Camera angle" className="flex rounded-full bg-black/40 p-1 backdrop-blur-sm">
                {(["face_on", "down_the_line"] as const).map((option) => (
                  <button key={option} type="button" role="radio" aria-checked={view === option} disabled={stage === "recording"}
                    onClick={() => setView(option)}
                    className={cn("dsp h-9 rounded-full px-3.5 text-[10px]", view === option ? "bg-accent text-white" : "text-white/85")}>
                    {option === "face_on" ? "Face on" : "Down the line"}
                  </button>
                ))}
              </div>
            )}
            {canFlip && !take ? (
              <button type="button" aria-label={facing === "user" ? "Use the back camera" : "Use the front camera"} disabled={!aiming}
                onClick={() => setFacing((current) => (current === "user" ? "environment" : "user"))} className={glass}>
                <SwitchCamera className="h-[18px] w-[18px]" strokeWidth={2.2} />
              </button>
            ) : <span className="w-11" aria-hidden />}
          </div>
          <h2 className="dsp text-center text-[24px] leading-none [text-shadow:0_1px_8px_rgb(0_0_0_/_0.5)]">
            {stage === "review" ? "Check your swing" : stage === "recording" ? `Recording ${count}s / ${MAX_SECONDS}s` : "Stand inside the frame"}
          </h2>
          <div className="flex flex-col items-start gap-1.5">
            {fps && !take ? <p className="w-fit rounded-full bg-black/50 px-2.5 py-1 text-[11px] tabular-nums">{slow ? `Slow motion · ${fps} fps` : `${fps} fps`}</p> : null}
            {stage === "ready" && framing ? (
              <p role="status" className={cn("max-w-[260px] rounded-xl px-2.5 py-1.5 text-[12px] leading-snug", framing.ok ? "bg-accent text-white" : "bg-black/60")}>{framing.message}</p>
            ) : null}
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-3.5 bg-gradient-to-t [&>*]:pointer-events-auto from-black/75 via-black/45 to-transparent px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-12">
          {/* Where to put the phone is in the filming guide before the camera opens; here, only what the tap does. */}
          {stage === "ready" ? <p className="text-center text-[12px] leading-relaxed text-white/80">Tap record, walk to the ball and swing. It stops after {MAX_SECONDS} seconds.</p> : null}
          {stage === "review" ? <p className="text-center text-[12px] text-white/80">Playing at quarter speed. Check the whole swing is in the clip.</p> : null}

          {aiming && stage !== "starting" ? (
            <div role="radiogroup" aria-label="Crop" className="flex self-center rounded-full bg-black/40 p-1 backdrop-blur-sm">
              {zoomSteps(zoomRange).map((step) => (
                <button key={step} type="button" role="radio" aria-checked={Math.abs(zoom - step) < 0.05} aria-label={`Crop ${step}×`}
                  onClick={() => chooseZoom(step)}
                  className={cn("tabular h-9 min-w-11 rounded-full px-2.5 text-[12px] font-bold", Math.abs(zoom - step) < 0.05 ? "bg-white text-[#1e211b]" : "text-white/85")}>
                  {step < 1 ? `.${Math.round(step * 10)}` : step}×
                </button>
              ))}
            </div>
          ) : null}

          {stage === "review" && take ? (
            <div className="flex gap-2.5">
              <Button type="button" variant="secondary" className="h-14 flex-1 border-white bg-transparent text-white hover:bg-white/10" onClick={retake}><RotateCcw className="h-4 w-4" /> Retake</Button>
              <Button type="button" className="h-14 flex-1 text-[13px]" onClick={() => { onUse(take.file, fps); dialog.current?.close(); }}>Use this video</Button>
            </div>
          ) : stage === "error" ? (
            <Button type="button" variant="secondary" className="border-white text-white" onClick={() => dialog.current?.close()}>Close</Button>
          ) : (
            <div className="grid grid-cols-[1fr_auto_1fr] items-center">
              <div>
                {onUpload && stage !== "recording" ? (
                  <button type="button" aria-label="Upload a video instead" onClick={() => { dialog.current?.close(); onUpload(); }}
                    className="press flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-black/40 backdrop-blur-sm">
                    <Upload className="h-5 w-5" />
                  </button>
                ) : null}
              </div>
              <div className="flex h-[108px] w-[108px] items-center justify-center rounded-full bg-[rgb(232_197_71_/_0.16)]">
                {stage === "recording" ? (
                  <button type="button" aria-label="Stop recording" onClick={stop}
                    className="press flex h-[80px] w-[80px] items-center justify-center rounded-full border-4 border-white">
                    <span className="h-8 w-8 rounded-lg bg-[#d9442b]" />
                  </button>
                ) : (
                  <button type="button" aria-label="Start recording" disabled={stage !== "ready"} onClick={record}
                    className="press flex h-[80px] w-[80px] items-center justify-center rounded-full border-4 border-white disabled:opacity-40">
                    <span className="h-[60px] w-[60px] rounded-full bg-[#d9442b]" />
                  </button>
                )}
              </div>
              <div className="flex justify-end">
                {slow ? (
                  <span aria-label="Slow motion on" className="font-display flex h-[52px] w-[52px] items-center justify-center rounded-full bg-gold text-[17px] text-[#1e211b]">
                    ¼×
                  </span>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
