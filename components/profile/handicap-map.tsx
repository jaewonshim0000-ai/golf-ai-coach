import type { ReactNode } from "react";

import { HOLE_POINTS, HoleArt, SceneCard } from "@/components/ui/scene";
import { handicapPath } from "@/lib/golf/handicap-path";

/** A point part of the way along the hole, and the hole up to it. */
function along(progress: number): { at: [number, number]; walked: string } {
  // Kept off both ends, so the ball never hides the tee or the flag's number; done is on the green.
  const part = progress >= 1 ? 1 : 0.1 + progress * 0.76;
  const legs = HOLE_POINTS.slice(1).map((to, index) => ({ from: HOLE_POINTS[index]!, to, length: Math.hypot(to[0] - HOLE_POINTS[index]![0], to[1] - HOLE_POINTS[index]![1]) }));
  let left = part * legs.reduce((sum, leg) => sum + leg.length, 0);
  const walked = [HOLE_POINTS[0]!];
  for (const { from, to, length } of legs) {
    if (left <= length) {
      const at: [number, number] = [from[0] + (to[0] - from[0]) * (left / length), from[1] + (to[1] - from[1]) * (left / length)];
      return { at, walked: [...walked, at].map(([x, y]) => `${x},${y}`).join(" ") };
    }
    left -= length;
    walked.push(to);
  }
  return { at: HOLE_POINTS.at(-1)!, walked: HOLE_POINTS.map(([x, y]) => `${x},${y}`).join(" ") };
}

/**
 * The player's handicap as a ball on its way down a hole: the tee is where it
 * started, the flag the next round number down. `action` is the button that
 * opens the form to change it.
 */
export function HandicapMap({ handicap, history, action }: { handicap: number | null; history: number[]; action: ReactNode }) {
  const path = handicap === null ? null : handicapPath(handicap, history);
  const { at, walked } = along(path?.progress ?? 0);
  const place = ([x, y]: [number, number]) => ({ left: `${x / 3.6}%`, top: `${y / 2.5}%` });
  const show = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

  return (
    <SceneCard
      label="Your handicap"
      title="Your handicap"
      art={<HoleArt shots={false} />}
      spots={
        <div aria-hidden>
          <svg viewBox="0 0 360 250" className="absolute inset-0 h-full w-full">
            <polyline points={HOLE_POINTS.map(([x, y]) => `${x},${y}`).join(" ")} fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7" />
            {path ? <polyline points={walked} fill="none" stroke="#e8c547" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /> : null}
          </svg>
          {path ? (
            <>
              <span className="dsp absolute -translate-x-1/2 translate-y-3 rounded-full bg-[#141612]/75 px-2 py-1 text-[11px] leading-none text-white" style={place(HOLE_POINTS[0]!)}>{show(path.from)}</span>
              {path.next !== null ? (
                <span className="dsp absolute -translate-x-1/2 translate-y-3 rounded-full bg-[#141612]/75 px-2 py-1 text-[11px] leading-none text-white" style={place(HOLE_POINTS[3]!)}>{path.next || "Scratch"}</span>
              ) : null}
            </>
          ) : null}
          <span className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center" style={place(at)}>
            <span className="map-pulse absolute inset-0 rounded-full bg-gold" />
            <img src="/landing/ball.png" alt="" className="relative h-10 w-10 rounded-full border-[3px] border-gold" />
          </span>
        </div>
      }
    >
      {path && handicap !== null ? (
        <>
          <div className="flex items-end justify-between gap-4">
            <p className="font-display tabular text-[64px] leading-[0.85]">{handicap.toFixed(1)}</p>
            {path.down !== null ? <span className="mb-1 inline-flex h-[30px] items-center rounded-full bg-[#8db04a] px-3 text-[13px] font-bold text-[#141612]">▼ {path.down.toFixed(1)}</span> : null}
          </div>
          <p className="mt-4 text-[15px] text-ink-fg/85">
            {path.next === null ? "Scratch or better." : `${(handicap - path.next).toFixed(1)} more to reach ${path.next === 0 ? "scratch" : path.next}`}
          </p>
        </>
      ) : (
        <>
          <h3 className="dsp text-[28px] leading-[1.02]">No handicap yet</h3>
          <p className="mt-2 text-[15px] text-ink-fg/85">Add one to see your path down.</p>
        </>
      )}
      <div className="mt-7">{action}</div>
    </SceneCard>
  );
}
