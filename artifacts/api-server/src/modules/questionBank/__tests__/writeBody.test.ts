import { test } from "node:test";
import assert from "node:assert/strict";
import { isUuid, parsePatchBody, parseSaveBody } from "../writeBody.ts";

const EQ = "6f1c2a4e-0b7d-4c1e-9a3f-2d5b8e7c6a10";

test("an evaluation-question save needs a lesson and a uuid", () => {
  assert.deepEqual(parseSaveBody({ evaluationQuestionId: EQ, lessonId: "L1" }), {
    ok: true,
    value: { from: "evaluation_question", evaluationQuestionId: EQ, lessonId: "L1" },
  });
  for (const body of [
    { evaluationQuestionId: "nope", lessonId: "L1" },
    { evaluationQuestionId: 5, lessonId: "L1" },
    { evaluationQuestionId: EQ },
    { evaluationQuestionId: EQ, lessonId: "" },
    { evaluationQuestionId: EQ, lessonId: "   " },
    { evaluationQuestionId: EQ, lessonId: "a".repeat(101) },
    null,
    [],
    "x",
  ]) {
    assert.equal(parseSaveBody(body).ok, false, JSON.stringify(body));
  }
});

test("a content save is typed only when it says so, and reads no server-owned key", () => {
  const q = { type: "short_answer" };
  const typed = parseSaveBody({ lessonId: "L1", origin: "typed", question: q });
  assert.deepEqual(typed, { ok: true, value: { from: "content", origin: "typed", lessonId: "L1", question: q } });
  for (const origin of [undefined, "saved_from_paper", "book", "ai_batch", 1]) {
    const r = parseSaveBody({ lessonId: "L1", origin, question: q, keyBasis: "verified", status: "draft" });
    assert.ok(r.ok);
    if (r.ok) {
      assert.deepEqual(Object.keys(r.value).sort(), ["from", "lessonId", "origin", "question"]);
      assert.equal(r.ok && r.value.from === "content" && r.value.origin, "saved_from_paper");
    }
  }
  assert.equal(parseSaveBody({ lessonId: "L1" }).ok, false);
});

test("a patch reads only its four fields and refuses bad values", () => {
  assert.deepEqual(parsePatchBody({ difficulty: "advanced", marks: 2.345, status: "draft" }), {
    ok: true,
    value: { difficulty: "advanced", marks: 2.35 },
  });
  assert.deepEqual(parsePatchBody({ objectiveId: null, competencyKey: null }), {
    ok: true,
    value: { objectiveId: null, competencyKey: null },
  });
  assert.deepEqual(parsePatchBody({ objectiveId: " obj-1 ", competencyKey: "application" }), {
    ok: true,
    value: { objectiveId: "obj-1", competencyKey: "application" },
  });
  for (const body of [
    {},
    { keyBasis: "verified" },
    { marks: 0 },
    { marks: -1 },
    { marks: 20.01 },
    { marks: "2" },
    { marks: Number.NaN },
    { difficulty: "extreme" },
    { objectiveId: "" },
    { objectiveId: "x".repeat(101) },
    { objectiveId: 3 },
    { competencyKey: "creativity" },
    null,
  ]) {
    assert.equal(parsePatchBody(body).ok, false, JSON.stringify(body));
  }
  assert.ok(parsePatchBody({ marks: 20 }).ok);
});

test("isUuid", () => {
  assert.equal(isUuid(EQ), true);
  assert.equal(isUuid("1"), false);
  assert.equal(isUuid(`${EQ}x`), false);
  assert.equal(isUuid(undefined), false);
});
