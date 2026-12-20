import { test } from "node:test";
import assert from "node:assert/strict";

import { paramsFor, routeFor, staticPath } from "./routes";

const ROUTES = ["/", "/home", "/practice/drills/[id]", "/practice/drills/mine", "/practice/drills/mine/[id]", "/rounds/[id]", "/rounds/[id]/play"];

test("a static route wins over a param route of the same shape", () => {
  assert.equal(routeFor(ROUTES, "/practice/drills/mine"), "/practice/drills/mine");
  assert.equal(staticPath(ROUTES, "/practice/drills/mine"), "/practice/drills/mine");
  assert.equal(staticPath(ROUTES, "/practice/drills/putt-ladder"), "/practice/drills/_");
});

test("params map to the _ file and back", () => {
  assert.equal(staticPath(ROUTES, "/rounds/8f3c/play"), "/rounds/_/play");
  assert.equal(staticPath(ROUTES, "/rounds/8f3c"), "/rounds/_");
  assert.deepEqual(paramsFor("/rounds/[id]/play", "/rounds/8f3c/play"), { id: "8f3c" });
  assert.equal(staticPath(ROUTES, "/nowhere/at/all"), "/nowhere/at/all");
  assert.equal(staticPath(ROUTES, "/"), "/");
});
