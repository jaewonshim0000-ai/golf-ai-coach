import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

import { ReadoutSkeleton } from "@/components/dashboard/sections";
import { SessionReadout } from "@/components/readouts";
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
import { practiceContext, practiceReadoutInput } from "@/lib/practice/readout-input";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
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
  const context = practiceContext(state, personal);
  const { drills, trends } = context;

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
          <SessionReadout owner={user.id} sessionId={bundle.session.id} input={practiceReadoutInput(bundle, state, context)} />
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
