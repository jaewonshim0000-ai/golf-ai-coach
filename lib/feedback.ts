import { z } from "zod";

/*
  Player feedback to the owner: the form (app/(app)/feedback), the owner's
  inbox (app/(app)/inbox) and 0014_feedback.sql share these names. The
  database checks the same lists.
*/

export const FEEDBACK_AREAS = {
  swing: "Swing recording and analysis",
  rounds: "Rounds and scorecards",
  practice: "Practice",
  coach: "Ask Coach and AI feedback",
  stats: "Stats and handicap",
  account: "Account and sign-in",
  other: "Something else",
} as const;

export const FEEDBACK_KINDS = {
  broken: "Something isn't working",
  idea: "It could be better",
} as const;

export type FeedbackArea = keyof typeof FEEDBACK_AREAS;
export type FeedbackKind = keyof typeof FEEDBACK_KINDS;
export type FeedbackPlatform = "web" | "ios" | "android";

export type Feedback = {
  id: number;
  area: FeedbackArea;
  kind: FeedbackKind;
  message: string;
  platform: FeedbackPlatform;
  status: "new" | "done";
  created_at: string;
  /** Who sent it; only the owner's inbox reads these. */
  email?: string | null;
  name?: string | null;
};

export const feedbackSchema = z.object({
  area: z.enum(["swing", "rounds", "practice", "coach", "stats", "account", "other"], { message: "Choose what it's about." }),
  kind: z.enum(["broken", "idea"], { message: "Choose whether something is broken or could be better." }),
  message: z.string().trim().min(3, "Tell us a little more.").max(2000, "Keep it under 2,000 characters."),
  platform: z.enum(["web", "ios", "android"]).catch("web"),
});

/** The owner's address(es) from ADMIN_EMAILS (comma-separated), in lower case. */
export function ownerEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
}

/** Only the owner opens /inbox and /usage. */
export function isOwner(email: string | null | undefined): boolean {
  return Boolean(email) && ownerEmails().includes(email!.toLowerCase());
}
