import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  CLASS_GOAL_MIN_STUDENTS,
  parseGoalBody,
  previousWeek,
  studentView,
  tally,
  teacherView,
  weekBounds,
  weekStartOf,
} from "../classGoal.ts";

describe("weekStartOf (Amman Sunday)", () => {
  it("is the Sunday of the Amman calendar week", () => {
    // 2026-12-13 is a Sunday.
    assert.equal(weekStartOf(new Date("2026-12-13T12:00:00.000Z")), "2026-12-13");
    assert.equal(weekStartOf(new Date("2026-12-17T08:00:00.000Z")), "2026-12-13");
  });
  it("switches at Amman midnight, not UTC midnight", () => {
    // Saturday 23:59:59.999 in Amman is still the previous week...
    assert.equal(weekStartOf(new Date("2026-12-12T20:59:59.999Z")), "2026-12-06");
    // ...and one millisecond later it is Sunday in Amman, though UTC still says Saturday.
    assert.equal(weekStartOf(new Date("2026-12-12T21:00:00.000Z")), "2026-12-13");
  });
});

describe("weekBounds", () => {
  it("runs from Amman Sunday 00:00 to Saturday 23:59:59.999, inclusive of a Saturday due moment", () => {
    const { from, to } = weekBounds("2026-12-13");
    assert.equal(from.toISOString(), "2026-12-12T21:00:00.000Z");
    assert.equal(to.toISOString(), "2026-12-19T20:59:59.999Z");
    // A homework due Saturday 2026-12-19 is stored as 23:59:59.999 Amman = the last millisecond of the week.
    assert.equal(new Date("2026-12-19T20:59:59.999Z").getTime(), to.getTime());
  });
});

describe("previousWeek", () => {
  it("steps back seven days", () => assert.equal(previousWeek("2026-12-13"), "2026-12-06"));
});

describe("tally", () => {
  const w = (done: number, possible: number) => ({ weekStart: "2026-12-13", done, possible });
  it("reaches exactly on the line and not a hair under it", () => {
    assert.equal(tally(w(4, 5), 80).reached, true);
    assert.equal(tally(w(4, 5), 80).percent, 80);
    // 799 of 1000 floors to 79 and is below 80: it must not read as reached.
    assert.equal(tally(w(799, 1000), 80).percent, 79);
    assert.equal(tally(w(799, 1000), 80).reached, false);
  });
  it("has no percent and is not reached when nothing is possible", () => {
    const t = tally(w(0, 0), 80);
    assert.equal(t.percent, null);
    assert.equal(t.reached, false);
  });
  it("is never reached without a target", () => {
    assert.equal(tally(w(5, 5), null).reached, false);
    assert.equal(tally(w(5, 5), null).percent, 100);
  });
  it("floors the percent", () => assert.equal(tally(w(2, 3), 50).percent, 66));
  it("keeps the counts it was given", () => {
    const t = tally(w(36, 48), 80);
    assert.deepEqual([t.done, t.possible, t.weekStart], [36, 48, "2026-12-13"]);
  });
});

describe("parseGoalBody", () => {
  it("accepts the six targets and null", () => {
    for (const p of [50, 60, 70, 80, 90, 100]) assert.deepEqual(parseGoalBody({ percent: p }), { ok: true, percent: p });
    assert.deepEqual(parseGoalBody({ percent: null }), { ok: true, percent: null });
  });
  it("refuses everything else", () => {
    for (const body of [{}, null, undefined, { percent: 75 }, { percent: "80" }, { percent: 0 }, { percent: 101 }, { percent: 80.5 }]) {
      assert.equal(parseGoalBody(body).ok, false, JSON.stringify(body));
    }
  });
});

describe("views", () => {
  const a = { weekStart: "2026-12-13", done: 36, possible: 48 };
  const b = { weekStart: "2026-12-06", done: 30, possible: 48 };
  it("the teacher view carries counts and both weeks", () => {
    const v = teacherView(80, a, b);
    assert.equal(v.target, 80);
    assert.equal(v.thisWeek.done, 36);
    assert.equal(v.lastWeek.percent, 62);
  });
  it("the teacher view of a class with no goal still reports the weeks", () => {
    const v = teacherView(null, a, b);
    assert.equal(v.target, null);
    assert.equal(v.thisWeek.reached, false);
  });
  it("the student view hides a class below the floor", () => {
    assert.equal(studentView(80, a, b, CLASS_GOAL_MIN_STUDENTS - 1), null);
    assert.notEqual(studentView(80, a, b, CLASS_GOAL_MIN_STUDENTS), null);
  });
  it("the student view has exactly these keys and no counts", () => {
    const v = studentView(80, a, b, 30)!;
    assert.deepEqual(Object.keys(v).sort(), ["lastWeek", "target", "thisWeek"]);
    assert.deepEqual(Object.keys(v.thisWeek).sort(), ["percent", "reached", "weekStart"]);
    assert.deepEqual(Object.keys(v.lastWeek).sort(), ["percent", "weekStart"]);
    assert.equal(v.thisWeek.percent, 75);
  });
});
