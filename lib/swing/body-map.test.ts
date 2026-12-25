import assert from "node:assert/strict";
import { it } from "node:test";

import { DRILLS_BY_ID } from "../seed/drills";
import { bodyMap } from "./body-map";

const weak = (id: string) => ({ id, issue: `${id} issue`, evidence: "" });

it("puts each check on its body part and stars the worst one", () => {
  const { parts, first } = bodyMap({ measured: ["posture", "hip_depth", "tempo"], weaknesses: [weak("hip_depth"), weak("tempo")] }, "down_the_line");
  assert.equal(first, "hips");
  assert.deepEqual(parts.map((part) => part.status), [null, "good", "bad", "bad"]);
  assert.equal(parts[0]!.text, "Film from the front to check this.");
  assert.equal(parts[2]!.text, "hip_depth issue");
  assert.ok(DRILLS_BY_ID.has(parts[2]!.drillId!) && DRILLS_BY_ID.has(parts[3]!.drillId!));
});

it("stars nothing on a clean swing and never asks for a side it already had", () => {
  const { parts, first } = bodyMap({ measured: ["height", "tempo"], weaknesses: [] }, "face_on");
  assert.equal(first, null);
  assert.deepEqual(parts.map((part) => part.text), ["Not clear in this video.", "Film from behind to check this.", "Looks good.", "Looks good."]);
});
