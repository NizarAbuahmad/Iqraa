import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { METHODS, LEVELS } from "@workspace/assessment-methods";
import { assessmentMethodPromptAr, assessmentMethodPromptEn } from "../assessmentMethodPrompt.ts";

const base = {
  subject: "الرياضيات", grade: "الصف العاشر", topic: "قانون الجيوب",
  objectives: ["يحلّ مثلثًا باستخدام قانون الجيوب"], language: "arabic" as const, contextSource: "teacher" as const,
};

for (const [name, fn] of [["ar", assessmentMethodPromptAr], ["en", assessmentMethodPromptEn]] as const) {
  describe(`assessment method prompt (${name})`, () => {
    it("every method gives a different prompt", () => {
      const prompts = METHODS.map((m) => fn({ ...base, methodId: m.id }));
      assert.equal(new Set(prompts).size, METHODS.length);
    });
    for (const m of METHODS) {
      it(`${m.id}: names the row's counts, instrument kind and JSON keys`, () => {
        const p = fn({ ...base, methodId: m.id });
        assert.match(p, new RegExp(`${m.items.min}\\D+${m.items.max}`), "item range");
        assert.ok(p.includes(m.instrument), "instrument kind");
        assert.ok(p.includes('"task"') && p.includes('"instrument"'), "reply shape");
        assert.ok(p.includes(base.objectives[0]!), "objective");
        if (m.itemsHaveAnswers) assert.ok(p.includes("modelAnswer"));
        if (m.needsReteach) assert.ok(p.includes("reteach"));
        if (m.criteria.max > 0) assert.match(p, new RegExp(`${m.criteria.min}\\D+${m.criteria.max}`), "criteria range");
      });
    }
    it("levelled methods name all four levels; the checklist names none", () => {
      const rubric = fn({ ...base, methodId: "performance" });
      for (const l of LEVELS) assert.ok(rubric.includes(name === "ar" ? l.ar : l.en), l.id);
      const check = fn({ ...base, methodId: "observation" });
      assert.ok(!check.includes(name === "ar" ? LEVELS[0].ar : LEVELS[0].en));
    });
    it("a method with no criteria is told in words to leave the array empty; the others are not", () => {
      const line = name === "ar" ? "اترك criteria مصفوفة فارغة" : "Leave criteria as an empty array";
      for (const m of METHODS) assert.equal(fn({ ...base, methodId: m.id }).includes(line), m.criteria.max === 0, m.id);
    });
    it("lists two objectives when given two, and a wording level when given", () => {
      const p = fn({ ...base, methodId: "oral", objectives: ["هدف أول", "هدف ثان"], gradeLevel: "الصف الثالث" });
      assert.ok(p.includes("هدف أول") && p.includes("هدف ثان") && p.includes("الصف الثالث"));
    });
    it("carries the textbook context and the early-grade clause when they apply", () => {
      const p = fn({ ...base, methodId: "oral", additionalContext: "نص الكتاب هنا", grade: "الصف الأول" });
      assert.ok(p.includes("نص الكتاب هنا"));
      assert.ok(p.includes(name === "ar" ? "السادسة" : "six-year-old"));
      assert.ok(!fn({ ...base, methodId: "oral" }).includes(name === "ar" ? "السادسة" : "six-year-old"));
    });
  });
}
