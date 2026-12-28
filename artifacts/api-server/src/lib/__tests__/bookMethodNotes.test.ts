import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { bookMethodNote } from "../bookMethodNotes.ts";
import { withGrounding } from "../grounding.ts";

const MULT = "kbl-g5-math-s1-nccd-u2_l3";

describe("bookMethodNote: the Grade 5 «ضَرْبُ الأَعْدادِ» lesson (student book pp. 38-39)", () => {
  it("states the book's method in Arabic: estimate, stacked steps with carries, the check", () => {
    const n = bookMethodNote(MULT, true)!;
    assert.ok(n);
    for (const re of [/أقدّر|التقدير/, /عموديًّا|الضرب العمودي/, /أحمل/, /معقولية/, /1263 × 8/, /10104/, /325 × 21/, /6825/]) assert.match(n, re);
  });

  it("states it in English too, and forbids the methods the book does not use", () => {
    const n = bookMethodNote(MULT, false)!;
    for (const re of [/estimate/i, /stack/i, /carry/i, /reasonable/i, /1263 × 8/, /10104/, /325 × 21/, /6825/, /grid/i, /lattice/i]) assert.match(n, re);
    assert.match(bookMethodNote(MULT, true)!, /الشبكة/);
  });

  it("every equation it writes is true", () => {
    for (const isAr of [true, false]) {
      const eqs = [...bookMethodNote(MULT, isAr)!.matchAll(/(\d+) ([×+]) (\d+) = (\d+)/g)];
      assert.ok(eqs.length >= 8, `only ${eqs.length}`);
      for (const [m, x, op, y, z] of eqs) assert.equal(op === "×" ? +x! * +y! : +x! + +y!, +z!, m);
    }
  });

  it("only that lesson has one", () => {
    for (const id of ["kbl-g5-math-s1-nccd-u2_l1", "kbl-g4-math-s1-nccd-u2_l3", "", undefined, null, 5]) assert.equal(bookMethodNote(id as never, true), null);
  });
});

describe("withGrounding: the note rides with the book text", () => {
  const body = { topic: "ضَرْبُ الأَعْدادِ", lessonId: MULT, additionalContext: "ركّز على الطلبة الضعفاء" };

  it("appends it after the caller's own context, which stays first and byte-identical", () => {
    const out = withGrounding(body, true).body.additionalContext as string;
    assert.ok(out.startsWith("ركّز على الطلبة الضعفاء"));
    assert.ok(out.includes(bookMethodNote(MULT, true)!));
  });

  it("is added even when no book text is found, and then the request's grounding stays null", () => {
    const r = withGrounding<Record<string, unknown>>({ topic: "x", lessonId: MULT, grounding: "none" }, false);
    assert.equal(r.grounding, null);
    assert.ok((r.body.additionalContext as string).includes(bookMethodNote(MULT, false)!));
  });

  it("changes nothing for a lesson with no note: the very same body comes back", () => {
    const b = { topic: "x", grounding: "none", lessonId: "kbl-g5-math-s1-nccd-u2_l1" };
    assert.equal(withGrounding(b, true).body, b);
  });

  it("is not added twice when the caller's context already holds it", () => {
    const once = withGrounding(body, true).body;
    const twice = withGrounding(once, true).body.additionalContext as string;
    assert.equal(twice.split(bookMethodNote(MULT, true)!).length - 1, 1);
  });
});
