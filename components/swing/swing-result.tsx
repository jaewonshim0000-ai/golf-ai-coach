import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import type { SwingFeedbackView } from "@/lib/ai/swing-feedback";
import type { SwingResult } from "@/lib/swing/result";
import type { Drill } from "@/types/practice";
import { Card, Eyebrow, InkCard } from "@/components/ui/primitives";
import { Disclosure } from "@/components/ui/disclosure";
import { drillHref } from "@/lib/practice/recommend";

const list = new Intl.ListFormat("en", { type: "conjunction" });

type DrillPick = { drill: Drill; why?: string; dose?: string };

/**
 * What a player sees after an analysis: the score, the weakness and drills to
 * fix it. With the coach's feedback: its read of the swing, each fault with
 * why it matters and how to fix it, what is working, and the drills it chose.
 * The simple view leads with one fix and one drill; the rest is behind "Show details".
 */
export function SwingResultCard({ result, coach = null, writing = false, simple = false }: {
  result: SwingResult; coach?: SwingFeedbackView | null; writing?: boolean; simple?: boolean;
}) {
  const { score, reason, checks, weaknesses } = result;
  const drills: DrillPick[] = coach?.drills.length ? coach.drills : result.drills.map((drill) => ({ drill }));
  const faults = coach ? coach.priorities.length : weaknesses.length;
  const first = coach?.priorities[0];
  return <section id="swing-analysis" className="scroll-mt-6 space-y-3" aria-label="Swing result">
    <InkCard className="p-5">
      <Eyebrow className="text-ink-fg/70">Swing score</Eyebrow>
      {score !== null
        ? <p className="font-display tabular mt-2 text-[56px] leading-none">{score.toFixed(1)}<span className="text-[20px] text-ink-fg/60"> / 10</span></p>
        : <p className="mt-2 text-[18px] font-semibold">No score for this video</p>}
      {reason ? <p className="mt-3 text-[12px] leading-relaxed text-ink-fg/70">{reason}</p> : null}
    </InkCard>

    {writing ? <p role="status" className="flex items-center gap-2 text-[12.5px] text-fg-subtle">
      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Your coach is looking at your swing…
    </p> : null}

    {coach ? <Card className="p-5">
      <h2 className="text-[15px] font-semibold">Your coach</h2>
      <p className="mt-2 text-[14px] leading-relaxed">{coach.summary}</p>
    </Card> : null}

    {simple ? <>
      {first ? <Card className="p-5">
        <h2 className="text-[15px] font-semibold">Work on this first</h2>
        <p className="mt-2 text-[14px] font-medium leading-snug">{first.title}</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px] leading-relaxed">{first.fix.map((step) => <li key={step}>{step}</li>)}</ol>
      </Card> : !coach && weaknesses[0] ? <Card className="p-5">
        <h2 className="text-[15px] font-semibold">Work on this first</h2>
        <p className="mt-2 text-[14px] font-medium leading-snug">{weaknesses[0].issue}</p>
      </Card> : null}
      {drills[0] ? <Card className="p-5">
        <h2 className="text-[15px] font-semibold">{faults ? "A drill to fix it" : "A drill to keep it sharp"}</h2>
        <DrillList drills={drills.slice(0, 1)} />
      </Card> : null}
      <Disclosure title="Details">
        <div className="space-y-5">
          <Faults result={result} coach={coach} />
          {drills.length > 1 ? <div><h2 className="text-[15px] font-semibold">More drills</h2><DrillList drills={drills.slice(1)} /></div> : null}
        </div>
      </Disclosure>
    </> : <>
      {coach || checks.length ? <Card className="p-5"><Faults result={result} coach={coach} /></Card> : null}
      {drills.length ? <Card className="p-5">
        <h2 className="text-[15px] font-semibold">{faults ? "Drills to fix it" : "Drills to keep it sharp"}</h2>
        <DrillList drills={drills} />
      </Card> : null}
    </>}
  </section>;
}

/** What to fix: the first fault open, the others and the reasons a tap away; then what is working. */
function Faults({ result, coach }: { result: SwingResult; coach: SwingFeedbackView | null }): ReactNode {
  const { weaknesses } = result;
  if (coach) return <>
    <h2 className="text-[15px] font-semibold">{coach.priorities.length > 1 ? "What to fix" : "What to fix first"}</h2>
    <ol className="mt-3 space-y-2">{coach.priorities.map((item, index) => <li key={item.title} className="border-t border-border pt-2 first:border-0 first:pt-0">
      <details open={index === 0}>
        <summary className="min-h-9 cursor-pointer py-1.5 text-[14px] font-medium leading-snug">{item.title}</summary>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-[13px] leading-relaxed">{item.fix.map((step) => <li key={step}>{step}</li>)}</ol>
        <Why>{item.why} {item.evidence}</Why>
      </details>
    </li>)}</ol>
    {coach.strengths.length ? <details className="mt-3 border-t border-border pt-2">
      <summary className="min-h-9 cursor-pointer py-1.5 text-[14px] font-medium">What is working</summary>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-fg-muted">{coach.strengths.map((strength) => <li key={strength}>{strength}</li>)}</ul>
    </details> : null}
  </>;
  if (!result.checks.length) return null;
  return <>
    <h2 className="text-[15px] font-semibold">{weaknesses.length > 1 ? "Your main weaknesses" : "Your main weakness"}</h2>
    {weaknesses.length ? <ol className="mt-3 space-y-3">{weaknesses.map((item) => <li key={item.id}>
      <p className="text-[14px] font-medium leading-snug">{item.issue}</p>
      <p className="mt-1 text-[12px] leading-relaxed text-fg-muted">{item.evidence}</p>
    </li>)}</ol> : <p className="mt-2 text-[13px] leading-relaxed text-fg-muted">No clear weakness in the checks we can measure.</p>}
  </>;
}

/** The reasoning behind a line, folded under it. */
function Why({ children }: { children: ReactNode }) {
  return <details className="mt-1 text-[12px] leading-relaxed text-fg-muted">
    <summary className="min-h-9 cursor-pointer py-2 font-medium text-accent">Why</summary>
    {children}
  </details>;
}
function DrillList({ drills }: { drills: DrillPick[] }) {
  return <ol className="mt-3 space-y-4">{drills.map(({ drill, why, dose }, index) => <li key={drill.id} className="border-t border-border pt-4 first:border-0 first:pt-0">
    <p className="text-[14px] font-semibold leading-snug">{drills.length > 1 ? <span className="text-fg-subtle">{index + 1}. </span> : null}{drill.name}</p>
    <p className="mt-1 text-[12px] text-fg-subtle">{dose ?? `${drill.recommended_reps} reps · ${drill.recommended_duration} min`}
      {drill.equipment_required.length ? ` · needs ${list.format(drill.equipment_required)}` : ""}</p>
    <details className="mt-1 text-[13px] leading-relaxed">
      <summary className="min-h-9 cursor-pointer py-2 font-medium text-accent">How to do it</summary>
      <p className="text-fg-muted">{why ?? drill.description}</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">{drill.instructions.map((step) => <li key={step}>{step}</li>)}</ol>
    </details>
    <Link href={drillHref(drill.id)} className="inline-flex min-h-11 items-center text-[13px] font-semibold text-accent underline underline-offset-2">
      Practice this drill
    </Link>
  </li>)}</ol>;
}
