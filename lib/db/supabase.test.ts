import assert from "node:assert/strict";
import { it } from "node:test";
import { forgetReads, rememberReads, retryReads, tokenClient } from "./supabase";

function server(statuses: number[]) {
  const calls: string[] = [];
  const fetcher = retryReads(async (_input, init) => {
    calls.push(init?.method ?? "GET");
    return new Response(null, { status: statuses.shift() ?? 200 });
  }, 0);
  return { fetcher, calls };
}

it("retries a read that hits a gateway error with an empty body, as one did in production", async () => {
  const { fetcher, calls } = server([502, 504, 200]);
  assert.equal((await fetcher("https://db.example/rest/v1/swing_sessions")).status, 200);
  assert.equal(calls.length, 3);
});

it("gives up after three tries and never repeats writes or client errors", async () => {
  const down = server([500, 500, 500, 500]);
  assert.equal((await down.fetcher("https://db.example/rest/v1/rounds")).status, 500);
  assert.equal(down.calls.length, 3);
  const write = server([502]);
  assert.equal((await write.fetcher("https://db.example/rest/v1/rounds", { method: "POST" })).status, 502);
  assert.equal(write.calls.length, 1);
  const missing = server([404]);
  assert.equal((await missing.fetcher("https://db.example/rest/v1/rounds")).status, 404);
  assert.equal(missing.calls.length, 1);
});

it("asks who a phone player is only when told to, and once", async () => {
  const calls: string[] = [];
  const sb = tokenClient("a.b.c", "https://db.example", "anon", async (input, init) => {
    calls.push(`${new URL(String(input)).pathname} ${new Headers(init?.headers).get("authorization")}`);
    return Response.json(String(input).includes("/auth/") ? { id: "player" } : []);
  });
  await sb.from("rounds").select("*");
  assert.deepEqual(calls, ["/rest/v1/rounds Bearer a.b.c"]);
  assert.equal((await sb.auth.getUser()).data.user?.id, "player");
  assert.deepEqual(calls.slice(1), ["/auth/v1/user Bearer a.b.c"]);
  assert.equal((await sb.auth.updateUser({ data: { simple_view: true } })).error, null);
});

it("reads a phone token the server refuses as signed out", async () => {
  const sb = tokenClient("a.b.c", "https://db.example", "anon", async () => Response.json({ code: 403, error_code: "bad_jwt", msg: "invalid JWT" }, { status: 403 }));
  assert.equal((await sb.auth.getUser()).data.user, null);
});

it("answers a phone's repeated read from memory until something changes", async () => {
  forgetReads();
  const statuses = [500];
  const calls: string[] = [];
  const read = rememberReads(async (input, init) => {
    calls.push(`${init?.method ?? "GET"} ${String(input).split("/").pop()}`);
    return Response.json({ call: calls.length }, { status: statuses.shift() ?? 200 });
  });
  const rounds = "https://db.example/rest/v1/rounds";
  assert.equal((await read(rounds)).status, 500);
  const [one, two] = await Promise.all([read(rounds), read(rounds)]);
  assert.deepEqual([await one.json(), await two.json()], [{ call: 2 }, { call: 2 }], "a failed read is asked again; the good one is shared, each with its own body");
  assert.deepEqual(await (await read(rounds, { headers: { authorization: "Bearer someone-else" } })).json(), { call: 3 });

  await read(rounds, { method: "POST" });
  assert.deepEqual(await (await read(rounds)).json(), { call: 5 }, "a write forgets");
  forgetReads();
  assert.deepEqual(await (await read(rounds)).json(), { call: 6 }, "so does an action that changed data");
});
