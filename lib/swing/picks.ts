import * as repo from "@/lib/db/repo";
import { getProvider } from "@/lib/ai/provider";
import { savedSwingFeedback, swingFacts, swingFeedbackKey, swingFeedbackView, type SwingFeedbackView } from "@/lib/ai/swing-feedback";
import { reviewedSwingModel } from "@/lib/golf/swing-reference";
import type { SwingFocusId } from "@/lib/golf/swing-focus";
import { GPP_VERSION } from "@/lib/golfposepro/result";
import type { DrillPick } from "@/lib/practice/recommend";
import { DRILLS_FOR, swingResult, type SwingResult } from "@/lib/swing/result";
import type { SwingSession } from "@/types/practice";
import { CLUB_LABELS, type Club } from "@/types/golf";
import type { SwingNote } from "@/lib/ai/personal-drill";

/**
 * The drills a swing points at: the coach's choice and its reason when it has
 * written feedback, else the library drills for the weakest checks, each with
 * the weakness it trains.
 */
export function swingPicksFrom(result: SwingResult, coach: SwingFeedbackView | null): DrillPick[] {
  if (coach?.drills.length) return coach.drills.map(({ drill, why }) => ({ drill, source: "swing", reason: why }));
  return result.drills.map((drill) => ({
    drill,
    source: "swing",
    reason: result.weaknesses.find((weakness) => DRILLS_FOR[weakness.id as SwingFocusId]?.includes(drill.id))?.issue ??
      "Your swing checks are in band. This keeps it that way.",
  }));
}

/** The player's newest analysed swings of their own, as the personal-drill coach reads them: checks, and the swing coach's notes when written. */
export async function recentSwingNotes(userId: string, swingSessions: SwingSession[], limit = 3): Promise<SwingNote[]> {
  const newest = [...swingSessions].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit * 2);
  const models = await repo.getSwingModels(userId, newest.map((session) => session.id));
  const notes: SwingNote[] = [];
  for (const session of newest) {
    const model = reviewedSwingModel(models.get(session.id) ?? null, session);
    // Someone else's swing, or read by an older GolfPosePro that the swing page will read again.
    if (!model || model.reference || model.golfPosePro?.version !== GPP_VERSION) continue;
    const result = swingResult(model);
    const saved = savedSwingFeedback(model.feedback, swingFeedbackKey(swingFacts(model, session.club), getProvider().model));
    notes.push({
      date: session.created_at.slice(0, 10),
      club: CLUB_LABELS[session.club as Club] ?? session.club,
      score_out_of_10: result.score,
      weak_points: result.weaknesses.map(({ issue, evidence }) => ({ issue, evidence })),
      coach: saved ? { summary: saved.summary, priorities: saved.priorities.map(({ title, evidence }) => ({ title, evidence })) } : null,
    });
    if (notes.length === limit) break;
  }
  return notes;
}

/** Drills from the player's newest analysed swing of their own (a reference swing is someone else's). */
export async function latestSwingPicks(userId: string, swingSessions: SwingSession[]): Promise<DrillPick[]> {
  const newest = [...swingSessions].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);
  const models = await repo.getSwingModels(userId, newest.map((session) => session.id));
  for (const session of newest) {
    const model = reviewedSwingModel(models.get(session.id) ?? null, session);
    if (!model || model.reference) continue;
    // Read by an older GolfPosePro: the swing page asks for a fresh read, so there are no drills yet.
    if (model.golfPosePro?.version !== GPP_VERSION) return [];
    // Keyed as the swing page keys it, so the coach's saved feedback is found.
    const saved = savedSwingFeedback(model.feedback, swingFeedbackKey(swingFacts(model, session.club), getProvider().model));
    return swingPicksFrom(swingResult(model), saved ? swingFeedbackView(saved) : null);
  }
  return [];
}
