import { test } from "node:test";
import assert from "node:assert/strict";
import { safeErrorFields } from "../safeErrorLog.ts";

test("a query error is logged by name and driver code, never its message or params", () => {
  const err = Object.assign(new Error('Failed query: insert into "teacher_appraisals" ... params: 3,SECRET NOTE TEXT'), {
    cause: { code: "23505" },
  });
  const out = safeErrorFields(err);
  assert.deepEqual(out, { errName: "Error", code: "23505" });
  assert.ok(!JSON.stringify(out).includes("SECRET"));
});

test("an error without a cause has no code, and a non-error is named by its type", () => {
  assert.deepEqual(safeErrorFields(new TypeError("x")), { errName: "TypeError" });
  assert.deepEqual(safeErrorFields("boom with note"), { errName: "string" });
  assert.deepEqual(safeErrorFields(null), { errName: "object" });
});
