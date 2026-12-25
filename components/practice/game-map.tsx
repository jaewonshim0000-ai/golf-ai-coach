"use client";

import { useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, ChevronDown, Minus, Star } from "lucide-react";

import type { Weakness } from "@/types/analytics";
import type { SGCategory } from "@/types/golf";
import { ButtonLink } from "@/components/ui/primitives";
import { HoleArt, SceneCard, Spot } from "@/components/ui/scene";
import type { GameArea } from "@/lib/practice/game-map";
import { PLAIN_CATEGORY, aboutShots, golferLike } from "@/lib/simple-view";
import { cn, percent } from "@/lib/utils";

/** Where each part of the game sits on the hole (percent of the drawing), and its picture from /public/landing. */
const SPOTS: Record<SGCategory, { label: string; x: number; y: number; art: string }> = {
  off_the_tee: { label: "Tee", x: 12, y: 74, art: "ob-driver" },
  approach: { label: "Approach", x: 37, y: 59, art: "iron" },
  around_the_green: { label: "Chipping", x: 62, y: 44, art: "ob-green" },
  putting: { label: "Putting", x: 85, y: 27, art: "putting-lane" },
};

const STATUS = {
  good: { icon: ArrowUp, words: "A strength", dot: "bg-[#8db04a] text-[#141612]", text: "text-[#b9d583]" },
  bad: { icon: ArrowDown, words: "Losing shots", dot: "bg-[#e9876f] text-[#141612]", text: "text-[#f2b59b]" },
  even: { icon: Minus, words: "About even", dot: "bg-white text-[#141612]", text: "text-white/75" },
} as const;

/** The Play page filtered to the shots behind a weakness. */
function shotsHref({ kind, key }: Weakness): string {
  const id = encodeURIComponent(key);
  const filter: Partial<Record<Weakness["kind"], string>> = {
    category: `category=${id}`,
    approach_distance: `category=approach&distance=${id}`,
    // The distance filter is in yards; putt bands are feet, so putts open as all putts.
    putt_distance: "category=putting",
    club: `club=${id}`,
    lie: `lie=${id}`,
    shot_type: `shot_type=${id}`,
  };
  const query = filter[kind];
  return query ? `/rounds?${query}#breakdown` : "/rounds";
}

/**
 * The player's game as one golf hole, tee to green. Each part is a spot to
 * tap, marked up or down; the one to work on is starred and already open, with
 * one button to go and practice it. The reasons stay behind "Why?".
 */
export function GameMap({ areas, first, versus, simple }: {
  areas: GameArea[];
  first: SGCategory | null;
  /** The level the figures are measured against. */
  versus: string;
  /** Plain words instead of strokes. */
  simple: boolean;
}) {
  const [selected, setSelected] = useState<SGCategory>(first ?? "approach");
  const area = areas.find(({ id }) => id === selected)!;
  const { weakness } = area;
  const spot = SPOTS[selected];
  const status = area.status ? STATUS[area.status] : null;
  const cost = weakness ? -weakness.strokes_lost_per_round : area.perRound;
  const shots = cost === null ? null : aboutShots(cost);

  return (
    <SceneCard
      label="Parts of your game"
      title={first ? "Your game" : "Pick a spot"}
      hint={first ? "Tap a spot to practice it" : undefined}
      art={<HoleArt />}
      spots={areas.map(({ id, status: mark }) => {
        const { label, x, y } = SPOTS[id];
        const starred = id === first;
        return (
          <Spot
            key={id}
            x={x}
            y={y}
            label={label}
            says={[starred ? "start here" : null, mark ? STATUS[mark].words.toLowerCase() : null]}
            on={id === selected}
            starred={starred}
            icon={starred ? Star : mark ? STATUS[mark].icon : null}
            dot={mark ? STATUS[mark].dot : undefined}
            onClick={() => setSelected(id)}
          />
        );
      })}
    >
      <div key={selected} className="map-panel">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            {selected === first ? (
              <p className="dsp text-[11px] text-gold">Start here</p>
            ) : status ? (
              <p className={cn("dsp text-[11px]", status.text)}>{weakness && area.status === "good" ? "Strong, except" : status.words}</p>
            ) : null}
            <h3 className="dsp mt-1.5 text-[28px] leading-[1.02]">
              {weakness ? weakness.title : simple || !first ? PLAIN_CATEGORY[selected] : spot.label}
            </h3>
            {cost === null ? (
              <p className="mt-2 text-[14px] text-ink-fg/75">No shots logged here yet.</p>
            ) : simple ? (
              <p className="mt-2 text-[14px] text-ink-fg/75">
                {shots ? `${cost < 0 ? "Costs" : "Saves"} you ${shots} a round` : "A close one"}
              </p>
            ) : (
              <p className="mt-2 flex items-baseline gap-2">
                <span className={cn("font-display tabular text-[34px] leading-none", cost < 0 ? STATUS.bad.text : STATUS.good.text)}>
                  {cost < 0 ? "−" : "+"}{Math.abs(cost).toFixed(1)}
                </span>
                <span className="text-[13px] text-ink-fg/75">strokes a round</span>
              </p>
            )}
          </div>
          <img src={`/landing/${spot.art}.png`} alt="" aria-hidden className="h-[92px] w-[92px] shrink-0 object-contain" />
        </div>

        {/* Encoded: an id such as "putt_distance:30+" would lose its plus sign. */}
        <ButtonLink href={`/practice/start?goal=${encodeURIComponent(area.goal)}`} size="lg" className="mt-7">
          Practice this <ArrowRight className="h-4 w-4" aria-hidden />
        </ButtonLink>

        {weakness ? (
          <details className="group/why mt-2 -mb-2">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 text-[13px] font-semibold text-ink-fg/80 [&::-webkit-details-marker]:hidden">
              Why? <ChevronDown className="h-4 w-4 transition-transform group-open/why:rotate-180" aria-hidden />
            </summary>
            <div className="space-y-2.5 pb-2 text-[13px] leading-relaxed text-ink-fg/80">
              <p>{weakness.recommended_action}</p>
              <ul className="list-disc space-y-1.5 pl-4 marker:text-gold">
                {weakness.evidence.map((item, index) => <li key={index}>{item.statement}</li>)}
                <li>Compared with {golferLike(versus)}. {percent(weakness.confidence)} confidence.</li>
              </ul>
              <ButtonLink href={shotsHref(weakness)} size="sm" variant="onHero">See these shots</ButtonLink>
            </div>
          </details>
        ) : cost === null ? (
          <ButtonLink href="/rounds/new" variant="onHero" className="mt-2.5 w-full">Log a round</ButtonLink>
        ) : null}
      </div>
    </SceneCard>
  );
}
