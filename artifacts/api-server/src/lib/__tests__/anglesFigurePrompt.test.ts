import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIGURE_LIMITS as L, resolveFigure } from "@workspace/figure";
import { anglesFormatAr, anglesFormatEn, ANGLES_EXAMPLES, wantsAnglesFigures } from "../figurePrompt.ts";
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

const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};

describe("the worksheet and quiz prompts and the angles clause (QUESTION_FIGURES_LIVE, maths, an angles topic, figures: true)", () => {
  const maths = { subject: "الرياضيات", grade: "السابع", topic: "العلاقات بين الزوايا", numQuestions: 8 };
  const arabicLang = { subject: "اللغة العربية", grade: "السابع", topic: "الإملاء", numQuestions: 8 };
  const mathsEn = { subject: "Mathematics", grade: "Grade 7", topic: "Angle relations", numQuestions: 8 };

  it("flag ON, maths, an angles topic, figures true: carries the format", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) assert.ok(f({ ...maths, figures: true }).includes('"angles"'), f.name);
      for (const f of [worksheetPromptEn, quizPromptEn]) assert.ok(f({ ...mathsEn, figures: true }).includes('"angles"'), f.name);
      assert.ok(worksheetPromptAr({ ...maths, figures: true }).includes(anglesFormatAr()));
      assert.ok(quizPromptEn({ ...mathsEn, figures: true }).includes(anglesFormatEn()));
    });
  });
  it("flag OFF (unset, or anything but \"true\"): nothing changes, even with figures true", () => {
    for (const v of [undefined, "false", "1", "TRUE"]) {
      withFlag(v, () => {
        for (const f of [worksheetPromptAr, quizPromptAr]) {
          assert.ok(!f({ ...maths, figures: true }).includes('"angles"'), f.name);
          assert.equal(f({ ...maths, figures: true }), f(maths), f.name);
        }
        for (const f of [worksheetPromptEn, quizPromptEn]) assert.equal(f({ ...mathsEn, figures: true }), f(mathsEn), f.name);
      });
    }
  });
  it("flag ON but not maths, not an angles topic, or figures not literally true: identical to off", () => {
    withFlag("true", () => {
      for (const f of [worksheetPromptAr, quizPromptAr]) {
        assert.equal(f({ ...arabicLang, figures: true }), f(arabicLang), f.name);
        assert.equal(f({ ...maths, topic: "الكسور", figures: true }), f({ ...maths, topic: "الكسور" }), f.name);
        assert.equal(f({ ...maths, figures: "true" }), f(maths), f.name);
        assert.equal(f({ ...maths, figures: 1 }), f(maths), f.name);
        assert.equal(f({ ...maths, figures: false }), f(maths), f.name);
        assert.equal(f({ ...maths, figures: undefined }), f(maths), f.name);
      }
      for (const f of [worksheetPromptEn, quizPromptEn]) assert.equal(f({ ...mathsEn, topic: "Fractions", figures: true }), f({ ...mathsEn, topic: "Fractions" }), f.name);
    });
  });
});

describe("wantsAnglesFigures: one predicate for the prompt, the pool key and the gate", () => {
  const body = { subject: "الرياضيات", topic: "العلاقات بين الزوايا", figures: true };
  it("is true only with the flag, maths, an angles topic and figures === true", () => {
    withFlag("true", () => {
      assert.equal(wantsAnglesFigures(body), true);
      assert.equal(wantsAnglesFigures({ subject: "Mathematics", topic: "Angle relations", figures: true }), true);
      assert.equal(wantsAnglesFigures({ ...body, figures: "true" }), false);
      assert.equal(wantsAnglesFigures({ ...body, subject: "الكيمياء" }), false);
      assert.equal(wantsAnglesFigures({ ...body, topic: "الكسور" }), false);
      assert.equal(wantsAnglesFigures({ ...body, topic: undefined }), false);
    });
    for (const v of [undefined, "false", ""]) withFlag(v, () => assert.equal(wantsAnglesFigures(body), false));
  });
});
