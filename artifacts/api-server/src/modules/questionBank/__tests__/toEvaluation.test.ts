import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { BankQuestionRow } from "@workspace/db";
import { aiMetadataAfterEdit, bankRowToEvaluationValues } from "../toEvaluation.ts";
import { buildRubric } from "../../assessment/mockGenerator.ts";
import { QUESTION_TYPES } from "../../assessment/questionTypes.ts";

const row = (over: Partial<BankQuestionRow> = {}): BankQuestionRow =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    ownerId: "22222222-2222-4222-8222-222222222222",
    visibility: "private",
    lessonId: "L1",
    type: "multiple_choice",
    body: { stem: "ما ناتج 2+2؟", options: [{ id: "a", text: "4" }, { id: "b", text: "5" }] },
    expectedAnswer: { optionIds: ["a"] },
    rubric: null,
    difficulty: "standard",
    marks: "1",
    gradingMode: "deterministic",
    objectiveId: "obj-1",
    competencyKey: "application",
    keyBasis: "teacher",
    verification: null,
    status: "approved",
    origin: "typed",
    originRef: null,
    stemHash: "h",
    approvedBy: null,
    approvedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  }) as BankQuestionRow;

const scope = { objectiveIds: ["obj-1", "obj-2"] };

const values = (...args: Parameters<typeof bankRowToEvaluationValues>) => {
  const out = bankRowToEvaluationValues(...args);
  assert.ok(out.ok, JSON.stringify(out));
  return out.values;
};

describe("bankRowToEvaluationValues", () => {
  it("keeps the row's objective when the evaluation covers it, whatever the request says", () => {
    assert.equal(values(row(), scope, { objectiveId: "obj-2" }).objectiveId, "obj-1");
  });

  it("falls back to the request's objective when the row's is outside the evaluation or absent", () => {
    assert.equal(values(row({ objectiveId: "obj-9" }), scope, { objectiveId: "obj-2" }).objectiveId, "obj-2");
    assert.equal(values(row({ objectiveId: null }), scope, { objectiveId: "obj-2" }).objectiveId, "obj-2");
  });

  it("is objective_required when neither objective is in the evaluation", () => {
    for (const choice of [{}, { objectiveId: "obj-9" }]) {
      const out = bankRowToEvaluationValues(row({ objectiveId: "obj-8" }), scope, choice);
      assert.equal(out.ok, false);
      assert.equal(!out.ok && out.code, "objective_required");
    }
    const none = bankRowToEvaluationValues(row({ objectiveId: null }), { objectiveIds: [] }, { objectiveId: "obj-1" });
    assert.equal(!none.ok && none.code, "objective_required");
  });

  it("takes the row's competency, else the request's known one, else competency_required", () => {
    assert.equal(values(row(), scope, { competencyKey: "knowledge" }).competencyKey, "application");
    assert.equal(values(row({ competencyKey: null }), scope, { competencyKey: "knowledge" }).competencyKey, "knowledge");
    for (const choice of [{}, { competencyKey: "made_up" as never }]) {
      const out = bankRowToEvaluationValues(row({ competencyKey: null }), scope, choice);
      assert.equal(out.ok, false);
      assert.equal(!out.ok && out.code, "competency_required");
    }
  });

  it("gives a short answer with no rubric the generator's rubric for its competency and marks", () => {
    const v = values(
      row({
        type: "short_answer",
        body: { prompt: "احسب" },
        expectedAnswer: { modelAnswer: "3", keyConcepts: ["3"] },
        rubric: null,
        marks: "2",
        competencyKey: "critical_thinking",
      }),
      scope,
      {},
    );
    assert.deepEqual(v.rubric, buildRubric("critical_thinking", 2));
  });

  it("keeps a rubric the row already has, and leaves a choice question's null", () => {
    const rubric = { criteria: [{ name: "الحل", marks: 2 }] };
    assert.deepEqual(values(row({ type: "problem_solving", rubric }), scope, {}).rubric, rubric);
    assert.equal(values(row(), scope, {}).rubric, null);
  });

  it("carries a book row's item id, status and citation, marked as a book question", () => {
    const verification = {
      bookItemId: "g10-u6l2-t15",
      bookStatus: "computed",
      verificationSource: "sympy",
      citationAr: "كتاب الطالب ص ٧٧، س ١٥",
      citationEn: "Student book p.77 #15",
      labelAr: "الحل محسوب من نص السؤال",
      labelEn: "Key computed from the question",
    };
    const v = values(
      row({ ownerId: null, visibility: "catalog", origin: "book", keyBasis: "computed", verification }),
      scope,
      {},
    );
    assert.equal(v.aiMetadata["generator"], "book");
    assert.equal(v.aiMetadata["bookItemId"], "g10-u6l2-t15");
    assert.equal(v.aiMetadata["bookStatus"], "computed");
    assert.equal(v.aiMetadata["bankQuestionId"], "11111111-1111-4111-8111-111111111111");
    assert.equal(v.aiMetadata["bankKeyBasis"], "computed");
    // The names the app's book badge reads (bookItemNote), as a generated book question carries them.
    assert.equal(v.aiMetadata["bookCitationAr"], "كتاب الطالب ص ٧٧، س ١٥");
    assert.equal(v.aiMetadata["bookCitationEn"], "Student book p.77 #15");
    assert.equal(v.aiMetadata["bookLabelAr"], "الحل محسوب من نص السؤال");
    assert.equal(v.aiMetadata["bookLabelEn"], "Key computed from the question");
    assert.equal(v.verification, null);
  });

  it("never spreads a saved row's verification into the copy", () => {
    const verification = {
      fromEvaluationQuestionId: "33333333-3333-4333-8333-333333333333",
      evaluationVerification: { verified: true, code: "verified", source: "sympy" },
      bookItemId: "smuggled",
      generator: "book",
    };
    const v = values(row({ origin: "saved_from_paper", keyBasis: "verified", verification }), scope, {});
    assert.deepEqual(v.aiMetadata, {
      generator: "bank",
      bankQuestionId: "11111111-1111-4111-8111-111111111111",
      bankKeyBasis: "verified",
    });
    assert.equal(v.verification, null);
  });

  it("takes the grading mode from the registry, never the bank's", () => {
    const v = values(
      row({
        type: "short_answer",
        body: { prompt: "حل" },
        expectedAnswer: { modelAnswer: "x = 2", keyConcepts: ["2"] },
        gradingMode: "math_equivalence",
      }),
      scope,
      {},
    );
    assert.equal(v.gradingMode, QUESTION_TYPES["short_answer"].defaultGradingMode);
    assert.notEqual(v.gradingMode, "math_equivalence");
  });

  it("is a teacher question with no verification, marks to two places, and the row's content", () => {
    const r = row({ marks: "1", difficulty: "advanced" });
    const v = values(r, scope, {});
    assert.equal(v.source, "teacher");
    assert.equal(v.verification, null);
    assert.equal(v.marks, "1.00");
    assert.equal(values(row({ marks: "2.5" }), scope, {}).marks, "2.50");
    assert.equal(v.difficulty, "advanced");
    assert.equal(v.type, "multiple_choice");
    assert.deepEqual(v.body, r.body);
    assert.deepEqual(v.expectedAnswer, r.expectedAnswer);
  });
});

