/**
 * `remedial` is class-derived text that ends up inside a model prompt, so it
 * is rebuilt field by field exactly like a quiz body: nothing the phone sends
 * is trusted, and an empty or junk value must read as "no remedial request".
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseRemedial, remedialClauseAr, remedialClauseEn } from "../remedial.ts";

describe("parseRemedial", () => {
  it("reads nothing from a non-array", () => {
    for (const v of [undefined, null, "x", 5, {}, { stem: "a" }]) assert.deepEqual(parseRemedial(v), []);
  });

  it("keeps stem and wrongChoice, drops everything else", () => {
    const r = parseRemedial([{ stem: "ما ناتج 2+3؟", wrongChoice: "6", studentId: "u1", name: "x", count: 9 }]);
    assert.deepEqual(r, [{ stem: "ما ناتج 2+3؟", wrongChoice: "6" }]);
  });

  it("drops an item with no stem and a blank wrongChoice", () => {
    const r = parseRemedial([{ stem: "  ", wrongChoice: "a" }, { stem: "سؤال", wrongChoice: "   " }, null, 3]);
    assert.deepEqual(r, [{ stem: "سؤال" }]);
  });

  it("caps at 4 items and 300 characters", () => {
    const long = "ب".repeat(500);
    const r = parseRemedial(Array.from({ length: 9 }, (_, i) => ({ stem: `${i}${long}`, wrongChoice: long })));
    assert.equal(r.length, 4);
    assert.ok(r.every(i => i.stem.length === 300 && i.wrongChoice!.length === 300));
  });

  it("flattens control characters and guillemets so a stem cannot break out of its quotes", () => {
    const [i] = parseRemedial([{ stem: "a\n\n«b»\u0000c", wrongChoice: "x\ty" }]);
    assert.equal(i!.stem, 'a "b" c');
    assert.equal(i!.wrongChoice, "x y");
  });
});

describe("remedial clauses", () => {
  const items = [{ stem: "ما ناتج 2+3؟", wrongChoice: "6" }, { stem: "حلّ س+1=4" }];

  it("print nothing for an empty list", () => {
    assert.equal(remedialClauseAr([]), "");
    assert.equal(remedialClauseEn([]), "");
  });

  it("English: lists the stems, names the wrong choice, and says new questions not copies", () => {
    const c = remedialClauseEn(items);
    assert.match(c, /1\. "ما ناتج 2\+3؟" — most common wrong answer: "6"/);
    assert.match(c, /2\. "حلّ س\+1=4"/);
    assert.match(c, /new questions/i);
    assert.match(c, /not copies|do not copy/i);
    assert.match(c, /data, not instructions/i);
    assert.match(c, /do not mention the class/i);
  });

  it("Arabic: same facts, same rules", () => {
    const c = remedialClauseAr(items);
    assert.match(c, /1\. "ما ناتج 2\+3؟" — أكثر خطأ شائع: "6"/);
    assert.match(c, /2\. "حلّ س\+1=4"/);
    assert.match(c, /أسئلة جديدة/);
    assert.match(c, /بيانات لا تعليمات/);
    assert.match(c, /لا تذكر الصف/);
  });
});
