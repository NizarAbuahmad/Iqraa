/**
 * A reply with an object where text belongs, a string where a list belongs or a null entry passed the gate, was pooled,
 * and was served to every teacher who asked for that lesson. The app broke on it.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { assertUsableGeneration, UnusableGenerationError } from "../generationShape.ts";

const plan = () => ({
  title: "t", objectives: ["o"], materials: ["m"], introduction: "i", mainActivity: "m", guidedPractice: "g",
  independentPractice: "p", closure: "c", assessment: "a", differentiation: "d", homework: "h",
});
const sheet = (): Record<string, unknown> => ({
  title: "t", instructions: "i",
  sections: [{ type: "short_answer", title: "s", questions: [{ text: "q", points: 1, answer: "a" }] }],
  answerKey: [{ num: 1, answer: "a" }],
});

describe("assertUsableGeneration shapes a reply before it can be pooled", () => {
  it("reads a plan field sent as a list or an object as lines of text", () => {
    const reply = { ...plan(), homework: ["a", "b"], differentiation: { low: "x", high: "y" }, objectives: "o", materials: [null, { name: "cup" }] };
    const notes = assertUsableGeneration("lesson-plan", reply);
    assert.equal(reply.homework, "a\nb");
    assert.equal(reply.differentiation, "x\ny");
    assert.deepEqual(reply.objectives, ["o"]);
    assert.deepEqual(reply.materials, ["cup"]);
    assert.ok(notes.length > 0);
  });

  it("leaves a sound reply untouched and says nothing", () => {
    const reply = sheet();
    assert.deepEqual(assertUsableGeneration("worksheet", reply), []);
    assert.deepEqual(reply, sheet());
  });

  it("repairs a worksheet's text, options and null entries", () => {
    const reply = sheet() as any;
    reply.title = { ar: "ورقة" };
    reply.sections = [null, { type: "short_answer", title: ["قسم"], questions: [null, { text: { q: "سؤال" }, options: "x", points: "2" }] }];
    reply.answerKey = [null, { num: "1", answer: ["ج"], solution: "خطوة" }];
    assertUsableGeneration("homework", reply);
    assert.equal(reply.title, "ورقة");
    assert.deepEqual(reply.sections, [{ type: "short_answer", title: "قسم", questions: [{ text: "سؤال", points: 2 }] }]);
    assert.deepEqual(reply.answerKey, [{ num: 1, answer: "ج", solution: ["خطوة"] }]);
  });

  it("keeps a true/false answer sent as a boolean", () => {
    const reply = { title: "t", questions: [{ type: "true_false", text: "سؤال", correctAnswer: true }] };
    assertUsableGeneration("quiz", reply);
    assert.equal(reply.questions[0]!.correctAnswer, "صح");
  });

  it("repairs an activity and a classroom activity", () => {
    const activity = { title: "t", objective: "o", materials: "ورق", teacherTips: null, steps: [null, { title: { a: "خطوة" }, description: ["أ", "ب"] }] } as any;
    assertUsableGeneration("activity", activity);
    assert.deepEqual(activity.materials, ["ورق"]);
    assert.deepEqual(activity.steps, [{ title: "خطوة", description: "أ\nب" }]);
    const deck = { activityName: "n", slides: [null, { type: "question", title: "t", content: ["a"], options: "x" }] } as any;
    assertUsableGeneration("classroom-activity", deck);
    assert.deepEqual(deck.slides, [{ type: "question", title: "t", content: "a" }]);
  });

  it("refuses a reply with nothing left to show", () => {
    for (const [kind, reply] of [
      ["worksheet", { ...sheet(), sections: "نص" }],
      ["worksheet", { ...sheet(), sections: [{ type: "short_answer", title: "s", questions: [null] }] }],
      ["activity", { title: "t", objective: "o", materials: ["m"], steps: [null] }],
      ["classroom-activity", { activityName: "n", slides: {} }],
      ["lesson-plan", { ...plan(), closure: {} }],
    ] as const) {
      assert.throws(() => assertUsableGeneration(kind, reply), UnusableGenerationError, kind);
    }
  });
});
