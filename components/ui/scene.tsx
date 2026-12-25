import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { InkCard } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

/*
  The picture card that opens Practice, Swing, Play and Profile: a drawing of
  where the player stands with spots to tap, and beside it (under it on a
  phone) one short panel with one thing to do.
*/

export function SceneCard({ label, title, hint, art, spots, children }: {
  /** What the spots are, for screen readers. */
  label: string;
  title: ReactNode;
  hint?: string;
  art: ReactNode;
  spots?: ReactNode;
  children: ReactNode;
}) {
  return (
    <InkCard className="md:grid md:grid-cols-[3fr_2fr]">
      <div role="group" aria-label={label} className="relative aspect-[36/25]">
        {art}
        <div className="absolute left-5 top-5">
          <h2 className="dsp text-[26px] leading-none text-white">{title}</h2>
          {hint ? <p className="mt-1.5 text-[13px] font-semibold text-white/90">{hint}</p> : null}
        </div>
        {spots}
      </div>
      <div aria-live="polite" className="flex flex-col justify-center p-6">
        {children}
      </div>
    </InkCard>
  );
}

/** One place to tap, centered on x and y (percent of the drawing). Starred is where to start; no `dot` is a plain golf ball. */
export function Spot({ x, y, label, says = [], on, starred = false, icon: Icon, dot, onClick }: {
  x: number;
  y: number;
  label: string;
  /** What its color and icon mean, for screen readers. */
  says?: (string | null)[];
  on: boolean;
  starred?: boolean;
  icon: LucideIcon | null;
  dot?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={[label, ...says].filter(Boolean).join(", ")}
      onClick={onClick}
      className="press absolute flex w-[76px] -translate-x-1/2 -translate-y-[22px] flex-col items-center gap-1"
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <span className="relative flex h-11 w-11 items-center justify-center">
        {starred ? <span className="map-pulse absolute inset-0 rounded-full bg-gold" aria-hidden /> : null}
        <span
          className={cn(
            "relative flex items-center justify-center rounded-full border-[3px] border-white transition-[width,height] duration-200",
            on ? "h-11 w-11" : "h-8 w-8",
            starred ? "bg-gold text-[#141612]" : dot ?? "bg-[url(/landing/ball.png)] bg-cover",
          )}
        >
          {Icon ? <Icon className={on ? "h-5 w-5" : "h-4 w-4"} strokeWidth={3} fill={starred ? "currentColor" : "none"} aria-hidden /> : null}
        </span>
      </span>
      <span className={cn("dsp rounded-full px-2 py-1 text-[10px] leading-none tracking-[0.04em]", on ? "bg-white text-[#141612]" : "bg-[#141612]/75 text-white")}>
        {label}
      </span>
    </button>
  );
}

/** Rough and trees in the header scenes' greens; what stands on it goes on top. Drawn 360 x 250. */
export function Ground({ children }: { children?: ReactNode }) {
  return (
    <svg viewBox="0 0 360 250" className="absolute inset-0 h-full w-full" aria-hidden>
      <rect width="360" height="250" fill="#56752d" />
      <path d="M0 0 H360 V34 C332 46 320 22 292 30 C262 40 250 20 222 32 C196 44 176 26 150 42 C120 60 96 44 66 66 C40 84 22 78 0 96Z" fill="#3e5426" />
      <path d="M0 0 H300 C262 26 236 6 204 18 C168 32 142 14 110 34 C78 52 44 40 0 66Z" fill="#334720" />
      <path d="M360 250 V176 C336 164 318 178 296 178 C268 180 262 204 232 206 C204 208 190 228 160 232 C136 236 122 244 112 250Z" fill="#3e5426" />
      <path d="M360 250 V212 C330 204 312 220 284 224 C254 228 236 240 220 250Z" fill="#334720" />
      {children}
    </svg>
  );
}

/** A mown fairway along a path. */
export function Fairway({ d, width }: { d: string; width: number }) {
  return (
    <>
      <path d={d} stroke="#7c9c45" strokeWidth={width} strokeLinecap="round" fill="none" />
      <path d={d} stroke="#8aab51" strokeWidth={width} strokeDasharray="15 15" fill="none" />
    </>
  );
}

/** A flag whose foot is at x, y. */
export function FlagStick({ x, y }: { x: number; y: number }) {
  return (
    <>
      <ellipse cx={x} cy={y} rx="4.5" ry="2" fill="#334720" />
      <path d={`M${x} ${y} v-38`} stroke="#f4f1e8" strokeWidth="2.5" />
      <path className="map-flag" d={`M${x} ${y - 38} l20 6.5 -20 6.5z`} fill="#e8c547" />
    </>
  );
}

/** Tee, fairway, chip and green of the hole, in the drawing's own units. */
export const HOLE_POINTS: [number, number][] = [[43, 185], [133, 147], [223, 110], [306, 67]];

/** One golf hole: tee at the bottom left, green at the top right. */
export function HoleArt({ shots = true }: { shots?: boolean }) {
  return (
    <Ground>
      <path d="M226 176 C244 158 276 158 296 148 C318 138 340 146 338 160 C336 174 306 174 288 182 C262 194 212 194 226 176Z" fill="#7fa9b8" />
      <path d="M244 172 C262 166 280 166 298 158" stroke="#a9c8d2" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <Fairway d="M34 190 C 84 192 92 152 140 150 S 206 118 250 104" width={50} />
      <rect x="14" y="172" width="58" height="30" rx="9" transform="rotate(-6 43 187)" fill="#a6c266" />
      <ellipse cx="298" cy="72" rx="62" ry="41" fill="#7c9c45" />
      <ellipse cx="300" cy="70" rx="50" ry="31" fill="#a6c266" />
      <ellipse cx="246" cy="78" rx="15" ry="8" transform="rotate(-24 246 78)" fill="#e6ddbf" />
      <ellipse cx="292" cy="122" rx="19" ry="7.5" transform="rotate(-8 292 122)" fill="#e6ddbf" />
      {shots ? (
        <g fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7">
          <path d="M43 185 Q82 96 133 147" />
          <path d="M133 147 Q176 66 223 110" />
          <path d="M223 110 Q264 56 306 67" />
        </g>
      ) : null}
      <FlagStick x={334} y={60} />
    </Ground>
  );
}

/** A small picture button to another screen. */
export function Shortcut({ href, art, label }: { href: string; art: string; label: string }) {
  return (
    <Link href={href} className="press flex flex-col items-center gap-3 rounded-[var(--radius-card)] bg-surface px-2 py-5 text-center">
      <img src={`/landing/${art}.png`} alt="" aria-hidden className="h-14 w-16 object-contain" />
      <span className="text-[13px] font-semibold leading-tight">{label}</span>
    </Link>
  );
}
