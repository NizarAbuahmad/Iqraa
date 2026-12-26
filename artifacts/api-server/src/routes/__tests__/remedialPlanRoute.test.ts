import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "evaluations.ts"), "utf8");
const start = src.indexOf('router.get("/evaluations/:id/remedial-plan"');
const block = start === -1 ? "" : src.slice(start, start + 3500);

describe("GET /evaluations/:id/remedial-plan", () => {
  it("exists, is owner-checked and answers 404 for another teacher's exam", () => {
    assert.ok(start !== -1, "route missing");
    assert.match(block, /ownedEvaluation\(req\.params\["id"\] as string, req\.user!\.id\)/);
    assert.match(block, /res\.status\(404\)\.json\(\{ error: "Evaluation not found" \}\)/);
  });
  it("builds the plan through the pure core, from the exam's own attempts", () => {
    assert.match(block, /buildRemedialPlan\(/);
    assert.match(block, /eq\(attempts\.evaluationId, evaluation\.id\)/);
  });
  it("fetches the names from the roster, never from the request", () => {
    assert.match(block, /students\.displayName/);
  });
  it("returns the evaluation id with the plan and logs failures", () => {
    assert.match(block, /evaluationId: evaluation\.id/);
    assert.match(block, /logger\.error/);
  });
});
