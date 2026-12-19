"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";

import { IDLE, type ActionState } from "@/lib/action-state";
import type { PlayerProfile } from "@/types/player";
import { GOALS, GOAL_LABELS, PRACTICE_FACILITIES } from "@/types/player";
import {
  CLUBS,
  CLUB_LABELS,
  DOMINANT_HANDS,
  EXPERIENCE_LEVELS,
  MISS_DIRECTIONS,
  SWING_PATTERNS,
  labelize,
} from "@/types/golf";
import { cn } from "@/lib/utils";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  Input,
  Select,
} from "@/components/ui/primitives";

/**
 * The profile page's form, every section at once; one submit carries the
 * whole profile. First-run setup asks the same things one question at a time
 * in components/onboarding/onboarding-flow.tsx.
 */

const DEFAULT_BAG = [
  "driver", "3_wood", "4_hybrid", "5_iron", "6_iron", "7_iron", "8_iron",
  "9_iron", "pw", "gw", "sw", "putter",
];

export function ProfileForm({
  profile,
  action,
  submitLabel = "Save profile",
}: {
  profile: PlayerProfile | null;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, IDLE);
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errors = { ...clientErrors, ...(state.errors ?? {}) };

  function revealField(name: string) {
    const field = formRef.current?.querySelector<HTMLElement>(`[name="${CSS.escape(name)}"]`);
    requestAnimationFrame(() => field?.focus());
  }

  useEffect(() => {
    const field = Object.keys(state.errors ?? {})[0];
    if (field) revealField(field);
  }, [state.errors]);
  useEffect(() => { if (state.ok) setDirty(false); }, [state]);

  function validateName(): boolean {
    const name = formRef.current?.elements.namedItem("display_name") as HTMLInputElement | null;
    if (name?.value.trim()) {
      setClientErrors((current) => {
        const { display_name: _displayName, ...rest } = current;
        return rest;
      });
      return true;
    }
    setClientErrors((current) => ({ ...current, display_name: "Name is required" }));
    revealField("display_name");
    return false;
  }

  return (
    <form
      ref={formRef}
      className="space-y-5"
      noValidate
      onChange={() => setDirty(true)}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || !validateName()) return;
        // Dispatch manually so a validation failure does not trigger React's
        // automatic reset of uncontrolled form fields.
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <Card className="sticky top-3 z-20">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><CardTitle>Profile settings</CardTitle><p className="mt-1 text-[12px] text-fg-muted">{pending ? "Saving your changes…" : dirty ? "You have unsaved changes." : "Edit any field, then save."}</p></div>
          <Button type="submit" size="sm" disabled={pending || (!dirty && Boolean(profile))}>{pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}{pending ? "Saving…" : submitLabel}</Button>
        </CardContent>
        {state.message && (!state.ok || !dirty) ? <p role="status" className={cn("px-4 pb-3 text-[12px]", state.ok ? "text-good" : "text-bad")}>{state.message}</p> : null}
      </Card>

      <ProfileSection title="About you" uses={USES.player} disabled={pending}>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={errors.display_name}>
            <Input
              name="display_name"
              defaultValue={profile?.display_name ?? ""}
              required
              maxLength={80}
              placeholder="Alex Mercer"
            />
          </Field>
          <Field label="Handicap index" hint="Leave blank if you don't have one" error={errors.handicap_index}>
            <Input
              name="handicap_index"
              type="number"
              step="0.1"
              min={-10}
              max={54}
              defaultValue={profile?.handicap_index ?? ""}
              placeholder="11.8"
            />
          </Field>
          <Field label="Experience" error={errors.experience_level}>
            <Select name="experience_level" defaultValue={profile?.experience_level ?? "intermediate"}>
              {EXPERIENCE_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {labelize(level)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Handed" error={errors.dominant_hand}>
            <Select name="dominant_hand" defaultValue={profile?.dominant_hand ?? "right"}>
              {DOMINANT_HANDS.map((hand) => (
                <option key={hand} value={hand}>
                  {labelize(hand)}-handed
                </option>
              ))}
            </Select>
          </Field>
        </CardContent>
      </ProfileSection>

      <ProfileSection title="Your golf game" uses={USES.game} disabled={pending}>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Typical score" hint="18 holes" error={errors.typical_score}>
            <Input
              name="typical_score"
              type="number"
              min={50}
              max={200}
              defaultValue={profile?.typical_score ?? ""}
              placeholder="85"
            />
          </Field>
          <Field label="Average driver distance" hint="Total, in yards" error={errors.average_driver_distance}>
            <Input
              name="average_driver_distance"
              type="number"
              min={80}
              max={400}
              defaultValue={profile?.average_driver_distance ?? ""}
              placeholder="250"
            />
          </Field>
          <Field label="Typical ball flight" error={errors.swing_pattern}>
            <Select name="swing_pattern" defaultValue={profile?.swing_pattern ?? "unknown"}>
              {SWING_PATTERNS.map((pattern) => (
                <option key={pattern} value={pattern}>
                  {labelize(pattern)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Common miss" error={errors.common_miss}>
            <Select name="common_miss" defaultValue={profile?.common_miss ?? ""}>
              <option value="">Not sure</option>
              {MISS_DIRECTIONS.map((miss) => (
                <option key={miss} value={miss}>
                  {labelize(miss)}
                </option>
              ))}
            </Select>
          </Field>
        </CardContent>
      </ProfileSection>

      <ProfileSection title="Goals" uses={USES.goals} disabled={pending}>
        <CardContent className="space-y-4">
          <Field label="Primary goal" error={errors.primary_goal}>
            <Select name="primary_goal" defaultValue={profile?.primary_goal ?? "lower_handicap"}>
              {GOALS.map((goal) => (
                <option key={goal} value={goal}>
                  {GOAL_LABELS[goal]}
                </option>
              ))}
            </Select>
          </Field>
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-fg-muted">
              Secondary goals (up to 4)
            </legend>
            <div className="flex flex-wrap gap-2">
              {GOALS.map((goal) => (
                <CheckChip
                  key={goal}
                  name="secondary_goals"
                  value={goal}
                  label={GOAL_LABELS[goal]}
                  defaultChecked={profile?.secondary_goals.includes(goal) ?? false}
                />
              ))}
            </div>
          </fieldset>
          {errors.secondary_goals ? <p role="alert" className="mt-2 text-xs text-bad">{errors.secondary_goals}</p> : null}
        </CardContent>
      </ProfileSection>

      <ProfileSection title="Practice preferences" uses={USES.practice} disabled={pending}>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Practice days per week" error={errors.practice_days_per_week}>
              <Input
                name="practice_days_per_week"
                type="number"
                min={0}
                max={7}
                defaultValue={profile?.practice_days_per_week ?? 3}
                required
              />
            </Field>
            <Field label="Typical session length" hint="Minutes" error={errors.typical_practice_duration}>
              <Input
                name="typical_practice_duration"
                type="number"
                min={10}
                max={240}
                step={5}
                defaultValue={profile?.typical_practice_duration ?? 45}
                required
              />
            </Field>
          </div>

          <fieldset>
            <legend className="mb-2 text-xs font-medium text-fg-muted">What do you have access to?</legend>
            <div className="flex flex-wrap gap-2">
              {PRACTICE_FACILITIES.map((facility) => (
                <CheckChip
                  key={facility}
                  name="facilities"
                  value={facility}
                  label={labelize(facility)}
                  defaultChecked={profile?.facilities.includes(facility) ?? facility === "range"}
                />
              ))}
            </div>
          </fieldset>

          {errors.facilities ? <p role="alert" className="text-xs text-bad">{errors.facilities}</p> : null}
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-fg-muted">What&apos;s in the bag?</legend>
            <div className="flex flex-wrap gap-2">
              {CLUBS.map((club) => (
                <CheckChip
                  key={club}
                  name="bag"
                  value={club}
                  label={CLUB_LABELS[club]}
                  defaultChecked={profile ? profile.bag.includes(club) : DEFAULT_BAG.includes(club)}
                />
              ))}
            </div>
          </fieldset>
          {errors.bag ? <p role="alert" className="mt-2 text-xs text-bad">{errors.bag}</p> : null}
        </CardContent>
      </ProfileSection>

    </form>
  );
}

/** Each section says what it changes in the app. */
const USES = {
  player: "Your handicap sets the benchmark your stats and strokes gained are compared with. Ask coach reads the rest.",
  game: "Ask coach reads these to fit its answers to your game.",
  goals: "Your goals decide which weaknesses rise to the top of your priorities.",
  practice: "Session length is where Build a session starts, and days a week is your practice target. Recording a swing offers just the clubs in your bag. Ask coach knows where you can practice and what you carry.",
};

function ProfileSection({ title, uses, disabled, children }: {
  title: string; uses: string; disabled: boolean; children: ReactNode;
}) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle><p className="mt-1 text-[12px] leading-relaxed text-fg-muted">{uses}</p></CardHeader>
    <fieldset disabled={disabled} className="min-w-0 border-0 p-0">{children}</fieldset></Card>;
}

function CheckChip({
  name,
  value,
  label,
  defaultChecked,
}: {
  name: string;
  value: string;
  label: string;
  defaultChecked: boolean;
}) {
  const [checked, setChecked] = useState(defaultChecked);
  return (
    <label className="cursor-pointer">
      <input
        type="checkbox"
        name={name}
        value={value}
        checked={checked}
        onChange={(e) => setChecked(e.target.checked)}
        className="peer sr-only"
      />
      <Badge
        tone={checked ? "accent" : "neutral"}
        className={cn(
          "gap-1 border px-3 py-1 text-xs peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent",
          checked ? "border-accent" : "border-dashed border-border-strong text-fg-subtle",
        )}
      >
        {checked ? <Check className="h-3 w-3" aria-hidden /> : null}
        {label}
      </Badge>
    </label>
  );
}
