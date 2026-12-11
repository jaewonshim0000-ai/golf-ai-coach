import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { SwingFeedbackView } from "@/lib/ai/swing-feedback";
import type { SwingResult } from "@/lib/swing/result";
import type { Drill } from "@/types/practice";
import { Eyebrow } from "@/components/ui/primitives";
import { drillHref } from "@/lib/practice/recommend";
import { cn } from "@/lib/utils";

const list = new Intl.ListFormat("en", { type: "conjunction" });

/** The score as a ring filling toward 10, the number in the middle. */
function ScoreRing({ score }: { score: number | null }) {
  const full = 2 * Math.PI * 38;
  return (
    <div
      role="img"
      aria-label={score !== null ? `Swing score ${score.toFixed(1)} out of 10` : "No score for this video"}
      className="relative h-[92px] w-[92px] shrink-0"
    >
      <svg width="92" height="92" viewBox="0 0 92 92" aria-hidden className="absolute inset-0 -rotate-90">
        <circle cx="46" cy="46" r="38" fill="none" stroke="var(--c-surface-2)" strokeWidth="9" />
        {score !== null && score > 0 ? (
          <circle
            className="ring-wind"
            cx="46"
            cy="46"
            r="38"
            fill="none"
            stroke="var(--c-accent)"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={full}
            strokeDashoffset={full * (1 - Math.min(10, score) / 10)}
            style={{ "--ring-full": full } as React.CSSProperties}
          />
        ) : null}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-display tabular text-[30px]">{score !== null ? score.toFixed(1) : "—"}</span>
        <span className="mt-0.5 text-[10px] font-bold text-fg-subtle">/ 10</span>
      </span>
    </div>
  );
}

const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className="shrink-0 text-fg-subtle transition-transform group-open:rotate-180">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

const Tick = () => (
  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-strong" aria-hidden>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  </span>
);

const Warning = () => (
  <span className="font-display flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-warn-soft text-[18px] text-warn" aria-hidden>
    !
  </span>
);

/**
 * What a player sees after an analysis, as the design's "What we found": the
 * score as a ring beside what it is made of and how it moved since the last
 * swing. With the coach's feedback: its read of the swing, each fault with why
 * it matters and how to fix it, what is working, and the drills it chose.
 * Without it: each weakness the checks found, a tick when nothing is out of
 * band, and the library drills for those checks.
 */
