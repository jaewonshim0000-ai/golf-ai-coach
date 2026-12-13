"use client";

import { useActionState, useState } from "react";
import { Loader2, Play } from "lucide-react";

import { createPracticeSessionAction } from "@/app/actions";
import { IDLE } from "@/lib/action-state";
import { GOAL_SHORT, type GoalId } from "@/lib/practice/goals";
import { PLAN_LENGTHS, type PlanLength } from "@/lib/practice/plan";
import { PRACTICE_BLOCK_LABELS, type PracticeBlock } from "@/types/practice";
import { cn } from "@/lib/utils";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Field, Input } from "@/components/ui/primitives";
import { Disclosure } from "@/components/ui/disclosure";
import { useLocalDay } from "@/components/ui/local-date";

export type PlanPreview = {
  title: string;
  blocks: { block: PracticeBlock; duration: number; name: string; objective: string; prioritized?: boolean; focus?: boolean }[];
};

/** Goal and length in, the whole plan shown before it starts. */
export function SessionBuilder({
  goals,
  recommended,
  initialGoal,
  initialMinutes,
  previews,
  bands,
  yardages = {},
  priorityNames,
  focus = null,
}: {
  goals: GoalId[];
  recommended: GoalId;
  initialGoal: GoalId;
  /** Where the length starts: the player's usual session, from their profile. */
  initialMinutes: PlanLength;
  /** Keyed `${minutes}:${goal}`, built on the server. */
  previews: Record<string, PlanPreview>;
  /** Today's band per goal, earned from the last test. */
  bands: Partial<Record<GoalId, string>>;
  /** The yardage band each goal's plan works at, when the rounds show one. */
  yardages?: Partial<Record<GoalId, string>>;
  priorityNames: string[];
  /** The drill the player came here for; the plan keeps it whenever the goal fits. */
  focus?: { id: string; name: string } | null;
}) {
  const [state, formAction, pending] = useActionState(createPracticeSessionAction, IDLE);
  const [goal, setGoal] = useState<GoalId>(initialGoal);
  const [minutes, setMinutes] = useState<PlanLength>(initialMinutes);
  const preview = previews[`${minutes}:${goal}`];
  const today = useLocalDay();

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="scheduled_for" value={today} />
      {focus ? <input type="hidden" name="focus" value={focus.id} /> : null}
      {yardages[goal] ? <input type="hidden" name="band" value={yardages[goal]} /> : null}
      <Card>
        <CardHeader>
          <CardTitle>What are you working on?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {focus ? (
            <p className="rounded-xl bg-info-soft px-3.5 py-3 text-[13px] leading-relaxed">
              {preview?.blocks.some((block) => block.focus) ? (
                <><strong>{focus.name}</strong> is in this plan.</>
              ) : (
                <><strong>{focus.name}</strong> doesn&apos;t train this goal. Pick its goal again to keep it in the plan.</>
              )}
            </p>
          ) : null}
          {priorityNames.length > 0 ? (
            <p className="rounded-xl bg-accent-soft px-3.5 py-3 text-[12px] leading-relaxed text-fg-muted">
              Your saved drills are preferred in matching work blocks: {priorityNames.slice(0, 3).join(", ")}
              {priorityNames.length > 3 ? ` and ${priorityNames.length - 3} more` : ""}.
              {" "}Choose 30 or 60 minutes for extra drill work; 15 minutes covers the warm-up and test.
            </p>
          ) : null}
          <fieldset>
            <legend className="dsp mb-2 text-[10px] tracking-[0.15em] text-fg-subtle">Goal</legend>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
              {goals.map((id) => (
                <label key={id} className="relative">
                  <input
                    type="radio"
                    name="goal"
                    value={id}
                    checked={goal === id}
                    onChange={() => setGoal(id)}
                    className="peer sr-only"
                  />
                  <span className="flex h-full cursor-pointer flex-col rounded-xl border border-border-strong bg-surface-2 px-3 py-2.5 text-[13px] font-medium transition-colors peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                    {GOAL_SHORT[id]}
                    <span className="mt-0.5 text-[10.5px] font-normal text-fg-subtle">
                      {id === recommended ? "Suggested focus" : bands[id] ?? "Made putts"}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="dsp mb-2 text-[10px] tracking-[0.15em] text-fg-subtle">Time</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {PLAN_LENGTHS.map((length) => (
                <label key={length}>
                  <input
                    type="radio"
                    name="minutes"
                    value={length}
                    checked={minutes === length}
                    onChange={() => setMinutes(length)}
                    className="peer sr-only"
                  />
                  <span className="block cursor-pointer rounded-xl border border-border-strong bg-surface-2 py-2.5 text-center text-[13px] font-medium transition-colors peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                    {length} min
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Location (optional)">
            <Input name="location" maxLength={90} placeholder="Range or practice green" />
          </Field>
        </CardContent>
      </Card>

      {preview ? (
        <Disclosure title={preview.title.replace(/^./, (c) => c.toUpperCase())} count={preview.blocks.length} description="The blocks this plan will run, in order." defaultOpen>
            <ol className="space-y-2.5">
              {preview.blocks.map((block, index) => (
                <li key={index} className="flex gap-3">
                  <span
                    className={cn(
                      "tabular mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                      block.block === "skill" ? "bg-accent text-white" : "bg-surface-2 text-fg-muted",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium">
                      {PRACTICE_BLOCK_LABELS[block.block]}
                      {block.block === "skill" ? " · test" : ""}
                      <span className="tabular font-normal text-fg-subtle"> · {block.duration} min</span>
                    </span>
                    <span className="block text-[12px] text-fg-muted">
                      {block.name} — {block.objective}
                    </span>
                    {block.focus ? <Badge tone="info" className="mt-1">Your drill</Badge> : block.prioritized ? <Badge tone="accent" className="mt-1">Your priority</Badge> : null}
                  </span>
                </li>
              ))}
            </ol>
        </Disclosure>
      ) : null}

      {state.message ? (
        <p role="alert" className="text-sm text-bad">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
        Start {minutes}-minute plan
      </Button>
    </form>
  );
}
