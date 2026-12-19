import { describe, it, test } from "node:test";
import assert from "node:assert/strict";
import { keyBasisForSave, keyBasisForBankCopy, isBankCopy, questionIdentityHash, stemText } from "../keyBasis.ts";
import { stemHash } from "../stemHash.ts";

const ok = { verified: true, code: "verified", source: "sympy" };
const evq = (over: Record<string, unknown> = {}) =>
  ({
    kind: "evaluation_question",
    source: "ai",
    verification: null,
    aiMetadata: null,
    ...over,
  }) as Parameters<typeof keyBasisForSave>[0];

test("a client never yields verified, computed or an admin basis", () => {
  assert.equal(keyBasisForSave({ kind: "client", origin: "typed" }), "teacher");
  assert.equal(keyBasisForSave({ kind: "client", origin: "saved_from_paper" }), "ai_unchecked");
  // Extra fields a hostile client might add are not part of the input type and change nothing.
  const sneaky = { kind: "client", origin: "saved_from_paper", verification: ok, keyBasis: "verified" } as never;
  assert.equal(keyBasisForSave(sneaky), "ai_unchecked");
  for (const origin of ["typed", "saved_from_paper"] as const) {
    const b = keyBasisForSave({ kind: "client", origin });
    assert.ok(!["verified", "computed", "book-key", "admin_approved_ai"].includes(b));
  }
});

test("teacher-authored evaluation question is teacher", () => {
  assert.equal(keyBasisForSave(evq({ source: "teacher" })), "teacher");
  assert.equal(keyBasisForSave(evq({ source: "teacher", verification: ok })), "teacher");
});

test("ai question with a stored verifier success is verified", () => {
  assert.equal(keyBasisForSave(evq({ verification: ok })), "verified");
});

test("verified needs verified===true AND code==='verified' (strictly)", () => {
  assert.equal(keyBasisForSave(evq({ verification: { verified: true, code: "answer_mismatch" } })), "ai_unchecked");
  assert.equal(keyBasisForSave(evq({ verification: { verified: "true", code: "verified" } })), "ai_unchecked");
  assert.equal(keyBasisForSave(evq({ verification: { verified: true } })), "ai_unchecked");
  assert.equal(keyBasisForSave(evq({ verification: { verified: false, code: "verified" } })), "ai_unchecked");
  assert.equal(keyBasisForSave(evq({ verification: {} })), "ai_unchecked");
  assert.equal(keyBasisForSave(evq({ verification: null })), "ai_unchecked");
});

test("ai_edited with a stored verified:true is ai_unchecked", () => {
  assert.equal(keyBasisForSave(evq({ source: "ai_edited", verification: ok })), "ai_unchecked");
});

test("unknown source is ai_unchecked", () => {
  assert.equal(keyBasisForSave(evq({ source: "mystery", verification: ok })), "ai_unchecked");
});

test("book computed item is computed; other book statuses are not", () => {
  const book = (bookStatus: unknown) => ({ generator: "book", bookStatus });
  assert.equal(keyBasisForSave(evq({ aiMetadata: book("computed") })), "computed");
  assert.equal(keyBasisForSave(evq({ aiMetadata: book("verified") })), "ai_unchecked");
  assert.equal(keyBasisForSave(evq({ aiMetadata: { generator: "llm", bookStatus: "computed" } })), "ai_unchecked");
  // an edited book question no longer carries the book's key
  assert.equal(keyBasisForSave(evq({ source: "ai_edited", aiMetadata: book("computed") })), "ai_unchecked");
});

test("never book-key or admin_approved_ai, whatever the stored metadata says", () => {
  const all = [
    evq({ aiMetadata: { generator: "book", bookStatus: "verified", keyBasis: "book-key" } }),
    evq({ aiMetadata: { keyBasis: "admin_approved_ai" }, verification: ok }),
    evq({ source: "teacher", aiMetadata: { keyBasis: "admin_approved_ai" } }),
  ];
  for (const s of all) assert.ok(!["book-key", "admin_approved_ai"].includes(keyBasisForSave(s)));
});

test("stemText per type", () => {
  assert.equal(stemText("multiple_choice", { stem: "س؟", options: [] }), "س؟");
  assert.equal(stemText("true_false", { statement: "ص" }), "ص");
  assert.equal(stemText("fill_blank", { template: "٢ + ___" }), "٢ + ___");
  assert.equal(
    stemText("matching", { left: [{ id: "l1", text: "أ" }, { id: "l2", text: "ب" }], right: [{ id: "r1", text: "ج" }] }),
    "أ|ب|ج",
  );
  assert.equal(stemText("short_answer", { prompt: "اشرح" }), "اشرح");
  assert.equal(stemText("open_ended", { prompt: "ناقش" }), "ناقش");
  assert.equal(stemText("practical_task", { prompt: "نفّذ" }), "نفّذ");
  assert.equal(stemText("problem_solving", { prompt: "احسب", scenario: "حقل" }), "احسب\nحقل");
  assert.equal(stemText("problem_solving", { prompt: "احسب" }), "احسب");
});

test("stemText tolerates missing or malformed bodies", () => {
  assert.equal(stemText("multiple_choice", {}), "");
  assert.equal(stemText("matching", { left: "x", right: [null, { text: 5 }] }), "");
  assert.equal(stemText("true_false", { statement: 5 }), "");
});

