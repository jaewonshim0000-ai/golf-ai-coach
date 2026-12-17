"use client";

import { useActionState, useMemo, useState } from "react";
import { Loader2, Play } from "lucide-react";

import { createPracticeSessionAction } from "@/app/actions";
import { IDLE } from "@/lib/action-state";
import { GOAL_SHORT, type GoalId } from "@/lib/practice/goals";
import { PLAN_LENGTHS, buildPlan, type PlanLength } from "@/lib/practice/plan";
import { DRILLS_BY_ID } from "@/lib/seed/drills";
import { PRACTICE_BLOCK_LABELS, type Drill } from "@/types/practice";
import { cn } from "@/lib/utils";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Field, Input } from "@/components/ui/primitives";
import { Disclosure } from "@/components/ui/disclosure";
import { useLocalDay } from "@/components/ui/local-date";

const list = new Intl.ListFormat("en", { type: "conjunction" });

/** Goal, length and the player's own drills in, the whole plan shown before it starts. */
export function SessionBuilder({
  goals,
  recommended,
  initialGoal,
  initialMinutes,
  lastOffsets,
  bands,
  yardages = {},
  priorities,
  focus = null,
  mine = [],
  initialMine = [],
}: {
  goals: GoalId[];
  recommended: GoalId;
  initialGoal: GoalId;
  /** Where the length starts: the player's usual session, from their profile. */
  initialMinutes: PlanLength;
  /** Each goal's last test, which sets today's band. The server builds the same plan from it. */
  lastOffsets: Partial<Record<GoalId, number[] | null>>;
  /** Today's band per goal, earned from the last test. */
  bands: Partial<Record<GoalId, string>>;
  /** The yardage band each goal's plan works at, when the rounds show one. */
  yardages?: Partial<Record<GoalId, string>>;
  /** The player's saved practice priorities, most needed first. */
  priorities: Drill[];
  /** The library drill the player came here for; the plan keeps it whenever the goal fits. */
  focus?: Drill | null;
  /** A Pro player's own drills, newest first; empty for everyone else. */
  mine?: Drill[];
  /** The own drill the player came here for, ticked to start with. */
  initialMine?: string[];
}) {
  const [state, formAction, pending] = useActionState(createPracticeSessionAction, IDLE);
  const [goal, setGoal] = useState<GoalId>(initialGoal);
  const [minutes, setMinutes] = useState<PlanLength>(initialMinutes);
  const [chosen, setChosen] = useState<string[]>(initialMine);
  const today = useLocalDay();
  // In the same order as the form sends them, so the saved plan matches this one.
  const wanted = useMemo(() => [...(focus ? [focus] : []), ...mine.filter((drill) => chosen.includes(drill.id))], [focus, mine, chosen]);
  const plan = useMemo(
    () => buildPlan(minutes, goal, lastOffsets[goal], priorities.map((drill) => drill.id), wanted, yardages[goal]),
    [minutes, goal, lastOffsets, priorities, wanted, yardages],
  );
  const name = (id: string) => (wanted.find((drill) => drill.id === id) ?? DRILLS_BY_ID.get(id))?.name ?? id;
  const inPlan = wanted.filter((drill) => plan.items.some((item) => item.drill_id === drill.id));
  const noRoom = wanted.filter((drill) => drill !== focus && !inPlan.includes(drill));
  const priorityNames = priorities.map((drill) => drill.name);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="scheduled_for" value={today} />
      {focus ? <input type="hidden" name="focus" value={focus.id} /> : null}
      {mine.filter((drill) => chosen.includes(drill.id)).map((drill) => <input key={drill.id} type="hidden" name="focus" value={drill.id} />)}
      {yardages[goal] ? <input type="hidden" name="band" value={yardages[goal]} /> : null}
      <Card>
        <CardHeader>
          <CardTitle>What are you working on?</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {wanted.length > 0 ? (
            <p className="rounded-xl bg-info-soft px-3.5 py-3 text-[13px] leading-relaxed">
              {inPlan.length > 0 ? (
                <><strong>{list.format(inPlan.map((drill) => drill.name))}</strong> {inPlan.length === 1 ? "is" : "are"} in this plan. </>
              ) : null}
              {focus && !inPlan.includes(focus) ? (
                <><strong>{focus.name}</strong> doesn&apos;t train this goal. Pick its goal again to keep it in the plan. </>
              ) : null}
              {noRoom.length > 0 ? (
                <>No room for <strong>{list.format(noRoom.map((drill) => drill.name))}</strong> in a {minutes}-minute plan.{minutes < 60 ? " A longer plan has more blocks." : ""}</>
              ) : null}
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
          {mine.length > 0 ? (
            <fieldset>
              <legend className="dsp mb-2 text-[10px] tracking-[0.15em] text-fg-subtle">Your drills</legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {mine.map((drill) => (
                  <label key={drill.id}>
                    <input
                      type="checkbox"
                      checked={chosen.includes(drill.id)}
                      onChange={() => setChosen((now) => now.includes(drill.id) ? now.filter((id) => id !== drill.id) : [...now, drill.id])}
                      className="peer sr-only"
                    />
                    <span className="flex h-full cursor-pointer flex-col rounded-xl border border-border-strong bg-surface-2 px-3 py-2.5 text-[13px] font-medium transition-colors peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
                      {drill.name}
                      <span className="mt-0.5 text-[10.5px] font-normal text-fg-subtle">{drill.recommended_duration} min · {drill.recommended_reps} reps</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          <Field label="Location (optional)">
            <Input name="location" maxLength={90} placeholder="Range or practice green" />
          </Field>
        </CardContent>
      </Card>

      <Disclosure title={plan.title.replace(/^./, (c) => c.toUpperCase())} count={plan.items.length} description="The blocks this plan will run, in order." defaultOpen>
            <ol className="space-y-2.5">
              {plan.items.map((block, index) => (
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
                      {name(block.drill_id)} — {block.objective}
                    </span>
                    {wanted.some((drill) => drill.id === block.drill_id) ? <Badge tone="info" className="mt-1">Your drill</Badge> :
                      priorities.some((drill) => drill.id === block.drill_id) ? <Badge tone="accent" className="mt-1">Your priority</Badge> : null}
                  </span>
                </li>
              ))}
            </ol>
      </Disclosure>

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
