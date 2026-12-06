import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { sanitizeWorksheetExtras } from "../generationShape.ts";

const GOOD = { kind: "angles", vertex: "O", rays: [{ deg: 0, label: "A" }, { deg: 50, label: "B" }, { deg: 180, label: "C" }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: "x" }] };
const ws = (visual: unknown, answer = "130°") => ({
  title: "t", instructions: "",
  sections: [{ questions: [{ text: "ما قياس BOC؟", points: 1, visual }, { text: "سؤال بلا رسم", points: 1 }] }],
  answerKey: [{ num: 1, answer }, { num: 2, answer: "5" }],
});
const ON = { figures: true };

describe("sanitizeWorksheetExtras and a question's drawing (figures requested)", () => {
  it("keeps a gated figure, as the gate rebuilt it (unknown fields are dropped)", () => {
    const out: any = sanitizeWorksheetExtras("worksheet", ws({ ...GOOD, note: "x = 130" }), ON);
    assert.deepEqual(out.sections[0].questions[0].visual, GOOD);
  });
  it("removes a figure outside the gate and keeps the question", () => {
    for (const bad of [{ ...GOOD, arcs: [{ from: 1, to: 2, unknown: "130" }] }, { kind: "svg", markup: "<svg/>" }, "rays", 5, []]) {
      const out: any = sanitizeWorksheetExtras("worksheet", ws(bad), ON);
      assert.equal(out.sections[0].questions[0].text, "ما قياس BOC؟");
      assert.ok(!("visual" in out.sections[0].questions[0]), JSON.stringify(bad));
    }
  });
  it("removes a figure whose answer is a number the figure cannot produce, keeps it when the key is words", () => {
    const wrong: any = sanitizeWorksheetExtras("worksheet", ws(GOOD, "77"), ON);
    assert.ok(!("visual" in wrong.sections[0].questions[0]));
    const words: any = sanitizeWorksheetExtras("worksheet", ws(GOOD, "زاويتان متكاملتان"), ON);
    assert.deepEqual(words.sections[0].questions[0].visual, GOOD);
  });
  it("homework and quiz are gated the same way", () => {
    const hw: any = sanitizeWorksheetExtras("homework", ws({ kind: "nope" }), ON);
    assert.ok(!("visual" in hw.sections[0].questions[0]));
    const quiz: any = sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: "130°", points: 1, visual: GOOD }, { id: "2", type: "short_answer", text: "q", correctAnswer: "77", points: 1, visual: GOOD }] }, ON);
    assert.deepEqual(quiz.questions[0].visual, GOOD);
    assert.ok(!("visual" in quiz.questions[1]));
  });
  it("is a no-op for other kinds", () => {
    const lessonPlan = { visual: GOOD };
    assert.equal(sanitizeWorksheetExtras("lesson-plan" as any, lessonPlan, ON), lessonPlan);
  });
});

describe("sanitizeWorksheetExtras when no figure was asked for", () => {
  it("strips a good figure the model volunteered, from a worksheet, homework and quiz, keeping the questions", () => {
    for (const opts of [undefined, {}, { figures: false }]) {
      const out: any = sanitizeWorksheetExtras("worksheet", ws(GOOD), opts);
      assert.equal(out.sections[0].questions[0].text, "ما قياس BOC؟");
      assert.ok(!("visual" in out.sections[0].questions[0]));
      assert.equal(out.sections[0].questions.length, 2);
      const hw: any = sanitizeWorksheetExtras("homework", ws(GOOD), opts);
      assert.ok(!("visual" in hw.sections[0].questions[0]));
      const quiz: any = sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer: "130°", points: 1, visual: GOOD }] }, opts);
      assert.ok(!("visual" in quiz.questions[0]));
      assert.equal(quiz.questions[0].text, "q");
    }
  });
  it("a paper with no drawings comes out equal to what it was", () => {
    const plain = { title: "t", instructions: "", sections: [{ questions: [{ text: "q", points: 1 }] }], answerKey: [{ num: 1, answer: "5" }] };
    assert.deepEqual(sanitizeWorksheetExtras("worksheet", plain), plain);
    assert.deepEqual(sanitizeWorksheetExtras("worksheet", plain, ON), plain);
  });
});

describe("the gate's answer-key rules", () => {
  // Every arc printed: nothing to solve, so a key equal to a printed measure is the answer on the page.
  const ALL_GIVEN = { kind: "angles", vertex: "O", rays: [{ deg: 0, label: "A" }, { deg: 50, label: "B" }, { deg: 180, label: "C" }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, given: 130 }] };
  // Two lines crossing: the unknown arc is vertical to a given (80 = 80), so the key may equal a given.
  const VERTICAL = { kind: "angles", vertex: "O", rays: [{ deg: 30, label: "A" }, { deg: 110, label: "B" }, { deg: 210, label: "C" }, { deg: 290, label: "D" }], arcs: [{ from: 0, to: 1, given: 80 }, { from: 2, to: 3, unknown: "x" }] };
  const kept = (f: unknown, answer: unknown) => {
    const out: any = sanitizeWorksheetExtras("worksheet", { sections: [{ questions: [{ text: "q", points: 1, visual: f }] }], answerKey: [{ num: 1, answer }] }, ON);
    return "visual" in out.sections[0].questions[0];
  };
  it("drops a figure that prints the key and has nothing to solve", () => {
    assert.equal(kept(ALL_GIVEN, "130"), false);
    assert.equal(kept(ALL_GIVEN, "130°"), false);
    assert.equal(kept(ALL_GIVEN, "50"), false);
  });
  it("keeps a figure whose key equals a given when an unknown arc produces it (vertical angles)", () => {
    assert.equal(kept(VERTICAL, "80"), true);
  });
  it("an all-given figure with a words key, or a key it does not print, follows the older rules", () => {
    assert.equal(kept(ALL_GIVEN, "زاويتان متكاملتان"), true);
    assert.equal(kept(ALL_GIVEN, "180"), true); // the sum of the arcs: a number it can produce, not one it prints
    assert.equal(kept(ALL_GIVEN, "77"), false);
  });
  it("a JSON-number key is checked like its string", () => {
    assert.equal(kept(GOOD, 130), true);
    assert.equal(kept(GOOD, 77), false);
    const quiz = (correctAnswer: unknown) => (sanitizeWorksheetExtras("quiz", { questions: [{ id: "1", type: "short_answer", text: "q", correctAnswer, points: 1, visual: GOOD }] }, ON) as any).questions[0];
    assert.ok("visual" in quiz(130));
    assert.ok(!("visual" in quiz(77)));
    assert.ok("visual" in quiz(130.0));
  });
  it("a non-finite or non-scalar key cannot be judged and passes", () => {
    assert.equal(kept(GOOD, null), true);
    assert.equal(kept(GOOD, undefined), true);
  });
});
