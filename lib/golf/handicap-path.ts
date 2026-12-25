/** The handicaps players count down through; the next one below is the next flag. */
export const HANDICAP_FLAGS = [36, 28, 18, 10, 5, 0] as const;

export type HandicapPath = {
  /** Where the path starts: the player's highest handicap on file, or the flag before this one. */
  from: number;
  /** The next flag; null once at scratch or better. */
  next: number | null;
  /** How far along the path the player is, 0 to 1. */
  progress: number;
  /** Strokes taken off since the first handicap on file; null when it hasn't come down. */
  down: number | null;
};

export function handicapPath(now: number, history: number[]): HandicapPath {
  const next = HANDICAP_FLAGS.find((flag) => flag < now) ?? null;
  const best = Math.max(now, ...history);
  const from = best > now ? best : [...HANDICAP_FLAGS].reverse().find((flag) => flag >= now && flag !== next) ?? 54;
  const first = history[0];
  const down = first !== undefined && first - now >= 0.05 ? Math.round((first - now) * 10) / 10 : null;
  if (next === null) return { from, next, progress: 1, down };
  return { from, next, progress: from === next ? 0 : Math.min(1, Math.max(0, (from - now) / (from - next))), down };
}
