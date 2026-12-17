"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, ListChecks, RotateCcw, Undo2, Volume2, VolumeX, X } from "lucide-react";

import { Badge, Button, Card, Progress } from "@/components/ui/primitives";
import { repStatus, type PersonalDrillContent } from "@/lib/practice/personal-drill";
import { cn } from "@/lib/utils";

/*
  The drill as something to do, not just read: tick off the setup, walk the
  steps one at a time (read aloud if wanted, so the phone can stay in the
  bag), and count every rep against the pass mark. Ticks and the best run
  are kept on this device only.
*/

function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) setValue(JSON.parse(saved) as T);
    } catch {
      // Private mode or a bad value: start fresh.
    }
  }, [key]);
  const save = (next: T) => {
    setValue(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Not kept; the run still works.
    }
  };
  return [value, save] as const;
}

/** Speech the browser already has; nothing is sent anywhere. */
function useVoice() {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);
  const say = (text: string, force = false) => {
    if (!supported || (!on && !force)) return;
    window.speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(text);
    line.rate = 0.95;
    window.speechSynthesis.speak(line);
  };
  const toggle = (now: string) => {
    if (on) window.speechSynthesis.cancel();
    else say(now, true);
    setOn(!on);
  };
  return { supported, on, say, toggle };
}

