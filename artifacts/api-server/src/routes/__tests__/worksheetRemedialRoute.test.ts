/**
 * The route half of the remedial privacy lock. A remedial worksheet request
 * must never reach the shared `ai_artifacts` pool, and `/generate/worksheet`
 * is the second of three locks: it re-parses `remedial` itself, forces
 * `contextSource: "teacher"` when anything survives, and deletes the field when
 * nothing does — all BEFORE `withGrounding` builds the body the prompt and the
 * pool key are made from. The routes cannot be imported under `node --test`
 * (they load `@workspace/db` at module scope), so this is a source scan, as in
 * `artifactReportReason.test.ts`: it proves the block is written and ordered,
 * not that a request travels it.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));

/** The text of the `/generate/worksheet` handler, up to the next route. */
function worksheetHandler(): string {
  const source = readFileSync(path.resolve(here, "../generate.ts"), "utf8");
  const start = source.indexOf('generateRouter.post("/generate/worksheet"');
  assert.ok(start >= 0, "worksheet route not found");
  const rest = source.slice(start + 1);
  const next = rest.indexOf("generateRouter.post(");
  return next >= 0 ? source.slice(start, start + 1 + next) : source.slice(start);
}

describe("/generate/worksheet keeps remedial requests out of the shared pool", () => {
  it("re-parses remedial from the body with parseRemedial", () => {
    assert.match(worksheetHandler(), /const remedial = parseRemedial\(req\.body\.remedial\)/);
  });

  it("forces contextSource 'teacher' and the rebuilt list when anything survives", () => {
    assert.match(
      worksheetHandler(),
      /if \(remedial\.length > 0\) \{[^}]*rawBody\.remedial = remedial;[^}]*rawBody\.contextSource = "teacher";[^}]*\}/,
    );
  });

  it("deletes the field when nothing survives, so a plain request is unchanged", () => {
    assert.match(worksheetHandler(), /else delete rawBody\.remedial/);
  });

  it("does all of it before withGrounding builds the body", () => {
    const h = worksheetHandler();
    const parse = h.indexOf("parseRemedial(req.body.remedial)");
    const force = h.indexOf('rawBody.contextSource = "teacher"');
    const del = h.indexOf("delete rawBody.remedial");
    const grounding = h.indexOf("withGrounding(");
    assert.ok(parse >= 0 && force >= 0 && del >= 0 && grounding >= 0, "block or withGrounding missing");
    assert.ok(parse < grounding && force < grounding && del < grounding, "remedial lock must precede withGrounding");
    assert.ok(parse < force, "the body is parsed before it is forced");
  });

  it("hands withGrounding the rebuilt body, not req.body", () => {
    assert.match(worksheetHandler(), /withGrounding\(rawBody,/);
  });
});
