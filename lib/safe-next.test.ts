import assert from "node:assert/strict";
import { test } from "node:test";

import { safeNext } from "./safe-next";

test("sign-in returns only to pages on this site", () => {
  assert.equal(safeNext("/rounds/abc?tab=shots"), "/rounds/abc?tab=shots");
  assert.equal(safeNext(undefined), "/home");
  assert.equal(safeNext("//evil.example/x"), "/home");
  for (const sneaky of ["/\\evil.example", "/.//evil.example", "/%2F%2Fevil.example"]) {
    const where = safeNext(sneaky);
    assert.ok(where.startsWith("/") && !/^\/[/\\]/.test(where), `${sneaky} -> ${where}`);
  }
  assert.equal(safeNext("https://evil.example/home"), "/home");
  assert.equal(safeNext("/login?next=/x"), "/home");
});
