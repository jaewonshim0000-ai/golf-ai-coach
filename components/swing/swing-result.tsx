import { Loader2 } from "lucide-react";
import type { SwingFeedbackView } from "@/lib/ai/swing-feedback";
import type { SwingResult } from "@/lib/swing/result";
import type { Drill } from "@/types/practice";
import { Eyebrow } from "@/components/ui/primitives";

const list = new Intl.ListFormat("en", { type: "conjunction" });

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
 * score in a stone circle and what it is made of. With the coach's feedback:
 * its read of the swing, each fault with why it matters and how to fix it,
 * what is working, and the drills it chose.
 * Without it: each weakness the checks found, a tick when nothing is out of
 * band, and the library drills for those checks.
 */
export function SwingResultCard({ result, coach = null, writing = false }: {
  result: SwingResult; coach?: SwingFeedbackView | null; writing?: boolean;
}) {
  const { score, reason, checks, weaknesses } = result;
  const drills: { drill: Drill; why?: string; dose?: string }[] = coach?.drills.length ? coach.drills : result.drills.map((drill) => ({ drill }));
  return (
    <section id="swing-analysis" className="flex scroll-mt-6 flex-col gap-3.5" aria-label="Swing result">
      <div className="flex items-center justify-between gap-3">
        <h2 className="dsp text-[26px] leading-none">What we found</h2>
        <span
          aria-label={score !== null ? `Swing score ${score.toFixed(1)} out of 10` : "No score for this video"}
          className="font-display tabular flex h-[50px] min-w-[50px] items-center justify-center rounded-full bg-surface-2 px-2 text-[20px]"
        >
          {score !== null ? score.toFixed(1) : "—"}
        </span>
      </div>
      {reason || score === null ? (
        <p className="text-[13px] leading-relaxed text-fg-subtle">{reason ?? "Too little of the swing was measured for a score."}</p>
      ) : checks.length ? (
        <p className="text-[12.5px] leading-relaxed text-fg-subtle">Out of 10, from {list.format(checks.map((check) => check.toLowerCase()))}.</p>
      ) : null}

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
                <details className="group rounded-[var(--radius-soft)] bg-surface-2">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-3.5 py-3">
                    <span className="font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-fg text-[15px]">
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
                  <div className="px-4 pb-4 text-[13px] leading-relaxed">
                    {why ? <p className="mb-2">{why}</p> : null}
                    <p className="text-fg-muted">{drill.description}</p>
                    <ol className="mt-2 list-decimal space-y-1 pl-5">
                      {drill.instructions.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    {drill.equipment_required.length ? (
                      <p className="mt-2 text-[12px] text-fg-subtle">Needs {list.format(drill.equipment_required)}</p>
                    ) : null}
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
