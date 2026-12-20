import type { PlayerState } from "../player-state";
import type * as repo from "../db/repo";
import type { summarizePracticeSession } from "../ai/insights";
import { asDrill, type PersonalDrill } from "./personal-drill";
import { practiceTrends } from "../analytics/practice-progress";

/** The drills and trends a practice session reads with: the library's plus the player's own. */
export function practiceContext(state: PlayerState, personal: PersonalDrill[]) {
  const mine = personal.map(asDrill);
  return { drills: [...state.drills, ...mine], trends: [...state.practiceTrends, ...practiceTrends(state.drillAttempts, mine)] };
}

/** What the read-out of a finished session is written from. */
export function practiceReadoutInput(
  bundle: NonNullable<Awaited<ReturnType<typeof repo.getPracticeSession>>>,
  state: PlayerState,
  context: ReturnType<typeof practiceContext>,
): Parameters<typeof summarizePracticeSession>[0] {
  return {
    session: bundle.session,
    attempts: bundle.attempts,
    drills: context.drills,
    trends: context.trends,
    earlierSessions: state.practiceSessions.filter((session) =>
      session.status === "complete" && session.id !== bundle.session.id &&
      (session.completed_at ?? "") < (bundle.session.completed_at ?? "")).length,
  };
}
