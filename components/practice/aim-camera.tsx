"use client";

import { useEffect, useRef, useState } from "react";
import { Crosshair, Minus, Plus, X } from "lucide-react";

import { focalLength, PHONE_HEIGHT, project, unproject, type Guide, type Screen } from "@/lib/practice/aim-guide";
import type { PracticeGoal } from "@/lib/practice/goals";

type Point = [number, number];

/** A typical target for each goal, in its unit; the player changes it on screen. */
const START_DISTANCE: Record<string, number> = { driver_accuracy: 220, iron_accuracy: 150, wedge_accuracy: 75, chip_accuracy: 30 };

/**
 * The camera aim guide: the rear camera with two pillars standing at the edge
 * of the good zone, so a player can see whether a ball finished left, right,
 * short or long. Tapping where a ball stopped plots it on the chart.
 */
export function AimCamera({ goal, tolerance, points, balls, onChange, onClose }: {
  goal: PracticeGoal;
  tolerance: number;
  points: Point[];
  balls: number;
  onChange: (points: Point[]) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [stream, setStream] = useState({ width: 0, height: 0 });
  const [target, setTarget] = useState<Screen | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chip = goal.id === "chip_accuracy";
  const unit = goal.unit === "feet" ? "ft" : "yd";
  const step = chip ? 2 : 5;
  const [distance, setDistance] = useState(START_DISTANCE[goal.id] ?? 100);

  useEffect(() => {
    dialog.current?.showModal();
    let media: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices?.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } })
      .then(async (opened) => {
        if (cancelled) return opened.getTracks().forEach((track) => track.stop());
        media = opened;
        if (video.current) { video.current.srcObject = opened; await video.current.play().catch(() => undefined); }
      })
      .catch((cause) => {
        if (cancelled) return;
        setError(cause instanceof DOMException && cause.name === "NotAllowedError"
          ? "Camera access was declined. Allow the camera for GolfDoc in your settings, then try again."
          : "The camera could not start. Close other apps using it and try again.");
      });
    const resize = new ResizeObserver(([entry]) => entry && setBox({ width: entry.contentRect.width, height: entry.contentRect.height }));
    if (frame.current) resize.observe(frame.current);
    return () => {
      cancelled = true;
      media?.getTracks().forEach((track) => track.stop());
      resize.disconnect();
    };
  }, []);

  const ready = box.width > 0 && stream.width > 0;
  const guide: Guide | null = ready && target
    ? { f: focalLength(stream, box), height: PHONE_HEIGHT[goal.unit === "feet" ? "feet" : "yards"], distance, target }
    : null;
  const full = points.length >= balls;

  function tap(event: React.PointerEvent<HTMLDivElement>) {
    if (!ready) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const at = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    if (!guide) return setTarget(at);
    if (full) return;
    // From behind the ball a full swing's target sits a few pixels under the
    // horizon, so long and short can't be read: take the sideways miss at the
    // target's distance, as the pillars show it. A chip is close enough for both.
    const ground = chip ? unproject(guide, at) : [((at.x - guide.target.x) * guide.distance) / guide.f, 0];
    if (!ground) return;
    const snap = (value: number) => Math.max(-300, Math.min(300, Math.round(value * 2) / 2));
    onChange([...points, [snap(ground[0]!), snap(ground[1]!)]]);
  }

  const hint = error ?? (!ready ? "Starting the camera…"
    : !target ? "Stand behind your ball and hold the phone upright at eye level. Tap the target."
      : full ? "All balls plotted. Close to see them on the chart."
        : `Tap where ball ${points.length + 1} of ${balls} finished.`);
  const glass = "press flex h-11 w-11 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm disabled:opacity-40";

  return (
    <dialog ref={dialog} aria-label="Camera aim guide" onClose={onClose}
      className="m-0 h-[100svh] max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black">
      <div ref={frame} className="relative h-full w-full touch-none select-none overflow-hidden" onPointerDown={tap}>
        <video ref={video} playsInline muted autoPlay className="absolute inset-0 h-full w-full object-cover"
          onLoadedMetadata={(event) => setStream({ width: event.currentTarget.videoWidth, height: event.currentTarget.videoHeight })} />
        {guide ? <Overlay guide={guide} tolerance={tolerance} chip={chip} unit={unit} points={points} box={box} /> : null}

        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))]"
          onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" className={glass} aria-label="Close camera" onClick={() => dialog.current?.close()}><X className="h-5 w-5" /></button>
          <div className="flex items-center gap-2 rounded-full bg-black/45 px-1.5 py-1 backdrop-blur-sm">
            <button type="button" className="press flex h-9 w-9 items-center justify-center rounded-full" aria-label={`Target ${step} ${unit} closer`}
              disabled={distance - step < (chip ? tolerance * 2 : 20)} onClick={() => setDistance((d) => d - step)}><Minus className="h-4 w-4" /></button>
            <span className="tabular min-w-[92px] text-center text-[13px] font-semibold" aria-live="polite">Target {distance} {unit}</span>
            <button type="button" className="press flex h-9 w-9 items-center justify-center rounded-full" aria-label={`Target ${step} ${unit} further`}
              onClick={() => setDistance((d) => Math.min(chip ? 150 : 350, d + step))}><Plus className="h-4 w-4" /></button>
          </div>
          <button type="button" className={glass} aria-label="Move the target" disabled={!target} onClick={() => setTarget(null)}><Crosshair className="h-5 w-5" /></button>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-12 text-center">
          <p className="text-[15px] font-semibold" aria-live="polite">{hint}</p>
          {guide ? <p className="mt-1 text-[12px] text-white/70">
            {chip ? `The ring is ${tolerance} ${unit} around the hole.` : `The pillars stand ${tolerance} ${unit} either side of your line; only left and right are counted.`} Set the target distance above so they line up.
          </p> : null}
        </div>
      </div>
    </dialog>
  );
}

