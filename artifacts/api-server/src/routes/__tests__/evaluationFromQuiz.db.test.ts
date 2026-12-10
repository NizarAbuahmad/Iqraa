/**
 * What this guards: `POST /evaluations/from-quiz` stores a draft evaluation from a
 * generated quiz — auto-marked where the converter can judge, teacher-marked where
 * it cannot — and never puts an answer, an explanation or a «verified» claim in
 * front of a student.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { seedLevelScale } from "../../test-support/seedExams.ts";

const QUIZ = {
  title: "اختبار قصير",
  questions: [
    { type: "multiple_choice", text: "ما ناتج 2 + 3؟", options: ["4", "5", "6", "7"], correctAnswer: "ب", points: 1, explanation: "السبب السري للمعلم" },
    { type: "true_false", text: "العدد 5 أولي", options: ["صح", "خطأ"], correctAnswer: "صح", points: 1 },
    { type: "fill_blank", text: "س + 3 = ____", correctAnswer: "5", points: 1 },
    { type: "short_answer", text: "اشرح كيف جمعت", correctAnswer: "جمعت العددين", points: 2, explanation: "مثال: عددت إلى الأمام" },
  ],
};

describeDb("a quiz sent as an evaluation, against a real database", () => {
  let db: TestDb;
  let server: TestServer;
  let w: FamilyWorld;
  let objectiveId = "";

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    await seedLevelScale(db.pool);
    server = await startServer({ databaseUrl: db.url, env: { AI_LIVE_MODE: undefined } });
    const meta = await call(server, "GET", "/evaluations/meta/evaluable", w.users.t1);
    assert.equal(meta.status, 200, meta.text);
    const book = (meta.json.books as { bookId: string }[]).find(b => /^book-math-2-s1$/.test(b.bookId));
    assert.ok(book, "grade 2 maths takes evaluations");
    const objectives = await call(server, "GET", `/curriculum/objectives?bookId=${encodeURIComponent(book.bookId)}`, w.users.t1);
    assert.equal(objectives.status, 200, objectives.text);
    objectiveId = objectives.json.objectives[0].id;
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  const send = (over: Record<string, unknown> = {}, user = w.users.t1) =>
    call(server, "POST", "/evaluations/from-quiz", user, {
      quiz: QUIZ,
      objectiveId,
      classGroupId: w.classes.c1,
      language: "ar",
      ...over,
    });

  it("stores a draft quiz exam with the split the converter decided", async () => {
    const r = await send();
    assert.equal(r.status, 201, r.text);
    // multiple choice (key «ب» resolved) + true/false are automatic; the inline-blank fill-in and the short answer are the teacher's
    assert.deepEqual([r.json.autoMarked, r.json.teacherMarked], [2, 2]);

    const e = await db.pool.query<{ status: string; generator: string; instant_feedback: boolean; generation_params: Record<string, unknown>; class_group_id: string }>(
      `SELECT status, generator, instant_feedback, generation_params, class_group_id FROM evaluations WHERE id = $1`, [r.json.evaluation.id]);
    assert.equal(e.rows[0]!.status, "draft");
    assert.equal(e.rows[0]!.generator, "quiz");
    assert.equal(e.rows[0]!.instant_feedback, true);
    assert.deepEqual(e.rows[0]!.generation_params, { fromQuiz: true });
    assert.equal(e.rows[0]!.class_group_id, w.classes.c1);

    const q = await db.pool.query<{ type: string; grading_mode: string; body: unknown; expected_answer: Record<string, unknown>; verification: unknown }>(
      `SELECT type, grading_mode, body, expected_answer, verification FROM evaluation_questions
        WHERE evaluation_id = $1 AND deleted_at IS NULL ORDER BY order_index`, [r.json.evaluation.id]);
    assert.deepEqual(q.rows.map(x => x.type), ["multiple_choice", "true_false", "short_answer", "short_answer"]);
    assert.deepEqual(q.rows[0]!.expected_answer, { optionIds: ["b"] });
    // nothing here was checked by the verifier, and nothing may claim it was
    assert.doesNotMatch(JSON.stringify(q.rows.map(x => x.verification)), /verified"\s*:\s*true/);
    // the teacher's explanation is in the model answer, never in what a student is shown
    assert.match(JSON.stringify(q.rows[3]!.expected_answer), /عددت إلى الأمام/);
    assert.doesNotMatch(JSON.stringify(q.rows.map(x => x.body)), /السبب السري للمعلم|عددت إلى الأمام/);
  });

  it("refuses the whole send when a question has no key, naming its number", async () => {
    const quiz = { ...QUIZ, questions: [QUIZ.questions[0]!, { ...QUIZ.questions[3]!, correctAnswer: "" }] };
    const r = await send({ quiz });
    assert.equal(r.status, 400, r.text);
    assert.deepEqual(r.json.missingKey, [2]);
  });

  it("refuses a malformed body, an unknown objective and a class that is not the caller's", async () => {
    assert.equal((await send({ quiz: undefined })).status, 400);
    assert.equal((await send({ objectiveId: "o-nope" })).status, 400);
    // c1 belongs to t1; t2 must not be able to attach a paper to it
    assert.equal((await send({}, w.users.t2)).status, 404);
  });
});
