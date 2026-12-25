/**
 * Source scan of `POST /generate/assessment-method` (the routes cannot be
 * imported under `node --test`; see `worksheetRemedialRoute.test.ts`): proves
 * the handler is written as designed, not that a request travels it.
 */
import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
function handler(): string {
  const source = readFileSync(path.resolve(here, "../generate.ts"), "utf8");
  const start = source.indexOf('generateRouter.post("/generate/assessment-method"');
  assert.ok(start >= 0, "route missing");
  const rest = source.slice(start + 1);
  const next = rest.indexOf("generateRouter.post(");
  return next >= 0 ? source.slice(start, start + 1 + next) : source.slice(start);
}
it("parses the request before spending anything", () => {
  const h = handler();
  assert.match(h, /parseAssessmentRequest\(req\.body\)/);
  assert.ok(h.indexOf("parseAssessmentRequest") < h.indexOf("generateContent("));
});
it("answers 400 on a bad request", () => assert.match(handler(), /status\(400\)/));
it("forces contextSource teacher so nothing is pooled", () => assert.match(handler(), /contextSource: "teacher"/));
it("uses its own kind and prompts, and returns the method id", () => {
  const h = handler();
  assert.match(h, /kind: "assessment-method"/);
  assert.match(h, /assessmentMethodPromptAr/);
  assert.match(h, /assessmentMethodPromptEn/);
  assert.match(h, /methodId: parsed\.value\.methodId/);
});
it("promises no book figures, because the sheet prints none", () => {
  assert.match(handler(), /systemPrompt: systemPrompt\(isAr\),/);
  assert.doesNotMatch(handler(), /hasBookFigures/);
});
it("reports errors through respondAiError", () => assert.match(handler(), /respondAiError\(err, res, "generate assessment method"\)/));
