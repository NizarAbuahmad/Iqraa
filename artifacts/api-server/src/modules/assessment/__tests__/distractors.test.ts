/**
 * Which wrong option did the class choose?
 *
 * The rules that matter: a count is a count (skipping is not choosing wrong),
 * a "pattern" needs enough students AND enough of the room AND a big enough
 * class, and nothing about a student can appear in the output.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  flaggedFor,
  MAX_FLAGGED_PER_OBJECTIVE,
  tallyClass,
  type TallyAnswer,
  type TallyQuestion,
} from "../distractors.ts";

const mc = (id: string, objectiveId: string, keyId = "a", extra: Record<string, unknown> = {}): TallyQuestion => ({
  id,
  objectiveId,
  type: "multiple_choice",
  body: {
    stem: `stem ${id}`,
    options: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
      { id: "c", text: "C" },
    ],
    ...extra,
  },
  expectedAnswer: { optionIds: [keyId] },
});

const tf = (id: string, objectiveId: string, key: boolean): TallyQuestion => ({
  id,
  objectiveId,
  type: "true_false",
  body: { statement: `statement ${id}` },
  expectedAnswer: { value: key },
});

/** `picks` is a map of option id → how many students chose it. */
function picks(questionId: string, counts: Record<string, number>): TallyAnswer[] {
  const out: TallyAnswer[] = [];
  for (const [optionId, n] of Object.entries(counts)) {
    for (let i = 0; i < n; i++) out.push({ questionId, response: { optionIds: [optionId] } });
  }
  return out;
}

const blank = (questionId: string, n: number): TallyAnswer[] =>
  Array.from({ length: n }, () => ({ questionId, response: { optionIds: [] } }));

describe("tallyClass", () => {
  it("counts each option, the key, and the top wrong option", () => {
    const res = tallyClass([mc("q1", "o1")], picks("q1", { a: 10, b: 11, c: 5 }), 26);
    const q = res.byObjective["o1"]![0]!;
    assert.equal(q.sat, 26);
    assert.equal(q.correct, 10);
    assert.deepEqual(q.options.map(o => [o.id, o.count, o.isKey]), [["a", 10, true], ["b", 11, false], ["c", 5, false]]);
    assert.equal(q.topDistractor?.id, "b");
    assert.equal(q.topDistractor?.count, 11);
    assert.equal(q.pattern, true);
  });

  it("counts a skipped question apart from a wrong one", () => {
    const res = tallyClass([mc("q1", "o1")], [...picks("q1", { a: 6, b: 2 }), ...blank("q1", 4)], 12);
    const q = res.byObjective["o1"]![0]!;
    assert.equal(q.unanswered, 4);
    assert.equal(q.sat, 12);
    assert.equal(q.options.find(o => o.id === "b")!.count, 2);
  });

  it("files an unknown option id and a multi-pick on a single-answer question under other", () => {
    const answers: TallyAnswer[] = [
      { questionId: "q1", response: { optionIds: ["zzz"] } },
      { questionId: "q1", response: { optionIds: ["a", "b"] } },
      ...picks("q1", { a: 1 }),
    ];
    const q = tallyClass([mc("q1", "o1")], answers, 8).byObjective["o1"]![0]!;
    assert.equal(q.other, 2);
    assert.equal(q.correct, 1);
    assert.equal(q.sat, 3);
  });

  it("ignores answers to questions it was not given, and skips other types and multi-select", () => {
    const questions: TallyQuestion[] = [
      mc("ms", "o1", "a", { multiSelect: true }),
      { id: "sa", objectiveId: "o1", type: "short_answer", body: { stem: "x" }, expectedAnswer: {} },
      mc("q1", "o1"),
    ];
    const res = tallyClass(questions, [...picks("ms", { b: 9 }), ...picks("gone", { b: 9 })], 9);
    assert.deepEqual(res.byObjective["o1"]!.map(q => q.questionId), ["q1"]);
  });

  it("handles true/false with the same rule, naming the options صح and خطأ", () => {
    const answers: TallyAnswer[] = [
      ...Array.from({ length: 5 }, () => ({ questionId: "t1", response: { value: false } })),
      ...Array.from({ length: 3 }, () => ({ questionId: "t1", response: { value: true } })),
    ];
    const q = tallyClass([tf("t1", "o1", true)], answers, 8).byObjective["o1"]![0]!;
    assert.equal(q.type, "true_false");
    assert.equal(q.topDistractor?.text, "خطأ");
    assert.equal(q.topDistractor?.count, 5);
    assert.equal(q.correct, 3);
    assert.equal(q.pattern, true);
  });

  it("does not throw on a malformed question", () => {
    const bad: TallyQuestion = { id: "x", objectiveId: "o1", type: "multiple_choice", body: {}, expectedAnswer: {} };
    const res = tallyClass([bad, tf("t", "o1", true)], [], 8);
    assert.deepEqual(res.byObjective["o1"]!.map(q => q.questionId), ["t"]);
  });

  it("skips a multiple-choice question whose stored key matches no option", () => {
    const keyless = mc("k", "o1", "zzz"); // key id is not one of a/b/c
    const res = tallyClass([keyless, tf("t", "o1", true)], picks("k", { a: 5, b: 3 }), 8);
    assert.deepEqual(res.byObjective["o1"]!.map(q => q.questionId), ["t"]);
  });
});

