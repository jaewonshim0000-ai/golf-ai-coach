"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Star } from "lucide-react";

import { ButtonLink } from "@/components/ui/primitives";
import { FlagStick, SceneCard, Spot } from "@/components/ui/scene";
import { drillHref } from "@/lib/practice/recommend";
import type { BodyPart, BodyPartId } from "@/lib/swing/body-map";
import { cn } from "@/lib/utils";

/** Each part's spot (percent of the drawing) and the point on the golfer its line runs to (360 x 250). */
const SPOTS: Record<BodyPartId, { label: string; x: number; y: number; to: [number, number] }> = {
  head: { label: "Head", x: 82, y: 22, to: [207, 41] },
  posture: { label: "Posture", x: 17, y: 46, to: [164, 78] },
  hips: { label: "Hips", x: 17, y: 78, to: [146, 126] },
  tempo: { label: "Tempo", x: 82, y: 58, to: [192, 145] },
};

const STATUS = {
  good: { icon: ArrowUp, words: "looks good", dot: "bg-[#8db04a] text-[#141612]" },
  bad: { icon: ArrowDown, words: "to fix", dot: "bg-[#e9876f] text-[#141612]" },
} as const;

/**
 * The player's last scored swing on a golfer: each part the score is made of
 * is a spot to tap, the one to fix first starred and open, with the drill for
 * it. Before there is a score, the same golfer and one button to get one.
 */
export function SwingMap({ parts, first, score, swingHref, children }: {
  /** Empty until a swing has been scored. */
  parts: BodyPart[];
  first: BodyPartId | null;
  score: number | null;
  /** The scored swing, or with no parts the newest one still to be read. */
  swingHref: string | null;
  /** The button that adds a swing, when there is none to score. */
  children?: ReactNode;
}) {
  const [selected, setSelected] = useState<BodyPartId>(first ?? parts.find((part) => part.status)?.id ?? "head");
  const part = parts.find(({ id }) => id === selected);

  return (
    <SceneCard
      label="Parts of your swing"
      title={score !== null ? <><span className="tabular text-[44px]">{score.toFixed(1)}</span><span className="text-[18px] text-white/85"> / 10</span></> : "Your swing"}
      hint={score !== null ? "Swing score" : undefined}
      art={<Tee parts={parts} />}
      spots={parts.map(({ id, status }) => {
        const { label, x, y } = SPOTS[id];
        const starred = id === first;
        return (
          <Spot
            key={id}
            x={x}
            y={y}
            label={label}
            says={[starred ? "fix this first" : status ? STATUS[status].words : "not measured"]}
            on={id === selected}
            starred={starred}
            icon={starred ? Star : status ? STATUS[status].icon : null}
            dot={status ? STATUS[status].dot : undefined}
            onClick={() => setSelected(id)}
          />
        );
      })}
    >
      {part ? (
        <div key={selected} className="map-panel">
          <p className={cn("dsp text-[11px]", part.id === first ? "text-gold" : part.status === "bad" ? "text-[#f2b59b]" : part.status === "good" ? "text-[#b9d583]" : "text-white/75")}>
            {part.id === first ? "Fix this first" : part.status === "bad" ? "Also fix" : part.status === "good" ? "A strength" : "Not checked yet"}
          </p>
          <h3 className="dsp mt-1.5 text-[28px] leading-[1.02]">{SPOTS[part.id].label}</h3>
          <p className="mt-2 text-[15px] leading-snug text-ink-fg/85">{part.text}</p>
          {part.drillId ? (
            <ButtonLink href={drillHref(part.drillId)} size="lg" className="mt-7">Fix it with a drill <ArrowRight className="h-4 w-4" aria-hidden /></ButtonLink>
          ) : null}
          {swingHref ? <ButtonLink href={swingHref} size="lg" variant={part.drillId ? "onHero" : "onHeroSolid"} className={part.drillId ? "mt-3" : "mt-7"}>See my swing</ButtonLink> : null}
        </div>
      ) : (
        <div>
          <h3 className="dsp text-[28px] leading-[1.02]">{swingHref ? "Your swing is ready to score" : "Film your swing"}</h3>
          <p className="mb-7 mt-2.5 text-[15px] leading-snug text-ink-fg/85">See what to fix first.</p>
          {swingHref ? <ButtonLink href={swingHref} size="lg">Score it <ArrowRight className="h-4 w-4" aria-hidden /></ButtonLink> : children}
        </div>
      )}
    </SceneCard>
  );
}

/** The golfer on the tee, with a line from each spot to the part it is about. */
function Tee({ parts }: { parts: BodyPart[] }) {
  return (
    <>
      <svg viewBox="0 0 360 250" className="absolute inset-0 h-full w-full" aria-hidden>
        <rect width="360" height="250" fill="#8e9f74" />
        <path d="M0 78 C30 58 52 74 76 60 C100 46 122 70 150 58 C178 46 202 68 230 56 C258 44 282 66 310 54 C332 46 348 58 360 52 V250 H0Z" fill="#3e5426" />
        <path d="M0 150 Q120 128 220 140 T360 134 V250 H0Z" fill="#56752d" />
        <path d="M214 140 Q286 132 344 142 Q322 158 262 156 Q216 152 214 140Z" fill="#7c9c45" />
        <FlagStick x={252} y={141} />
        <path d="M0 206 Q180 184 360 208 V250 H0Z" fill="#7c9c45" />
        <ellipse cx="176" cy="233" rx="72" ry="8" fill="#334720" opacity=".5" />
      </svg>
      <img src="/landing/pose-address.png" alt="" aria-hidden className="absolute left-1/2 top-[8%] h-[87%] -translate-x-1/2 object-contain" />
      <svg viewBox="0 0 360 250" className="absolute inset-0 h-full w-full" aria-hidden>
        {parts.map(({ id }) => {
          const { x, y, to } = SPOTS[id];
          return (
            <g key={id}>
              <path d={`M${x * 3.6} ${y * 2.5} L${to[0]} ${to[1]}`} stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeDasharray="1 6" strokeLinecap="round" />
              <circle cx={to[0]} cy={to[1]} r="4.5" fill="#e8c547" stroke="#fff" strokeWidth="1.5" />
            </g>
          );
        })}
      </svg>
    </>
  );
}
