// lib/db/src/__tests__/bankQuestionReportsRls.test.ts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { asUser } from "../identity.ts";
import { ScopedPool } from "../scopedPool.ts";
import { seed, TEST_URL, type Fixture } from "../testing/rlsHarness.ts";

// Needs a migrated Postgres (RLS_TEST_DATABASE_URL). Queries under test go through the ScopedPool (role
// iqraa_app, RLS enforced); the owner pool only plants and cleans rows.
describe("bank_question_reports row-level security", { skip: !TEST_URL && "RLS_TEST_DATABASE_URL not set" }, () => {
  let owner!: pg.Pool;
  let scoped!: ScopedPool;
  let fx!: Fixture;
  let ids: Fixture["ids"];
  let questionId = "";
  const run = randomUUID().slice(0, 8);

  before(async () => {
    owner = new pg.Pool({ connectionString: TEST_URL, max: 2 });
    scoped = new ScopedPool({ connectionString: TEST_URL, max: 4 }, true);
    fx = await seed(owner);
    ids = fx.ids;
    const q = await owner.query(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, status, origin, stem_hash)
       VALUES (NULL,'catalog','kb-test-lesson','short_answer','{}','{}','teacher','approved','typed',$1) RETURNING id`,
      [`rep-${run}`]);
    questionId = q.rows[0].id;
  });
  after(async () => {
    // Reports cascade with the question.
    if (questionId) await owner?.query(`DELETE FROM bank_questions WHERE id = $1`, [questionId]);
    await fx?.cleanup();
    await scoped?.end();
    await owner?.end();
  });

  const as = <T>(key: keyof Fixture["ids"], role: string, fn: () => Promise<T>) =>
    asUser({ userId: ids[key]!, role }, fn);
  const insertSql = `INSERT INTO bank_question_reports (question_id, reporter_user_id, reason, status)
                     VALUES ($1,$2,'wrong key',$3) RETURNING id`;
  const plant = async (reporter: string, status = "open") =>
    (await owner.query(insertSql, [questionId, reporter, status])).rows[0].id as string;

  test("a teacher inserts a report for themselves and reads it", () =>
    as("teacherA", "teacher", async () => {
      const r = await scoped.query(insertSql, [questionId, ids.teacherA, "open"]);
      assert.equal(r.rowCount, 1);
      const seen = await scoped.query(`SELECT id FROM bank_question_reports WHERE id = $1`, [r.rows[0].id]);
      assert.equal(seen.rowCount, 1);
    }));

  test("a teacher cannot insert a report in another user's name, or one that is not open", () =>
    as("teacherA", "teacher", async () => {
      await assert.rejects(scoped.query(insertSql, [questionId, ids.teacherB, "open"]), /row-level security/);
      await assert.rejects(scoped.query(insertSql, [questionId, ids.teacherA, "approved"]), /row-level security/);
    }));

  test("a teacher cannot read another teacher's report", async () => {
    const theirs = await plant(ids.teacherB, "dismissed");
    await as("teacherA", "teacher", async () => {
      const seen = await scoped.query(`SELECT id FROM bank_question_reports WHERE id = $1`, [theirs]);
      assert.equal(seen.rowCount, 0);
    });
  });

  test("a teacher can neither update nor delete their own report", async () => {
    const mine = await plant(ids.teacherA, "dismissed");
    await as("teacherA", "teacher", async () => {
      const u = await scoped.query(`UPDATE bank_question_reports SET status = 'approved' WHERE id = $1`, [mine]);
      assert.equal(u.rowCount, 0);
      const d = await scoped.query(`DELETE FROM bank_question_reports WHERE id = $1`, [mine]);
      assert.equal(d.rowCount, 0);
    });
    const row = await owner.query(`SELECT status FROM bank_question_reports WHERE id = $1`, [mine]);
    assert.deepEqual(row.rows, [{ status: "dismissed" }]);
  });

  test("a student account cannot insert, even in their own name", () =>
    as("studentUser", "student", async () => {
      await assert.rejects(scoped.query(insertSql, [questionId, ids.studentUser, "open"]), /row-level security/);
    }));

  test("a second open report by the same teacher on the same question is refused; one after resolution is fine", async () => {
    await plant(ids.teacherB, "open");
    await assert.rejects(plant(ids.teacherB, "open"), /bank_question_reports_open_uq/);
    await owner.query(`UPDATE bank_question_reports SET status = 'approved' WHERE question_id = $1 AND reporter_user_id = $2`, [questionId, ids.teacherB]);
    await plant(ids.teacherB, "open");
  });

  test("an unknown status is refused by the check", async () => {
    await assert.rejects(plant(ids.teacherA, "bogus"), /bank_question_reports_status_chk/);
  });
});
