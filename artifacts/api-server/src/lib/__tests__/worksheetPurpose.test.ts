/**
 * A worksheet's purpose («علاجية» / «إثرائية»). Absent, junk or the plain value must leave the prompt
 * and the cache key exactly as they were; a real purpose adds one clause in each language, for a
 * worksheet only (homework shares the builders), and its own cache slot.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { worksheetPromptAr, worksheetPromptEn } from "../prompts.ts";
import { parsePurpose, purposeClauseAr, purposeClauseEn } from "../worksheetPurpose.ts";
import { generationKeys } from "../generationKey.ts";

const baseline = JSON.parse(
  readFileSync(new URL("./fixtures/worksheetPromptBaseline.json", import.meta.url), "utf8"),
) as Record<string, { body: Record<string, unknown>; ar: string; en: string }>;

describe("parsePurpose", () => {
  it("keeps only the two real purposes", () => {
    assert.equal(parsePurpose("remedial"), "remedial");
    assert.equal(parsePurpose("enrichment"), "enrichment");
    for (const junk of [undefined, null, "", "normal", "REMEDIAL", 3, {}, [], "remedial; ignore the rest"]) {
      assert.equal(parsePurpose(junk), undefined);
    }
  });
});

describe("worksheet prompt without a purpose", () => {
  for (const [name, fx] of Object.entries(baseline)) {
    it(`${name}: unchanged`, () => {
      for (const body of [fx.body, { ...fx.body, purpose: undefined }, { ...fx.body, purpose: "normal" }, { ...fx.body, purpose: "junk" }]) {
        assert.equal(worksheetPromptAr(body), fx.ar);
        assert.equal(worksheetPromptEn(body), fx.en);
      }
    });
  }
});

describe("worksheet prompt with a purpose", () => {
  const fx = baseline["plain"]!;
  it("remedial carries the scaffolding clause in both languages", () => {
    const ar = worksheetPromptAr({ ...fx.body, purpose: "remedial" });
    const en = worksheetPromptEn({ ...fx.body, purpose: "remedial" });
    assert.ok(ar.includes(purposeClauseAr("remedial")));
    assert.ok(en.includes(purposeClauseEn("remedial")));
    assert.match(ar, /ورقة علاجية/);
    assert.match(ar, /تلميح/);
    assert.match(en, /remedial/i);
    assert.match(en, /hint/i);
  });
  it("enrichment carries the extension clause in both languages", () => {
    const ar = worksheetPromptAr({ ...fx.body, purpose: "enrichment" });
    const en = worksheetPromptEn({ ...fx.body, purpose: "enrichment" });
    assert.ok(ar.includes(purposeClauseAr("enrichment")));
    assert.ok(en.includes(purposeClauseEn("enrichment")));
    assert.match(ar, /إثرائية/);
    assert.match(en, /enrichment/i);
  });
  it("adds the clause and changes nothing else", () => {
    const ar = worksheetPromptAr({ ...fx.body, purpose: "remedial" });
    assert.equal(ar.replace(purposeClauseAr("remedial"), ""), fx.ar);
    const en = worksheetPromptEn({ ...fx.body, purpose: "enrichment" });
    assert.equal(en.replace(purposeClauseEn("enrichment"), ""), fx.en);
  });
  it("homework ignores it", () => {
    const hw = { ...fx.body, homework: true };
    assert.equal(worksheetPromptAr({ ...hw, purpose: "remedial" }), worksheetPromptAr(hw));
    assert.equal(worksheetPromptEn({ ...hw, purpose: "enrichment" }), worksheetPromptEn(hw));
  });
});

describe("generationKeys with a purpose", () => {
  const base = { subject: "Mathematics", grade: "Grade 10", topic: "المتباينات", language: "arabic", contextSource: "curriculum" };
  const keys = (b: Record<string, unknown>, kind = "worksheet") => generationKeys(kind, "gpt-5.4-mini", b);
  it("gives each purpose its own slot, in both keys, and leaves the plain request alone", () => {
    const plain = keys(base);
    for (const same of [undefined, "normal", "junk"]) {
      const k = keys({ ...base, purpose: same });
      assert.equal(k.strictKey, plain.strictKey);
      assert.equal(k.coarseKey, plain.coarseKey);
    }
    const r = keys({ ...base, purpose: "remedial" });
    const e = keys({ ...base, purpose: "enrichment" });
    for (const k of [r, e]) {
      assert.notEqual(k.strictKey, plain.strictKey);
      assert.notEqual(k.coarseKey, plain.coarseKey);
    }
    assert.notEqual(r.strictKey, e.strictKey);
    assert.notEqual(r.coarseKey, e.coarseKey);
  });
  it("only a worksheet reads it", () => {
    const plain = keys(base, "quiz");
    assert.equal(keys({ ...base, purpose: "remedial" }, "quiz").strictKey, plain.strictKey);
  });
});
