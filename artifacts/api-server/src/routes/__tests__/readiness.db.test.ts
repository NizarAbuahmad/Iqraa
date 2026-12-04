/**
 * The readiness check end to end: a teacher sends a paper on a chemistry unit's
 * prior concepts to a class, a student hands it in through the ordinary exam
 * link, and `GET /readiness/latest` says which concept the class missed.
 *
 * Also pins what the route refuses: a class the teacher does not own, a concept
 * from another unit, and a model-written draft while live AI is off.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { priorObjectiveId } from "@workspace/curriculum/prior-knowledge";
import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { seedLevelScale } from "../../test-support/seedExams.ts";

const LESSON = "kbl-chem-s1-nccd-u1_l1";
const UNIT = "kbu-chem-s1-nccd-u1";

const question = (index: number, correctIndex = 0) => ({
  objectiveId: priorObjectiveId(UNIT, index),
  stem: `سؤال المفهوم ${index + 1}`,
  options: ["أ", "ب", "ج", "د"],
  correctIndex,
  source: "ai_edited",
});

async function asStudent(server: TestServer, token: string, method: string, path: string, body?: unknown) {
  const res = await fetch(`${server.base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null };
}

describeDb("readiness check, against a real database", () => {
  let db: TestDb;
  let server: TestServer;
  let w: FamilyWorld;

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    await seedLevelScale(db.pool);
    server = await startServer({ databaseUrl: db.url, env: { AI_LIVE_MODE: undefined } });
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("lists the lesson's concepts, and 404s a lesson with none", async () => {
    const r = await call(server, "GET", `/readiness/concepts?lessonId=${LESSON}`, w.users.t1);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.concepts[0].objectiveId, priorObjectiveId(UNIT, 0));
    const none = await call(server, "GET", `/readiness/concepts?lessonId=kbl-phys-s1-nccd-u1_lab`, w.users.t1);
    assert.equal(none.status, 404);
  });

  it("refuses a model draft while live AI is off, so the teacher writes their own", async () => {
    const r = await call(server, "POST", "/readiness/draft", w.users.t1, { lessonId: LESSON });
    assert.equal(r.status, 503, r.text);
    assert.equal(r.json.code, "live_mode_off");
  });

  it("is a teacher route", async () => {
    const r = await call(server, "GET", `/readiness/concepts?lessonId=${LESSON}`, w.users.studentA);
    assert.equal(r.status, 403, r.text);
  });

  it("refuses another teacher's class and another unit's concept", async () => {
    const theirs = await call(server, "POST", "/readiness", w.users.t1, {
      lessonId: LESSON, classGroupId: w.classes.c2, questions: [question(0)],
    });
    assert.equal(theirs.status, 404, theirs.text);
    const otherUnit = await call(server, "POST", "/readiness", w.users.t1, {
      lessonId: LESSON, classGroupId: w.classes.c1,
      questions: [{ ...question(0), objectiveId: priorObjectiveId("kbu-math-s1-nccd-u2", 0) }],
    });
    assert.equal(otherUnit.status, 400, otherUnit.text);
  });

  it("stores the paper with prior ids, and reports what a student missed", async () => {
    const empty = await call(server, "GET", `/readiness/latest?lessonId=${LESSON}`, w.users.t1);
    assert.equal(empty.status, 200, empty.text);
    assert.equal(empty.json.latest, null);

    const made = await call(server, "POST", "/readiness", w.users.t1, {
      lessonId: LESSON, classGroupId: w.classes.c1, language: "ar", questions: [question(0), question(1, 2)],
    });
    assert.equal(made.status, 201, made.text);
    const id = made.json.evaluation.id as string;
    const stored = await db.pool.query<{ objective_id: string; type: string; source: string }>(
      `SELECT objective_id, type, source FROM evaluation_questions WHERE evaluation_id = $1 ORDER BY order_index`, [id]);
    assert.deepEqual(stored.rows.map(r => [r.objective_id, r.type, r.source]), [
      [priorObjectiveId(UNIT, 0), "multiple_choice", "ai_edited"],
      [priorObjectiveId(UNIT, 1), "multiple_choice", "ai_edited"],
    ]);

    const published = await call(server, "POST", `/evaluations/${id}/publish`, w.users.t1);
    assert.equal(published.status, 200, published.text);
    const code = published.json.evaluation.shareCode as string;

    const sitting = await call(server, "POST", `/take/${code}/claim`, undefined, { studentId: w.students.sA1 });
    assert.equal(sitting.status, 201, sitting.text);
    const token = sitting.json.token as string;
    const qs = sitting.json.questions as { id: string; body: { stem: string } }[];
    for (const q of qs) {
      // Right on concept 1 (key "a"), wrong on concept 2 (key "c").
      const r = await asStudent(server, token, "PUT", `/take/attempt/answers/${q.id}`, { response: { optionIds: ["a"] } });
      assert.equal(r.status, 200, r.text);
    }
    const handed = await asStudent(server, token, "POST", "/take/attempt/submit");
    assert.equal(handed.status, 200, handed.text);

    // The teacher's alone: no mark or per-question feedback on hand-in, not in
    // the student's or the parent's exam list, no answer review.
    const result = await asStudent(server, token, "GET", "/take/attempt/result");
    assert.equal(result.status, 200, result.text);
    assert.equal(result.json.ready, false);
    assert.equal(result.json.feedback, undefined);
    const own = await call(server, "GET", "/student/exams", w.users.studentA);
    assert.equal(own.status, 200, own.text);
    assert.ok(!(own.json.exams as { id: string }[]).some(e => e.id === id), own.text);
    const family = await call(server, "GET", "/parent/exams", w.users.parentA);
    assert.equal(family.status, 200, family.text);
    assert.ok(!family.text.includes(id), family.text);
    const review = await call(server, "GET", `/student/exams/${id}/review`, w.users.studentA);
    assert.equal(review.status, 404, review.text);
    for (const [path, body] of [["results-release", { released: true }], ["instant-feedback", { enabled: true }]] as const) {
      const r = await call(server, "POST", `/evaluations/${id}/${path}`, w.users.t1, body);
      assert.equal(r.status, 409, `${path}: ${r.text}`);
      assert.equal(r.json.code, "readiness_results_private");
    }
    // No exam date: it would be pushed to families and shown on colleagues' calendars.
    const dated = await call(server, "PATCH", `/evaluations/${id}`, w.users.t1, { examDate: "2030-01-15" });
    assert.equal(dated.status, 409, dated.text);
    assert.equal(dated.json.code, "readiness_no_exam_date");
    const timed = await call(server, "PATCH", `/evaluations/${id}`, w.users.t1, { examTime: "09:00" });
    assert.equal(timed.status, 409, timed.text);
    const cleared = await call(server, "PATCH", `/evaluations/${id}`, w.users.t1, { examDate: null });
    assert.equal(cleared.status, 200, cleared.text);

    const latest = await call(server, "GET", `/readiness/latest?lessonId=${LESSON}`, w.users.t1);
    assert.equal(latest.status, 200, latest.text);
    assert.equal(latest.json.latest.id, id);
    assert.equal(latest.json.latest.studentCount, 1);
    assert.deepEqual(
      latest.json.latest.concepts.map((c: { objectiveId: string; missed: number; answered: number }) => [c.objectiveId, c.missed, c.answered]),
      [[priorObjectiveId(UNIT, 1), 1, 1], [priorObjectiveId(UNIT, 0), 0, 1]],
    );

    // The exam's own insights name the concepts instead of leaving them blank.
    const insights = await call(server, "GET", `/evaluations/${id}/insights`, w.users.t1);
    assert.equal(insights.status, 200, insights.text);
    for (const o of insights.json.insights.objectiveScores) assert.ok(o.titleAr, o.objectiveId);

    // The paper keeps the text each concept was asked with, and names its class.
    const params = await db.pool.query<{ generation_params: { readiness: { concepts: { objectiveId: string; text: string }[] } } }>(
      `SELECT generation_params FROM evaluations WHERE id = $1`, [id]);
    assert.ok(params.rows[0]!.generation_params.readiness.concepts.every(c => c.text.length > 0));
    assert.ok(latest.json.latest.className, latest.text);

    // A newer draft (a send whose publish failed) does not hide the published results.
    const draft = await call(server, "POST", "/readiness", w.users.t1, {
      lessonId: LESSON, classGroupId: w.classes.c1, questions: [question(0)],
    });
    assert.equal(draft.status, 201, draft.text);
    const still = await call(server, "GET", `/readiness/latest?lessonId=${LESSON}`, w.users.t1);
    assert.equal(still.json.latest.id, id);

    // The exam editor's "regenerate" gets a clear refusal, not "objectives no longer exist".
    const regen = await call(server, "POST", `/evaluations/${draft.json.evaluation.id}/generate`, w.users.t1);
    assert.equal(regen.status, 409, regen.text);
    assert.equal(regen.json.code, "readiness_not_generated");

    // Another teacher sees none of it.
    const other = await call(server, "GET", `/readiness/latest?lessonId=${LESSON}`, w.users.t2);
    assert.equal(other.json.latest, null);
  });
});
