import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  marksForSemester,
  responsibilityHint,
  understandingForLessons,
  type EvidenceRow,
  type LessonInfo,
} from "../studentReport.ts";
import { COMPETENCY_KEYS } from "../../modules/assessment/competency.ts";
import { COMPETENCY_ORDER } from "@workspace/student-report";
import type { LevelBandInput, ObjectiveScore } from "../../modules/assessment/scoring.ts";

const bands: LevelBandInput[] = [
  { key: "beginner", minPercent: 0, maxPercent: 49.99 },
  { key: "developing", minPercent: 50, maxPercent: 69.99 },
  { key: "proficient", minPercent: 70, maxPercent: 84.99 },
  { key: "advanced", minPercent: 85, maxPercent: 100 },
];

const obj = (objectiveId: string, earned: number, total: number, questionCount: number): ObjectiveScore => ({
  objectiveId,
  earned,
  total,
  percent: total > 0 ? Math.round((earned / total) * 10000) / 100 : 0,
  questionCount,
  marksLost: total - earned,
  bloomsRank: 1,
});

const comp = (earned: number, total: number, questionCount: number) => ({ earned, total, questionCount });

function row(over: Partial<EvidenceRow> = {}): EvidenceRow {
  return {
    evaluationId: "e1",
    title: "اختبار",
    submittedAt: new Date("2026-10-10T09:00:00Z"),
    gradedAt: null,
    earned: 4,
    total: 8,
    isProvisional: false,
    competencyScores: {},
    objectiveScores: [],
    ...over,
  };
}

const describeObjective = (id: string): LessonInfo | null => {
  if (id === "o1" || id === "o2") return { titleAr: `هدف ${id}`, lessonId: "L1", lessonTitleAr: "الدرس الأول" };
  if (id === "o3") return { titleAr: "هدف o3", lessonId: "L2", lessonTitleAr: "الدرس الثاني" };
  if (id === "o4") return { titleAr: "هدف o4", lessonId: null, lessonTitleAr: "" };
  return null;
};

const noSupport = new Map();

describe("the competency list the report shows is the one the exams use", () => {
  it("lib/student-report orders the same four keys as the API's COMPETENCY_KEYS", () => {
    assert.deepEqual([...COMPETENCY_ORDER], [...COMPETENCY_KEYS]);
  });
});

describe("understandingForLessons: the latest evidence wins", () => {
  it("a failed October attempt followed by a mastered November retake reads as mastered", () => {
    const rows = [
      row({ evaluationId: "a", submittedAt: new Date("2026-10-10T09:00:00Z"), objectiveScores: [obj("o1", 1, 4, 4)] }),
      row({ evaluationId: "b", submittedAt: new Date("2026-11-20T09:00:00Z"), objectiveScores: [obj("o1", 4, 4, 4)] }),
    ];
    const [lesson] = understandingForLessons(rows, describeObjective, new Set(), bands, noSupport);
    assert.equal(lesson.lessonId, "L1");
    assert.equal(lesson.state, "level");
    assert.equal(lesson.levelKey, "advanced");
    assert.equal(lesson.percent, 100);
    assert.equal(lesson.lastAt, "2026-11-20T09:00:00.000Z");
  });

  it("the order rows arrive in does not matter", () => {
    const later = row({ evaluationId: "b", submittedAt: new Date("2026-11-20T09:00:00Z"), objectiveScores: [obj("o1", 4, 4, 4)] });
    const earlier = row({ evaluationId: "a", submittedAt: new Date("2026-10-10T09:00:00Z"), objectiveScores: [obj("o1", 1, 4, 4)] });
    const [lesson] = understandingForLessons([later, earlier], describeObjective, new Set(), bands, noSupport);
    assert.equal(lesson.levelKey, "advanced");
  });

  it("sums a lesson's objectives within the latest attempt that asked about it", () => {
    const rows = [row({ objectiveScores: [obj("o1", 2, 4, 2), obj("o2", 3, 4, 2)] })];
    const [lesson] = understandingForLessons(rows, describeObjective, new Set(), bands, noSupport);
    assert.equal(lesson.questionCount, 4);
    assert.equal(lesson.percent, 62.5);
    assert.equal(lesson.levelKey, "developing");
    assert.equal(lesson.objectives.length, 2);
  });

  it("an older attempt still decides a lesson the latest paper did not ask about", () => {
    const rows = [
      row({ evaluationId: "a", submittedAt: new Date("2026-10-10T09:00:00Z"), objectiveScores: [obj("o3", 4, 4, 4)] }),
      row({ evaluationId: "b", submittedAt: new Date("2026-11-20T09:00:00Z"), objectiveScores: [obj("o1", 4, 4, 4)] }),
    ];
    const lessons = understandingForLessons(rows, describeObjective, new Set(), bands, noSupport);
    assert.deepEqual(lessons.map(l => l.lessonId), ["L1", "L2"]); // most recent evidence first
  });
});

