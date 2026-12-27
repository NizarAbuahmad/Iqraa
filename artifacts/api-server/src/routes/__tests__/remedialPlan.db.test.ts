/**
 * What this guards: GET /evaluations/:id/remedial-plan against a real database — owned-or-404, only weak objectives
 * (class percent under 60), the class percent counting archived students while the plan never names them, an
 * unfinished (provisional) paper left out and counted, and an objective with no lesson (a readiness `prior:` id)
 * still listed with `lessonId: null`.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { seedLevelScale } from "../../test-support/seedExams.ts";

const WEAK = "o-nccd-u6_l2-2"; // a curriculum objective with a lesson
const PRIOR = "prior:fractions-1"; // a readiness-check id: no lesson
const STRONG = "o-nccd-u5_l3-0";

function scores(weakPct: number, priorPct: number, strongPct: number) {
  const row = (objectiveId: string, pct: number) => ({
    objectiveId, earned: pct / 10, total: 10, percent: pct, questionCount: 2, marksLost: 10 - pct / 10, bloomsRank: 1,
  });
  return [row(WEAK, weakPct), row(PRIOR, priorPct), row(STRONG, strongPct)];
}

describeDb("remedial plan over HTTP, against a real database", () => {
  let db: TestDb;
  let on: TestServer;
  let w: FamilyWorld;
  let examId: string;
  let emptyExamId: string;

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    const scaleId = await seedLevelScale(db.pool);
    const mkExam = async (title: string) => (await db.pool.query<{ id: string }>(
      `INSERT INTO evaluations (teacher_id, class_group_id, title, title_ar, grade_id, subject_id, book_id, status, level_scale_id, total_marks, published_at)
       VALUES ($1, $2, $3, $3, 'grade-10', 'mathematics', 'book-test', 'published', $4, 30, now()) RETURNING id`,
      [w.users.t1, w.classes.c1, title, scaleId],
    )).rows[0]!.id;
    examId = await mkExam("remedial-plan-exam");
    emptyExamId = await mkExam("remedial-plan-empty");

    const paper = async (studentId: string, weak: number, prior: number, strong: number, provisional = false) => {
      const a = (await db.pool.query<{ id: string }>(
        `INSERT INTO attempts (evaluation_id, student_id, source, status, started_at, submitted_at)
         VALUES ($1, $2, 'teacher_entry', 'graded', now(), now()) RETURNING id`,
        [examId, studentId],
      )).rows[0]!.id;
      const earned = (weak + prior + strong) / 10;
      await db.pool.query(
        `INSERT INTO attempt_results (attempt_id, earned_marks, total_marks, percent, level_key, is_provisional, objective_scores)
         VALUES ($1, $2, 30, $3, 'developing', $4, $5::jsonb)`,
        [a, earned.toFixed(2), ((earned / 30) * 100).toFixed(2), provisional, JSON.stringify(scores(weak, prior, strong))],
      );
    };
    const s = w.students;
    await paper(s.sA1, 20, 50, 90);
    await paper(s.aA, 40, 50, 90);
    await paper(s.nB1, 50, 50, 90);
    await paper(s.yB, 80, 50, 90);
    await paper(s.aArch, 10, 50, 90); // archived: counted, never named
    await paper(s.sA2, 0, 0, 0, true); // unfinished: left out and counted in `leftOut`
    on = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await on?.stop();
    await db?.drop();
  });

  const plan = (userId: string | undefined, id = examId) => call(on, "GET", `/evaluations/${id}/remedial-plan`, userId);

  it("is refused without a session, to a student, and is owned-or-404", async () => {
    assert.equal((await plan(undefined)).status, 401);
    assert.equal((await plan(w.users.studentA)).status, 403);
    assert.equal((await plan(w.users.t2)).status, 404);
  });

  it("an exam with no papers is an empty plan, not an error", async () => {
    const r = await plan(w.users.t1, emptyExamId);
    assert.equal(r.status, 200, on.logs().slice(-1500));
    assert.equal(r.json.paperCount, 0);
    assert.deepEqual(r.json.objectives, []);
  });

  it("counts finished papers, leaves the unfinished one out, and lists only the weak objectives", async () => {
    const r = await plan(w.users.t1);
    assert.equal(r.status, 200, on.logs().slice(-1500));
    assert.equal(r.json.evaluationId, examId);
    assert.equal(r.json.paperCount, 5);
    assert.equal(r.json.leftOut, 1);
    const ids = r.json.objectives.map((o: { objectiveId: string }) => o.objectiveId);
    assert.ok(ids.includes(WEAK) && ids.includes(PRIOR), `weak objectives missing: ${ids}`);
    assert.ok(!ids.includes(STRONG), "a strong objective reached the plan");
  });

  it("the class percent counts the archived student but the plan never names them", async () => {
    const r = await plan(w.users.t1);
    const o = r.json.objectives.find((x: { objectiveId: string }) => x.objectiveId === WEAK);
    assert.equal(o.classPercent, 40); // (2 + 4 + 5 + 8 + 1) / 50
    assert.equal(o.studentCount, 5);
    assert.equal(o.studentsBelowGap, 4); // sA1, aA, nB1 and the archived one
    assert.equal(o.students.length, 3);
    assert.ok(o.students.every((s: { percent: number }) => s.percent < 60));
    assert.equal(o.lessonId, "kbl-math-s2-nccd-u6_l2");
  });

  it("an objective with no lesson is still planned, with lessonId null", async () => {
    const r = await plan(w.users.t1);
    const o = r.json.objectives.find((x: { objectiveId: string }) => x.objectiveId === PRIOR);
    assert.equal(o.lessonId, null);
    assert.equal(o.classPercent, 50);
  });
});
