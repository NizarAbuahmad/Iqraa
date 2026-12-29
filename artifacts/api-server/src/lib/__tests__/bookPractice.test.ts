import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bookItemsForLesson, displayMath } from "@workspace/curriculum/bookItems";
import { useBookQuestions } from "../bookPractice.ts";

const LESSON = "kbl-math-s2-nccd-u5_l1";
const body = { lessonId: LESSON, language: "arabic" };
const shorts = () => bookItemsForLesson(LESSON).filter(i => i.kind !== "unit-test-mcq");
const choices = () => bookItemsForLesson(LESSON).filter(i => i.kind === "unit-test-mcq");

type Q = { text: string; points: number; options?: string[] };
type Sheet = { title: string; sections: { type: string; questions: Q[] }[]; answerKey: { num: number; answer: string; solution?: string[]; fromBook?: boolean }[] };
const worksheet = (): Sheet => ({
  title: "ورقة",
  sections: [
    { type: "multiple_choice", questions: [{ text: "m1", options: ["a", "b", "c", "d"], points: 1 }] },
    { type: "short_answer", questions: [{ text: "s1", points: 3 }, { text: "s2", points: 2 }] },
    { type: "true_false", questions: [{ text: "t1", options: ["صح", "خطأ"], points: 1 }] },
  ],
  answerKey: [
    { num: 1, answer: "a" },
    { num: 2, answer: "x", solution: ["old"] },
    { num: 3, answer: "y" },
    { num: 4, answer: "صح" },
  ],
});

const quiz = () => ({
  title: "اختبار",
  questions: [
    { id: "q1", type: "multiple_choice", text: "m1", options: ["a", "b", "c", "d"], correctAnswer: "a", points: 1, explanation: "e" },
    { id: "q2", type: "short_answer", text: "s1", correctAnswer: "x", points: 2, explanation: "e" },
    { id: "q3", type: "fill_blank", text: "f1", correctAnswer: "y", points: 1, explanation: "e" },
  ],
});

describe("useBookQuestions", () => {
  it("fills every short-answer and multiple-choice slot of a worksheet from the lesson's book questions", () => {
    const before = worksheet();
    const out = useBookQuestions("worksheet", before, body, true) as Sheet;
    const [mc, s, tf] = out.sections;
    const stems = (items: ReturnType<typeof shorts>) => items.map(i => displayMath(`${i.instruction}\n${i.stem}`));
    assert.ok(stems(choices()).includes(mc!.questions[0]!.text));
    for (const q of s!.questions) assert.ok(stems(shorts()).includes(q.text), q.text);
    assert.notEqual(s!.questions[0]!.text, s!.questions[1]!.text);
    assert.equal(s!.questions[0]!.points, 3, "the slot keeps its marks");
    assert.equal(tf!.questions[0]!.text, "t1", "a type the books do not have is left alone");
    const item = shorts().find(i => displayMath(`${i.instruction}\n${i.stem}`) === s!.questions[0]!.text)!;
    assert.equal(out.answerKey[1]!.answer, displayMath(item.computedAnswer));
    assert.match(out.answerKey[1]!.solution!.join(" "), /كتاب/);
    assert.ok(mc!.questions[0]!.options!.includes(out.answerKey[0]!.answer));
    assert.equal(out.answerKey[1]!.fromBook, true);
    assert.equal(out.answerKey[3]!.answer, "صح");
    assert.equal(before.sections[1]!.questions[0]!.text, "s1", "the stored artifact is not changed");
  });

  it("does the same for a quiz and names the source in the explanation", () => {
    const out = useBookQuestions("quiz", quiz(), body, true) as ReturnType<typeof quiz>;
    const [mc, s, fb] = out.questions;
    assert.notEqual(mc!.text, "m1");
    assert.ok(mc!.options!.includes(mc!.correctAnswer));
    assert.match(mc!.explanation, /اختبار نهاية الوحدة|كتاب/);
    assert.notEqual(s!.text, "s1");
    assert.equal(s!.options, undefined);
    assert.equal(fb!.text, "f1");
  });

  it("changes nothing when the switch is off, in English, for a lesson with no items, or for a remedial paper", () => {
    for (const [b, on] of [
      [body, false],
      [{ ...body, language: "english" }, true],
      [{ lessonId: "kbl-g5-math-s1-nccd-u2_l3", language: "arabic" }, true],
      [{ language: "arabic" }, true],
      [{ ...body, remedial: [{}] }, true],
    ] as const) {
      const w = worksheet();
      assert.equal(useBookQuestions("worksheet", w, b, on), w);
    }
  });

  it("prefers book questions the teacher has not just been shown", () => {
    const all = shorts().map(i => displayMath(`${i.instruction}\n${i.stem}`));
    const keep = all.slice(0, 2);
    const out = useBookQuestions("worksheet", worksheet(), { ...body, avoid: all.slice(2) }, true) as Sheet;
    assert.deepEqual(out.sections[1]!.questions.map(q => q.text).sort(), [...keep].sort());
  });
});
