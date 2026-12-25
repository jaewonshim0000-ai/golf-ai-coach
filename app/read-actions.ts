"use server";

import * as repo from "@/lib/db/repo";
import { planPrices } from "@/lib/billing/stripe";
import { comparisonAdvice, practiceReadout, roundReadout } from "@/lib/ai/readouts";
import { practiceContext, practiceReadoutInput } from "@/lib/practice/readout-input";
import { buildHoleResults, summarizeRound } from "@/lib/golf/strokes-gained";
import { reviewedSwingModel } from "@/lib/golf/swing-reference";
import { loadPlayerState } from "@/lib/player-state";
import { loadSwingComparison } from "@/lib/swing-comparison";

/**
 * What the phone app reads from the server without changing anything, so a
 * call here never makes its screens load again (lib/app-bundle/call.ts).
 *
 * The coaching the website streams into its pages (lib/ai/readouts.ts): each
 * takes only an id and rebuilds what the coach reads from the player's own
 * saved data, so nothing the phone sends reaches the model. Null when there
 * is nothing to read out.
 */

const id = (value: unknown) => (typeof value === "string" && value.length > 0 && value.length <= 80 ? value : null);

export async function roundReadoutAction(roundId: string) {
  const user = await repo.currentUser();
  if (!user || !id(roundId)) return null;
  const [round, shots, profile] = await Promise.all([repo.getRound(user.id, roundId), repo.getShots(user.id, roundId), repo.getProfile(user.id)]);
  if (!round) return null;
  return roundReadout(user.id, summarizeRound(round, shots), buildHoleResults(shots), profile?.handicap_index ?? null);
}

export async function practiceReadoutAction(sessionId: string) {
  const user = await repo.currentUser();
  if (!user || !id(sessionId)) return null;
  const [bundle, state, personal] = await Promise.all([
    repo.getPracticeSession(user.id, sessionId),
    loadPlayerState(user.id),
    repo.getPersonalDrills(user.id),
  ]);
  if (!bundle || bundle.session.status !== "complete") return null;
  return practiceReadout(user.id, practiceReadoutInput(bundle, state, practiceContext(state, personal)));
}

export async function comparisonAdviceAction(sessionId: string, referenceId: string | null) {
  const user = await repo.currentUser();
  if (!user || !id(sessionId) || (referenceId !== null && !id(referenceId))) return null;
  const [sessions, model] = await Promise.all([repo.getSwingSessions(user.id), repo.getSwingModel(user.id, sessionId)]);
  const session = sessions.find((item) => item.id === sessionId);
  const current = session ? reviewedSwingModel(model, session) : null;
  if (!session || !current) return null;
  const { comparison } = await loadSwingComparison(user.id, session, current, referenceId ?? undefined);
  if (!comparison) return null;
  return { advice: await comparisonAdvice(user.id, comparison, session.club), name: comparison.referenceName };
}

/** Premium's and Pro's prices: the phone app has no Stripe key of its own. */
export async function planPricesAction() {
  return planPrices();
}
