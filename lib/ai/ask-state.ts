import type { PaidPlan } from "../billing/plans";
import type { AISource } from "./provider";

/*
  Ask Coach's state, apart from ask.ts so the client panel can import it
  without pulling the provider (which reads the signed-in player) into the
  browser bundle.
*/

export type AskEntryKind =
  | "weakness"
  | "segment"
  | "round"
  | "drill"
  | "practice"
  | "session"
  | "swing"
  | "screen";

export type AskEntry = {
  id: string;
  kind: AskEntryKind;
  title: string;
  /** Always a computed fact, never prose. This is what the UI shows. */
  detail: string;
  href: string;
  /** Extra search terms that should match but do not belong in the title. */
  keywords: string[];
  /** Strokes a round at stake. Orders equally-relevant hits by what matters. */
  weight?: number;
};

export type AskState = {
  ok: boolean;
  question: string;
  answer: string;
  results: AskEntry[];
  followUp: string[];
  source: AISource;
  note?: string;
  /** The answer was rule-based because a Free player used the day's model answers; Premium has more. */
  /** The plan with more model answers, when the player is out of today's. */
  upgrade?: PaidPlan;
  /** AI answers left today, after this one; absent when unknown or unlimited. */
  left?: number;
  message?: string;
};

export const ASK_IDLE: AskState = {
  ok: false,
  question: "",
  answer: "",
  results: [],
  followUp: [],
  source: "rules",
};
