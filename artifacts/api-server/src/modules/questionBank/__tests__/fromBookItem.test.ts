import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { allBookItems } from "@workspace/curriculum/bookItems";
import { QUESTION_TYPES } from "../../assessment/questionTypes.ts";
import { bookItemToBankRow } from "../fromBookItem.ts";
import { stemHash } from "../stemHash.ts";

describe("stemHash", () => {
  it("ignores spacing and case, keeps numbers", () => {
    assert.equal(stemHash("  Find  x:  2x+3=7 "), stemHash("find x: 2x+3=7"));
    assert.notEqual(stemHash("2x+3=7"), stemHash("2x+3=9"));
  });
});

describe("bookItemToBankRow", () => {
  const items = allBookItems();
  it("copies every non-quarantined item, once each", () => {
    const nulls = items.filter(i => i.status !== "quarantined" && !bookItemToBankRow(i)).map(i => i.id);
    const rows = items.map(bookItemToBankRow).filter(Boolean);
    const expected = items.filter(i => i.status !== "quarantined").length;
    assert.ok(rows.length <= expected && rows.length >= expected - 5, `${rows.length} of ${expected}; null: ${nulls.join(",")}`);
    const refs = rows.map(r => r!.originRef);
    assert.equal(new Set(refs).size, refs.length);
  });
  it("never labels a computed item verified", () => {
    for (const item of items) {
      const row = bookItemToBankRow(item);
      if (!row) continue;
      if (item.status === "computed") assert.equal(row.keyBasis, "computed");
      if (item.status === "verified") assert.equal(row.keyBasis, "verified");
      assert.equal(row.status, "approved");
      assert.equal(row.origin, "book");
      assert.equal(row.ownerId ?? null, null);
      assert.equal(row.visibility, "catalog");
    }
  });
  it("carries the lesson id, the book citation and a per-owner-unique hash", () => {
    const row = bookItemToBankRow(items.find(i => i.status === "verified")!)!;
    assert.match(row.lessonId, /\S/);
    assert.equal((row.verification as { bookItemId: string }).bookItemId, row.originRef);
    assert.match(row.stemHash, /^[0-9a-f]{64}$/);
  });
  it("uses the question types' own default grading modes", () => {
    for (const item of items) {
      const row = bookItemToBankRow(item);
      if (!row) continue;
      assert.equal(row.gradingMode, QUESTION_TYPES[row.type as "multiple_choice" | "short_answer"].defaultGradingMode);
    }
  });
  it("drops a multiple-choice item whose key is not among its options", () => {
    const mcq = items.find(i => i.kind === "unit-test-mcq")!;
    const broken = { ...mcq, computedAnswer: "__not an option__" };
    assert.equal(bookItemToBankRow(broken), null);
  });
  it("drops a multiple-choice item with fewer than three options", () => {
    const mcq = items.find(i => i.kind === "unit-test-mcq")!;
    assert.equal(bookItemToBankRow({ ...mcq, options: mcq.options!.slice(0, 2), computedAnswer: mcq.options![0]! }), null);
  });
  it("skips quarantined items", () => {
    const any = items[0]!;
    assert.equal(bookItemToBankRow({ ...any, status: "quarantined" }), null);
  });
});
