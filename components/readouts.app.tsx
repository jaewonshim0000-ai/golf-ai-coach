"use client";

import { practiceReadoutAction, roundReadoutAction } from "@/app/read-actions";
import { ReadoutSkeleton } from "@/components/dashboard/sections";
import type { PracticeReadoutInput } from "@/lib/ai/readouts";
import { useServerValue } from "@/lib/app-bundle/use-server-value";

import { RoundReadoutCard, SessionReadoutCard } from "./readout-cards";

/** The phone app's components/readouts.tsx: the server writes the read-out from the saved round or session. */

export function RoundReadout({ roundId }: { owner: string; roundId: string; stats: unknown; holes: unknown; handicap: number | null }) {
  const narrative = useServerValue(() => roundReadoutAction(roundId), roundId);
  if (narrative === undefined) return <ReadoutSkeleton title="Round read-out" />;
  return narrative ? <RoundReadoutCard narrative={narrative} /> : null;
}

export function SessionReadout({ sessionId }: { owner: string; sessionId: string; input: PracticeReadoutInput }) {
  const summary = useServerValue(() => practiceReadoutAction(sessionId), sessionId);
  if (summary === undefined) return <ReadoutSkeleton title="Session read-out" />;
  return summary ? <SessionReadoutCard summary={summary} /> : null;
}
