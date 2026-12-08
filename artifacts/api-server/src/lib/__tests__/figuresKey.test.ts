import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generationKeys } from "../generationKey.ts";

const angles = { subject: "رياضيات", grade: "7", topic: "العلاقات بين الزوايا", language: "arabic" };
const k = (kind: string, body: Record<string, unknown>) => generationKeys(kind, "gpt-5.4-mini", body);
const withFlag = <T>(value: string | undefined, fn: () => T): T => {
  const before = process.env["QUESTION_FIGURES_LIVE"];
  if (value === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = value;
  try { return fn(); } finally { if (before === undefined) delete process.env["QUESTION_FIGURES_LIVE"]; else process.env["QUESTION_FIGURES_LIVE"] = before; }
};
const KINDS = ["worksheet", "homework", "quiz"];

describe("a figure-bearing paper has its own pool key, only when live figures are on and apply", () => {
  it("flag OFF: every key is what it was, even for a maths angles request with figures: true", () => {
    withFlag(undefined, () => {
      for (const kind of KINDS) assert.deepEqual(k(kind, { ...angles, figures: true }), k(kind, angles), kind);
    });
  });
  it("flag ON, maths, angles topic, figures true: both keys differ from the plain one", () => {
    withFlag("true", () => {
      for (const kind of KINDS) {
        const on = k(kind, { ...angles, figures: true });
        assert.notEqual(on.strictKey, k(kind, angles).strictKey, kind);
        assert.notEqual(on.coarseKey, k(kind, angles).coarseKey, kind);
      }
    });
  });
  it("flag ON but non-maths, a non-angle topic, or figures not literally true: unchanged", () => {
    withFlag("true", () => {
      for (const kind of KINDS) {
        const chem = { subject: "الكيمياء", grade: "10", topic: "الزوايا", language: "arabic" };
        assert.deepEqual(k(kind, { ...chem, figures: true }), k(kind, chem), `${kind} non-maths`);
        const frac = { ...angles, topic: "الكسور" };
        assert.deepEqual(k(kind, { ...frac, figures: true }), k(kind, frac), `${kind} fractions`);
        for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(k(kind, { ...angles, figures }), k(kind, angles), `${kind} ${String(figures)}`);
      }
    });
  });
  it("a shape topic follows the same rules: its own key only with the flag, maths and figures true", () => {
    const shape = { subject: "رياضيات", grade: "6", topic: "مساحة المثلث", language: "arabic" };
    withFlag(undefined, () => {
      for (const kind of KINDS) assert.deepEqual(k(kind, { ...shape, figures: true }), k(kind, shape), `${kind} flag off`);
    });
    withFlag("true", () => {
      for (const kind of KINDS) {
        const on = k(kind, { ...shape, figures: true });
        assert.notEqual(on.strictKey, k(kind, shape).strictKey, kind);
        assert.notEqual(on.coarseKey, k(kind, shape).coarseKey, kind);
        for (const figures of [false, undefined, "true", 1, null]) assert.deepEqual(k(kind, { ...shape, figures }), k(kind, shape), `${kind} ${String(figures)}`);
        const chem = { ...shape, subject: "الكيمياء" };
        assert.deepEqual(k(kind, { ...chem, figures: true }), k(kind, chem), `${kind} non-maths`);
      }
    });
  });
  it("other kinds ignore the flag", () => {
    withFlag("true", () => assert.deepEqual(k("lesson-plan", { ...angles, figures: true }), k("lesson-plan", angles)));
  });
});
