import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { emailOwner } from "./feedback";

const item = { area: "swing", kind: "broken", message: "The <b>camera</b> froze.", platform: "android" } as const;
const sender = { email: "player@example.com", name: "Pat" };
const realFetch = globalThis.fetch;
const env = { ...process.env };

afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...env };
});

function capture(status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response("{}", { status });
  }) as typeof fetch;
  return calls;
}

test("emails every owner in plain text, replying to the player", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.ADMIN_EMAILS = "Owner@Example.com, second@example.com";
  const calls = capture();
  await emailOwner(item, sender);
  const [call] = calls;
  assert.equal(calls.length, 1);
  assert.equal(call?.url, "https://api.resend.com/emails");
  const body = JSON.parse(String(call?.init.body));
  assert.deepEqual(body.to, ["owner@example.com", "second@example.com"]);
  assert.equal(body.reply_to, "player@example.com");
  assert.equal(body.subject, "Feedback: Something isn't working (Swing recording and analysis)");
  assert.match(body.text, /^The <b>camera<\/b> froze\.\n/);
  assert.match(body.text, /Pat <player@example\.com> on the Android app/);
  assert.equal(body.html, undefined);
});

test("sends nothing without a key or an owner", async () => {
  const calls = capture();
  process.env.ADMIN_EMAILS = "owner@example.com";
  delete process.env.RESEND_API_KEY;
  await emailOwner(item, sender);
  process.env.RESEND_API_KEY = "re_test";
  process.env.ADMIN_EMAILS = "";
  await emailOwner(item, sender);
  assert.equal(calls.length, 0);
});

test("a failed send never throws: the feedback is already saved", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.ADMIN_EMAILS = "owner@example.com";
  const errors = console.error;
  console.error = () => {};
  try {
    capture(500);
    await emailOwner(item, sender);
    globalThis.fetch = (async () => { throw new Error("offline"); }) as typeof fetch;
    await emailOwner(item, sender);
  } finally {
    console.error = errors;
  }
});
