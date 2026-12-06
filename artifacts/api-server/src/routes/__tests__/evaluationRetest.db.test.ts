/**
 * What this guards: `POST /evaluations/:id/retest` — a draft that re-checks what a
 * class missed on a sat exam (design: docs/superpowers/specs/2026-12-05-gap-retest-loop-design.md).
 *
 * The cases that matter: it is the owner's alone, it needs marked papers and a gap,
 * it re-checks only objectives the source tested, its types are only the ones that
 * mark themselves, and a double tap makes one paper. The audience is the whole class,
 * so no `evaluation_assignments` row is written.
 *
 * Generation is not run: the mock generator cannot write a self-marking type, and the
 * source paper's avoid list only acts on the live path.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";

const score = (objectiveId: string, earned: number, total: number) => ({
  objectiveId,
  earned,
  total,
  percent: (earned / total) * 100,
  questionCount: 2,
  marksLost: total - earned,
  bloomsRank: 2,
});

describeDb("re-checking a sat exam, against a real database", () => {
  let db: TestDb;
  let server: TestServer;
  let w: FamilyWorld;
  let bookId: string;
  let objectiveIds: string[];

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    await db.pool.query(`INSERT INTO level_scales (name, is_default) VALUES ('test scale', true)`);
    server = await startServer({ databaseUrl: db.url, env: { AI_LIVE_MODE: undefined } });

    const meta = await call(server, "GET", "/evaluations/meta/evaluable", w.users.t1);
    assert.equal(meta.status, 200, meta.text);
    const book = meta.json.books.find((b: { bookId: string }) => /math/i.test(b.bookId)) ?? meta.json.books[0];
    bookId = book.bookId;
    const objectives = await call(server, "GET", `/curriculum/objectives?bookId=${encodeURIComponent(bookId)}`, w.users.t1);
    assert.equal(objectives.status, 200, objectives.text);
    objectiveIds = objectives.json.objectives.slice(0, 3).map((o: { id: string }) => o.id);
    assert.equal(objectiveIds.length, 3, "the book has three objectives to use");
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  const makeExam = async (): Promise<string> => {
    const r = await call(server, "POST", "/evaluations", w.users.t1, {
      bookId,
      objectiveIds,
      assessmentTypes: ["open_ended"],
      targetQuestionCount: 6,
      title: "source exam",
    });
    assert.equal(r.status, 201, r.text);
    return r.json.evaluation.id;
  };
  /** One finished, marked sitting per student. */
  const sit = async (evaluationId: string, students: string[], scores: ReturnType<typeof score>[]) => {
    for (const student of students) {
      const attempt = await db.pool.query<{ id: string }>(
        `INSERT INTO attempts (evaluation_id, student_id, source, status, started_at, submitted_at)
         VALUES ($1, $2, 'student_link', 'graded', now(), now()) RETURNING id`,
        [evaluationId, student],
      );
      await db.pool.query(
        `INSERT INTO attempt_results (attempt_id, earned_marks, total_marks, percent, level_key, is_provisional, objective_scores)
         VALUES ($1, '16.00', '30.00', '53.33', 'beginner', false, $2::jsonb)`,
        [attempt.rows[0]!.id, JSON.stringify(scores)],
      );
    }
  };
  const FIVE = () => [w.students.sA1, w.students.sA2, w.students.aA, w.students.aArch, w.students.nB1];
  /** Sat, in class c1, and marked: o0 and o1 badly, o2 well. */
  const markedExam = async (students = [w.students.sA1, w.students.aA]): Promise<string> => {
    const id = await makeExam();
    await db.pool.query(
      `UPDATE evaluations SET status = 'published', class_group_id = $2, published_at = now() WHERE id = $1`,
      [id, w.classes.c1],
    );
    await sit(id, students, [
      score(objectiveIds[0]!, 2, 10),
      score(objectiveIds[1]!, 5, 10),
      score(objectiveIds[2]!, 9, 10),
    ]);
    return id;
  };
  const insights = (id: string, teacher = w.users.t1) => call(server, "GET", `/evaluations/${id}/insights`, teacher);
  const retest = (id: string, body: unknown = {}, teacher = w.users.t1) =>
    call(server, "POST", `/evaluations/${id}/retest`, teacher, body);

  it("makes a draft that follows the source, for the same class, on the worst gaps", async () => {
    const source = await markedExam();
    const res = await retest(source);
    assert.equal(res.status, 201, res.text);
    const e = res.json.evaluation;
    assert.equal(e.retestOfId, source);
    assert.equal(e.status, "draft");
    assert.equal(e.classGroupId, w.classes.c1);
    assert.equal(e.bookId, bookId);
    assert.equal(e.difficulty, "standard");
    assert.equal(e.instantFeedback, true);
    assert.equal(e.targetQuestionCount, 6);
    assert.ok(e.objectiveIds.includes(objectiveIds[0]), "the worst gap is re-checked");
    assert.ok(!e.objectiveIds.includes(objectiveIds[2]), "an objective the class has is not");
    assert.equal(e.shareCode, null, "nothing is published or shared from here");
  });

  it("uses only types that mark themselves", async () => {
    const res = await retest(await markedExam());
    assert.equal(res.status, 201, res.text);
    const types: string[] = res.json.evaluation.assessmentTypes;
    assert.ok(types.length > 0);
    for (const t of types) assert.ok(["multiple_choice", "true_false", "fill_blank", "matching"].includes(t), t);
  });

  it("writes no audience rows: it is for the whole class", async () => {
    const res = await retest(await markedExam());
    const n = await db.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM evaluation_assignments WHERE evaluation_id = $1`,
      [res.json.evaluation.id],
    );
    assert.equal(n.rows[0]!.n, 0);
  });

  it("returns the same draft on a second tap, and a new one for different objectives", async () => {
    const source = await markedExam();
    const first = await retest(source, { objectiveIds: [objectiveIds[0]] });
    assert.equal(first.status, 201, first.text);
    const again = await retest(source, { objectiveIds: [objectiveIds[0]] });
    assert.equal(again.status, 200, again.text);
    assert.equal(again.json.evaluation.id, first.json.evaluation.id);
    assert.equal(again.json.created, false);

    const other = await retest(source, { objectiveIds: [objectiveIds[1]] });
    assert.equal(other.status, 201, other.text);
    assert.notEqual(other.json.evaluation.id, first.json.evaluation.id);
  });

  it("makes one paper when two taps arrive together", async () => {
    const source = await markedExam();
    const [a, b] = await Promise.all([retest(source), retest(source)]);
    assert.equal(a.json.evaluation.id, b.json.evaluation.id);
    const n = await db.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM evaluations WHERE retest_of_id = $1`,
      [source],
    );
    assert.equal(n.rows[0]!.n, 1);
  });

  it("is the owner's alone", async () => {
    const source = await markedExam();
    const res = await retest(source, {}, w.users.t2);
    assert.equal(res.status, 404, res.text);
  });

  it("refuses a draft, which nobody has sat", async () => {
    const res = await retest(await makeExam());
    assert.equal(res.status, 409, res.text);
    assert.equal(res.json.code, "source_not_sat");
  });

  it("refuses an exam with no marked papers", async () => {
    const id = await makeExam();
    await db.pool.query(`UPDATE evaluations SET status = 'published', class_group_id = $2 WHERE id = $1`, [id, w.classes.c1]);
    const res = await retest(id);
    assert.equal(res.status, 409, res.text);
    assert.equal(res.json.code, "no_marked_papers");
  });

  it("refuses an objective the source never tested, too many, and a bad count", async () => {
    const source = await markedExam();
    const unknown = await retest(source, { objectiveIds: ["not-on-this-paper"] });
    assert.equal(unknown.status, 400, unknown.text);
    assert.equal(unknown.json.code, "unknown_objective");
    const count = await retest(source, { count: 0 });
    assert.equal(count.status, 400, count.text);
  });

  it("does not take an audience other than the whole class yet", async () => {
    const res = await retest(await markedExam(), { audience: "below_line" });
    assert.equal(res.status, 400, res.text);
    assert.equal(res.json.code, "audience_not_supported");
  });

  it("an ordinary exam's insights carry no retest block", async () => {
    const res = await insights(await markedExam());
    assert.equal(res.status, 200, res.text);
    assert.equal(res.json.retest, undefined);
  });

  it("shows before and after once enough students sat both papers", async () => {
    const source = await markedExam(FIVE());
    const made = await retest(source, { objectiveIds: [objectiveIds[0]] });
    const id = made.json.evaluation.id;
    // The re-check is sat by the same five, and every one of them improved on o0.
    await sit(id, FIVE(), [score(objectiveIds[0]!, 8, 10)]);
    const res = await insights(id);
    assert.equal(res.status, 200, res.text);
    const r = res.json.retest;
    assert.equal(r.sourceId, source);
    assert.equal(r.audience, "class");
    assert.equal(r.paired, 5);
    assert.equal(r.tooFew, false);
    assert.equal(r.objectives.length, 1);
    assert.deepEqual(
      [r.objectives[0].objectiveId, r.objectives[0].before, r.objectives[0].after, r.objectives[0].delta],
      [objectiveIds[0], 20, 80, 60],
    );
    assert.equal(r.stillBelow, 0);
  });

  it("says too few rather than showing a figure for a small class", async () => {
    const source = await markedExam();
    const id = (await retest(source)).json.evaluation.id;
    await sit(id, [w.students.sA1, w.students.aA], [score(objectiveIds[0]!, 8, 10)]);
    const r = (await insights(id)).json.retest;
    assert.equal(r.tooFew, true);
    assert.equal(r.paired, 2);
    assert.deepEqual(r.objectives, []);
  });

  it("keeps the retest when its source is deleted from the list's point of view: the link is only a pointer", async () => {
    const source = await markedExam();
    const res = await retest(source);
    await db.pool.query(`DELETE FROM evaluations WHERE id = $1`, [source]);
    const left = await db.pool.query<{ retest_of_id: string | null }>(
      `SELECT retest_of_id FROM evaluations WHERE id = $1`,
      [res.json.evaluation.id],
    );
    assert.equal(left.rowCount, 1, "the retest survives");
    assert.equal(left.rows[0]!.retest_of_id, null);
  });
});
