import "../golf/test-rubric";
import assert from "node:assert/strict";
import { it } from "node:test";
import { faceOnSwing } from "../golf/__fixtures__/face-on";
import { buildVideoModel } from "../golf/video-review";
import type { AIProvider, GenerateRequest } from "./provider";
import { RulesProvider } from "./provider";
import { generateSwingFeedback, savedSwingFeedback, swingFacts, swingFeedbackKey, swingFeedbackView, swingMoments } from "./swing-feedback";

const model = buildVideoModel(faceOnSwing(), { aspect: 9 / 16, view: "face_on", handedness: "right", clip: [0, 2.4] });

function provider(reply: unknown) {
  const calls: GenerateRequest<unknown>[] = [];
  const fake: AIProvider = { id: "fake", model: "test-model", generate: async (request) => {
    calls.push(request as GenerateRequest<unknown>);
    return { data: reply as never, source: "ai", model: "test-model" };
  } };
  return { fake, calls };
}

it("shows the coach six moments of the swing, in order, each with the pose on that frame", () => {
  const moments = swingMoments(model);
  assert.deepEqual(moments.map((moment) => moment.label), ["Setup", "Halfway back", "Top", "Halfway down", "Impact", "Finish"]);
  // The fixture rests until 0.24 s, tops at 1.44 s and reaches impact at 1.76 s.
  assert.deepEqual([0, 2, 4].map((n) => moments[n]!.time), [0.24, 1.44, 1.76]);
  assert.ok(moments.every((moment, n) => moment.pose.length === 33 && (!n || moment.time > moments[n - 1]!.time)));
  assert.deepEqual(swingFacts(model, "7i").frames.map((frame) => frame.moment), moments.map((moment) => moment.label));
});

it("keeps only figures the coach was given, nothing a camera cannot see, and drills from the swing library", async () => {
  const facts = swingFacts(model, "7i");
  const { fake, calls } = provider({
    summary: "Your swing is balanced. Your head moved 37% of your stance width. Your clubface looks square. Keep the same finish.",
    strengths: ["You finish in balance.", "You turned 85 degrees.", "Your weight is stacked over your lead side."],
    priorities: [
      { title: "Hips rise at the top", evidence: "The Top frame shows your hips higher than at Setup.", why: "Rising changes your low point.", fix: ["Keep your knee flex.", "Make 10 slow swings."] },
      { title: "Head moves", evidence: "Your head moved 37% of your stance width.", why: "It moves your low point.", fix: ["Keep still."] },
    ],
    drills: [
      { id: "drill_pause_at_top", why: "It holds the top still.", dose: "3 sets of 10 swings" },
      { id: "drill_putting_conversion", why: "Putting.", dose: "20 putts" },
      { id: "made_up_drill", why: "Invented.", dose: "1 set" },
    ],
  });
  const feedback = await generateSwingFeedback(facts, fake, ["/9j/abc"]);
  assert.ok(feedback);
  assert.equal(feedback.summary, "Your swing is balanced. Keep the same finish.");
  assert.deepEqual(feedback.strengths, ["You finish in balance."]);
  assert.deepEqual(feedback.priorities.map((item) => item.title), ["Hips rise at the top"]);
  assert.deepEqual(feedback.drills.map((item) => item.id), ["drill_pause_at_top"]);
  assert.deepEqual(calls[0]!.images, ["/9j/abc"]);
  assert.deepEqual(JSON.parse(calls[0]!.prompt), facts);
  assert.equal(swingFeedbackView(feedback).drills[0]!.drill.name, "Pause-at-the-Top Transition");
});

it("writes nothing without a model or a grounded summary, and is saved per measurements and model", async () => {
  const facts = swingFacts(model, "7i");
  assert.equal(await generateSwingFeedback(facts, new RulesProvider()), null);
  assert.equal(await generateSwingFeedback(facts, provider({ summary: "You swung 99 mph.", drills: [] }).fake), null);
  assert.equal(await generateSwingFeedback(facts, provider({ nonsense: true }).fake), null);
  const key = swingFeedbackKey(facts, "test-model");
  assert.notEqual(key, swingFeedbackKey(swingFacts(model, "driver"), "test-model"));
  assert.notEqual(key, swingFeedbackKey(facts, "other-model"));
  const data = { summary: "Good swing.", strengths: [], priorities: [], drills: [] };
  assert.deepEqual(savedSwingFeedback({ key, data }, key), data);
  assert.equal(savedSwingFeedback({ key: "old", data }, key), null);
  assert.equal(savedSwingFeedback({ key, data: { summary: 3 } }, key), null);
});
