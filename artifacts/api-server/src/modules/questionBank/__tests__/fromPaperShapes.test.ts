import { test } from "node:test";
import assert from "node:assert/strict";
import { rebuildQuestion } from "../rebuild.ts";

// The fixtures below are copied literals of what the mobile converter
// (artifacts/mobile/services/questionBankFromPaper.ts) emits, as pinned by its
// test. The mobile package must not import this one, so the two sides are kept
// honest by this copy: if the server's rules move, this fails; if the
// converter's output changes, update both tests.
const fixtures: Record<string, unknown>[] = [
  {
    type: "multiple_choice",
    body: { stem: "سؤال", options: [{ id: "o1", text: "أ" }, { id: "o2", text: "ب" }, { id: "o3", text: "ج" }] },
    expectedAnswer: { optionIds: ["o2"] },
    difficulty: "standard",
    marks: 2,
  },
  { type: "true_false", body: { statement: "عبارة" }, expectedAnswer: { value: false }, difficulty: "basic", marks: 1 },
  {
    type: "fill_blank",
    body: { template: "عاصمة الأردن هي {{1}}." },
    expectedAnswer: { blanks: [{ accept: ["عمّان"] }] },
    difficulty: "advanced",
    marks: 1.46,
  },
  {
    type: "short_answer",
    body: { prompt: "ما عاصمة الأردن؟" },
    expectedAnswer: { modelAnswer: "عمّان", keyConcepts: ["عمّان"] },
    difficulty: "standard",
    marks: 20,
  },
];

for (const f of fixtures) {
  test(`the real rebuildQuestion accepts a converter ${String(f["type"])}`, () => {
    const out = rebuildQuestion(f);
    assert.equal(out.ok, true, out.ok ? "" : out.error);
  });
}

test("a short answer without key concepts is refused (why the converter sends them)", () => {
  const out = rebuildQuestion({ ...fixtures[3], expectedAnswer: { modelAnswer: "عمّان" } });
  assert.equal(out.ok, false);
});

test("a two-option multiple choice is refused (why the converter skips it)", () => {
  const out = rebuildQuestion({
    ...fixtures[0],
    body: { stem: "س", options: [{ id: "o1", text: "أ" }, { id: "o2", text: "ب" }] },
  });
  assert.equal(out.ok, false);
});
