import Link from "next/link";
import { Brain, TrendingDown, TrendingUp } from "lucide-react";

import type { Weakness } from "@/types/analytics";
import { SG_CATEGORIES, SG_CATEGORY_LABELS } from "@/types/golf";
import type { Baseline } from "@/lib/golf/baselines";
import type { PlayerState } from "@/lib/player-state";
import { rebaseRound } from "@/lib/golf/baselines";
import { summarizeRound } from "@/lib/golf/strokes-gained";
import { cn, formatDate, percent, signed, toParLabel } from "@/lib/utils";
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Eyebrow,
  MiniCard,
  SectionHeading,
  Skeleton,
  Stat,
} from "@/components/ui/primitives";
import { DivergingBars } from "@/components/charts";
import { RelativeDay } from "@/components/ui/local-date";

const SEVERITY_TONE = {
  critical: "bad",
  significant: "bad",
  moderate: "warn",
  watch: "neutral",
} as const;

/* Coral reads on ink where the page's red would not. */
const INK_BAD = "text-[#f2b59b]";

export function SourceBadge({ source, note }: { source: "ai" | "rules"; note?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={note}>
      <Badge tone={source === "ai" ? "gold" : "neutral"}>
        <Brain className="h-3 w-3" />
        {source === "ai" ? "AI" : "Rules"}
      </Badge>
    </span>
  );
}

/** Holds an AI read-out's place while it streams in, so the page never waits for Claude. */
export function ReadoutSkeleton({ title }: { title: string }) {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
      </CardContent>
    </Card>
  );
}

function InkStat({
  label,
  value,
  sub,
  tone,
  divided,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "bad";
  divided?: boolean;
}) {
  return (
    <div className={cn("min-w-0", divided && "border-l border-white/12 pl-3")}>
      <Eyebrow className="tracking-[0.17em] text-white/50">{label}</Eyebrow>
      <p
        className={cn(
          "font-display tabular mt-1 text-[26px] leading-none",
          tone === "bad" ? INK_BAD : "text-ink-fg",
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-[10.5px] text-white/55">{sub}</p>
    </div>
  );
}

function TrendBadge({ trend }: { trend: Weakness["trend_label"] }) {
  if (trend === "improving") {
    return (
      <Badge tone="good">
        <TrendingUp className="h-3 w-3" /> improving
      </Badge>
    );
  }
  if (trend === "declining") {
    return (
      <Badge tone="bad">
        <TrendingDown className="h-3 w-3" /> declining
      </Badge>
    );
  }
  if (trend === "flat") return <Badge tone="neutral">flat</Badge>;
  return null;
}

// --------------------------------------------------------- performance grid

export function PerformanceOverview({
  state,
  baseline,
  control,
}: {
  state: PlayerState;
  baseline: Baseline;
  /** The baseline picker, passed in so this stays a server component. */
  control?: React.ReactNode;
}) {
  const { summary } = state;
  const data = SG_CATEGORIES.map((category) => ({
    label: SG_CATEGORY_LABELS[category],
    value: summary.by_category[category].per_round,
    sub: `${summary.by_category[category].shots}`,
  }));

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle>Strokes gained / round</CardTitle>
          <p className="mt-1 text-[11px] text-fg-muted">
            vs {baseline.label} &middot; {summary.rounds} rounds
          </p>
        </div>
        <Stat
          label="Total"
          value={signed(summary.per_round, 1)}
          tone={summary.per_round >= 0 ? "good" : "bad"}
          className="items-end text-right"
        />
      </CardHeader>
      <CardContent className="space-y-4">
        {control}
        <DivergingBars data={data} />
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------- recent round

export function RecentRound({ state, baseline }: { state: PlayerState; baseline: Baseline }) {
  const round = state.rounds[0];
  if (!round) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Recent round</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="No rounds yet"
            message="Play a round to find where the strokes are going."
            action={
              <ButtonLink href="/rounds/new" size="sm" variant="secondary">
                Log a round
              </ButtonLink>
            }
          />
        </CardContent>
      </Card>
    );
  }

  const shots = state.shotsByRound.get(round.id) ?? [];
  const stats = rebaseRound(summarizeRound(round, shots), baseline);

  return (
    <Card className="overflow-hidden">
      <Link href={`/rounds/${round.id}`} className="block">
        <div className="hero-art-green relative h-[120px]">
          <div className="hero-scrim absolute inset-0" />
          <div className="absolute inset-x-4 bottom-3.5">
            <p className="dsp text-[22px] font-semibold leading-none text-white">
              {round.course_name}
            </p>
            <p className="mt-1.5 text-[11px] text-white/80">
              {formatDate(round.played_on)} &middot; <RelativeDay day={round.played_on} />
            </p>
          </div>
        </div>
      </Link>
      <CardContent className="grid grid-cols-4 gap-x-3 gap-y-4 p-4">
        <Stat label="Score" value={stats.score ?? "—"} sub={toParLabel(stats.to_par)} size="sm" />
        <Stat
          label="SG"
          value={signed(stats.sg_total, 1)}
          tone={stats.sg_total >= 0 ? "good" : "bad"}
          size="sm"
        />
        <Stat
          label="Fairways"
          value={`${stats.fairways_hit}/${stats.fairway_opportunities}`}
          size="sm"
        />
        <Stat label="Greens" value={`${stats.greens_in_regulation}/${stats.holes_played}`} size="sm" />
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------- weakness list

export function WeaknessList({
  weaknesses,
  limit = 6,
  title = "Development areas",
  description,
}: {
  weaknesses: Weakness[];
  limit?: number;
  title?: string;
  description?: string;
}) {
  if (weaknesses.length === 0) {
    return (
      <div className="space-y-4">
        <SectionHeading title={title} description={description} />
        <EmptyState
          title="Nothing to report yet"
          message="Once enough shots are on file, the ranked list appears here."
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeading title={title} description={description} />
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {weaknesses.slice(0, limit).map((weakness) => (
          <MiniCard key={weakness.id} className="space-y-2.5 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold">{weakness.title}</p>
                <p className="text-[11px] text-fg-subtle">
                  {SG_CATEGORY_LABELS[weakness.category]} &middot; {weakness.sample_size} shots
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="tabular text-[17px] font-semibold leading-none text-bad">
                  -{weakness.strokes_lost_per_round.toFixed(2)}
                </p>
                <Eyebrow className="mt-0.5 tracking-[0.15em]">per round</Eyebrow>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Badge tone={SEVERITY_TONE[weakness.severity]}>{weakness.severity}</Badge>
              <TrendBadge trend={weakness.trend_label} />
              <Badge tone="neutral">{percent(weakness.confidence)}</Badge>
            </div>
          </MiniCard>
        ))}
      </div>
    </div>
  );
}

export function DemoNotice({ onReset }: { onReset: () => Promise<void> }) {
  return (
    <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warn/30 bg-warn-soft px-3.5 py-2.5">
      <span className="flex min-w-0 items-center gap-2.5 text-[11px] text-fg-muted">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-warn" aria-hidden />
        <span>
          <strong className="font-semibold text-warn">Demo.</strong> Simulated player, real maths.
        </span>
      </span>
      <form action={onReset}>
        <Button type="submit" variant="secondary" size="sm">
          Reset
        </Button>
      </form>
    </div>
  );
}
