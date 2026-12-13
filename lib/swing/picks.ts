import * as repo from "@/lib/db/repo";
import { getProvider } from "@/lib/ai/provider";
import { savedSwingFeedback, swingFacts, swingFeedbackKey, swingFeedbackView, type SwingFeedbackView } from "@/lib/ai/swing-feedback";
import { reviewedSwingModel } from "@/lib/golf/swing-reference";
import type { SwingFocusId } from "@/lib/golf/swing-focus";
import { GPP_VERSION } from "@/lib/golfposepro/result";
import type { DrillPick } from "@/lib/practice/recommend";
import { DRILLS_FOR, swingResult, type SwingResult } from "@/lib/swing/result";
import type { SwingSession } from "@/types/practice";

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