export function SwingResultCard({ result, change = null, coach = null, writing = false }: {
  result: SwingResult; change?: number | null; coach?: SwingFeedbackView | null; writing?: boolean;
}) {
  const { score, reason, checks, weaknesses } = result;
  const drills: { drill: Drill; why?: string; dose?: string }[] = coach?.drills.length ? coach.drills : result.drills.map((drill) => ({ drill }));
  return (
    <section id="swing-analysis" className="flex scroll-mt-6 flex-col gap-3.5" aria-label="Swing result">
      <div className="flex items-center gap-4">
        <ScoreRing score={score} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className="dsp text-[26px] leading-none">What we found</h2>
          {reason || score === null ? (
            <p className="text-[12.5px] leading-[1.45] text-fg-subtle">{reason ?? "Too little of the swing was measured for a score."}</p>
          ) : checks.length ? (
            <p className="text-[12.5px] leading-[1.45] text-fg-subtle">Out of 10, from {list.format(checks.map((check) => check.toLowerCase()))}.</p>
          ) : null}
          {change !== null && Math.abs(change) >= 0.05 ? (
            <span
              className={cn(
                "inline-flex h-[26px] items-center self-start rounded-full px-2.5 text-[11px] font-bold",
                change > 0 ? "bg-accent-soft text-accent-strong" : "bg-bad-soft text-bad",
              )}
            >
              {change > 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)} on your last swing
            </span>
          ) : null}
        </div>
      </div>

      {writing ? (
        <p role="status" className="flex items-center gap-2 text-[12.5px] text-fg-subtle">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Your coach is looking at your swing…
        </p>
      ) : null}

      {coach ? (
        <div className="flex flex-col gap-1.5 rounded-[var(--radius-soft)] bg-surface-2 p-4">
          <Eyebrow className="flex items-center gap-1.5">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden className="text-gold">
              <path d="M12 2.5l2.1 6.4 6.4 2.1-6.4 2.1L12 19.5l-2.1-6.4L3.5 11l6.4-2.1z" />
            </svg>
            Your coach
          </Eyebrow>
          <p className="text-[14px] leading-relaxed">{coach.summary}</p>
        </div>
      ) : null}

      {coach ? (
        <ul className="flex flex-col gap-2">
          {coach.priorities.map((item, index) => (
            <li key={item.title}>
              <details open={index === 0} className="group rounded-[var(--radius-soft)] bg-surface-2">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-3 [&::-webkit-details-marker]:hidden">
                  <Warning />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold leading-snug">{item.title}</span>
                    <span className="mt-0.5 block text-[12.5px] leading-snug text-fg-subtle">{item.evidence}</span>
                  </span>
                  <Chevron />
                </summary>
                <div className="pb-4 pl-[66px] pr-4 text-[13px] leading-normal text-fg-muted">
                  <p>{item.why}</p>
                  <ol className="mt-2 list-decimal space-y-1 pl-5">
                    {item.fix.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              </details>
            </li>
          ))}
          {coach.strengths.map((strength) => (
            <li key={strength} className="flex items-center gap-3 px-3.5 py-1">
              <Tick />
              <span className="min-w-0 flex-1 text-[14px] leading-snug">{strength}</span>
            </li>
          ))}
        </ul>
      ) : checks.length ? (
        <ul className="flex flex-col gap-3">
          {weaknesses.map((item) => (
            <li key={item.id} className="flex items-center gap-3">
              <Warning />
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold leading-snug">{item.issue}</span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-fg-subtle">{item.evidence}</span>
              </span>
              {drills.length ? (
                <a href="#swing-drills" className="press dsp inline-flex h-9 shrink-0 items-center rounded-full border-[1.5px] border-fg px-3.5 text-[11px]">
                  Drill
                </a>
              ) : null}
            </li>
          ))}
          {weaknesses.length === 0 ? (
            <li className="flex items-center gap-3">
              <Tick />
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">Everything we measure is in band</span>
                <span className="mt-0.5 block text-[12.5px] text-fg-subtle">No clear weakness in the checks we can see.</span>
              </span>
            </li>
          ) : null}
        </ul>
      ) : null}

      {drills.length ? (
        <section id="swing-drills" className="mt-2 flex scroll-mt-6 flex-col gap-2.5">
          <h3 className="dsp text-[22px] leading-none">{(coach ? coach.priorities.length : weaknesses.length) ? "Drills to fix it" : "Drills to keep it sharp"}</h3>
          <ol className="flex flex-col gap-2">
            {drills.map(({ drill, why, dose }, index) => (
              <li key={drill.id}>
                <details open={index === 0} className="group rounded-[var(--radius-soft)] bg-surface-2">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-3 [&::-webkit-details-marker]:hidden">
                    <span
                      className={cn(
                        "font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px]",
                        index === 0 ? "bg-accent text-white" : "border-[1.5px] border-fg",
                      )}
                    >
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold leading-snug">{drill.name}</span>
                      <span className="block text-[12px] text-fg-subtle">
                        {dose ?? `${drill.recommended_reps} reps · ${drill.recommended_duration} min`}
                      </span>
                    </span>
                    <Chevron />
                  </summary>
                  <div className="pb-4 pl-[62px] pr-4 text-[13px] leading-normal text-fg-muted">
                    {why ? <p className="mb-2 text-fg">{why}</p> : null}
                    <p>{drill.description}</p>
                    <ol className="mt-2 list-decimal space-y-1 pl-5">
                      {drill.instructions.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    {drill.equipment_required.length ? (
                      <p className="mt-2 text-[12px] text-fg-subtle">Needs {list.format(drill.equipment_required)}</p>
                    ) : null}
                    <Link href={drillHref(drill.id)} className="mt-3 inline-flex min-h-11 items-center gap-1 text-[13px] font-bold text-accent underline underline-offset-2">
                      Open this drill in Practice
                    </Link>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </section>
  );
}