describe("understandingForLessons: evidence rules", () => {
  it("one question is «أدلة غير كافية», never a level", () => {
    const [lesson] = understandingForLessons([row({ objectiveScores: [obj("o1", 1, 1, 1)] })], describeObjective, new Set(), bands, noSupport);
    assert.equal(lesson.state, "insufficient");
    assert.equal(lesson.levelKey, null);
    assert.equal(lesson.computedLevelKey, null);
  });

  it("holds back a provisional paper", () => {
    const lessons = understandingForLessons(
      [row({ isProvisional: true, objectiveScores: [obj("o1", 4, 4, 4)] })], describeObjective, new Set(), bands, noSupport,
    );
    assert.deepEqual(lessons, []);
  });

  it("a mastery override is its own state and keeps the computed evidence", () => {
    const [lesson] = understandingForLessons(
      [row({ objectiveScores: [obj("o1", 1, 4, 4)] })], describeObjective, new Set(["L1"]), bands, noSupport,
    );
    assert.equal(lesson.state, "override");
    assert.equal(lesson.levelKey, null);
    assert.equal(lesson.computedLevelKey, "beginner");
    assert.equal(lesson.percent, 25);
  });

  it("an override for a lesson with no exam evidence adds no row", () => {
    assert.deepEqual(understandingForLessons([], describeObjective, new Set(["L1"]), bands, noSupport), []);
  });

  it("groups objectives with no catalog lesson under «دروس أخرى», never drops them", () => {
    const rows = [row({ objectiveScores: [obj("o4", 2, 2, 2), obj("not-in-catalog", 1, 2, 2)] })];
    const lessons = understandingForLessons(rows, describeObjective, new Set(), bands, noSupport);
    assert.equal(lessons.length, 1);
    assert.equal(lessons[0].lessonId, null);
    assert.equal(lessons[0].titleAr, "دروس أخرى");
    assert.equal(lessons[0].objectives.length, 2);
  });

  it("«دروس أخرى» keeps every uncatalogued objective across papers, each at its latest score", () => {
    const rows = [
      row({ evaluationId: "a", submittedAt: new Date("2026-10-10T09:00:00Z"), objectiveScores: [obj("x1", 1, 4, 2), obj("x2", 2, 4, 2)] }),
      row({ evaluationId: "b", submittedAt: new Date("2026-11-20T09:00:00Z"), objectiveScores: [obj("x2", 4, 4, 2), obj("x3", 4, 4, 2)] }),
    ];
    const lessons = understandingForLessons(rows, describeObjective, new Set(), bands, noSupport);
    assert.equal(lessons.length, 1);
    const other = lessons[0];
    assert.equal(other.lessonId, null);
    const byId = Object.fromEntries(other.objectives.map(o => [o.objectiveId, o]));
    assert.deepEqual(Object.keys(byId).sort(), ["x1", "x2", "x3"], "the older paper's x1 is not dropped");
    assert.equal(byId["x2"].earned, 4, "x2 takes its latest score");
    assert.equal(other.questionCount, 6);
    assert.equal(other.percent, 75); // (1 + 4 + 4) / 12
    assert.equal(other.lastAt, "2026-11-20T09:00:00.000Z");
  });

  it("papers with the same timestamp resolve the same way whatever order they arrive in", () => {
    const at = new Date("2026-11-20T09:00:00Z");
    const a = row({ evaluationId: "a", submittedAt: at, objectiveScores: [obj("o1", 1, 4, 4)] });
    const b = row({ evaluationId: "b", submittedAt: at, objectiveScores: [obj("o1", 4, 4, 4)] });
    const one = understandingForLessons([a, b], describeObjective, new Set(), bands, noSupport);
    const two = understandingForLessons([b, a], describeObjective, new Set(), bands, noSupport);
    assert.deepEqual(one, two);
    assert.equal(one[0].percent, 100, "the tie breaks on the evaluation id, so «b» is the later one");
  });

  it("an attempt with no timestamp cannot be placed and is skipped", () => {
    const lessons = understandingForLessons(
      [row({ submittedAt: null, gradedAt: null, objectiveScores: [obj("o1", 4, 4, 4)] })], describeObjective, new Set(), bands, noSupport,
    );
    assert.deepEqual(lessons, []);
  });

  it("practice and games are supporting counts and never change the level", () => {
    const support = new Map([["L1", { practiceAttempts: 4, gameAttempts: 2 }]]);
    const [lesson] = understandingForLessons([row({ objectiveScores: [obj("o1", 1, 4, 4)] })], describeObjective, new Set(), bands, support);
    assert.deepEqual(lesson.supporting, { practiceAttempts: 4, gameAttempts: 2 });
    assert.equal(lesson.levelKey, "beginner");
  });
});