describe("the pattern rule", () => {
  const patternFor = (counts: Record<string, number>, classPapers: number) =>
    tallyClass([mc("q1", "o1")], picks("q1", counts), classPapers).byObjective["o1"]![0]!;

  it("needs at least 3 students on the top wrong option", () => {
    assert.equal(patternFor({ a: 4, b: 2 }, 8).pattern, false); // 2 of 6 = 33% but only 2 students
    assert.equal(patternFor({ a: 3, b: 3 }, 8).pattern, true);
  });

  it("needs at least 25% of those who sat the question", () => {
    assert.equal(patternFor({ a: 9, b: 3 }, 8).pattern, true); // 3/12 = 25%
    assert.equal(patternFor({ a: 10, b: 3 }, 8).pattern, false); // 3/13 = 23%
  });

  it("needs at least 8 finished papers in the class, but still marks the candidate", () => {
    const small = patternFor({ a: 2, b: 4 }, 7);
    assert.equal(small.candidate, true);
    assert.equal(small.pattern, false);
    assert.equal(tallyClass([mc("q1", "o1")], picks("q1", { a: 2, b: 4 }), 7).classBigEnough, false);
    assert.equal(patternFor({ a: 2, b: 4 }, 8).pattern, true);
  });

  it("has no top distractor when nobody chose a wrong option", () => {
    const q = patternFor({ a: 8 }, 8);
    assert.equal(q.topDistractor, null);
    assert.equal(q.candidate, false);
  });
});

describe("ordering and grouping", () => {
  it("groups by objective and puts the most widespread wrong answer first", () => {
    const questions = [mc("q1", "o1"), mc("q2", "o1"), mc("q3", "o2")];
    const answers = [...picks("q1", { a: 6, b: 3 }), ...picks("q2", { a: 2, b: 7 }), ...picks("q3", { a: 5, c: 4 })];
    const res = tallyClass(questions, answers, 9);
    assert.deepEqual(res.byObjective["o1"]!.map(q => q.questionId), ["q2", "q1"]);
    assert.deepEqual(res.byObjective["o2"]!.map(q => q.questionId), ["q3"]);
  });

  it("flaggedFor keeps only patterns, at most the cap", () => {
    const questions = ["q1", "q2", "q3", "q4", "q5"].map(id => mc(id, "o1"));
    const answers = questions.flatMap((q, i) => picks(q.id, { a: 2, b: 4 + i }));
    const tallies = tallyClass(questions, answers, 10).byObjective["o1"]!;
    const flagged = flaggedFor(tallies);
    assert.equal(flagged.length, MAX_FLAGGED_PER_OBJECTIVE);
    assert.ok(flagged.every(q => q.pattern));
    assert.equal(flagged[0]!.questionId, "q5");
  });
});

describe("privacy", () => {
  it("carries no identity: extra fields on an answer never reach the output", () => {
    const answers = picks("q1", { a: 4, b: 4 }).map(a => ({
      ...a,
      studentName: "Sara Nasser",
      studentId: "11111111-2222-3333-4444-555555555555",
    }));
    const json = JSON.stringify(tallyClass([mc("q1", "o1")], answers, 8));
    assert.ok(!json.includes("Sara"));
    assert.ok(!json.includes("11111111"));
  });
});
