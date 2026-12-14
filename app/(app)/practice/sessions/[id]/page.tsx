import { createHash } from "node:crypto";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

import { ReadoutSkeleton, SourceBadge } from "@/components/dashboard/sections";
import { DispersionSummary } from "@/components/practice/dispersion-summary";
import { SessionRunner } from "@/components/practice/session-runner";
import { DeletePracticeSessionButton } from "@/components/practice/delete-session";
import {
  Badge,
  ButtonLink,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  HeroPill,
  PageHero,
} from "@/components/ui/primitives";
import { summarizePracticeSession } from "@/lib/ai/insights";
import { getProvider } from "@/lib/ai/provider";
import { cachedCoach } from "@/lib/ai/reconstruction-coach";
import * as repo from "@/lib/db/repo";
import { practiceTrends } from "@/lib/analytics/practice-progress";
import { loadPlayerState } from "@/lib/player-state";
import { asDrill } from "@/lib/practice/personal-drill";
import { formatDate } from "@/lib/utils";
import { labelize } from "@/types/golf";

export const metadata: Metadata = { title: "Practice session" };
export const dynamic = "force-dynamic";

export default async function PracticeSessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await repo.currentUser();
  if (!user) return null;

  const [bundle, state, personal] = await Promise.all([
    repo.getPracticeSession(user.id, id),
    loadPlayerState(user.id),
    repo.getPersonalDrills(user.id),
  ]);
  if (!bundle) notFound();
  // The player's own drills run and read out like library drills.
  const mine = personal.map(asDrill);
  const drills = [...state.drills, ...mine];
  const trends = [...state.practiceTrends, ...practiceTrends(state.drillAttempts, mine)];

  return (
    <div className="space-y-5">
      <PageHero
        art="range"
        eyebrow={[
          formatDate(bundle.session.scheduled_for),
          `${bundle.session.actual_duration ?? bundle.session.planned_duration} min`,
          bundle.session.location,
        ].filter(Boolean).join(" · ")}
        title={bundle.session.title}
        pills={
          <>
            <HeroPill tone="solid">{labelize(bundle.session.focus)}</HeroPill>
            <HeroPill>
              {bundle.session.status === "complete" ? "Complete" : "In progress"}
            </HeroPill>
          </>
        }
        topLeft={
          <ButtonLink href="/practice" variant="onHero" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" /> Practice
          </ButtonLink>
        }
      />

      <div className="flex justify-end">
        <DeletePracticeSessionButton sessionId={bundle.session.id} />
      </div>

      {/* Written once the session is finished, so it reads every block and the
          reflection, and never redraws above the drill while balls are logged. */}
      {bundle.session.status === "complete" ? (
        <Suspense fallback={<ReadoutSkeleton title="Session read-out" />}>
          <SessionReadout
            owner={user.id}
            input={{
              session: bundle.session,
              attempts: bundle.attempts,
              drills,
              trends,
              earlierSessions: state.practiceSessions.filter((session) =>
                session.status === "complete" && session.id !== bundle.session.id &&
                (session.completed_at ?? "") < (bundle.session.completed_at ?? "")).length,
            }}
          />
        </Suspense>
      ) : null}

      <SessionRunner
        session={bundle.session}
        items={bundle.items}
        attempts={bundle.attempts}
        drills={drills}
        trends={trends}
        history={state.drillAttempts}
      />

      <DispersionSummary attempts={bundle.attempts} history={state.drillAttempts} drills={drills} />

      {bundle.session.reflection ? (
        <Card>
          <CardHeader>
            <CardTitle>Your reflection</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-fg-muted">{bundle.session.reflection}</p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

/** Streamed, so the drills never wait for Claude; the same session reads the same until it changes. */
async function SessionReadout({ owner, input }: {
  owner: string;
  input: Parameters<typeof summarizePracticeSession>[0];
}) {
  // Drills are reference data shipped with the app, so they stay out of the key.
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(["practice_summary", getProvider().model, input.session, input.attempts, input.trends, input.earlierSessions]))
    .digest("hex");
  const summary = await cachedCoach(owner, fingerprint, () => summarizePracticeSession(input));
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
