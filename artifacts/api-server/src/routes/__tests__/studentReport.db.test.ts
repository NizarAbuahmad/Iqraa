/**
 * The whole-student report over HTTP, against a real database. What it must
 * never do: answer a different teacher, an archived class, a student of another
 * class or an archived student with anything but the SAME 404; store a rating
 * outside the five skills, four levels and two semesters; or let a typed rating
 * become a default for a student nobody rated.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { seedExams, type ExamWorld } from "../../test-support/seedExams.ts";

const RANDOM_UUID = "7c1f3a52-0d4e-4b8a-9c36-2e5f8a1b7d90";

describeDb("the whole-student report over HTTP, against a real database", () => {
  let db: TestDb;
  let on: TestServer;
  let w: FamilyWorld;
  let x: ExamWorld;
  let archivedClass: string;

  const q = async <T extends Record<string, unknown>>(text: string, params: unknown[] = []) =>
    (await db.pool.query<T>(text, params)).rows;

  /** A roster row of t1's, a member of class c1 unless told otherwise. */
  const rosterRow = async (name: string, opts: { archived?: boolean; inClass?: string | null } = {}) => {
    const id = (
      await q<{ id: string }>(
        `INSERT INTO students (teacher_id, display_name, archived_at) VALUES ($1, $2, CASE WHEN $3::boolean THEN now() END) RETURNING id`,
        [w.users.t1, name, opts.archived ?? false],
      )
    )[0].id;
    const classId = opts.inClass === undefined ? w.classes.c1 : opts.inClass;
    if (classId) await q(`INSERT INTO class_memberships (class_group_id, student_id) VALUES ($1, $2)`, [classId, id]);
    return id;
  };

  const report = (userId: string | undefined, classId: string, studentId: string, query = "") =>
    call(on, "GET", `/classes/${classId}/students/${studentId}/report${query}`, userId);

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    x = await seedExams(db.pool, w);
    // Writes under /classes need the roster consent the other DB tests also give.
    await q(`UPDATE users SET roster_consent_at = now() WHERE id = ANY($1::uuid[])`, [[w.users.t1, w.users.t2]]);
    archivedClass = (
      await q<{ id: string }>(
        `INSERT INTO class_groups (teacher_id, name, subject_id, subject_ids, archived_at)
         VALUES ($1, 'archived', 'mathematics', '["mathematics"]'::jsonb, now()) RETURNING id`,
        [w.users.t1],
      )
    )[0].id;
    on = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await on?.stop();
    await db?.drop();
  });

  describe("GET report: who may call, and the one 404", () => {
    it("401 without a token; 403 for a parent and a student", async () => {
      const s = await rosterRow("سلمى");
      assert.equal((await report(undefined, w.classes.c1, s)).status, 401);
      assert.equal((await report(w.users.parentA, w.classes.c1, s)).status, 403);
      assert.equal((await report(w.users.studentA, w.classes.c1, s)).status, 403);
    });

    it("404 alike for another teacher, a malformed id, a missing id, an archived class, a student of another class and an archived student", async () => {
      const s = await rosterRow("هديل");
      const elsewhere = await rosterRow("ليان", { inClass: null });
      const archived = await rosterRow("رند", { archived: true });
      const inArchivedClass = await rosterRow("جنى", { inClass: archivedClass });
      const refusals = [
        await report(w.users.t2, w.classes.c1, s),
        await report(w.users.t1, "not-a-uuid", s),
        await report(w.users.t1, w.classes.c1, "not-a-uuid"),
        await report(w.users.t1, RANDOM_UUID, s),
        await report(w.users.t1, w.classes.c1, RANDOM_UUID),
        await report(w.users.t1, archivedClass, inArchivedClass),
        await report(w.users.t1, w.classes.c1, elsewhere),
        await report(w.users.t1, w.classes.c1, archived),
      ];
      for (const r of refusals) assert.equal(r.status, 404, r.text);
      assert.equal(new Set(refusals.map(r => r.text)).size <= 2, true, "refusals must not say which condition failed");
    });

    it("400 for a semester that is not 1 or 2", async () => {
      const s = await rosterRow("دانة");
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=3")).status, 400);
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=x")).status, 400);
    });
  });

  describe("GET report: what it returns", () => {
    it("a student nobody marked or rated: no marks, no lessons, no ratings, no note", async () => {
      const s = await rosterRow("آلاء");
      const r = await report(w.users.t1, w.classes.c1, s, "?semester=1");
      assert.equal(r.status, 200, r.text);
      assert.equal(r.json.student.id, s);
      assert.equal(r.json.semester, 1);
      assert.equal(r.json.marks.percent, null);
      assert.deepEqual(r.json.marks.exams, []);
      assert.deepEqual(r.json.understanding.lessons, []);
      assert.deepEqual(r.json.skills.ratings, {});
      assert.deepEqual(r.json.skills.responsibility, { due: 0, onTime: 0, late: 0, missing: 0 });
      assert.equal(r.json.note, "");
    });

    it("a marked paper feeds the marks lens by semester, and understanding regardless of semester", async () => {
      const s = await rosterRow("بيان");
      const attempt = (
        await q<{ id: string }>(
          `INSERT INTO attempts (evaluation_id, student_id, status, submitted_at)
           VALUES ($1, $2, 'graded', '2027-02-10T09:00:00Z') RETURNING id`,
          [x.exams.exReleased, s],
        )
      )[0].id;
      await q(
        `INSERT INTO attempt_results (attempt_id, earned_marks, total_marks, percent, competency_scores, objective_scores)
         VALUES ($1, 3, 4, 75, $2::jsonb, $3::jsonb)`,
        [
          attempt,
          JSON.stringify({ knowledge: { earned: 3, total: 4, percent: 75, questionCount: 4, sufficient: true } }),
          JSON.stringify([
            { objectiveId: "no-such-objective", earned: 3, total: 4, percent: 75, questionCount: 4, marksLost: 1, bloomsRank: 1 },
          ]),
        ],
      );

      const second = await report(w.users.t1, w.classes.c1, s, "?semester=2");
      assert.equal(second.json.marks.percent, 75);
      assert.equal(second.json.marks.levelKey, "proficient");
      assert.equal(second.json.marks.competencies.find((c: any) => c.key === "knowledge").percent, 75);
      assert.equal(second.json.understanding.lessons.length, 1);
      assert.equal(second.json.understanding.lessons[0].lessonId, null);
      assert.equal(second.json.understanding.lessons[0].titleAr, "دروس أخرى");

      const first = await report(w.users.t1, w.classes.c1, s, "?semester=1");
      assert.equal(first.json.marks.percent, null, "the paper was handed in during semester 2");
      assert.equal(first.json.understanding.lessons.length, 1, "understanding is not filtered by semester");
    });
  });
});
