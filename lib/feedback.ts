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

/** The owner's address(es) from ADMIN_EMAILS (comma-separated). */
function owners(): string[] {
  return (process.env.ADMIN_EMAILS ?? "").split(",").map((entry) => entry.trim().toLowerCase()).filter(Boolean);
}

/** Only the owner opens /inbox. */
export function isOwner(email: string | null | undefined): boolean {
  return Boolean(email) && owners().includes(email!.toLowerCase());
}

const PLATFORMS: Record<FeedbackPlatform, string> = { web: "the website", ios: "the iPhone app", android: "the Android app" };

/**
 * Email the owner about new feedback through Resend (RESEND_API_KEY). Plain
 * text, so nothing a player types can become markup; Reply goes to the
 * player. Skips without a key or ADMIN_EMAILS, and never throws: the message
 * is already saved in the inbox either way.
 */
export async function emailOwner(
  item: Pick<Feedback, "area" | "kind" | "message" | "platform">,
  sender: { email: string; name: string | null },
): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const to = owners();
  if (!key || to.length === 0) return;
  const site = process.env.NEXT_PUBLIC_APP_SERVER || "https://www.golfdoc.golf";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        // Until golfdoc.golf is verified in Resend, its test sender reaches only the Resend account's own address.
        from: process.env.FEEDBACK_EMAIL_FROM || "GolfDoc <onboarding@resend.dev>",
        to,
        reply_to: sender.email,
        subject: `Feedback: ${FEEDBACK_KINDS[item.kind]} (${FEEDBACK_AREAS[item.area]})`,
        text: [
          item.message,
          "",
          `From ${sender.name ? `${sender.name} <${sender.email}>` : sender.email} on ${PLATFORMS[item.platform]}.`,
          `Reply to this email to answer them, or mark it done in the inbox: ${site}/inbox`,
        ].join("\n"),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.error("emailOwner", response.status, await response.text());
  } catch (error) {
    console.error("emailOwner", error);
  }
}
