import { test } from "node:test";
import assert from "node:assert/strict";
import * as node from "node:crypto";

import { createHash } from "./node-crypto";

test("the app's sha256 matches Node's", () => {
  const samples = ["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(64), "é ⛳ 漢字", JSON.stringify({ x: [1, 2, 3], y: "z".repeat(1000) })];
  for (const text of samples) {
    assert.equal(createHash("sha256").update(text).digest("hex"), node.createHash("sha256").update(text).digest("hex"));
  }
  assert.equal(createHash("sha256").update("ab").update("c").digest("hex"), node.createHash("sha256").update("abc").digest("hex"));
});
