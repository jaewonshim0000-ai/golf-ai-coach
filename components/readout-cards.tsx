import type { AIResult } from "@/lib/ai/provider";
import type { PracticeSummaryOutput, RoundSummaryOutput } from "@/lib/ai/schemas";
import { SourceBadge } from "@/components/dashboard/sections";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";

/** The coach's read-outs as cards: the same on the website and in the phone app (components/readouts.tsx, readouts.app.tsx). */

export function RoundReadoutCard({ narrative }: { narrative: AIResult<RoundSummaryOutput> }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>Round read-out</CardTitle>
        <SourceBadge source={narrative.source} note={narrative.note} />
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm font-medium">{narrative.data.headline}</p>
        {narrative.data.what_went_well.length > 0 ? (
          <div>
            <p className="dsp text-[10px] font-medium tracking-[0.17em] text-good">
              What went well
            </p>
            <ul className="mt-1 space-y-1 text-sm text-fg-muted">
              {narrative.data.what_went_well.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {narrative.data.what_cost_you.length > 0 ? (
          <div>
            <p className="dsp text-[10px] font-medium tracking-[0.17em] text-bad">
              What cost you
            </p>
            <ul className="mt-1 space-y-1 text-sm text-fg-muted">
              {narrative.data.what_cost_you.map((line, index) => (
                <li key={index}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="border-t border-border pt-3 text-sm leading-relaxed text-fg-muted">
          {narrative.data.takeaway}
        </p>
      </CardContent>
    </Card>
  );
}

export function SessionReadoutCard({ summary }: { summary: AIResult<PracticeSummaryOutput> }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>Session read-out</CardTitle>
        <SourceBadge source={summary.source} note={summary.note} />
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm font-medium">{summary.data.headline}</p>
        {summary.data.results.length > 0 ? (
          <ul className="space-y-1 text-sm text-fg-muted">
            {summary.data.results.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Badge
            tone={
              summary.data.verdict === "improving"
                ? "good"
                : summary.data.verdict === "not_transferring"
                  ? "bad"
                  : summary.data.verdict === "holding"
                    ? "warn"
                    : "neutral"
            }
          >
            {summary.data.verdict.replace(/_/g, " ")}
          </Badge>
          <p className="text-sm text-fg-muted">{summary.data.next_step}</p>
        </div>
      </CardContent>
    </Card>
  );
}
