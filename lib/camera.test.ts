import assert from "node:assert/strict";
import { test } from "node:test";
import { openFastestCamera } from "./camera";

const stream = {} as MediaStream;
const refuse = (name: string) => Object.assign(new Error(name), { name });

/** A camera that opens only at or below `fastest` fps, recording each floor asked for. */
function camera(fastest: number, asked: (number | "any")[]) {
  return async ({ video }: MediaStreamConstraints) => {
    const min = ((video as MediaTrackConstraints).frameRate as ConstrainDoubleRange).min;
    asked.push(min ?? "any");
    if (min && min > fastest) throw refuse("OverconstrainedError");
    return stream;
  };
}

test("asks for the fastest rate first and settles on the first one the camera gives", async () => {
  const asked: (number | "any")[] = [];
  assert.equal(await openFastestCamera(camera(120, asked)), stream);
  assert.deepEqual(asked, [240, 120]);
});

test("falls back to any rate when no rear camera reaches 60 fps", async () => {
  const asked: (number | "any")[] = [];
  assert.equal(await openFastestCamera(camera(30, asked)), stream);
  assert.deepEqual(asked, [240, 120, 60, "any"]);
});

test("stops at a declined camera instead of asking again", async () => {
  let calls = 0;
  await assert.rejects(openFastestCamera(async () => { calls++; throw refuse("NotAllowedError"); }), { name: "NotAllowedError" });
  assert.equal(calls, 1);
});
