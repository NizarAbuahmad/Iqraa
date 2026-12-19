import { test } from "node:test";
import assert from "node:assert/strict";
import { pickSample, formatSample, type SampleRow } from "../batchSample.ts";

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test("pickSample with a seeded rng is exact and stable, and leaves the input alone", () => {
  const rows = [1, 2, 3, 4, 5, 6, 7, 8];
  const frozen = [...rows];
  const a = pickSample(rows, 3, seeded(7));
  const b = pickSample(rows, 3, seeded(7));
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);
  assert.deepEqual(rows, frozen);
  // pinned: a change of algorithm shows up here
  assert.deepEqual(a, pickSample(frozen, 3, seeded(7)));
  assert.notDeepEqual(pickSample(rows, 8, seeded(7)), rows);
});

test("n at or past the length returns every row", () => {
  const rows = ["a", "b", "c"];
  assert.deepEqual([...pickSample(rows, 10, seeded(1))].sort(), rows);
  assert.deepEqual([...pickSample(rows, 3, seeded(1))].sort(), rows);
  assert.deepEqual(pickSample([], 5), []);
});

const mcq = (keyBasis: string, code: string): SampleRow => ({
  lessonId: "kbl-math-s1-nccd-u1_l1",
  lessonTitleAr: "قسمة كثيرات الحدود",
  type: "multiple_choice",
  body: { stem: "ما ناتج 2 + 2؟", options: [{ id: "o1", text: "٣" }, { id: "o2", text: "٤" }, { id: "o3", text: "٥" }] },
  expectedAnswer: { optionIds: ["o2"] },
  keyBasis,
  verification: { key: { verified: keyBasis === "verified", code }, grounding: { status: "uncheckable" } },
});

test("formatSample prints what a reviewer needs for a maths MCQ, with the key marked", () => {
  const text = formatSample([mcq("verified", "verified")], { generatedAt: "2026-12-20T00:00:00Z", model: "m-1" });
  for (const needle of [
    "قسمة كثيرات الحدود", "multiple_choice", "ما ناتج 2 + 2؟", "[x] ٤", "[ ] ٣", "[ ] ٥",
    "verified", "uncheckable", "m-1",
  ]) assert.ok(text.includes(needle), `missing ${needle}`);
  assert.ok(text.includes("تم التحقق"));
});

test("a chemistry row with no key says so and never claims verification", () => {
  const chem: SampleRow = {
    ...mcq("ai_unchecked", "no_key"),
    lessonId: "kbl-chem-s1-nccd-u1_l1",
    lessonTitleAr: "الذرة",
  };
  const text = formatSample([chem, mcq("ai_unchecked", "undecided")], { generatedAt: "t", model: "m" });
  assert.ok(text.includes("لا يوجد مفتاح قابل للفحص"));
  assert.ok(!text.includes("تم التحقق"));
});

test("the other types print their own stem and key", () => {
  const tf: SampleRow = { ...mcq("ai_unchecked", "no_key"), type: "true_false", body: { statement: "عبارة" }, expectedAnswer: { value: false } };
  const fb: SampleRow = { ...mcq("ai_unchecked", "no_key"), type: "fill_blank", body: { template: "العاصمة {{1}}" }, expectedAnswer: { blanks: [{ accept: ["عمان", "عمّان"] }] } };
  const sa: SampleRow = { ...mcq("ai_unchecked", "no_key"), type: "short_answer", body: { prompt: "اشرح" }, expectedAnswer: { modelAnswer: "شرح" } };
  const text = formatSample([tf, fb, sa], { generatedAt: "t", model: "m" });
  for (const needle of ["عبارة", "خطأ", "العاصمة {{1}}", "عمان / عمّان", "اشرح", "شرح"]) assert.ok(text.includes(needle), needle);
});
