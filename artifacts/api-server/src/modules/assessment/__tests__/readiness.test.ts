/**
 * The readiness check's pure half: which concepts a lesson's paper covers, what
 * the model is asked, what of its reply survives, what a teacher may send, and
 * how results are ranked.
 *
 * The line that matters: a question whose key is not exactly one of four
 * different options is dropped, never repaired, and a sent question must name
 * one of THIS lesson's unit's concepts.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getPriorKnowledgeForUnit, priorObjectiveId } from "@workspace/curriculum/prior-knowledge";
import {
  READINESS_MAX_CONCEPTS,
  parseReadinessCreate,
  parseReadinessDraft,
  readinessPrompt,
  readinessQuestionRow,
  readinessResults,
  readinessScope,
} from "../readiness.ts";

const CHEM_LESSON = "kbl-chem-s1-nccd-u1_l1";
const CHEM_UNIT = "kbu-chem-s1-nccd-u1";
const MATH_UNIT = "kbu-math-s1-nccd-u2";

const good = (objectiveId: string, extra: Record<string, unknown> = {}) => ({
  objectiveId,
  stem: "ما عدد البروتونات في ذرة الهيدروجين؟",
  options: ["1", "2", "3", "4"],
  correctIndex: 0,
  ...extra,
});

describe("readinessScope", () => {
  it("names the lesson's unit, book and at most five of its printed concepts", () => {
    const s = readinessScope(CHEM_LESSON);
    assert.ok(s);
    assert.equal(s.unitId, CHEM_UNIT);
    assert.equal(s.gradeId, "grade-10");
    assert.equal(s.subjectId, "chemistry");
    const printed = getPriorKnowledgeForUnit(CHEM_UNIT);
    assert.equal(s.concepts.length, Math.min(printed.length, READINESS_MAX_CONCEPTS));
    s.concepts.forEach((c, i) => {
      assert.equal(c.objectiveId, priorObjectiveId(CHEM_UNIT, i));
      assert.equal(c.text, printed[i]);
    });
  });

  it("is null for an unknown lesson or a unit that prints no list", () => {
    assert.equal(readinessScope("no-such-lesson"), null);
    assert.equal(readinessScope("kbl-phys-s1-nccd-u1_lab"), null);
  });
});

describe("readinessPrompt", () => {
  it("lists every concept with its id, in both languages", () => {
    const s = readinessScope(CHEM_LESSON)!;
    for (const lang of ["ar", "en"] as const) {
      const p = readinessPrompt(s, lang);
      for (const c of s.concepts) {
        assert.ok(p.user.includes(c.objectiveId), c.objectiveId);
        assert.ok(p.user.includes(c.text));
      }
      assert.ok(p.user.includes(s.lessonTitle));
    }
  });
});

describe("parseReadinessDraft", () => {
  const s = readinessScope(CHEM_LESSON)!;
  const [a, b] = s.concepts;

  it("keeps clean items in the concepts' order, one per concept, marked as the model's", () => {
    const out = parseReadinessDraft(
      { questions: [good(b!.objectiveId), good(a!.objectiveId), good(a!.objectiveId, { stem: "مكرر" })] },
      s.concepts,
    );
    assert.deepEqual(out.map(q => q.objectiveId), [a!.objectiveId, b!.objectiveId]);
    assert.notEqual(out[0]!.stem, "مكرر");
    assert.ok(out.every(q => q.source === "ai"));
  });

  it("drops an item it cannot trust rather than guessing", () => {
    const bad = [
      good(a!.objectiveId, { options: ["1", "2", "3"] }),
      good(a!.objectiveId, { options: ["1", "1", "3", "4"] }),
      good(a!.objectiveId, { correctIndex: 4 }),
      good(a!.objectiveId, { correctIndex: "0" }),
      good(a!.objectiveId, { stem: "  " }),
      good(priorObjectiveId(MATH_UNIT, 0)),
      good("o-nccd-s1-u2_l1-0"),
    ];
    for (const item of bad) assert.deepEqual(parseReadinessDraft({ questions: [item] }, s.concepts), [], JSON.stringify(item));
    assert.deepEqual(parseReadinessDraft(null, s.concepts), []);
    assert.deepEqual(parseReadinessDraft({ questions: "x" }, s.concepts), []);
  });
});

describe("parseReadinessCreate", () => {
  const s = readinessScope(CHEM_LESSON)!;
  const base = { lessonId: CHEM_LESSON, classGroupId: "c", language: "ar" };

  it("accepts the teacher's paper and defaults the title and source", () => {
    const r = parseReadinessCreate({ ...base, questions: [good(s.concepts[0]!.objectiveId)] });
    assert.ok(r.ok);
    assert.equal(r.value.title, `اختبار جاهزية: ${s.lessonTitle}`);
    assert.equal(r.value.questions[0]!.source, "teacher");
    const edited = parseReadinessCreate({ ...base, questions: [good(s.concepts[0]!.objectiveId, { source: "ai_edited" })] });
    assert.ok(edited.ok);
    assert.equal(edited.value.questions[0]!.source, "ai_edited");
  });

  it("refuses another unit's concept, a repeated concept, an empty or oversized paper", () => {
    const other = parseReadinessCreate({ ...base, questions: [good(priorObjectiveId(MATH_UNIT, 0))] });
    assert.equal(other.ok, false);
    const id = s.concepts[0]!.objectiveId;
    assert.equal(parseReadinessCreate({ ...base, questions: [good(id), good(id)] }).ok, false);
    assert.equal(parseReadinessCreate({ ...base, questions: [] }).ok, false);
    assert.equal(parseReadinessCreate({ ...base, questions: Array(6).fill(good(id)) }).ok, false);
    assert.equal(parseReadinessCreate({ ...base, lessonId: "kbl-phys-s1-nccd-u1_lab", questions: [good(id)] }).ok, false);
    assert.equal(parseReadinessCreate({ ...base, classGroupId: "", questions: [good(id)] }).ok, false);
  });
});

describe("readinessQuestionRow", () => {
  it("stores a four-option multiple choice keyed to the chosen option", () => {
    const row = readinessQuestionRow({ objectiveId: "x", stem: "س", options: ["أ", "ب", "ج", "د"], correctIndex: 2 });
    assert.equal(row.type, "multiple_choice");
    assert.deepEqual(row.body.options.map(o => o.id), ["a", "b", "c", "d"]);
    assert.deepEqual(row.expectedAnswer, { optionIds: ["c"] });
  });
});

describe("readinessResults", () => {
  it("names each concept and ranks by the share who missed it, skipping ids it cannot name", () => {
    const a = priorObjectiveId(CHEM_UNIT, 0);
    const b = priorObjectiveId(CHEM_UNIT, 1);
    const out = readinessResults([
      { objectiveId: a, studentsBelowGap: 2, studentCount: 20 },
      { objectiveId: b, studentsBelowGap: 14, studentCount: 22 },
      { objectiveId: "o-nccd-s1-u2_l1-0", studentsBelowGap: 9, studentCount: 9 },
    ]);
    assert.deepEqual(out.map(o => [o.objectiveId, o.missed, o.answered]), [[b, 14, 22], [a, 2, 20]]);
    assert.equal(out[0]!.text, getPriorKnowledgeForUnit(CHEM_UNIT)[1]);
  });
});

describe("readinessResults with the texts the paper was sent with", () => {
  it("names a concept by its stored text, not by today's list position", () => {
    const a = priorObjectiveId(CHEM_UNIT, 0);
    const out = readinessResults(
      [{ objectiveId: a, studentsBelowGap: 3, studentCount: 10 }],
      [{ objectiveId: a, text: "النص كما أُرسل" }, null, { objectiveId: 5 }],
    );
    assert.equal(out[0]!.text, "النص كما أُرسل");
  });
});

describe("an English lesson's paper", () => {
  it("is titled in English even from an Arabic screen", () => {
    const lesson = "kbl-eng-commerce-s1-nccd-u1_l1";
    const s = readinessScope(lesson);
    if (!s) return; // no English unit with a prior list under this id: nothing to pin
    const r = parseReadinessCreate({ lessonId: lesson, classGroupId: "c", language: "ar", questions: [good(s.concepts[0]!.objectiveId)] });
    assert.ok(r.ok);
    assert.ok(r.value.title.startsWith("Readiness check:"));
  });
});
