"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { Drill } from "@/types/practice";
import { TEST_GROUPS, practiceTest, type TestGroup } from "@/lib/practice/tests";
import { cn } from "@/lib/utils";
import { Badge, ButtonLink, Card, CardContent, EmptyState, Input } from "@/components/ui/primitives";
import { Disclosure } from "@/components/ui/disclosure";

const GROUP_LABELS: Record<TestGroup, string> = { range: "Range", chipping: "Chipping", putting: "Putting" };

export function DrillLibrary({ drills }: { drills: Drill[] }) {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState<TestGroup | "">("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return drills.filter((drill) => {
      const test = practiceTest(drill.id);
      return test && (!area || test.group === area) && `${drill.name} ${test.focus} ${test.scoring}`.toLowerCase().includes(needle);
    });
  }, [drills, area, query]);

  return (
    <div className="space-y-5">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-fg-subtle" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tests or distances" aria-label="Search tests" className="bg-surface pl-11" />
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Practice area">
        {(["", ...TEST_GROUPS] as const).map((group) => (
          <button key={group} type="button" aria-pressed={area === group} onClick={() => setArea(group)}
            className={cn("dsp min-h-10 rounded-full border-[1.5px] px-4 text-[11px]", area === group ? "border-transparent bg-accent text-accent-fg" : "border-fg bg-transparent text-fg")}>
            {group ? `${GROUP_LABELS[group]} · 10` : "All 30 tests"}
          </button>
        ))}
      </div>
      <p className="text-xs text-fg-subtle">{filtered.length} of 30 tests</p>
      {filtered.length === 0 ? <EmptyState title="No tests match" message="Try another distance or choose all areas." /> : null}
      {TEST_GROUPS.filter((group) => !area || group === area).map((group) => {
        const groupDrills = filtered.filter((drill) => practiceTest(drill.id)!.group === group);
        if (!groupDrills.length) return null;
        return (
          <Disclosure key={group} title={`${GROUP_LABELS[group]} practice tests`} count={groupDrills.length} defaultOpen={Boolean(query.trim() || area)}
            description={group === "putting" ? "9 ten-putt tests + spiral" : group === "chipping" ? "10 tests · 100 attempts" : "10 tests · 100 shots"}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {groupDrills.map((drill) => <DrillCard key={drill.id} drill={drill} />)}
            </div>
          </Disclosure>
        );
      })}
    </div>
  );
}

export function DrillCard({ drill }: { drill: Drill }) {
  const test = practiceTest(drill.id)!;
  return (
    <Card>
      <CardContent className="flex h-full flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold leading-snug">{drill.name}</h3>
          <Badge tone="neutral">{test.kind === "spiral" ? "Until completed" : "10 balls"}</Badge>
        </div>
        <p className="text-xs font-medium text-accent">{test.focus}</p>
        <p className="text-xs leading-relaxed text-fg-muted">{test.scoring}</p>
        <details className="text-xs">
          <summary className="min-h-9 cursor-pointer py-2 font-medium text-accent">How to run it</summary>
          <ol className="list-decimal space-y-2 pl-4 leading-relaxed text-fg-muted">
            {drill.instructions.map((line, index) => <li key={index}>{line}</li>)}
          </ol>
        </details>
        <ButtonLink href={`/practice/tests/${drill.id}`} size="sm" variant="secondary" className="mt-auto">Start test</ButtonLink>
      </CardContent>
    </Card>
  );
}
