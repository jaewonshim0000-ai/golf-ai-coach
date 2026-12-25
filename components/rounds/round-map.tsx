"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";

import type { HoleLine } from "@/lib/analytics/classic";
import { RelativeDay } from "@/components/ui/local-date";
import { ButtonLink } from "@/components/ui/primitives";
import { Fairway, FlagStick, Ground, SceneCard } from "@/components/ui/scene";
import { cn, scoreName, toParLabel } from "@/lib/utils";

/** A scorecard's own marks: a circle at par or better, a square over it, so color is never the only sign. */
const RESULTS = [
  { name: "under", one: "birdie or better", many: "birdies or better", mark: "rounded-full border-2 border-white bg-[#2f5a1c] text-white", is: (toPar: number) => toPar < 0 },
  { name: "par", one: "par", many: "pars", mark: "rounded-full bg-white text-[#141612]", is: (toPar: number) => toPar === 0 },
  { name: "bogey", one: "bogey", many: "bogeys", mark: "rounded-[9px] bg-[#e8c547] text-[#141612]", is: (toPar: number) => toPar === 1 },
  { name: "double", one: "double or worse", many: "doubles or worse", mark: "rounded-[9px] bg-[#e9876f] text-[#141612]", is: (toPar: number) => toPar > 1 },
];

/** Where each hole sits: rows that wind back and forth down the card, in the drawing's 360 x 250. */
function winding(count: number): [number, number][] {
  const perRow = count > 9 ? Math.ceil(count / 3) : 5;
  const rows = Math.ceil(count / perRow);
  const top = rows > 2 ? 110 : 128;
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / perRow);
    const across = index % perRow;
    const step = 262 / (perRow - 1);
    return [49 + (row % 2 ? perRow - 1 - across : across) * step, top + row * (rows > 2 ? 50 : 62)];
  });
}

/** The fairway through the holes, rounding the ends of each row. */
function path(points: [number, number][]): string {
  return points.map(([x, y], index) => {
    const before = points[index - 1];
    if (!before) return `M${x} ${y}`;
    if (before[1] === y) return `L${x} ${y}`;
    const out = x > 180 ? 36 : -36;
    return `C${before[0] + out} ${before[1]} ${x + out} ${y} ${x} ${y}`;
  }).join(" ");
}

/**
 * The latest round as a course: every hole in order along one fairway, marked
 * the way a scorecard marks it. Tap a hole for what happened on it.
 */
