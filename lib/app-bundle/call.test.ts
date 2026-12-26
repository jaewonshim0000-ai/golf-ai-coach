import assert from "node:assert/strict";
import { afterEach, it } from "node:test";

import { callAction } from "./call";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const answer = (data: unknown) => {
  globalThis.fetch = async () => Response.json(data);
};

it("ends a redirected action with Next's redirect, so the next screen can open", async () => {
  answer({ redirect: "/practice/sessions/practice_1" });
  // While a form's action is unsettled React holds every navigation back, so an action that never ends freezes the app.
  const ended = await Promise.race([
    callAction("createPracticeSessionAction", []).then(() => "resolved", (error: { digest?: string }) => error.digest),
    new Promise((resolve) => setTimeout(() => resolve("never ended"), 200)),
  ]);
  assert.match(String(ended), /^NEXT_REDIRECT;push;\/practice\/sessions\/practice_1;/);
});

it("returns what the action returned", async () => {
  answer({ result: { ok: true } });
  assert.deepEqual(await callAction("recordAttemptAction", []), { ok: true });
});
