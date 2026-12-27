/**
 * The remedial plan's core: weak objectives (class percent under 60, the gaps panel's rule), the students under the line
 * on each in THIS exam, finished papers only.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildRemedialPlan, MAX_PLAN_OBJECTIVES, type PlanPaper } from "../remedialPlan.ts";
import type { ObjectiveScore } from "../scoring.ts";

function o(objectiveId: string, earned: number, total: number): ObjectiveScore {
  return { objectiveId, earned, total, percent: total > 0 ? (earned / total) * 100 : 0,
    questionCount: 1, marksLost: total - earned, bloomsRank: 2 };
}
const paper = (studentId: string, name: string, scores: ObjectiveScore[], isProvisional = false, archived = false): PlanPaper =>
  ({ studentId, displayName: name, isProvisional, archived, objectiveScores: scores });
const info = (id: string) => ({ title: `T ${id}`, titleAr: `هدف ${id}`, lessonId: id === "oX" ? null : `kbl-${id}`, lessonTitleAr: `درس ${id}` });

describe("buildRemedialPlan", () => {
  it("returns no objectives for an exam with no marked paper", () => {
    assert.deepEqual(buildRemedialPlan([], info), { paperCount: 0, leftOut: 0, objectives: [] });
  });

  it("lists only objectives whose class percent is under 60, with who is under the line", () => {
    const plan = buildRemedialPlan([
      paper("s1", "أحمد", [o("oA", 1, 10), o("oB", 9, 10)]),
      paper("s2", "ليلى", [o("oA", 5, 10), o("oB", 8, 10)]),
      paper("s3", "عمر", [o("oA", 9, 10), o("oB", 9, 10)]),
    ], info);
    assert.equal(plan.paperCount, 3);
    assert.deepEqual(plan.objectives.map(x => x.objectiveId), ["oA"]); // oA class = 15/30 = 50; oB = 26/30
    const a = plan.objectives[0]!;
    assert.equal(a.classPercent, 50);
    assert.equal(a.studentCount, 3);
    assert.equal(a.studentsBelowGap, 2);
    assert.deepEqual(a.students.map(s => [s.studentId, s.percent]), [["s1", 10], ["s2", 50]]); // weakest first
    assert.equal(a.titleAr, "هدف oA");
    assert.equal(a.lessonId, "kbl-oA");
  });

  it("a student exactly at 60% is not under the line", () => {
    const plan = buildRemedialPlan([
      paper("s1", "أحمد", [o("oA", 6, 10)]),
      paper("s2", "ليلى", [o("oA", 0, 10)]),
    ], info);
    assert.deepEqual(plan.objectives[0]!.students.map(s => s.studentId), ["s2"]);
  });

  it("leaves provisional papers out and says how many", () => {
    const plan = buildRemedialPlan([
      paper("s1", "أحمد", [o("oA", 0, 10)]),
      paper("s2", "ليلى", [o("oA", 0, 10)], true),
    ], info);
    assert.equal(plan.paperCount, 1);
    assert.equal(plan.leftOut, 1);
    assert.deepEqual(plan.objectives[0]!.students.map(s => s.studentId), ["s1"]);
  });

  it("ignores papers with no objective breakdown (unmarked)", () => {
    const plan = buildRemedialPlan([paper("s1", "أحمد", []), paper("s2", "ليلى", [o("oA", 0, 10)])], info);
    assert.equal(plan.paperCount, 1);
    assert.equal(plan.leftOut, 0);
  });

  it("orders by marks lost, caps at the maximum, and breaks ties by objective id", () => {
    const scores = ["o1", "o2", "o3", "o4", "o5"].map((id, i) => o(id, 0, 10 + i));
    const plan = buildRemedialPlan([paper("s1", "أحمد", scores)], info);
    assert.equal(plan.objectives.length, MAX_PLAN_OBJECTIVES);
    assert.deepEqual(plan.objectives.map(x => x.objectiveId), ["o5", "o4", "o3", "o2"]);
    const tie = buildRemedialPlan([paper("s1", "أحمد", [o("oB", 0, 10), o("oA", 0, 10)])], info);
    assert.deepEqual(tie.objectives.map(x => x.objectiveId), ["oA", "oB"]);
  });

  it("keeps an objective the catalogue cannot describe, with empty titles and no lesson", () => {
    const plan = buildRemedialPlan([paper("s1", "أحمد", [o("prior:x", 0, 10)])], () => undefined);
    assert.equal(plan.objectives[0]!.titleAr, "");
    assert.equal(plan.objectives[0]!.lessonId, null);
  });

  it("an objective met by only some students counts only those who met it", () => {
    const plan = buildRemedialPlan([
      paper("s1", "أحمد", [o("oA", 0, 10)]),
      paper("s2", "ليلى", [o("oB", 10, 10)]),
    ], info);
    const a = plan.objectives.find(x => x.objectiveId === "oA")!;
    assert.equal(a.studentCount, 1);
    assert.equal(a.studentsBelowGap, 1);
  });

  it("an archived student's score stays in the class numbers but the student is never named", () => {
    const plan = buildRemedialPlan([
      paper("s1", "أحمد", [o("oA", 0, 10)]),
      paper("s2", "ليلى", [o("oA", 2, 10)], false, true),
      paper("s3", "عمر", [o("oA", 9, 10)]),
    ], info);
    const a = plan.objectives[0]!;
    assert.equal(plan.paperCount, 3);
    assert.equal(a.classPercent, 36.67); // 11/30, rounded by aggregateClass; the archived paper still counts, as on the gaps panel
    assert.equal(a.studentsBelowGap, 2);
    assert.equal(a.studentCount, 3);
    assert.deepEqual(a.students.map(s => s.studentId), ["s1"]); // 2 below the line, 1 named
    assert.ok(!JSON.stringify(plan).includes("ليلى"));
  });
});
