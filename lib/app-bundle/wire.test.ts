import { test } from "node:test";
import assert from "node:assert/strict";

import { decodeArgs, encodeArgs } from "./wire";

test("server action arguments survive the trip to /api/app", () => {
  const form = new FormData();
  form.append("club", "7i");
  form.append("tags", "a");
  form.append("tags", "b");
  const body = encodeArgs("saveThing", [null, form, { hole: 3, notes: ["x"] }]);
  assert.equal(body.get("name"), "saveThing");
  const [prev, decoded, plain] = decodeArgs(body);
  assert.equal(prev, null);
  assert.ok(decoded instanceof FormData);
  assert.equal(decoded.get("club"), "7i");
  assert.deepEqual(decoded.getAll("tags"), ["a", "b"]);
  assert.deepEqual(plain, { hole: 3, notes: ["x"] });
});
