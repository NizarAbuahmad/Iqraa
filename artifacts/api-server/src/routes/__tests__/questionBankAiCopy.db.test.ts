/**
 * A teacher's copy of a bank row, saved back from a paper, must not turn into «written by a person».
 * `bankRowToEvaluationValues` stores a copy as source `teacher`, so `keyBasisForSave` alone said
 * `teacher` for an AI question. The basis now comes from the bank row the copy came from.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { questionIdentityHash } from "../../modules/questionBank/keyBasis.ts";

const mc = (stem: string) => ({
  type: "multiple_choice" as const,
  body: { stem, options: [{ id: "a", text: "4" }, { id: "b", text: "5" }, { id: "c", text: "6" }] },
  expectedAnswer: { optionIds: ["a"] },
});

describeDb("saving a copy of a bank row back to the bank", () => {
  let db: TestDb;
  let on: TestServer;

  const teacher = async () =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', 'teacher', $1, true) RETURNING id`,
        [`${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;

  /** A catalog bank row holding `q`, with the key basis under test and the hash the app itself would compute. */
  const bankRow = async (q: ReturnType<typeof mc>, keyBasis: string, origin = "ai_batch") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, difficulty,
           key_basis, status, origin, stem_hash)
         VALUES (NULL, 'catalog', 'L1', $1, $2::jsonb, $3::jsonb, 'standard', $4, 'approved', $5, $6) RETURNING id`,
        [q.type, JSON.stringify(q.body), JSON.stringify(q.expectedAnswer), keyBasis, origin, questionIdentityHash(q.type, q.body)],
      )
    ).rows[0]!.id;

  /** An evaluation question in the shape `bankRowToEvaluationValues` gives a copy. */
  const copy = async (owner: string, q: ReturnType<typeof mc>, meta: unknown) => {
    const ev = await db.pool.query<{ id: string }>(
      `INSERT INTO evaluations (teacher_id, grade_id, subject_id, book_id, lesson_id)
       VALUES ($1, 'grade-10', 'mathematics', 'book-1', 'L1') RETURNING id`,
      [owner],
    );
    return (
      await db.pool.query<{ id: string }>(
        `INSERT INTO evaluation_questions (evaluation_id, type, body, expected_answer, objective_id, competency_key,
           difficulty, marks, grading_mode, source, ai_metadata, verification)
         VALUES ($1, $2, $3::jsonb, $4::jsonb, 'obj-7', 'application', 'advanced', '3', 'deterministic', 'teacher',
           $5::jsonb, NULL) RETURNING id`,
        [ev.rows[0]!.id, q.type, JSON.stringify(q.body), JSON.stringify(q.expectedAnswer), meta === null ? null : JSON.stringify(meta)],
      )
    ).rows[0]!.id;
  };

  const saved = async (who: string, evaluationQuestionId: string) => {
    const res = await call(on, "POST", "/question-bank/questions", who, { evaluationQuestionId, lessonId: "L1" });
    assert.ok(res.status === 200 || res.status === 201, `save answered ${res.status}`);
    const id = res.json?.item?.id as string | undefined;
    assert.ok(id, "the save returned a row id");
    return (await db.pool.query(`SELECT key_basis, stem_hash FROM bank_questions WHERE id = $1`, [id])).rows[0] as {
      key_basis: string;
      stem_hash: string;
    };
  };

  before(async () => {
    db = await setupTestDb();
    on = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: "true", RLS_ENFORCE: "on" } });
  });
  after(async () => {
    await on?.stop();
    await db?.drop();
  });

  it("an unedited copy of an admin-approved AI row stays admin_approved_ai, never teacher", async () => {
    const t = await teacher();
    const q = mc("سؤال معتمد من المشرف بلا تعديل");
    const id = await bankRow(q, "admin_approved_ai");
    const row = await saved(t, await copy(t, q, { generator: "bank", bankQuestionId: id, bankKeyBasis: "admin_approved_ai" }));
    assert.equal(row.key_basis, "admin_approved_ai");
    assert.equal(row.stem_hash, questionIdentityHash(q.type, q.body));
  });

  it("an unedited copy of a verified row stays verified", async () => {
    const t = await teacher();
    const q = mc("سؤال تحقق منه المحقق بلا تعديل");
    const id = await bankRow(q, "verified");
    assert.equal((await saved(t, await copy(t, q, { generator: "bank", bankQuestionId: id, bankKeyBasis: "verified" }))).key_basis, "verified");
  });

  it("an edited copy becomes ai_unchecked: nothing checked the new question", async () => {
    const t = await teacher();
    const q = mc("سؤال سيعدله المعلم قبل الحفظ");
    const id = await bankRow(q, "verified");
    const edited = mc("سؤال عدله المعلم فصار غير الذي فُحص");
    const row = await saved(t, await copy(t, edited, { generator: "bank_edited", bankQuestionId: id, bankKeyBasis: "verified" }));
    assert.equal(row.key_basis, "ai_unchecked");
  });

  it("a copy whose bank row cannot be found, or whose metadata lies about it, is ai_unchecked", async () => {
    const t = await teacher();
    const q = mc("سؤال مصدره غير موجود");
    assert.equal(
      (await saved(t, await copy(t, q, { generator: "bank", bankQuestionId: crypto.randomUUID(), bankKeyBasis: "verified" }))).key_basis,
      "ai_unchecked",
    );
    assert.equal((await saved(t, await copy(t, mc("سؤال بلا معرّف"), { generator: "bank", bankKeyBasis: "verified" }))).key_basis, "ai_unchecked");
    // the stored basis on the copy's own metadata is never trusted over the bank row's
    const weak = mc("سؤال أساسه ضعيف في البنك");
    const weakId = await bankRow(weak, "ai_unchecked");
    assert.equal(
      (await saved(t, await copy(t, weak, { generator: "bank", bankQuestionId: weakId, bankKeyBasis: "verified" }))).key_basis,
      "ai_unchecked",
    );
  });

  it("a teacher's own typed question, with no bank metadata, still saves as teacher", async () => {
    const t = await teacher();
    assert.equal((await saved(t, await copy(t, mc("سؤال كتبه المعلم بنفسه"), null))).key_basis, "teacher");
  });

  it("a copy of the teacher's own bank row stays teacher", async () => {
    const t = await teacher();
    const q = mc("سؤال المعلم الخاص في البنك");
    const own = (
      await db.pool.query<{ id: string }>(
        `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, difficulty,
           key_basis, status, origin, stem_hash)
         VALUES ($1, 'private', 'L1', $2, $3::jsonb, $4::jsonb, 'standard', 'teacher', 'approved', 'typed', $5) RETURNING id`,
        [t, q.type, JSON.stringify(q.body), JSON.stringify(q.expectedAnswer), questionIdentityHash(q.type, q.body)],
      )
    ).rows[0]!.id;
    const edited = mc("سؤال المعلم الخاص بعد تعديله");
    assert.equal((await saved(t, await copy(t, edited, { generator: "bank_edited", bankQuestionId: own, bankKeyBasis: "teacher" }))).key_basis, "teacher");
  });
});
