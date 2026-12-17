import { test } from "node:test";
import assert from "node:assert/strict";
import { rebuildQuestion, SAVEABLE_TYPES } from "../rebuild.ts";

const opts = [
  { id: "a", text: "أ" },
  { id: "b", text: "ب" },
  { id: "c", text: "ج" },
];

const valid: Record<string, unknown>[] = [
  {
    type: "multiple_choice",
    body: { stem: "س؟", options: opts },
    expectedAnswer: { optionIds: ["b"] },
  },
  { type: "true_false", body: { statement: "ص" }, expectedAnswer: { value: true } },
  {
    type: "matching",
    body: {
      left: [{ id: "l1", text: "1" }, { id: "l2", text: "2" }],
      right: [{ id: "r1", text: "x" }, { id: "r2", text: "y" }],
    },
    expectedAnswer: { pairs: [{ left: "l1", right: "r2" }, { left: "l2", right: "r1" }] },
  },
  {
    type: "fill_blank",
    body: { template: "العاصمة {{1}}" },
    expectedAnswer: { blanks: [{ accept: ["عمان"] }] },
  },
  {
    type: "short_answer",
    body: { prompt: "اشرح" },
    expectedAnswer: { modelAnswer: "شرح", keyConcepts: ["مفهوم"] },
  },
  {
    type: "open_ended",
    body: { prompt: "ناقش" },
    expectedAnswer: { modelAnswer: "نقاش", keyConcepts: ["مفهوم"] },
    rubric: { criteria: [{ name: "x", marks: 1 }] },
  },
  {
    type: "problem_solving",
    body: { prompt: "حل", scenario: "موقف" },
    expectedAnswer: { modelAnswer: "حل", keyConcepts: ["مفهوم"] },
    rubric: { criteria: [] },
  },
  {
    type: "practical_task",
    body: { prompt: "نفّذ" },
    expectedAnswer: { successCriteria: ["معيار"] },
  },
];

for (const input of valid) {
  test(`rebuilds a valid ${String(input["type"])}`, () => {
    const r = rebuildQuestion({ ...input, marks: 2.5, difficulty: "advanced" });
    assert.equal(r.ok, true, JSON.stringify(r));
    if (!r.ok) return;
    assert.equal(r.value.type, input["type"]);
    assert.deepEqual(r.value.expectedAnswer, input["expectedAnswer"]);
    assert.equal(r.value.marks, 2.5);
    assert.equal(r.value.difficulty, "advanced");
    assert.deepEqual(r.value.rubric, (input["rubric"] as object | undefined) ?? null);
    for (const k of Object.keys(input["body"] as object)) {
      assert.deepEqual(r.value.body[k], (input["body"] as Record<string, unknown>)[k]);
    }
  });
}

test("SAVEABLE_TYPES excludes read_aloud", () => {
  assert.equal(SAVEABLE_TYPES.includes("read_aloud"), false);
  assert.equal(SAVEABLE_TYPES.length, 8);
});

const sa = (over: Record<string, unknown> = {}) => ({
  type: "short_answer",
  body: { prompt: "x" },
  expectedAnswer: { modelAnswer: "m", keyConcepts: ["k"] },
  ...over,
});

test("unknown keys are dropped everywhere", () => {
  const r = rebuildQuestion(sa({ body: { prompt: "x", evil: 1, visual: { a: 1 } }, extra: 1 }));
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.value.body, { prompt: "x" });
  const m = rebuildQuestion({
    type: "multiple_choice",
    body: { stem: "s", options: opts.map(o => ({ ...o, hack: 1 })), visual: {} },
    expectedAnswer: { optionIds: ["a"], note: "n" },
  });
  assert.ok(m.ok);
  if (m.ok) {
    assert.deepEqual(m.value.body["options"], opts);
    assert.deepEqual(m.value.expectedAnswer, { optionIds: ["a"] });
    assert.equal("visual" in m.value.body, false);
  }
});

test("control and bidi characters are stripped and strings trimmed, quotes kept", () => {
  const r = rebuildQuestion(sa({ body: { prompt: "  a\u0000b\u202ec\u2066d «q» \"z\"  " } }));
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.value.body["prompt"], "abcd «q» \"z\"");
});

test("newlines inside text are kept", () => {
  const r = rebuildQuestion(sa({ body: { prompt: "a\nb" } }));
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.value.body["prompt"], "a\nb");
});

test("read_aloud and unknown types are not supported", () => {
  for (const type of ["read_aloud", "dictation", "nope"]) {
    const r = rebuildQuestion({ type, body: {}, expectedAnswer: {} });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "type_not_supported");
  }
});

test("oversize prompt is too_large", () => {
  const r = rebuildQuestion(sa({ body: { prompt: "x".repeat(4001) } }));
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.code, "too_large");
  assert.ok(rebuildQuestion(sa({ body: { prompt: "x".repeat(4000) } })).ok);
});

test("MCQ with 2 options surfaces the validator message", () => {
  const r = rebuildQuestion({
    type: "multiple_choice",
    body: { stem: "s", options: opts.slice(0, 2) },
    expectedAnswer: { optionIds: ["a"] },
  });
  assert.equal(r.ok, false);
  if (!r.ok) {
    assert.equal(r.code, "invalid_question");
    assert.match(r.error, /at least 3 options/);
  }
});

test("bad marks are invalid_question; default is 1; rounds to 2 decimals", () => {
  for (const marks of [0, -1, "abc", 21, NaN, null]) {
    const r = rebuildQuestion(sa({ marks }));
    assert.equal(r.ok, false, String(marks));
    if (!r.ok) assert.equal(r.code, "invalid_question");
  }
  const d = rebuildQuestion(sa());
  assert.ok(d.ok);
  if (d.ok) assert.equal(d.value.marks, 1);
  const f = rebuildQuestion(sa({ marks: 1.239 }));
  assert.ok(f.ok);
  if (f.ok) assert.equal(f.value.marks, 1.24);
  const t = rebuildQuestion(sa({ marks: 20 }));
  assert.ok(t.ok);
});

test("difficulty outside the set defaults to standard", () => {
  for (const difficulty of ["hard", 3, undefined, null]) {
    const r = rebuildQuestion(sa({ difficulty }));
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.value.difficulty, "standard");
  }
});

test("rubric: plain object kept, 9 KB too_large, non-object null", () => {
  const big = rebuildQuestion(sa({ rubric: { t: "x".repeat(9000) } }));
  assert.equal(big.ok, false);
  if (!big.ok) assert.equal(big.code, "too_large");
  for (const rubric of ["s", 5, [1], null]) {
    const r = rebuildQuestion(sa({ rubric }));
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.value.rubric, null);
  }
});

test("non-object input is invalid_question", () => {
  for (const raw of [null, undefined, "x", 5, [], true]) {
    const r = rebuildQuestion(raw);
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "invalid_question");
  }
});

test("wrongly-typed fields fail validation rather than throw", () => {
  const r = rebuildQuestion({ type: "multiple_choice", body: "x", expectedAnswer: 5 });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.code, "invalid_question");
});
