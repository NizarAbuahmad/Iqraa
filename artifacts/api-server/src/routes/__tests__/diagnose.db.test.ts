/**
 * What this guards: the diagnose route is a teacher's, owned-or-404, and it
 * makes no model call when it has no business making one — and the free tally
 * rides on the insights route (with `isKey` on each option, a teacher-only
 * route) and carries no student name.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { seedExams, type ExamWorld } from "../../test-support/seedExams.ts";

describeDb("answer diagnosis over HTTP, against a real database", () => {
  let db: TestDb;
  let on: TestServer;
  let w: FamilyWorld;
  let x: ExamWorld;
  let examId: string;
  let objectiveId: string;

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    x = await seedExams(db.pool, w);
    examId = x.exams.exReleased;
    const qid = x.questions.exReleased;
    const body = {
      stem: "ما حل المعادلة 2x + 1 = 7؟",
      options: [{ id: "a", text: "x = 2" }, { id: "b", text: "x = 3" }, { id: "c", text: "x = 4" }],
    };
    await db.pool.query(
      `UPDATE evaluation_questions SET type = 'multiple_choice', body = $2::jsonb, expected_answer = $3::jsonb WHERE id = $1`,
      [qid, JSON.stringify(body), JSON.stringify({ optionIds: ["b"] })],
    );
    const r = await db.pool.query<{ objective_id: string }>(
      `SELECT objective_id FROM evaluation_questions WHERE id = $1`,
      [qid],
    );
    objectiveId = r.rows[0]!.objective_id;
    // Live AI and the flag stay at their defaults (off), so no test here can reach a model.
    on = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await on?.stop();
    await db?.drop();
  });

  const diagnose = (userId: string | undefined, id = examId, body: unknown = { objectiveId }) =>
    call(on, "POST", `/evaluations/${id}/diagnose`, userId, body);

  it("is refused without a session and to a student or a parent", async () => {
    assert.equal((await diagnose(undefined)).status, 401);
    assert.equal((await diagnose(w.users.studentA)).status, 403);
    assert.equal((await diagnose(w.users.parentA)).status, 403);
  });

  it("is owned-or-404: another teacher's exam looks like no exam", async () => {
    assert.equal((await diagnose(w.users.t2)).status, 404);
  });

  it("rejects a missing objectiveId and an objective that is not in the exam", async () => {
    assert.equal((await diagnose(w.users.t1, examId, {})).status, 400);
    assert.equal((await diagnose(w.users.t1, examId, { objectiveId: "not-in-this-exam" })).status, 404);
  });

  it("with too few papers it answers with the tally and a reason, not a model call", async () => {
    const r = await diagnose(w.users.t1);
    assert.equal(r.status, 200, on.logs().slice(-1500));
    assert.equal(r.json.status, "unavailable");
    assert.equal(r.json.reason, "too_few_papers");
    assert.ok(Array.isArray(r.json.questions));
    assert.equal(r.json.cause, undefined);
  });

  it("the insights route carries the tally, with no student name, and the AI marked unavailable", async () => {
    const r = await call(on, "GET", `/evaluations/${examId}/insights`, w.users.t1);
    assert.equal(r.status, 200, on.logs().slice(-1500));
    assert.equal(r.json.distractors.aiAvailable, false);
    assert.equal(r.json.distractors.classBigEnough, false);
    assert.ok(r.json.distractors.byObjective);
    assert.ok(!r.text.includes("Sara"), "a student's name reached the insights response");
  });
});