/** The good zone drawn onto the ground: pillars and a short/long line for a full swing, a ring round the hole for a chip. */
function Overlay({ guide, tolerance, chip, unit, points, box }: {
  guide: Guide; tolerance: number; chip: boolean; unit: string; points: Point[]; box: { width: number; height: number };
}) {
  const at = (side: number, depth: number) => project(guide, side, depth);
  const d = guide.distance;
  const path = (list: Screen[]) => list.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const label = "fill-white text-[13px] font-semibold [paint-order:stroke] stroke-black/60";
  const shown = points.map((point, index) => ({ index, depth: d + point[1], at: at(point[0], d + point[1]) })).filter((p) => p.depth > 0);

  if (chip) {
    const ring = Array.from({ length: 49 }, (_, i) => at(tolerance * Math.cos((i / 48) * 2 * Math.PI), d + tolerance * Math.sin((i / 48) * 2 * Math.PI)));
    const near = at(0, d - tolerance);
    const far = at(0, d + tolerance);
    return (
      <svg className="pointer-events-none absolute inset-0" width={box.width} height={box.height} aria-hidden>
        <path d={`${path(ring)} Z`} className="fill-good/25 stroke-good" strokeWidth={3} />
        <line x1={guide.target.x} x2={guide.target.x} y1={guide.target.y} y2={Math.max(0, guide.target.y - (guide.f * 7) / d)} className="stroke-white" strokeWidth={3} />
        <circle cx={guide.target.x} cy={guide.target.y} r={4} className="fill-white" />
        <text x={far.x} y={far.y - 8} textAnchor="middle" strokeWidth={3} className={label}>Long</text>
        <text x={near.x} y={near.y + 20} textAnchor="middle" strokeWidth={3} className={label}>Short</text>
        <Balls shown={shown} />
      </svg>
    );
  }

  const near = d * 0.55;
  const far = d * 1.5;
  const band = [at(-tolerance, near), at(-tolerance, far), at(tolerance, far), at(tolerance, near)];
  const left = at(-tolerance, d);
  const right = at(tolerance, d);
  // Pillars: the ground spot at the target's distance, up to the top of the picture.
  const width = Math.max(6, Math.min(18, (guide.f * 1) / d));
  return (
    <svg className="pointer-events-none absolute inset-0" width={box.width} height={box.height} aria-hidden>
      <path d={`${path(band)} Z`} className="fill-good/20" />
      <path d={path([at(-tolerance, near), at(-tolerance, far)])} className="stroke-good" strokeWidth={2} strokeDasharray="8 6" />
      <path d={path([at(tolerance, near), at(tolerance, far)])} className="stroke-good" strokeWidth={2} strokeDasharray="8 6" />
      <path d={path([at(0, near), guide.target])} className="stroke-white/70" strokeWidth={1.5} strokeDasharray="4 6" />
      <path d={path([at(-tolerance * 1.6, d), at(tolerance * 1.6, d)])} className="stroke-white" strokeWidth={2} />
      {[left, right].map((p, i) => (
        <g key={i}>
          <rect x={p.x - width / 2} y={0} width={width} height={p.y} rx={width / 2} className="fill-good/70 stroke-white" strokeWidth={1.5} />
          <text x={p.x + (i ? 1 : -1) * (width / 2 + 6)} y={Math.max(60, p.y - 70)} textAnchor={i ? "start" : "end"} strokeWidth={3} className={label}>
            {i ? "Right →" : "← Left"}
          </text>
        </g>
      ))}
      <text x={left.x} y={left.y + 18} textAnchor="end" strokeWidth={3} className={`${label} text-[11px]`}>{tolerance} {unit}</text>
      <circle cx={guide.target.x} cy={guide.target.y} r={4} className="fill-white" />
      <Balls shown={shown} />
    </svg>
  );
}

function Balls({ shown }: { shown: { index: number; at: Screen }[] }) {
  return shown.map(({ index, at }) => (
    <g key={index}>
      <circle cx={at.x} cy={at.y} r={11} className="fill-accent stroke-white" strokeWidth={2} />
      <text x={at.x} y={at.y + 4} textAnchor="middle" className="fill-white text-[11px] font-semibold">{index + 1}</text>
    </g>
  ));
}