describe("marksForSemester", () => {
  const mk = (id: string, at: string, earned: number, total: number, extra: Partial<EvidenceRow> = {}) =>
    row({ evaluationId: id, submittedAt: new Date(at), earned, total, ...extra });

  it("splits at the Amman semester boundary", () => {
    const rows = [
      mk("a", "2027-01-31T20:59:00Z", 5, 10), // 31 Jan 23:59 Amman: semester 1
      mk("b", "2027-01-31T21:01:00Z", 9, 10), // 1 Feb 00:01 Amman: semester 2
    ];
    assert.equal(marksForSemester(rows, 1, bands).percent, 50);
    assert.equal(marksForSemester(rows, 2, bands).percent, 90);
  });

  it("sums the semester's papers and resolves the level on the sum", () => {
    const m = marksForSemester([mk("a", "2026-10-10T09:00:00Z", 4, 10), mk("b", "2026-11-10T09:00:00Z", 10, 10)], 1, bands);
    assert.equal(m.earned, 14);
    assert.equal(m.total, 20);
    assert.equal(m.percent, 70);
    assert.equal(m.levelKey, "proficient");
    assert.deepEqual(m.exams.map(e => e.evaluationId), ["b", "a"]); // newest first
  });

  it("is empty, not zero, when nothing was marked in the semester", () => {
    const m = marksForSemester([mk("a", "2026-10-10T09:00:00Z", 4, 10)], 2, bands);
    assert.equal(m.percent, null);
    assert.equal(m.levelKey, null);
    assert.deepEqual(m.exams, []);
  });

  it("holds back provisional papers and says how many", () => {
    const m = marksForSemester(
      [mk("a", "2026-10-10T09:00:00Z", 4, 10), mk("p", "2026-10-11T09:00:00Z", 10, 10, { isProvisional: true })], 1, bands,
    );
    assert.equal(m.total, 10);
    assert.equal(m.heldBackProvisional, 1);
  });

  it("shows a competency percentage only with 2 or more questions and a tenth of the marks", () => {
    const m = marksForSemester(
      [mk("a", "2026-10-10T09:00:00Z", 8, 10, {
        competencyScores: {
          knowledge: comp(3, 4, 4),
          understanding: comp(2, 2, 1), // one question
          application: comp(0.5, 0.5, 2), // under a tenth of the marks
        },
      })], 1, bands,
    );
    const by = Object.fromEntries(m.competencies.map(c => [c.key, c]));
    assert.equal(by["knowledge"].percent, 75);
    assert.equal(by["knowledge"].sufficient, true);
    assert.equal(by["understanding"].percent, null);
    assert.equal(by["application"].percent, null);
    assert.equal(by["critical_thinking"].percent, null);
    assert.deepEqual(m.competencies.map(c => c.key), [...COMPETENCY_KEYS]);
  });

  it("returns no level when the scale has no bands", () => {
    assert.equal(marksForSemester([mk("a", "2026-10-10T09:00:00Z", 4, 10)], 1, []).levelKey, null);
  });
});

describe("responsibilityHint", () => {
  const now = new Date("2026-12-04T09:00:00Z");
  const due = (day: string) => new Date(`${day}T20:59:59.999Z`); // end of that Amman day

  it("counts on time, late and missing among homework already due in the semester", () => {
    const hint = responsibilityHint(
      [
        { dueAt: due("2026-10-01"), doneAt: new Date("2026-10-01T10:00:00Z") }, // on time
        { dueAt: due("2026-10-08"), doneAt: new Date("2026-10-09T10:00:00Z") }, // late
        { dueAt: due("2026-10-15"), doneAt: null }, // missing
        { dueAt: due("2026-12-20"), doneAt: null }, // not due yet: not counted
        { dueAt: due("2027-02-10"), doneAt: null }, // other semester: not counted
      ],
      1,
      now,
      true,
    );
    assert.deepEqual(hint, { trackable: true, due: 3, onTime: 1, late: 1, missing: 1 });
  });

  it("is all zeros when no homework has fallen due", () => {
    assert.deepEqual(responsibilityHint([], 1, now, true), { trackable: true, due: 0, onTime: 0, late: 0, missing: 0 });
  });

  it("is all zeros, never late or missing, for a roster row with no student account to tick it", () => {
    const hint = responsibilityHint(
      [
        { dueAt: due("2026-10-08"), doneAt: new Date("2026-10-09T10:00:00Z") },
        { dueAt: due("2026-10-15"), doneAt: null },
      ],
      1,
      now,
      false,
    );
    assert.deepEqual(hint, { trackable: false, due: 0, onTime: 0, late: 0, missing: 0 });
  });
});
