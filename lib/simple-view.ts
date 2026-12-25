import type { SGCategory } from "@/types/golf";

/**
 * The simple view: bigger text and plain words instead of golf statistics.
 * Beginners get it unless they turn it off; anyone can turn it on.
 */
export function simpleView(user: { simpleView: boolean | null }, profile: { experience_level: string } | null): boolean {
  return user.simpleView ?? profile?.experience_level === "beginner";
}

/** The strokes-gained categories in everyday words. */
export const PLAIN_CATEGORY: Record<SGCategory, string> = {
  off_the_tee: "tee shots",
  approach: "shots into the green",
  around_the_green: "chips and short shots",
  putting: "putting",
};

/** "a 10-handicap golfer", "an 11.8-handicap golfer", "a scratch golfer", "a PGA Tour player". */
export function golferLike(baselineLabel: string): string {
  const handicap = /^(\+?[\d.]+) handicap$/i.exec(baselineLabel)?.[1];
  // Said aloud, eight, eleven and eighteen start with a vowel.
  if (handicap) return `${/^(8|11|18)(\.|$)/.test(handicap) ? "an" : "a"} ${handicap}-handicap golfer`;
  return /golfer$/i.test(baselineLabel) ? `a ${baselineLabel.toLowerCase()}` : `a ${baselineLabel} player`;
}

/** Shots to the nearest half, in words: "about half a shot", "about 1.5 shots". Null when it rounds to nothing. */
export function aboutShots(value: number): string | null {
  const halves = Math.round(Math.abs(value) * 2) / 2;
  if (halves === 0) return null;
  if (halves === 0.5) return "about half a shot";
  return `about ${halves} shot${halves === 1 ? "" : "s"}`;
}

/** One line for one strokes-gained number: "Putting cost you about 1 shot". The screen says who it compares with. */
export function plainStrokes(category: SGCategory, value: number): string {
  const what = PLAIN_CATEGORY[category].replace(/^./, (letter) => letter.toUpperCase());
  const amount = aboutShots(value);
  return amount ? `${what} ${value > 0 ? "gained" : "cost"} you ${amount}` : `${what}: about the same`;
}
