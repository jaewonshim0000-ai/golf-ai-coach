"use client";

import { useActionState, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, Sparkles } from "lucide-react";

import { changeDrillAction, makeDrillAction, type DrillFormState } from "@/app/personal-drill-actions";
import { Button, Field, Select, Textarea, chip } from "@/components/ui/primitives";
import { DIFFICULTY_LABELS, DRILL_AREAS, DRILL_AREA_LABELS, DRILL_PLACES, PLACE_LABELS } from "@/lib/practice/personal-drill";
import { DIFFICULTIES, type Difficulty } from "@/types/practice";

const IDLE: DrillFormState = { error: null };

/** The coach takes about a minute; say so while the button waits. */
function Submit({ children, working }: { children: React.ReactNode; working: string }) {
  const { pending } = useFormStatus();
  return (
    <div className="space-y-2">
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
        {pending ? "Designing…" : children}
      </Button>
      {pending ? <p role="status" className="text-[13px] leading-relaxed text-fg-muted">{working}</p> : null}
    </div>
  );
}

/** Tapping a suggestion writes it into the box, where it can still be edited. */
function Suggestions({ items, into }: { items: string[]; into: React.RefObject<HTMLTextAreaElement | null> }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          className={chip(false, "text-[12.5px]")}
          onClick={() => {
            if (!into.current) return;
            into.current.value = item;
            into.current.focus();
          }}
        >
          {item}
        </button>
      ))}
    </div>
  );
}

function Problem({ state }: { state: DrillFormState }) {
  return state.error ? <p role="alert" className="rounded-lg bg-bad-soft p-3 text-sm text-bad">{state.error}</p> : null;
}

/** How hard the drill should be, as big taps rather than a menu: the choice people most need to see. */
function DifficultyChoice({ initial }: { initial: Difficulty | null }) {
  const options: { value: Difficulty | ""; name: string; hint: string }[] = [
    { value: "", name: "Coach's choice", hint: "Pitched from your results" },
    ...DIFFICULTIES.map((value) => ({ value, ...DIFFICULTY_LABELS[value] })),
  ];
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-semibold">How hard?</legend>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {options.map(({ value, name, hint }) => (
          <label key={value || "coach"}>
            <input type="radio" name="difficulty" value={value} defaultChecked={(initial ?? "") === value} className="peer sr-only" />
            <span className="flex h-full cursor-pointer flex-col rounded-xl border border-border-strong bg-surface-2 px-3 py-2.5 text-[13px] font-semibold transition-colors peer-checked:border-accent peer-checked:bg-accent-soft peer-focus-visible:ring-2 peer-focus-visible:ring-accent">
              {name}
              <span className="mt-0.5 text-[11px] font-normal leading-snug text-fg-subtle">{hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** "Make my own drill": what they want, and optionally how hard, where, how long and which part of the game. */
export function MakeDrillForm({ suggestions, left, difficulty = null }: { suggestions: string[]; left: number | null; difficulty?: Difficulty | null }) {
  const [state, action] = useActionState(makeDrillAction, IDLE);
  const ask = useRef<HTMLTextAreaElement>(null);
  return (
    <form action={action} className="space-y-4">
      <Field label="What do you want to work on?" hint="Anything: a miss you keep hitting, a shot you fear, a goal, how you like to practice. Or leave it empty and the coach picks from your data.">
        <Textarea ref={ask} name="ask" maxLength={500} rows={3} placeholder="My chips from tight lies keep coming out thin" />
      </Field>
      {suggestions.length ? <Suggestions items={suggestions} into={ask} /> : null}
      <DifficultyChoice initial={difficulty} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Part of the game">
          <Select name="area" defaultValue="">
            <option value="">Coach&apos;s choice</option>
            {DRILL_AREAS.map((area) => <option key={area} value={area}>{DRILL_AREA_LABELS[area]}</option>)}
          </Select>
        </Field>
        <Field label="Where">
          <Select name="where" defaultValue="">
            <option value="">Coach&apos;s choice</option>
            {DRILL_PLACES.map((place) => <option key={place} value={place}>{PLACE_LABELS[place]}</option>)}
          </Select>
        </Field>
        <Field label="Time">
          <Select name="minutes" defaultValue="">
            <option value="">Coach&apos;s choice</option>
            {[10, 15, 20, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
          </Select>
        </Field>
      </div>
      <Problem state={state} />
      <Submit working="Your coach is reading your rounds, swings and practice and designing a drill just for you. This takes about a minute; keep this page open.">
        Make my drill
      </Submit>
      {left !== null ? (
        <p className="text-[12px] text-fg-subtle">Uses 1 of the {left} personal drill{left === 1 ? "" : "s"} you have left this month.</p>
      ) : null}
    </form>
  );
}

const CHANGES = ["Make it easier", "Make it harder", "Make it shorter", "I don't have alignment sticks", "Make it for at home", "Add more pressure"];

/** "Change this drill": the coach rewrites it, keeping what they didn't ask to change. */
export function ChangeDrillForm({ id, left }: { id: string; left: number | null }) {
  const [state, action] = useActionState(changeDrillAction, IDLE);
  const change = useRef<HTMLTextAreaElement>(null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <Field label="What should change?">
        <Textarea ref={change} name="change" required minLength={2} maxLength={400} rows={2} placeholder="Too easy: I passed it three times in a row" />
      </Field>
      <Suggestions items={CHANGES} into={change} />
      <Problem state={state} />
      <Submit working="Your coach is rewriting this drill with your change. This takes about a minute; keep this page open.">
        Change my drill
      </Submit>
      {left !== null ? (
        <p className="text-[12px] text-fg-subtle">A change uses 1 of the {left} personal drill{left === 1 ? "" : "s"} you have left this month.</p>
      ) : null}
    </form>
  );
}
