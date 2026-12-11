/**
 * The facts the privacy policy and terms depend on, in one place. Everything
 * in [brackets] is a decision for the owner or their lawyer; set `draft` to
 * false once the wording has been reviewed, and the draft banner goes away.
 */
export const LEGAL = {
  draft: false,
  company: "GolfDoc",
  address: "198 Crescent Moon, California, USA",
  contact: "jaewonshim0000@gmail.com",
  updated: "December 10, 2026",
  /** Players younger than this may not create an account. */
  minAge: 16,
  jurisdiction: "the laws of the State of California, USA, and disputes go to the state or federal courts in California",
  // Found from the database host's address (AWS us-east-1); Supabase calls it East US (North Virginia).
  dataRegion: "the United States (North Virginia)",
  backupDays: "7",
  refunds: "Payments are not refunded for partial months. When you cancel, Premium stays on until the end of the period you paid for. This does not limit any refund the law gives you",
} as const;

/** What goes to the AI model, in the player's words; the consent sheet, Profile and the privacy policy say the same. */
export const AI_SHARED =
  "your golf profile, the stats from your rounds, practice and swings, the questions you ask, and six still frames from each swing you analyse";
