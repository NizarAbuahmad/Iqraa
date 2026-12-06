/**
 * What a re-check paper is made of — pure choices, no database.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FIRST_GRADE_EVALUATION_TYPES } from "@workspace/exam-paper";
import {
  MAX_RETEST_OBJECTIVES,
  chooseRetestObjectives,
  retestTypes,
  sameObjectives,
} from "../retestPlan.ts";
import { moduleFor } from "../questionTypes.ts";

const gaps = (...ids: string[]) => ids.map(objectiveId => ({ objectiveId }));

describe("retestTypes", () => {
  it("is only types that mark themselves", () => {
    for (const grade of ["grade-4", "grade-10"]) {
      const types = retestTypes(grade);
      assert.ok(types.length > 0);
      for (const t of types) {
        assert.equal(moduleFor(t)?.defaultGradingMode, "deterministic", `${grade} ${t}`);
      }
    }
  });

  it("never offers a type that needs the teacher or a model", () => {
    const types = retestTypes("grade-10");
    for (const t of ["short_answer", "open_ended", "problem_solving", "practical_task", "read_aloud", "dictation"] as const) {
      assert.ok(!types.includes(t), t);
    }
  });

  it("stays inside what a Grade 1 paper allows", () => {
    const allowed: readonly string[] = FIRST_GRADE_EVALUATION_TYPES;
    for (const t of retestTypes("grade-1")) assert.ok(allowed.includes(t), t);
  });
});

describe("chooseRetestObjectives", () => {
  const source = ["a", "b", "c", "d", "e"];

  it("defaults to the top gaps, capped at three", () => {
    const r = chooseRetestObjectives(gaps("a", "b", "c", "d"), source);
    assert.deepEqual(r, { ok: true, objectiveIds: ["a", "b", "c"] });
    assert.equal(MAX_RETEST_OBJECTIVES, 3);
  });

  it("says so when the class has no gaps", () => {
    const r = chooseRetestObjectives([], source);
    assert.equal(r.ok, false);
    assert.equal(r.ok === false && r.code, "no_gaps");
  });

  it("takes the teacher's pick when every id is on the source paper", () => {
    assert.deepEqual(chooseRetestObjectives(gaps("a"), source, ["c", "b"]), {
      ok: true,
      objectiveIds: ["c", "b"],
    });
  });

  it("drops a repeated id rather than counting it twice", () => {
    assert.deepEqual(chooseRetestObjectives(gaps("a"), source, ["c", "c"]), { ok: true, objectiveIds: ["c"] });
  });

  it("refuses an objective the source paper never tested", () => {
    const r = chooseRetestObjectives(gaps("a"), source, ["a", "zzz"]);
    assert.equal(r.ok === false && r.code, "unknown_objective");
  });

  it("refuses more than three, and none", () => {
    const four = chooseRetestObjectives(gaps("a"), source, ["a", "b", "c", "d"]);
    assert.equal(four.ok === false && four.code, "too_many_objectives");
    const none = chooseRetestObjectives(gaps("a"), source, []);
    assert.equal(none.ok === false && none.code, "no_gaps");
  });
});

describe("sameObjectives", () => {
  it("ignores order, not membership", () => {
    assert.ok(sameObjectives(["a", "b"], ["b", "a"]));
    assert.ok(!sameObjectives(["a", "b"], ["a"]));
    assert.ok(!sameObjectives(["a", "b"], ["a", "c"]));
  });
});