function SetupChecklist({ id, items }: { id: string; items: string[] }) {
  const [ticked, setTicked] = useStored<number[]>(`drill:${id}:setup`, []);
  const done = items.every((_, index) => ticked.includes(index));
  return (
    <Card className="space-y-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          <ListChecks className="h-4 w-4 text-accent" aria-hidden /> Get ready
        </h2>
        <Badge tone={done ? "good" : "neutral"}>{ticked.filter((index) => index < items.length).length} of {items.length}</Badge>
      </div>
      <ul className="space-y-1.5">
        {items.map((item, index) => {
          const on = ticked.includes(index);
          return (
            <li key={index}>
              <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-surface-2", on && "text-fg-muted")}>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => setTicked(on ? ticked.filter((other) => other !== index) : [...ticked, index])}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.5px] peer-focus-visible:ring-2 peer-focus-visible:ring-accent",
                    on ? "border-accent bg-accent text-accent-fg" : "border-border-strong",
                  )}
                >
                  {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                </span>
                <span className={cn("text-[14px] leading-relaxed", on && "line-through decoration-fg-subtle")}>{item}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {done ? <p role="status" className="text-[13px] font-semibold text-good">All set. Start the steps below.</p> : null}
      {ticked.length ? (
        <button type="button" onClick={() => setTicked([])} className="text-[12px] font-semibold text-fg-subtle underline underline-offset-2">
          Clear the ticks
        </button>
      ) : null}
    </Card>
  );
}

function StepCoach({ steps, feel, voice }: { steps: string[]; feel: string[]; voice: ReturnType<typeof useVoice> }) {
  const [at, setAt] = useState(0);
  const [all, setAll] = useState(false);
  const line = (index: number) => `Step ${index + 1} of ${steps.length}. ${steps[index]}`;
  const go = (index: number) => {
    setAt(index);
    voice.say(index === steps.length - 1 && feel[0] ? `${line(index)} Remember: ${feel[0]}` : line(index));
  };

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold">How to run it</h2>
        <div className="flex gap-1.5">
          {voice.supported ? (
            <Button type="button" size="sm" variant={voice.on ? "primary" : "secondary"} aria-pressed={voice.on} onClick={() => voice.toggle(line(at))}>
              {voice.on ? <Volume2 className="h-3.5 w-3.5" aria-hidden /> : <VolumeX className="h-3.5 w-3.5" aria-hidden />}
              {voice.on ? "Voice on" : "Read aloud"}
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="ghost" aria-pressed={all} onClick={() => setAll(!all)}>
            {all ? "One at a time" : "See all"}
          </Button>
        </div>
      </div>

      {all ? (
        <ol className="list-decimal space-y-1.5 pl-5 text-[14px] leading-relaxed">
          {steps.map((step, index) => <li key={index}>{step}</li>)}
        </ol>
      ) : (
        <>
          <div className="flex gap-1" aria-hidden>
            {steps.map((_, index) => (
              <span key={index} className={cn("h-1.5 flex-1 rounded-full", index <= at ? "bg-accent" : "bg-track")} />
            ))}
          </div>
          <div aria-live="polite" className="min-h-[96px] rounded-2xl bg-surface-2 p-4">
            <p className="dsp text-[11px] tracking-[0.1em] text-fg-subtle">Step {at + 1} of {steps.length}</p>
            <p className="mt-1.5 text-[17px] font-semibold leading-snug">{steps[at]}</p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" disabled={at === 0} onClick={() => go(at - 1)} aria-label="Previous step">
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Button>
            <Button type="button" className="flex-1" disabled={at === steps.length - 1} onClick={() => go(at + 1)}>
              Next step <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </>
      )}

      {feel.length ? (
        <div className="border-t border-border pt-3">
          <p className="text-[12px] font-semibold text-fg-subtle">Focus on</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {feel.map((cue, index) => <li key={index}><Badge tone="accent">{cue}</Badge></li>)}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

function RepCounter({ id, scoring, easier, harder, voice }: {
  id: string;
  scoring: PersonalDrillContent["scoring"];
  easier: string;
  harder: string;
  voice: ReturnType<typeof useVoice>;
}) {
  const { reps, target } = scoring;
  const [results, setResults] = useState<boolean[]>([]);
  const [best, setBest] = useStored<number | null>(`drill:${id}:best`, null);
  const run = repStatus(results, reps, target);
  const finished = run.left === 0;
  // The last word on a run comes once: the moment it is passed or lost.
  const said = useRef<string>("going");

  const tap = (success: boolean) => {
    if (finished) return;
    const next = [...results, success];
    setResults(next);
    const now = repStatus(next, reps, target);
    if (next.length === reps || now.status !== "going") {
      if (best === null || now.made > best) setBest(now.made);
    }
    if (now.status !== said.current) {
      said.current = now.status;
      voice.say(now.status === "passed" ? `Passed. ${now.made} of ${target}.` : `That run is out of reach. ${now.made} made.`);
    } else {
      voice.say(`${now.made} made, ${now.left} to go.`);
    }
  };
  const reset = () => {
    setResults([]);
    said.current = "going";
  };

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">Count your reps</h2>
          <p className="mt-0.5 text-[13px] leading-relaxed text-fg-muted">{scoring.success.replace(/[.!\s]+$/, "")}. Pass with {target} of {reps}.</p>
        </div>
        {best !== null ? <Badge tone={best >= target ? "good" : "neutral"}>Best {best}/{reps}</Badge> : null}
      </div>

      <div className="flex items-end justify-between gap-3">
        <p className="tabular">
          <span className="dsp text-[44px] leading-none text-accent">{run.made}</span>
          <span className="text-[15px] font-semibold text-fg-muted"> / {target} to pass</span>
        </p>
        <p className="tabular text-[13px] text-fg-muted">{results.length} of {reps} reps</p>
      </div>
      <Progress value={run.made / target} tone={run.status === "passed" ? "good" : run.status === "missed" ? "bad" : "accent"} label="Successes toward the pass mark" />

      {reps <= 40 ? (
        <div className="flex flex-wrap gap-1" aria-hidden>
          {Array.from({ length: reps }, (_, index) => (
            <span
              key={index}
              className={cn(
                "h-3.5 w-3.5 rounded-full border",
                index >= results.length ? "border-border-strong" : results[index] ? "border-good bg-good" : "border-bad bg-bad-soft",
              )}
            />
          ))}
        </div>
      ) : null}

      {run.status === "passed" ? (
        <p role="status" className="rounded-xl bg-good-soft p-3 text-[14px] font-semibold text-good">
          Passed with {run.made}. {finished ? `Too easy? ${harder}` : "Keep going to finish the set."}
        </p>
      ) : run.status === "missed" ? (
        <p role="status" className="rounded-xl bg-surface-2 p-3 text-[14px] leading-relaxed">
          <strong>Not this time.</strong> Too hard? {easier}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" size="lg" disabled={finished} onClick={() => tap(true)} className="bg-good hover:bg-good hover:opacity-90">
          <Check className="h-5 w-5" aria-hidden /> Made it
        </Button>
        <Button type="button" size="lg" variant="secondary" disabled={finished} onClick={() => tap(false)}>
          <X className="h-5 w-5" aria-hidden /> Missed
        </Button>
      </div>
      {results.length ? (
        <div className="flex gap-3">
          <button type="button" onClick={() => setResults(results.slice(0, -1))} className="inline-flex items-center gap-1 text-[12px] font-semibold text-fg-subtle underline underline-offset-2">
            <Undo2 className="h-3.5 w-3.5" aria-hidden /> Undo last
          </button>
          <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-[12px] font-semibold text-fg-subtle underline underline-offset-2">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Start over
          </button>
        </div>
      ) : null}
    </Card>
  );
}

/** Get ready, run it step by step, count it. */
export function DrillRunner({ id, drill, kit }: { id: string; drill: PersonalDrillContent; kit: string[] }) {
  const voice = useVoice();
  return (
    <>
      <SetupChecklist id={id} items={[...(kit.length ? [`Bring: ${kit.join(", ")}`] : []), ...drill.setup]} />
      <StepCoach steps={drill.steps} feel={drill.feel} voice={voice} />
      <RepCounter id={id} scoring={drill.scoring} easier={drill.easier} harder={drill.harder} voice={voice} />
    </>
  );
}

const MARK_COLOR: Record<string, string> = {
  target: "#c94f2c", hole: "#1e211b", gate: "#d4a72c", stick: "#d4a72c", tee: "#f4f1e8", ball: "#ffffff", towel: "#6b8fb3", coin: "#d4a72c",
};

/**
 * The setup from above: the golfer at the bottom, everything else placed by
 * how far out and how far off the line it is. Out-distances are squashed
 * (square root) so a 10 ft and a 40 ft mark both fit on a phone.
 */
export function DrillMap({ layout }: { layout: NonNullable<PersonalDrillContent["layout"]> }) {
  const W = 320;
  const H = 260;
  const far = Math.max(1, ...layout.marks.map((mark) => mark.distance));
  const wide = Math.max(3, ...layout.marks.map((mark) => Math.abs(mark.side)));
  const unit = layout.unit === "feet" ? "ft" : "yd";
  const x = (side: number) => W / 2 + (side / wide) * (W / 2 - 56);
  const y = (distance: number) => H - 36 - Math.sqrt(distance / far) * (H - 76);
  const green = layout.unit === "feet";

  return (
    <figure className="space-y-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-md rounded-2xl" role="img" aria-label={`Map of the setup: ${layout.marks.map((mark) => `${mark.label}, ${mark.distance} ${unit}${mark.side ? ` ${Math.abs(mark.side)} ${unit} ${mark.side < 0 ? "left" : "right"}` : ""}`).join("; ")}`}>
        <rect width={W} height={H} fill={green ? "#7fa35a" : "#8fb066"} />
        {!green ? [0.25, 0.5, 0.75].map((f) => (
          <rect key={f} x={0} y={(H - 40) * f} width={W} height={(H - 40) * 0.125} fill="#000" opacity={0.04} />
        )) : null}
        <line x1={W / 2} y1={H - 30} x2={W / 2} y2={14} stroke="#fff" strokeDasharray="4 6" strokeOpacity={0.55} strokeWidth={1.5} />
        {layout.marks.map((mark, index) => {
          const cx = x(mark.side);
          const cy = y(mark.distance);
          const fill = MARK_COLOR[mark.kind] ?? "#fff";
          return (
            <g key={index}>
              {mark.kind === "target" ? (
                <>
                  <circle cx={cx} cy={cy} r={14} fill="#fff" opacity={0.85} />
                  <circle cx={cx} cy={cy} r={9} fill={fill} />
                  <circle cx={cx} cy={cy} r={3.5} fill="#fff" />
                </>
              ) : mark.kind === "hole" ? (
                <>
                  <circle cx={cx} cy={cy} r={6} fill={fill} />
                  <line x1={cx} y1={cy} x2={cx} y2={cy - 22} stroke="#f4f1e8" strokeWidth={1.5} />
                  <path d={`M${cx} ${cy - 22} l12 4 l-12 4 z`} fill="#d4a72c" />
                </>
              ) : mark.kind === "gate" ? (
                <>
                  <rect x={cx - 10} y={cy - 6} width={3} height={12} rx={1} fill={fill} />
                  <rect x={cx + 7} y={cy - 6} width={3} height={12} rx={1} fill={fill} />
                </>
              ) : mark.kind === "stick" ? (
                <rect x={cx - 2} y={cy - 18} width={4} height={36} rx={2} fill={fill} />
              ) : mark.kind === "towel" ? (
                <rect x={cx - 10} y={cy - 7} width={20} height={14} rx={2} fill={fill} />
              ) : (
                <circle cx={cx} cy={cy} r={mark.kind === "coin" ? 5 : 4.5} fill={fill} stroke="#1e211b" strokeOpacity={0.3} />
              )}
              {/* Numbered, with the words in the key below: labels on a crowded green would collide. */}
              <circle cx={cx + 13} cy={cy - 11} r={8} fill="#1e211b" />
              <text x={cx + 13} y={cy - 7.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="#fff">{index + 1}</text>
            </g>
          );
        })}
        <circle cx={W / 2} cy={H - 22} r={8} fill="#1e211b" />
        <text x={W / 2} y={H - 6} textAnchor="middle" fontSize={10} fontWeight={700} fill="#fff">YOU</text>
      </svg>
      <figcaption className="space-y-2">
        <ol className="grid gap-1 text-[13px] sm:grid-cols-2">
          {layout.marks.map((mark, index) => (
            <li key={index} className="flex items-start gap-2">
              <span className="tabular mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink text-[10px] font-bold text-ink-fg">{index + 1}</span>
              <span>
                <strong className="font-semibold">{mark.label}</strong>{" "}
                <span className="text-fg-muted">
                  {mark.distance} {unit} out{mark.side ? `, ${Math.abs(mark.side)} ${unit} ${mark.side < 0 ? "left" : "right"}` : ""}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <p className="text-[12px] text-fg-subtle">From above, not to scale. The dashed line is your target line.</p>
      </figcaption>
    </figure>
  );
}
