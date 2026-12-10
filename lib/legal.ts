/**
 * The facts the privacy policy and terms depend on, in one place. Everything
 * in [brackets] is a decision for the owner or their lawyer; set `draft` to
 * false once the wording has been reviewed, and the draft banner goes away.
 */
export const LEGAL = {
  draft: true,
  company: "[Company legal name]",
  address: "[Registered address]",
  contact: "[support@your-domain]",
  updated: "[Date of this version]",
  /** Players younger than this may not create an account. */
  minAge: 16,
  jurisdiction: "[Governing law and courts]",
  // Found from the database host's address (AWS us-east-1); Supabase calls it East US (North Virginia).
  dataRegion: "the United States (North Virginia)",
  backupDays: "[backup retention, e.g. 7]",
  refunds: "[Refund policy: e.g. no refunds for partial months, except where the law requires one]",
} as const;

/** What goes to the AI model, in the player's words; the consent sheet, Profile and the privacy policy say the same. */
export const AI_SHARED =
  "your golf profile, the stats from your rounds, practice and swings, the questions you ask, and six still frames from each swing you analyse";