test("the same question built two ways hashes the same", () => {
  const a = stemText("multiple_choice", { stem: "  ما  ناتج 2+2؟ ", options: [{ id: "a", text: "4" }] });
  const b = stemText("multiple_choice", { stem: "ما ناتج 2+2؟", options: [] });
  assert.equal(stemHash(a), stemHash(b));
  assert.notEqual(stemHash(stemText("multiple_choice", { stem: "ما ناتج 2+3؟" })), stemHash(b));
});

test("a problem_solving question hashes the same whichever save path rebuilt it", async () => {
  const { rebuildQuestion } = await import("../rebuild.ts");
  const raw = {
    type: "problem_solving",
    body: { prompt: " احسب مساحة الحقل ", scenario: "حقل مستطيل طوله 20 م وعرضه 15 م", visual: { evil: true } },
    expectedAnswer: { modelAnswer: "300 م²", keyConcepts: ["المساحة"] },
    rubric: { criteria: [{ name: "الحل", marks: 2 }] },
    difficulty: "standard",
  };
  // As saveToBank reads an evaluation question: numeric marks come back as a string.
  const fromEvaluation = rebuildQuestion({ ...raw, marks: Number("2.00") });
  // As the route reads a client's content save.
  const fromContent = rebuildQuestion({ ...raw, marks: 2, keyBasis: "verified" });
  assert.ok(fromEvaluation.ok && fromContent.ok);
  if (!fromEvaluation.ok || !fromContent.ok) return;
  const a = stemHash(stemText(fromEvaluation.value.type, fromEvaluation.value.body));
  const b = stemHash(stemText(fromContent.value.type, fromContent.value.body));
  assert.equal(a, b);
  // The scenario is part of the identity: a different scenario is a different question.
  const other = rebuildQuestion({ ...raw, body: { ...raw.body, scenario: "حقل مربع" } });
  assert.ok(other.ok);
  if (other.ok) assert.notEqual(stemHash(stemText(other.value.type, other.value.body)), a);
});

describe("questionIdentityHash: the stem, plus the drawing when there is one", () => {
  const line = (to: number) => ({ kind: "number-line", from: 0, to, step: 1, labels: "ends", points: [{ at: 3, show: "unknown", letter: "?" }] });
  const body = (visual?: unknown) => ({ stem: "ما العدد المجهول؟", options: [], ...(visual === undefined ? {} : { visual }) });

  it("is the plain stem hash for a question with no drawing (catalog and earlier rows keep their identity)", () => {
    assert.equal(questionIdentityHash("multiple_choice", body()), stemHash(stemText("multiple_choice", body())));
  });

  it("tells two drawings under one stem apart, and ignores key order", () => {
    const ten = questionIdentityHash("multiple_choice", body(line(10)));
    assert.notEqual(ten, questionIdentityHash("multiple_choice", body(line(20))));
    assert.notEqual(ten, questionIdentityHash("multiple_choice", body()));
    const reordered = Object.fromEntries(Object.entries(line(10)).reverse());
    assert.equal(questionIdentityHash("multiple_choice", body(reordered)), ten);
    // The stem is still normalised.
    assert.equal(questionIdentityHash("multiple_choice", { ...body(line(10)), stem: "  ما العدد  المجهول؟ " }), ten);
  });

  it("treats a drawing the gate refuses as no drawing", () => {
    assert.equal(
      questionIdentityHash("multiple_choice", body({ kind: "number-line", from: 0, to: 0 })),
      questionIdentityHash("multiple_choice", body()),
    );
  });
});

describe("a copy of a bank row saved back from a paper", () => {
  const H = "a".repeat(64);
  const src = (keyBasis: string, stemHash = H) => ({ keyBasis, stemHash });
  it("is recognised by the generator the bank stamped on it, edited or not", () => {
    assert.equal(isBankCopy({ generator: "bank", bankQuestionId: "x" }), true);
    assert.equal(isBankCopy({ generator: "bank_edited", bankQuestionId: "x" }), true);
    assert.equal(isBankCopy({ generator: "book" }), true);
    assert.equal(isBankCopy({ generator: "openai" }), false);
    assert.equal(isBankCopy(null), false);
  });
  it("carries an honest basis only while the copy is the very question", () => {
    for (const b of ["verified", "computed", "book-key", "admin_approved_ai"] as const) {
      assert.equal(keyBasisForBankCopy(src(b), H), b);
      assert.equal(keyBasisForBankCopy(src(b), "b".repeat(64)), "ai_unchecked", `${b} edited`);
    }
  });
  it("never upgrades and never says a person wrote what a model did", () => {
    assert.equal(keyBasisForBankCopy(src("ai_unchecked"), H), "ai_unchecked");
    assert.equal(keyBasisForBankCopy(src("something_new"), H), "ai_unchecked");
    assert.equal(keyBasisForBankCopy(null, H), "ai_unchecked");
  });
  it("keeps teacher for a teacher's own row, edited or not", () => {
    assert.equal(keyBasisForBankCopy(src("teacher"), H), "teacher");
    assert.equal(keyBasisForBankCopy(src("teacher"), "b".repeat(64)), "teacher");
  });
});
