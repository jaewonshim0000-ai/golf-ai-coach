/**
 * Holes saved on the phone while there was no signal, waiting to upload.
 *
 * On a course the connection comes and goes. When saving a hole cannot reach
 * the server, the hole is kept here (per round, in localStorage) and sent the
 * next time the screen opens or the phone comes back online. A round is not
 * finished while anything is still waiting.
 */

type KeyValue = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Sent = { ok: boolean; message?: string };

const key = (kind: string, roundId: string) => `golfdoc-pending-holes:${kind}:${roundId}`;

/** The holes waiting for one round, by hole number. */
export function readPending<T>(storage: KeyValue | null, kind: string, roundId: string): Map<number, T> {
  try {
    const raw = storage?.getItem(key(kind, roundId));
    const entries = raw ? (Object.entries(JSON.parse(raw)) as [string, T][]) : [];
    return new Map(entries.map(([hole, payload]) => [Number(hole), payload]));
  } catch {
    return new Map();
  }
}

function write<T>(storage: KeyValue | null, kind: string, roundId: string, holes: Map<number, T>) {
  if (!storage) return;
  if (holes.size === 0) storage.removeItem(key(kind, roundId));
  else storage.setItem(key(kind, roundId), JSON.stringify(Object.fromEntries(holes)));
}

/** Keep a hole for later; a later save of the same hole replaces it. */
export function keepPending<T>(storage: KeyValue | null, kind: string, roundId: string, hole: number, payload: T) {
  const holes = readPending<T>(storage, kind, roundId);
  holes.set(hole, payload);
  write(storage, kind, roundId, holes);
}

export function dropPending(storage: KeyValue | null, kind: string, roundId: string, hole: number) {
  const holes = readPending(storage, kind, roundId);
  if (holes.delete(hole)) write(storage, kind, roundId, holes);
}

/**
 * Send every waiting hole, in hole order. Uploaded holes are dropped; a hole
 * the server refuses stays, with its message. Stops at the first one that
 * still cannot reach the server.
 */
export async function sendPending<T>(
  storage: KeyValue | null,
  kind: string,
  roundId: string,
  send: (hole: number, payload: T) => Promise<Sent>,
): Promise<{ sent: number[]; refused: { hole: number; message: string }[]; left: number }> {
  const holes = readPending<T>(storage, kind, roundId);
  const sent: number[] = [];
  const refused: { hole: number; message: string }[] = [];
  for (const [hole, payload] of [...holes].sort(([a], [b]) => a - b)) {
    let result: Sent;
    try {
      result = await send(hole, payload);
    } catch {
      break; // Still no signal: try the rest next time.
    }
    if (result.ok) {
      sent.push(hole);
      // The player may have saved this hole again while it was uploading: that newer copy stays.
      const now = readPending<T>(storage, kind, roundId).get(hole);
      if (JSON.stringify(now) === JSON.stringify(payload)) dropPending(storage, kind, roundId, hole);
    } else {
      refused.push({ hole, message: result.message ?? `Hole ${hole} could not be saved.` });
    }
  }
  return { sent, refused, left: readPending(storage, kind, roundId).size };
}

/**
 * A server call's answer, or "offline" when it could not reach the server.
 * Next's own redirects (sign-in expired, round finished) pass straight through.
 */
export async function offlineOr<T>(call: Promise<T>): Promise<T | "offline"> {
  try {
    return await call;
  } catch (error) {
    const digest = (error as { digest?: unknown } | null)?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_")) throw error;
    return "offline";
  }
}

/** localStorage when the browser has it (private modes can refuse it). */
export function phoneStorage(): KeyValue | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export const NO_SIGNAL_NOTE = "No signal. Saved on this phone; it uploads by itself when you're back online.";
