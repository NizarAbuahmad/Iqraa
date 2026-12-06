import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generationKeys } from "../generationKey.ts";

const base = { subject: "رياضيات", grade: "7", topic: "العلاقات بين الزوايا", language: "arabic" };
const k = (kind: string, body: Record<string, unknown>) => generationKeys(kind, "gpt-5.4-mini", body);

describe("a figure-bearing paper has its own pool key", () => {
  it("the key is unchanged when the flag is absent, false or not literally true", () => {
    for (const kind of ["worksheet", "homework", "quiz"]) {
      const plain = k(kind, base);
      for (const figures of [false, undefined, "true", 1, null]) {
        assert.deepEqual(k(kind, { ...base, figures }), plain, `${kind} ${String(figures)}`);
      }
    }
  });
  it("the key differs when figures is true", () => {
    for (const kind of ["worksheet", "homework", "quiz"]) {
      const on = k(kind, { ...base, figures: true });
      assert.notEqual(on.strictKey, k(kind, base).strictKey, kind);
      assert.notEqual(on.coarseKey, k(kind, base).coarseKey, kind);
    }
  });
  it("other kinds ignore the flag (their prompts never carry a drawing)", () => {
    assert.deepEqual(k("lesson-plan", { ...base, figures: true }), k("lesson-plan", base));
  });
});
