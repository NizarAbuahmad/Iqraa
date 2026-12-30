/**
 * What this guards: a paper whose marking is finished AFTER the teacher
 * released results is announced to its family when it becomes visible to them
 * (handed in and no longer provisional), and only then.
 *
 * The release announces only the papers final at that moment
 * (`announceResultsRelease`), and the mark book announces its own saves
 * (paperTotalsPush.db.test.ts). A paper finished by hand, one question at a
 * time, said nothing: the family's row filled in with no word to them.
 * Unlike the mark book, a correction to a paper the family can already see is
 * not announced again — a teacher may touch every question of one paper.
 */
import { after, before, beforeEach, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { CHILDREN, seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { EX_TITLES, seedExams, type ExamWorld } from "../../test-support/seedExams.ts";
import { startPushStub, type PushStub } from "../../test-support/pushStub.ts";
import { ownersReached, seedPushWorld, sentTo } from "../../test-support/seedPush.ts";
import { hashAccessToken } from "../../modules/assessment/studentView.ts";

describeDb("a result finished after the release, against a real database", () => {
  let db: TestDb;
  let server: TestServer;
  let stub: PushStub;
  let w: FamilyWorld;
  let x: ExamWorld;

  const mark = async (attemptId: string, questionId: string, awardedMarks: number) => {
    const r = await call(server, "PUT", `/attempts/${attemptId}/grades/${questionId}`, w.users.t1, { awardedMarks });
    assert.equal(r.status, 200, `${r.text}\n${server.logs().slice(-1000)}`);
    return r;
  };

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    x = await seedExams(db.pool, w);
    await seedPushWorld(db.pool, w);
    stub = await startPushStub();
    server = await startServer({ databaseUrl: db.url, env: { EXPO_PUSH_URL: stub.url } });
    // The seeded sittings carry no frozen questions; give them the snapshot a
    // real start freezes, borrowed from a throwaway sitting on the same exam.
    for (const [examId, attemptId] of [
      [x.exams.exReleased, x.attempts.adamReleased],
      [x.exams.exUnreleased, x.attempts.saraUnreleased],
    ] as const) {
      const temp = await call(server, "POST", `/evaluations/${examId}/attempts`, w.users.t1, { studentId: x.zain });
      assert.equal(temp.status, 201, temp.text);
      await db.pool.query(
        `UPDATE attempts a SET question_snapshot = t.question_snapshot, level_scale_snapshot = t.level_scale_snapshot
           FROM attempts t WHERE a.id = $1 AND t.id = $2`,
        [attemptId, temp.json.attempt.id],
      );
      await db.pool.query(`DELETE FROM attempts WHERE id = $1`, [temp.json.attempt.id]);
    }
  });
  after(async () => {
    await server?.stop();
    await stub?.close();
    await db?.drop();
  });
  beforeEach(() => stub.clear());

  it("tells the family when the last mark makes a handed-in paper final, before answering", async () => {
    // Adam handed in exReleased; its one question was waiting for a hand mark.
    const r = await mark(x.attempts.adamReleased, x.questions.exReleased, 7);
    assert.equal(r.json.result.isProvisional, false);
    const msgs = stub.messages();
    assert.deepEqual(ownersReached(msgs), ["parentA"]);
    for (const m of msgs) {
      assert.equal(m.title, `نتيجة ${CHILDREN.adam}`);
      assert.ok(m.body.includes(EX_TITLES.exReleased));
      assert.deepEqual(m.data, { screen: "my-exams" });
    }
  });

  it("says nothing for a correction to a result the family can already see", async () => {
    await mark(x.attempts.adamReleased, x.questions.exReleased, 8);
    assert.deepEqual(await stub.settle(300), []);
  });

  it("says nothing on an exam whose results are not released", async () => {
    await mark(x.attempts.saraUnreleased, x.questions.exUnreleased, 5);
    assert.deepEqual(await stub.settle(300), []);
  });

  it("tells the family when a student hands in a paper that marks itself, on an exam already released", async () => {
    const r = await call(server, "POST", `/evaluations/${x.exams.exUnreleased}/results-release`, w.users.t1, { released: true });
    assert.equal(r.status, 200);
    // The release announces Sara's paper after answering: let it land first.
    await stub.waitFor(m => sentTo(m, "parentA").length > 0, 5000);
    await stub.settle(300);
    stub.clear();

    const token = "late-result-adam-sitting-token";
    const adam = await db.pool.query<{ id: string }>(
      `INSERT INTO attempts (evaluation_id, student_id, source, status, started_at, question_snapshot, level_scale_snapshot, access_token_hash, token_expires_at)
       SELECT evaluation_id, $2, 'student_link', 'in_progress', now(), question_snapshot, level_scale_snapshot, $3, now() + interval '1 hour'
         FROM attempts WHERE id = $1 RETURNING id`,
      [x.attempts.saraUnreleased, w.students.aA, hashAccessToken(token)],
    );
    assert.ok(adam.rows[0]);
    const handIn = await fetch(`${server.base}/take/attempt/submit`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    assert.equal(handIn.status, 200, server.logs().slice(-1500));
    const msgs = stub.messages();
    assert.deepEqual(ownersReached(msgs), ["parentA"]);
    assert.ok(msgs.every(m => m.title === `نتيجة ${CHILDREN.adam}`));
  });

  it("tells the family when the teacher's own hand-in of a typed paper makes it final", async () => {
    // exUnreleased is released by the case above. Noor has no paper on it yet.
    const start = await call(server, "POST", `/evaluations/${x.exams.exUnreleased}/attempts`, w.users.t1, { studentId: w.students.nB1 });
    assert.equal(start.status, 201, start.text);
    const r = await call(server, "POST", `/attempts/${start.json.attempt.id}/submit`, w.users.t1);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.result.isProvisional, false);
    assert.deepEqual(ownersReached(stub.messages()), ["parentB", "studentB"]);
  });

  it("tells the family of a paper that closing the released exam hands in", async () => {
    // Noor left exReleased with an answer saved and never handed in; closing
    // collects and marks it, and the release is already on.
    const open = await db.pool.query<{ id: string }>(
      `INSERT INTO attempts (evaluation_id, student_id, source, status, started_at, question_snapshot, level_scale_snapshot)
       SELECT evaluation_id, $2, 'student_link', 'in_progress', now(), question_snapshot, level_scale_snapshot
         FROM attempts WHERE id = $1 RETURNING id`,
      [x.attempts.adamReleased, w.students.nB1],
    );
    await db.pool.query(`INSERT INTO attempt_answers (attempt_id, question_id, response) VALUES ($1, $2, '{"optionIds":["a"]}'::jsonb)`, [
      open.rows[0]!.id,
      x.questions.exReleased,
    ]);
    const r = await call(server, "POST", `/evaluations/${x.exams.exReleased}/close`, w.users.t1);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.collected, 1);
    // The exam's one question marks itself, so the collected paper is final.
    const final = await db.pool.query(`SELECT is_provisional FROM attempt_results WHERE attempt_id = $1`, [open.rows[0]!.id]);
    assert.equal(final.rows[0]?.is_provisional, false);
    assert.deepEqual(ownersReached(stub.messages()), ["parentB", "studentB"]);
  });
});
