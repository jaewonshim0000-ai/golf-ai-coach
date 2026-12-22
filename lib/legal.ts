/**
 * The facts the privacy policy and terms depend on, in one place. The owner
 * gave these on 2026-12-10; `draft: true` brings back the draft banner.
 */
export const LEGAL = {
  draft: false,
  company: "GolfDoc",
  // The owner is moving in early 2027; update the address then.
  address: "198 Crescent Moon, California, USA",
  /*
    Where players write to. Set NEXT_PUBLIC_SUPPORT_EMAIL (for example
    support@golfdoc.golf) to keep the owner's personal address off the site.
  */
  contact: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "jaewonshim0000@gmail.com",
  updated: "December 10, 2026",
  /** Players younger than this may not create an account. */
  minAge: 16,
  jurisdiction: "the laws of the State of California, USA, and any dispute goes to the state or federal courts in California",
  // Found from the database host's address (AWS us-east-1); Supabase calls it East US (North Virginia).
  dataRegion: "the United States (North Virginia)",
  // Supabase Pro keeps daily backups for 7 days; the Free plan keeps none.
  backupDays: "7",
  refunds: "no refunds for partial months, except where the law requires one",
} as const;

/** What goes to the AI model, in the player's words; the consent sheet, Profile and the privacy policy say the same. */
export const AI_SHARED =
  "your golf profile, the stats from your rounds, practice and swings, the questions you ask, what you ask for in personal drills, and six still frames from each swing you analyze";
