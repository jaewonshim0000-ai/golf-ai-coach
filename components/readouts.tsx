import { practiceReadout, roundReadout } from "@/lib/ai/readouts";
import type { PracticeReadoutInput } from "@/lib/ai/readouts";
import { RoundReadoutCard, SessionReadoutCard } from "./readout-cards";

/**
 * The coach's read-out of a round or a practice session, streamed so the
 * page's numbers never wait for Claude. The phone app swaps this file for
 * readouts.app.tsx, which asks the server for the same by id.
 */

export async function RoundReadout({ owner, stats, holes, handicap }: {
  owner: string;
  roundId: string;
  stats: Parameters<typeof roundReadout>[1];
  holes: Parameters<typeof roundReadout>[2];
  handicap: number | null;
}) {
  return <RoundReadoutCard narrative={await roundReadout(owner, stats, holes, handicap)} />;
}

export async function SessionReadout({ owner, input }: { owner: string; sessionId: string; input: PracticeReadoutInput }) {
  return <SessionReadoutCard summary={await practiceReadout(owner, input)} />;
}
