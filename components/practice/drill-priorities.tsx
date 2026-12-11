"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { Loader2, Search, Star } from "lucide-react";

import { savePracticePrioritiesAction, type PracticePrioritiesState } from "@/app/actions";
import { AreaIcon, drillArea } from "@/components/practice/drill-picks";
import { Disclosure } from "@/components/ui/disclosure";
import { Button, Input, Select } from "@/components/ui/primitives";
import { GOAL_SHORT, type GoalId } from "@/lib/practice/goals";
import { goalsForDrill, type RankedPracticeDrill } from "@/lib/practice/drill-priorities";
import { drillHref } from "@/lib/practice/recommend";
import { cn } from "@/lib/utils";
import { labelize } from "@/types/golf";

const INITIAL: PracticePrioritiesState = { ok: false };

/**
 * Every practice drill, most needed first, with a star to keep the ones you
 * want more of. Starred drills fill the matching blocks of new sessions.
 */
export function PracticeDrillPriorities({
  drills,
  initialSelected,
}: {
  drills: RankedPracticeDrill[];
  initialSelected: string[];
}) {
  const [state, formAction, pending] = useActionState(savePracticePrioritiesAction, INITIAL);
  const [selected, setSelected] = useState(initialSelected);
  const [query, setQuery] = useState("");
  const [goal, setGoal] = useState<GoalId | "">("");
  const saved = state.drillIds ?? initialSelected;
  const dirty = selected.length !== saved.length || selected.some((id, index) => id !== saved[index]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const priorityOrder = new Map(selected.map((id, index) => [id, index]));
    return drills.filter(({ drill }) =>
      (!goal || goalsForDrill(drill).includes(goal)) &&
      (!needle || `${drill.name} ${drill.description} ${labelize(drill.skill_trained)}`.toLowerCase().includes(needle)),
    ).sort((a, b) => (priorityOrder.get(a.drill.id) ?? selected.length) - (priorityOrder.get(b.drill.id) ?? selected.length));
  }, [drills, goal, query, selected]);

  function toggle(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [id, ...current]);
  }

  const status = pending
    ? "Saving your drills…"
    : state.message && !state.ok
      ? state.message
      : dirty
        ? "Unsaved changes."
        : state.message ?? (selected.length ? `${selected.length} starred` : "Nothing starred yet");

  return (
    <section id="practice-drills" className="scroll-mt-6">
      <Disclosure
        title="Star your drills"
        count={selected.length || undefined}
        description="Starred drills go into your next sessions first."
        defaultOpen={Boolean(query.trim() || goal)}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" aria-hidden />
              <Input aria-label="Search drills" placeholder="Search drills or skills" value={query} onChange={(event) => setQuery(event.target.value)} className="pl-11" />
            </div>
            <Select aria-label="Show drills for one area" value={goal} onChange={(event) => setGoal(event.target.value as GoalId | "")} className="sm:w-44">
              <option value="">All areas</option>
              {Object.entries(GOAL_SHORT).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Select>
          </div>

          <form
            action={formAction}
            className="sticky top-3 z-10 flex items-center justify-between gap-3 rounded-full bg-ink py-1.5 pl-4 pr-1.5 text-white shadow-[var(--shadow-raised)]"
          >
            {/* Hidden fields keep stars through searches and filters. */}
            {selected.map((id) => <input key={id} type="hidden" name="drill_ids" value={id} />)}
            <p role="status" className={cn("min-w-0 truncate text-[13px] font-semibold", state.message && !state.ok && !pending ? "text-[#f2b59b]" : "text-white/85")}>
              {status}
            </p>
            <span className="flex shrink-0 gap-1">
              {selected.length > 0 ? (
                <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setSelected([])} className="h-10 text-white/85 hover:bg-white/10 hover:text-white">
                  Clear
                </Button>
              ) : null}
              <Button type="submit" size="sm" disabled={pending || !dirty} className="h-10 px-4">
                {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
                Save
              </Button>
            </span>
          </form>

          <ul className="flex flex-col gap-2">
            {filtered.map(({ drill, reason, signal }) => {
              const starred = selected.includes(drill.id);
              return (
                <li key={drill.id} className={cn("flex items-center gap-2 rounded-[22px] py-2.5 pl-3 pr-1.5", starred ? "bg-accent-soft" : "bg-surface-2")}>
                  <Link href={drillHref(drill.id)} className="flex min-w-0 flex-1 items-center gap-3 rounded-[18px] py-0.5">
                    <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", reason ? "bg-accent text-white" : "bg-surface text-fg")}>
                      <AreaIcon area={drillArea(drill)} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold leading-snug">{drill.name}</span>
                      <span className="mt-0.5 block text-[12.5px] text-fg-subtle">
                        {drill.recommended_duration} min · {labelize(drill.skill_trained)}
                      </span>
                      {reason ? (
                        <span className="mt-1 block text-[12.5px] leading-snug text-accent-strong">
                          <strong>{signal === "early" ? "Early sign" : "For you"}:</strong> {reason}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                  <button
                    type="button"
                    aria-pressed={starred}
                    aria-label={`Star ${drill.name}`}
                    disabled={pending}
                    onClick={() => toggle(drill.id)}
                    className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-fg/5 disabled:opacity-50"
                  >
                    <Star className={cn("h-5 w-5", starred && "fill-gold text-[#85620a]")} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          {filtered.length === 0 ? (
            <p className="rounded-[22px] bg-surface-2 p-5 text-center text-[14px] text-fg-muted">No drills match. Try another search or choose all areas.</p>
          ) : null}
          <Link href="/practice/drills" className="self-start text-[13px] font-bold text-accent underline underline-offset-2">
            Open the drill library
          </Link>
        </div>
      </Disclosure>
    </section>
  );
}