export function RoundMap({ round, holes }: {
  round: { id: string; course: string; day: string; score: number | null; toPar: number | null; playing: boolean };
  /** Empty when only the total was logged. */
  holes: HoleLine[];
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const points = winding(holes.length);
  const hole = holes.find((line) => line.hole === selected);
  const last = points.at(-1);

  return (
    <SceneCard
      label="Holes of your latest round"
      title={round.playing ? "Playing now" : "Last round"}
      hint={holes.length ? "Tap a hole" : undefined}
      art={
        <Ground>
          {last ? (
            <>
              {points.length > 1 ? <Fairway d={path(points)} width={30} /> : null}
              {/* The tee behind the first hole, the green under the last, and the way round between them. */}
              <rect x={points[0]![0] - 27} y={points[0]![1] - 12} width="54" height="24" rx="8" fill="#a6c266" />
              <ellipse cx={last[0]} cy={last[1]} rx="28" ry="21" fill="#a6c266" />
              {points.length > 1 ? <path d={path(points)} stroke="#fff" strokeOpacity=".85" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7" fill="none" /> : null}
              {round.playing ? null : <FlagStick x={last[0] + (last[0] > 180 ? 21 : -21)} y={last[1] - 10} />}
            </>
          ) : (
            <>
              <ellipse cx="190" cy="158" rx="112" ry="54" fill="#7c9c45" />
              <ellipse cx="190" cy="154" rx="92" ry="42" fill="#a6c266" />
              <FlagStick x={196} y={150} />
            </>
          )}
        </Ground>
      }
      spots={holes.map((line, index) => {
        const [x, y] = points[index]!;
        const on = line.hole === selected;
        const result = RESULTS.find((option) => option.is(line.score - line.par))!;
        return (
          <button
            key={line.hole}
            type="button"
            aria-pressed={on}
            aria-label={`Hole ${line.hole}, ${line.score} on a par ${line.par}`}
            onClick={() => setSelected(on ? null : line.hole)}
            className="press absolute flex h-12 w-11 -translate-x-1/2 -translate-y-[22px] flex-col items-center justify-center"
            style={{ left: `${x / 3.6}%`, top: `${y / 2.5}%` }}
          >
            <span
              className={cn(
                "font-display tabular flex h-7 w-7 items-center justify-center text-[15px] leading-none transition-transform duration-200",
                result.mark,
                on && "scale-[1.2] outline outline-[3px] outline-white",
              )}
            >
              {line.score}
            </span>
          </button>
        );
      })}
    >
      <div key={selected ?? "round"} className="map-panel">
        {hole ? <HolePanel hole={hole} /> : (
          <>
            <p className="dsp text-[11px] text-gold"><RelativeDay day={round.day} /></p>
            <div className="mt-2.5 flex items-start justify-between gap-4">
              <h3 className="dsp min-w-0 text-[28px] leading-[1.02]">{round.course}</h3>
              <p className="shrink-0 text-right">
                <span className="font-display tabular block text-[52px] leading-[0.9]">{round.score ?? "—"}</span>
                {round.toPar !== null ? <span className="tabular mt-1.5 block text-[13px] font-bold text-ink-fg/75">{toParLabel(round.toPar)}</span> : null}
              </p>
            </div>
            {holes.length ? (
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-[13px] text-ink-fg/85">
                {RESULTS.map((result) => {
                  const count = holes.filter((line) => result.is(line.score - line.par)).length;
                  return count ? (
                    <li key={result.name} className="flex items-center gap-2">
                      <span className={cn("h-3.5 w-3.5", result.mark, result.mark.includes("9px") && "rounded-[4px]")} aria-hidden />
                      {count} {count === 1 ? result.one : result.many}
                    </li>
                  ) : null;
                })}
              </ul>
            ) : null}
          </>
        )}
        <ButtonLink href={`/rounds/${round.id}`} size="lg" variant={round.playing ? "primary" : "onHeroSolid"} className="mt-7">
          {round.playing ? "Keep scoring" : "See this round"} <ArrowRight className="h-4 w-4" aria-hidden />
        </ButtonLink>
      </div>
    </SceneCard>
  );
}

function HolePanel({ hole }: { hole: HoleLine }) {
  const facts = [
    hole.putts === null ? null : `${hole.putts} putt${hole.putts === 1 ? "" : "s"}`,
    hole.fairway === null ? null : hole.fairway ? "Fairway hit" : "Missed fairway",
    hole.gir === null ? null : hole.gir ? "Green hit" : "Missed green",
    hole.penalties ? `${hole.penalties} penalt${hole.penalties === 1 ? "y" : "ies"}` : null,
  ].filter(Boolean);
  return (
    <>
      <p className="dsp text-[11px] text-gold">Hole {hole.hole} · par {hole.par}</p>
      <div className="mt-2.5 flex items-start justify-between gap-4">
        <h3 className="dsp min-w-0 text-[28px] leading-[1.02]">{hole.score === 1 ? "Hole in one" : scoreName(hole.score - hole.par)}</h3>
        <span className="font-display tabular text-[52px] leading-[0.9]">{hole.score}</span>
      </div>
      {facts.length ? (
        <ul className="mt-6 flex flex-wrap gap-2.5">
          {facts.map((fact) => <li key={fact} className="rounded-full bg-white/10 px-3 py-1.5 text-[13px] text-ink-fg/90">{fact}</li>)}
        </ul>
      ) : null}
    </>
  );
}
