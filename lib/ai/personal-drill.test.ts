import { test } from "node:test";
import assert from "node:assert/strict";

process.env.ENABLE_DEMO_MODE = "true";

import { DEMO_USER_ID, store } from "../db/demo-store";
import { loadPlayerState } from "../player-state";
import { repStatus, type PersonalDrillContent } from "../practice/personal-drill";
import { designDrill, drillFacts, DRILL_MODEL, type DrillFacts } from "./personal-drill";
import { AI_OFF_NOTE, RulesProvider, type AIProvider, type GenerateRequest } from "./provider";

const drill: PersonalDrillContent = {
  name: "Ladder Lag Gauntlet",
  summary: "Lag putts to three distances, each one scored.",
  why_for_you: ["You lose 0.8 strokes a round putting.", "Players like you three-putt 7.77 times a round."],
  skill: "lag_putting",
  category: "putting",
  where: "putting_green",
  difficulty: "intermediate",
  minutes: 20,
  equipment: ["4 tees"],
  clubs: ["putter", "driver"],
  setup: ["Put a tee 20, 30 and 40 feet from one hole."],
  steps: ["Putt one ball from each tee.", "Score it.", "Repeat four times."],
  scoring: { success: "Finishing inside a putter length", reps: 12, target: 6 },
  feel: ["Long, even stroke"],
  mistakes: [{ mistake: "Decelerating.", fix: "Swing through to the same length." }],
  easier: "Count inside two putter lengths.",
  harder: "Make the distances random.",
  dose: "Twice a week for three weeks.",
  check: "Fewer three-putts on your scorecards.",
  retest_id: "test_lag_20_30",
  layout: { unit: "feet", marks: [{ kind: "tee", label: "First tee", distance: 20, side: 0 }] },
};

const facts = { strokesGainedSummary: { perRound: -0.8 } } as unknown as DrillFacts;
const request = { ask: "", area: null, where: null, minutes: null, difficulty: null };

function stub(data: unknown, note?: string) {
  const seen: GenerateRequest<unknown>[] = [];
  const provider = {
    id: "stub",
    model: "stub",
    async generate(req: GenerateRequest<unknown>) {
      seen.push(req);
      return note ? { data: req.fallback(), source: "rules" as const, model: "stub", note } : { data, source: "ai" as const, model: DRILL_MODEL };
    },
  } as AIProvider;
  return { provider, seen };
}

test("personal drills: the coach is asked properly and its drill is checked before it is kept", async () => {
  const { provider, seen } = stub(drill);
  const out = await designDrill({ kind: "new", request }, facts, { bag: ["putter", "7_iron"], simple: false, earlier: [], provider });
  assert.ok(out.ok);
  // Opus 5.5, thinking hard, with refusal fallbacks on.
  assert.equal(seen[0]!.model, DRILL_MODEL);
  assert.equal(seen[0]!.effort, "high");
  assert.equal(seen[0]!.fallbacks, true);
  // A reason quoting a number that isn't in their data is dropped; clubs outside the bag too.
  assert.deepEqual(out.drill.why_for_you, ["You lose 0.8 strokes a round putting."]);
  assert.deepEqual(out.drill.clubs, ["putter"]);
  assert.equal(out.model, DRILL_MODEL);

  // A library drill under its own name is not new.
  const copy = await designDrill({ kind: "new", request }, facts, { bag: [], simple: false, earlier: [], provider: stub({ ...drill, name: "Line Test — 50–100 yd" }).provider });
  assert.equal(copy.ok, false);
  // Nor is one they already have, unless it is that drill being changed.
  const mine = { id: "pdrill_1", user_id: "u", requests: ["Lag putting"], drill, model: null, created_at: "2026-12-01", updated_at: "2026-12-01" };
  assert.equal((await designDrill({ kind: "new", request }, facts, { bag: [], simple: false, earlier: [mine], provider })).ok, false);
  assert.ok((await designDrill({ kind: "change", change: "Make it harder", current: mine }, facts, { bag: [], simple: false, earlier: [mine], provider })).ok);
  // It must be for the place and time they asked for.
  assert.equal((await designDrill({ kind: "new", request: { ...request, where: "home" } }, facts, { bag: [], simple: false, earlier: [], provider })).ok, false);
  assert.equal((await designDrill({ kind: "new", request: { ...request, minutes: 10 } }, facts, { bag: [], simple: false, earlier: [], provider })).ok, false);
  // The level they picked is the drill's level, and it is in the request.
  const easy = await designDrill({ kind: "new", request: { ...request, difficulty: "beginner" } }, facts, { bag: [], simple: false, earlier: [], provider });
  assert.ok(easy.ok && easy.drill.difficulty === "beginner");
  assert.match(seen.at(-1)!.prompt, /"difficulty":"beginner"/);
  // A broken map is dropped; the drill stands.
  const mapless = await designDrill({ kind: "new", request }, facts, { bag: [], simple: false, earlier: [], provider: stub({ ...drill, layout: { unit: "miles", marks: [] } }).provider });
  assert.ok(mapless.ok && mapless.drill.layout === null);
  // With no reason left that their data backs up, there is no drill.
  const unfounded = await designDrill({ kind: "new", request }, facts, { bag: [], simple: false, earlier: [], provider: stub({ ...drill, why_for_you: ["You miss 61% of greens."] }).provider });
  assert.equal(unfounded.ok, false);
});

test("personal drills: no model, or AI coaching off, says so and makes nothing", async () => {
  const none = await designDrill({ kind: "new", request }, facts, { bag: [], simple: false, earlier: [], provider: new RulesProvider() });
  assert.equal(none.ok, false);
  const off = await designDrill({ kind: "new", request }, facts, { bag: [], simple: false, earlier: [], provider: stub(null, AI_OFF_NOTE).provider });
  assert.ok(!off.ok && /Turn on AI coaching/.test(off.error));
});

test("personal drills: the coach reads the player's game and habits, never who they are", async () => {
  const state = await loadPlayerState(DEMO_USER_ID);
  const facts = drillFacts({ state, lines: [], swings: [], earlier: [], now: new Date("2026-12-13T00:00:00Z") });
  const text = JSON.stringify(facts);
  assert.ok(!text.includes(store().user.email));
  if (state.profile?.display_name) assert.ok(!text.includes(state.profile.display_name));
  assert.ok(!("availableDrills" in facts));
  assert.equal(facts.how_they_use_the_app.swings_analysed, state.swingSessions.length);
  assert.ok(facts.own_notes.length <= 8);
});

test("personal drills: a run passes at the target and is lost once the reps left can't reach it", () => {
  assert.deepEqual(repStatus([], 10, 6), { made: 0, left: 10, needed: 6, status: "going" });
  assert.equal(repStatus([true, true, true, true, true, true], 10, 6).status, "passed");
  assert.equal(repStatus([false, false, false, false, false], 10, 6).status, "missed");
  assert.equal(repStatus([false, false, false, false], 10, 6).status, "going");
});