describe("aiMetadataAfterEdit: a rewritten bank copy stops claiming the book", () => {
  const bookCopy = {
    bookItemId: "g10-u6l2-t15",
    bookStatus: "computed",
    citationAr: "كتاب الطالب ص ٧٧",
    bookCitationAr: "كتاب الطالب ص ٧٧",
    bookCitationEn: "Student book p.77",
    bookLabelAr: "الحل محسوب",
    bookLabelEn: "Key computed",
    generator: "book",
    bankQuestionId: "11111111-1111-4111-8111-111111111111",
    bankKeyBasis: "computed",
  };

  it("drops the note keys and the key basis, keeps the item id (no repeats) and the bank id", () => {
    const out = aiMetadataAfterEdit(bookCopy);
    assert.ok(out);
    assert.equal(out["generator"], "bank_edited");
    for (const k of ["bookCitationAr", "bookCitationEn", "bookLabelAr", "bookLabelEn", "bankKeyBasis"]) {
      assert.equal(k in out, false, k);
    }
    assert.equal(out["bookItemId"], "g10-u6l2-t15");
    assert.equal(out["bankQuestionId"], bookCopy.bankQuestionId);
    assert.equal(bookCopy.generator, "book", "the input is not mutated");
  });

  it("does the same for a teacher's own bank copy", () => {
    const out = aiMetadataAfterEdit({ generator: "bank", bankQuestionId: "x", bankKeyBasis: "verified" });
    assert.deepEqual(out, { generator: "bank_edited", bankQuestionId: "x" });
  });

  it("leaves everything that is not a bank copy alone", () => {
    assert.equal(aiMetadataAfterEdit(null), null);
    assert.equal(aiMetadataAfterEdit({ generator: "llm" }), null);
    // A book question the generator drew (no bank id) is the generator's own; its edit is marked by source.
    assert.equal(aiMetadataAfterEdit({ generator: "book", bookItemId: "g10-x" }), null);
    assert.equal(aiMetadataAfterEdit({ generator: "bank_edited", bankQuestionId: "x" }), null);
  });
});
