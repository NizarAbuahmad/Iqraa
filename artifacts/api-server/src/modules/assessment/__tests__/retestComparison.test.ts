/**
 * Before/after for a re-check. The cases that decide whether the figure can be
 * trusted: only students who sat both, only finished papers, marks-weighted, and
 * silence rather than noise for a small class.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { RETEST_MIN_PAIRED, compareRetest, type SatPaper } from "../retestComparison.ts";
import type { ObjectiveScore } from "../scoring.ts";

const o = (objectiveId: string, earned: number, total: number): ObjectiveScore => ({
  objectiveId,
  earned,
  total,
  percent: total > 0 ? (earned / total) * 100 : 0,
  questionCount: 1,
  marksLost: total - earned,
  bloomsRank: 2,
});
const paper = (studentId: string | null, scores: ObjectiveScore[], isProvisional = false): SatPaper => ({
  studentId,
  objectiveScores: scores,
  isProvisional,
});
/** n students, each with the same score on one objective. */
const class_ = (n: number, make: () => ObjectiveScore[], prefix = "s") =>
  Array.from({ length: n }, (_, i) => paper(`${prefix}${i}`, make()));

describe("compareRetest", () => {
  it("compares a class that improved, per objective", () => {
    const source = class_(6, () => [o("a", 2, 10), o("b", 8, 10)]);
    const retest = class_(6, () => [o("a", 8, 10), o("b", 8, 10)]);
    const r = compareRetest(source, retest, ["a", "b"]);
    assert.equal(r.paired, 6);
    assert.equal(r.tooFew, false);
    const a = r.objectives.find(x => x.objectiveId === "a")!;
    assert.deepEqual(
      [a.before, a.after, a.delta, a.belowBefore, a.belowAfter, a.students],
      [20, 80, 60, 6, 0, 6],
    );
    assert.equal(r.objectives.find(x => x.objectiveId === "b")!.delta, 0);
    assert.equal(r.stillBelow, 0);
  });

  it("shows nothing but the head-count below the minimum", () => {
    const n = RETEST_MIN_PAIRED - 1;
    const r = compareRetest(class_(n, () => [o("a", 2, 10)]), class_(n, () => [o("a", 9, 10)]), ["a"]);
    assert.equal(r.tooFew, true);
    assert.equal(r.paired, n);
    assert.deepEqual(r.objectives, []);
  });

  it("counts only students who sat both: a class of 10 against 5 who sat the re-check", () => {
    const source = class_(10, () => [o("a", 5, 10)]);
    const retest = class_(5, () => [o("a", 9, 10)]);
    const r = compareRetest(source, retest, ["a"]);
    assert.equal(r.paired, 5);
    assert.equal(r.objectives[0]!.students, 5);
    // The five who came back were at 50% before, not the whole class's figure.
    assert.equal(r.objectives[0]!.before, 50);
  });

  it("leaves out a paper still being marked, on either side", () => {
    const source = [...class_(5, () => [o("a", 2, 10)]), paper("late", [o("a", 0, 10)], true)];
    const retest = [...class_(5, () => [o("a", 8, 10)]), paper("late", [o("a", 10, 10)])];
    const r = compareRetest(source, retest, ["a"]);
    assert.equal(r.paired, 5, "a provisional paper does not pair");
  });

  it("ignores a paper that cannot be matched to a student", () => {
    const source = [...class_(5, () => [o("a", 2, 10)]), paper(null, [o("a", 0, 10)])];
    const retest = [...class_(5, () => [o("a", 8, 10)]), paper(null, [o("a", 10, 10)])];
    assert.equal(compareRetest(source, retest, ["a"]).paired, 5);
  });

  it("weights by marks, not by the mean of percentages", () => {
    // One student earned 1 of 10, four earned 1 of 2: percentages 10 and 50 average 42,
    // but the class earned 5 of 18 marks.
    const source = [
      paper("s0", [o("a", 1, 10)]),
      ...Array.from({ length: 4 }, (_, i) => paper(`s${i + 1}`, [o("a", 1, 2)])),
    ];
    const retest = Array.from({ length: 5 }, (_, i) => paper(`s${i}`, [o("a", 2, 2)]));
    const r = compareRetest(source, retest, ["a"]);
    assert.equal(r.objectives[0]!.before, 27.78); // 5 / 18, not 42
    assert.equal(r.objectives[0]!.after, 100);
  });

  it("drops an objective only one paper tested", () => {
    const source = class_(5, () => [o("a", 2, 10), o("only-before", 1, 10)]);
    const retest = class_(5, () => [o("a", 8, 10), o("only-after", 9, 10)]);
    const r = compareRetest(source, retest, ["a", "only-before", "only-after"]);
    assert.deepEqual(r.objectives.map(x => x.objectiveId), ["a"]);
  });

  it("counts a student still under the line once, however many objectives", () => {
    const source = class_(5, () => [o("a", 2, 10), o("b", 2, 10)]);
    const retest = [
      paper("s0", [o("a", 3, 10), o("b", 3, 10)]), // under on both
      paper("s1", [o("a", 3, 10), o("b", 9, 10)]), // under on one
      ...["s2", "s3", "s4"].map(id => paper(id, [o("a", 9, 10), o("b", 9, 10)])),
    ];
    const r = compareRetest(source, retest, ["a", "b"]);
    assert.equal(r.stillBelow, 2);
  });

  it("shows a class that got worse as it is", () => {
    const r = compareRetest(class_(5, () => [o("a", 8, 10)]), class_(5, () => [o("a", 4, 10)]), ["a"]);
    assert.equal(r.objectives[0]!.delta, -40);
    assert.equal(r.objectives[0]!.belowAfter, 5);
  });
});
