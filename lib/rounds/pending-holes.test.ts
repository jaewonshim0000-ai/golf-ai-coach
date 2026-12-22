import assert from "node:assert/strict";
import { test } from "node:test";

import { dropPending, keepPending, readPending, sendPending } from "./pending-holes";

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    size: () => data.size,
  };
}

test("holes kept without signal upload later, in order, and only once", async () => {
  const store = memory();
  keepPending(store, "shots", "r1", 3, { par: 4 });
  keepPending(store, "shots", "r1", 1, { par: 5 });
  keepPending(store, "shots", "r1", 3, { par: 3 }); // re-saved: replaces
  keepPending(store, "shots", "r2", 1, { par: 4 }); // another round stays apart
  assert.deepEqual(new Map(readPending(store, "shots", "r1")), new Map([[1, { par: 5 }], [3, { par: 3 }]]));

  // Still offline: nothing is lost.
  const offline = await sendPending(store, "shots", "r1", async () => {
    throw new TypeError("Failed to fetch");
  });
  assert.deepEqual(offline, { sent: [], refused: [], left: 2 });

  // Signal back; the server refuses hole 3 but takes hole 1.
  const order: number[] = [];
  const back = await sendPending<{ par: number }>(store, "shots", "r1", async (hole) => {
    order.push(hole);
    return hole === 3 ? { ok: false, message: "Round not found." } : { ok: true };
  });
  assert.deepEqual(order, [1, 3]);
  assert.deepEqual(back, { sent: [1], refused: [{ hole: 3, message: "Round not found." }], left: 1 });

  dropPending(store, "shots", "r1", 3);
  assert.equal(readPending(store, "shots", "r1").size, 0);
  assert.equal(store.size(), 1); // only round r2's key is left
});

test("a corrupt entry reads as nothing waiting", () => {
  const store = memory();
  store.setItem("golfdoc-pending-holes:shots:r1", "{not json");
  assert.equal(readPending(store, "shots", "r1").size, 0);
});

test("a hole kept while an upload is running is not lost", async () => {
  const store = memory();
  keepPending(store, "shots", "r1", 1, { par: 4 });
  keepPending(store, "shots", "r1", 2, { par: 4 });
  const result = await sendPending<{ par: number }>(store, "shots", "r1", async (hole) => {
    if (hole === 1) {
      keepPending(store, "shots", "r1", 1, { par: 5 }); // edited after it was sent
      keepPending(store, "shots", "r1", 7, { par: 3 }); // a new hole
    }
    return { ok: true };
  });
  assert.deepEqual(readPending(store, "shots", "r1"), new Map([[1, { par: 5 }], [7, { par: 3 }]]));
  assert.equal(result.left, 2);
});
