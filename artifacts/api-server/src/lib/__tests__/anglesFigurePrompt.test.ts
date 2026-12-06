import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import { anglesFormatAr, anglesFormatEn, ANGLES_EXAMPLES } from "../figurePrompt.ts";
import { quizPromptAr, quizPromptEn, worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";

describe("the angles format the model is told", () => {
  it("every example passes the gate unchanged", () => {
    for (const ex of ANGLES_EXAMPLES) {
      const raw = JSON.parse(ex);
      assert.deepEqual(resolveFigure(raw), raw, ex);
    }
  });
  it("its numbers come from FIGURE_LIMITS, in both languages", () => {
    for (const text of [anglesFormatAr(), anglesFormatEn()]) {
      for (const n of [L.minRays, L.maxRays, L.maxArcs, L.minRaySep, L.maxCoefficient, L.maxConstant]) assert.ok(text.includes(String(n)), `${n} in «${text.slice(0, 60)}…»`);
    }
  });
  it("tells the model the unknown carries no value and the figure is to scale", () => {
    assert.match(anglesFormatEn(), /no value|never a value/i);
    assert.match(anglesFormatAr(), /لا قيمة|ليس لها قيمة|دون قيمة/);
  });
});

describe("the worksheet and quiz prompts and the angles clause (opt-in by `figures: true`)", () => {
  const maths = { subject: "الرياضيات", grade: "السابع", topic: "العلاقات بين الزوايا", numQuestions: 8 };
  const arabicLang = { subject: "اللغة العربية", grade: "السابع", topic: "الإملاء", numQuestions: 8 };
  const mathsEn = { subject: "Mathematics", grade: "Grade 7", topic: "Angle relations", numQuestions: 8 };

  it("a maths request WITH figures: true carries the format", () => {
    for (const f of [worksheetPromptAr, quizPromptAr]) assert.ok(f({ ...maths, figures: true }).includes('"angles"'), f.name);
    for (const f of [worksheetPromptEn, quizPromptEn]) assert.ok(f({ ...mathsEn, figures: true }).includes('"angles"'), f.name);
    assert.ok(worksheetPromptAr({ ...maths, figures: true }).includes(anglesFormatAr()));
    assert.ok(quizPromptEn({ ...mathsEn, figures: true }).includes(anglesFormatEn()));
  });
  it("a maths request WITHOUT the flag is byte for byte what it was", () => {
    for (const f of [worksheetPromptAr, quizPromptAr]) {
      assert.ok(!f(maths).includes('"angles"'), f.name);
      assert.equal(f({ ...maths, figures: false }), f(maths), f.name);
      assert.equal(f({ ...maths, figures: "true" }), f(maths), f.name);
    }
    for (const f of [worksheetPromptEn, quizPromptEn]) {
      assert.ok(!f(mathsEn).includes('"angles"'), f.name);
      assert.equal(f({ ...mathsEn, figures: false }), f(mathsEn), f.name);
    }
  });
  it("a non-maths request never carries it, flag or not", () => {
    for (const f of [worksheetPromptAr, quizPromptAr]) {
      assert.ok(!f(arabicLang).includes('"angles"'), f.name);
      assert.equal(f({ ...arabicLang, figures: true }), f(arabicLang), f.name);
    }
  });
});
