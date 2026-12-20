"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";

import { sendFeedbackAction } from "@/app/actions";
import { IDLE } from "@/lib/action-state";
import { FEEDBACK_AREAS, FEEDBACK_KINDS, type FeedbackArea, type FeedbackPlatform } from "@/lib/feedback";
import { Button, Field, GroupLabel, Select, Textarea, chip } from "@/components/ui/primitives";

/** Which app this is, from the same signals as the store-app flag in app/layout.tsx. */
function platform(): FeedbackPlatform {
  const native = (window as { Capacitor?: { getPlatform?: () => string } }).Capacitor?.getPlatform?.();
  if (native === "ios" || native === "android") return native;
  return document.documentElement.hasAttribute("data-store-app") ? "android" : "web";
}

/** Tell the owner what is broken or could be better. Clears itself once sent. */
export function FeedbackForm({ area }: { area?: FeedbackArea }) {
  const [state, action, pending] = useActionState(sendFeedbackAction, IDLE);
  const [kind, setKind] = useState<keyof typeof FEEDBACK_KINDS>("broken");
  const [from, setFrom] = useState<FeedbackPlatform>("web");
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => setFrom(platform()), []);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="flex flex-col gap-4 rounded-[28px] bg-surface p-[18px] shadow-[var(--shadow-card)]">
      <input type="hidden" name="platform" value={from} />
      <input type="hidden" name="kind" value={kind} />
      <div role="radiogroup" aria-label="What kind of feedback" className="flex flex-col gap-2">
        <GroupLabel>What&apos;s this about?</GroupLabel>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(FEEDBACK_KINDS) as (keyof typeof FEEDBACK_KINDS)[]).map((option) => (
            <button key={option} type="button" role="radio" aria-checked={kind === option} onClick={() => setKind(option)} className={chip(kind === option)}>
              {FEEDBACK_KINDS[option]}
            </button>
          ))}
        </div>
      </div>
      <Field label="Which part of the app">
        <Select name="area" defaultValue={area ?? ""} required>
          <option value="" disabled>Choose one</option>
          {(Object.keys(FEEDBACK_AREAS) as FeedbackArea[]).map((option) => (
            <option key={option} value={option}>{FEEDBACK_AREAS[option]}</option>
          ))}
        </Select>
      </Field>
      <Field
        label={kind === "broken" ? "What happened?" : "What would make it better?"}
        hint={kind === "broken" ? "What you tapped, what you expected, and what you saw instead." : "The more specific, the more useful."}
      >
        <Textarea name="message" required minLength={3} maxLength={2000} rows={5} />
      </Field>
      {state.message ? (
        <p role={state.ok ? "status" : "alert"} className={state.ok ? "rounded-2xl bg-good-soft px-3.5 py-2.5 text-[13px] text-accent-strong" : "rounded-2xl bg-bad-soft px-3.5 py-2.5 text-[13px] text-bad"}>
          {state.message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending} className="shadow-[var(--shadow-accent)]">
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        Send to the team
      </Button>
    </form>
  );
}
