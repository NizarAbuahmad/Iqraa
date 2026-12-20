/**
 * The admin queue for reported question-bank questions (`/moderation/question-bank/reports`), against a real
 * database and the built bundle. Runs with QUESTION_BANK_ENABLED unset: an admin works the queue while the
 * bank is still off for teachers.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

const MATH = "kbl-math-s1-nccd-u1_l1";
const LIST = "/moderation/question-bank/reports";
const resolvePath = (id: string) => `${LIST}/${id}/resolve`;

describeDb("the question bank report queue", () => {
  let db: TestDb;
  let admin: TestServer;
  let sysAdmin: string;
  let teacher: string;
  let teacher2: string;
  let parent: string;

  const user = async (role: string, first = "T") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ($3, $1, $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`, first],
      )
    ).rows[0]!.id;

  const question = async (o: { status?: string; stem?: string } = {}) =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, difficulty, marks,
           grading_mode, key_basis, verification, status, origin, origin_ref, stem_hash)
         VALUES (NULL, 'catalog', $1, 'true_false', $2::jsonb, '{"value":true}'::jsonb, 'standard', '1',
           'deterministic', 'admin_approved_ai', '{"key":{"code":"no_key"}}'::jsonb, $3, 'ai_batch', $4, $5) RETURNING id`,
        [
          MATH, JSON.stringify({ statement: o.stem ?? `سؤال ${crypto.randomUUID()}` }), o.status ?? "approved",
          `ref-${crypto.randomUUID()}`, crypto.randomUUID(),
        ],
      )
    ).rows[0]!.id;

  const report = async (questionId: string, reporter: string, o: { reason?: string; status?: string } = {}) =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO bank_question_reports (question_id, reporter_user_id, reason, status)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [questionId, reporter, o.reason ?? "المفتاح خاطئ", o.status ?? "open"],
      )
    ).rows[0]!.id;

  const qRow = async (id: string) => (await db.pool.query(`SELECT * FROM bank_questions WHERE id=$1`, [id])).rows[0];
  const rRow = async (id: string) => (await db.pool.query(`SELECT * FROM bank_question_reports WHERE id=$1`, [id])).rows[0];
  const wipe = () => db.pool.query(`DELETE FROM bank_question_reports; DELETE FROM bank_questions`);

  before(async () => {
    db = await setupTestDb();
    admin = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: undefined } });
    sysAdmin = await user("system_admin");
    teacher = await user("teacher", "Layla");
    teacher2 = await user("teacher", "Omar");
    parent = await user("parent");
  });
  after(async () => {
    await admin?.stop();
    await db?.drop();
  });

  it("guards both routes: 401 without a token, 403 for a teacher, a school admin and a parent", async () => {
    const q = await question();
    const r = await report(q, teacher);
    const schoolAdmin = await user("school_admin");
    for (const [method, path, body] of [["GET", LIST, undefined], ["POST", resolvePath(r), { outcome: "dismissed" }]] as const) {
      assert.equal((await call(admin, method, path, undefined, body)).status, 401, `${path} anon`);
      for (const who of [teacher, schoolAdmin, parent]) {
        assert.equal((await call(admin, method, path, who, body)).status, 403, `${path} ${who}`);
      }
    }
    assert.equal((await rRow(r)).status, "open"); // the refused calls changed nothing
    await wipe();
  });

  it("GET lists newest first with the question, the reporter and the open count; total follows the filter", async () => {
    const q1 = await question({ stem: "الأول" });
    const q2 = await question({ stem: "الثاني" });
    const a = await report(q1, teacher, { reason: "خطأ في المفتاح" });
    const b = await report(q1, teacher2, { reason: "" });
    const c = await report(q2, teacher);
    const closed = await report(q2, teacher2, { status: "dismissed" });
    await db.pool.query(`UPDATE bank_question_reports SET created_at = now() - interval '1 hour' WHERE id=$1`, [a]);
    await db.pool.query(`UPDATE bank_question_reports SET created_at = now() - interval '2 hours' WHERE id=$1`, [b]);

    const open = await call(admin, "GET", LIST, sysAdmin);
    assert.equal(open.status, 200);
    assert.deepEqual(open.json.items.map((i: { id: string }) => i.id), [c, a, b]);
    assert.equal(open.json.total, 3);
    assert.equal(open.json.openCount, 3);

    const item = open.json.items.find((i: { id: string }) => i.id === a);
    assert.equal(item.status, "open");
    assert.equal(item.reason, "خطأ في المفتاح");
    assert.ok(item.createdAt);
    assert.ok(item.reporterName.includes("Layla"));
    assert.equal(item.openCount, 2); // both open reports on q1
    assert.equal(item.questionId, q1);
    assert.equal(item.lessonId, MATH);
    assert.ok(item.lessonLabel.ar && item.lessonLabel.en && item.lessonLabel.unitAr);
    assert.equal(item.type, "true_false");
    assert.deepEqual(item.body, { statement: "الأول" });
    assert.deepEqual(item.expectedAnswer, { value: true });
    assert.equal(item.keyBasis, "admin_approved_ai");
    assert.equal(item.verification.key.code, "no_key");
    assert.equal(item.origin, "ai_batch");
    assert.equal(item.questionStatus, "approved");

    const dismissed = await call(admin, "GET", `${LIST}?status=dismissed`, sysAdmin);
    assert.deepEqual(dismissed.json.items.map((i: { id: string }) => i.id), [closed]);
    assert.equal(dismissed.json.total, 1);
    assert.equal(dismissed.json.openCount, 3); // every open report, whatever the filter
    assert.equal(dismissed.json.items[0].openCount, 1); // open reports on that question, whatever the filter

    const page = await call(admin, "GET", `${LIST}?limit=1&offset=1`, sysAdmin);
    assert.deepEqual(page.json.items.map((i: { id: string }) => i.id), [a]);
    assert.equal(page.json.total, 3);

    for (const q of ["status=draft", "limit=abc", "offset=-1"]) {
      assert.equal((await call(admin, "GET", `${LIST}?${q}`, sysAdmin)).status, 400, q);
    }
    await wipe();
  });

  it("resolve approved retires the question and closes every open report on it, the other teacher's included", async () => {
    const q = await question();
    const other = await question();
    const mine = await report(q, teacher);
    const theirs = await report(q, teacher2);
    const dismissedEarlier = await report(q, parent, { status: "dismissed" });
    const unrelated = await report(other, teacher);
    const otherBefore = await qRow(other);

    const res = await call(admin, "POST", resolvePath(mine), sysAdmin, { outcome: "approved" });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { report: { id: mine, status: "approved" }, retired: true, closed: 2 });

    const row = await qRow(q);
    assert.equal(row.status, "retired");
    for (const id of [mine, theirs]) {
      const r = await rRow(id);
      assert.equal(r.status, "approved");
      assert.ok(r.resolved_at);
      assert.equal(r.resolved_by, sysAdmin);
    }
    assert.equal((await rRow(dismissedEarlier)).status, "dismissed"); // history is not rewritten
    assert.equal((await rRow(unrelated)).status, "open");
    assert.deepEqual(await qRow(other), otherBefore);

    // a retired stem keeps its slot: the same stem cannot be inserted again
    const again = await db.pool.query(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, status, origin, origin_ref, stem_hash)
       VALUES (NULL,'catalog',$1,'true_false','{}','{}','ai_unchecked','draft','ai_batch','another-ref',$2) ON CONFLICT DO NOTHING RETURNING id`,
      [row.lesson_id, row.stem_hash],
    );
    assert.equal(again.rowCount, 0);
    await wipe();
  });

  it("resolve approved on an already-retired question still closes the reports", async () => {
    const q = await question({ status: "retired" });
    const before = await qRow(q);
    const r = await report(q, teacher);
    const res = await call(admin, "POST", resolvePath(r), sysAdmin, { outcome: "approved" });
    assert.deepEqual(res.json, { report: { id: r, status: "approved" }, retired: false, closed: 1 });
    assert.equal((await rRow(r)).status, "approved");
    assert.deepEqual(await qRow(q), before); // updated_at included: nothing was retired again
    await wipe();
  });

  it("resolve dismissed closes only that report and leaves the question and the other reports", async () => {
    const q = await question();
    const a = await report(q, teacher);
    const b = await report(q, teacher2);
    const before = await qRow(q);
    const res = await call(admin, "POST", resolvePath(a), sysAdmin, { outcome: "dismissed" });
    assert.deepEqual(res.json, { report: { id: a, status: "dismissed" }, retired: false, closed: 1 });
    const r = await rRow(a);
    assert.equal(r.status, "dismissed");
    assert.equal(r.resolved_by, sysAdmin);
    assert.ok(r.resolved_at);
    assert.equal((await rRow(b)).status, "open");
    assert.deepEqual(await qRow(q), before);
    await wipe();
  });

  it("an already-resolved report answers 409 and nothing changes", async () => {
    const q = await question();
    const r = await report(q, teacher);
    assert.equal((await call(admin, "POST", resolvePath(r), sysAdmin, { outcome: "dismissed" })).status, 200);
    const reportBefore = await rRow(r);
    const questionBefore = await qRow(q);
    for (const outcome of ["approved", "dismissed"]) {
      const again = await call(admin, "POST", resolvePath(r), sysAdmin, { outcome });
      assert.equal(again.status, 409, outcome);
      assert.equal(again.json.code, "already_resolved");
    }
    assert.deepEqual(await rRow(r), reportBefore); // a double tap must not flip dismissed to approved
    assert.deepEqual(await qRow(q), questionBefore);
    await wipe();
  });

  it("400 for a bad outcome, 404 for an unknown or non-uuid id (never a partial change)", async () => {
    const q = await question();
    const r = await report(q, teacher);
    for (const body of [{ outcome: "open" }, { outcome: ["approved"] }, {}]) {
      assert.equal((await call(admin, "POST", resolvePath(r), sysAdmin, body)).status, 400, JSON.stringify(body));
    }
    assert.equal((await call(admin, "POST", resolvePath(crypto.randomUUID()), sysAdmin, { outcome: "approved" })).status, 404);
    assert.equal((await call(admin, "POST", resolvePath("not-a-uuid"), sysAdmin, { outcome: "approved" })).status, 404);

    // the question is deleted (its reports cascade): the id is unknown, and no half state is left behind
    await db.pool.query(`DELETE FROM bank_questions WHERE id=$1`, [q]);
    assert.equal((await call(admin, "POST", resolvePath(r), sysAdmin, { outcome: "approved" })).status, 404);
    await wipe();
  });

  it("rolls the whole resolve back when closing the reports fails, so the report stays open", async () => {
    const q = await question();
    const r = await report(q, teacher);
    // A trigger that refuses to close a report makes the second write of the transaction fail after the retire.
    await db.pool.query(`
      CREATE OR REPLACE FUNCTION qb_test_refuse_close() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'close refused'; END $$ LANGUAGE plpgsql;
      CREATE TRIGGER qb_test_refuse_close BEFORE UPDATE ON bank_question_reports
        FOR EACH ROW WHEN (NEW.status = 'approved') EXECUTE FUNCTION qb_test_refuse_close();`);
    try {
      const res = await call(admin, "POST", resolvePath(r), sysAdmin, { outcome: "approved" });
      assert.equal(res.status, 500);
    } finally {
      await db.pool.query(`DROP TRIGGER qb_test_refuse_close ON bank_question_reports; DROP FUNCTION qb_test_refuse_close()`);
    }
    assert.equal((await rRow(r)).status, "open");
    assert.equal((await qRow(q)).status, "approved"); // the retire rolled back with it
    await wipe();
  });
});
