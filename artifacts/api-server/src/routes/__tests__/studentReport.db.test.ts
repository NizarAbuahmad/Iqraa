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
      assert.equal(new Set(refusals.map(r => r.text)).size, 1, "refusals must not say which condition failed");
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
      assert.deepEqual(r.json.skills.responsibility, { trackable: false, due: 0, onTime: 0, late: 0, missing: 0 });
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
  describe("PUT skill rating", () => {
    const rate = (userId: string | undefined, classId: string, studentId: string, skill: string, body: unknown) =>
      call(on, "PUT", `/classes/${classId}/students/${studentId}/skill-ratings/${skill}`, userId, body);
    const stored = (studentId: string, skill: string) =>
      q<{ level: number; rated_by: string }>(
        `SELECT level, rated_by FROM student_skill_ratings WHERE student_id = $1 AND skill = $2`,
        [studentId, skill],
      );

    it("stores a rating, updates it in place, and a double submit leaves one row", async () => {
      const s = await rosterRow("نور");
      assert.equal((await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 3 })).status, 200);
      assert.equal((await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 3 })).status, 200);
      assert.deepEqual(await stored(s, "teamwork"), [{ level: 3, rated_by: w.users.t1 }]);
      assert.equal((await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 4 })).status, 200);
      assert.deepEqual((await stored(s, "teamwork")).map(r => r.level), [4]);
    });

    it("level null returns the cell to unrated by deleting the row, and the report then shows no rating", async () => {
      const s = await rosterRow("ريم");
      await rate(w.users.t1, w.classes.c1, s, "leadership", { semester: 1, level: 2 });
      assert.equal((await rate(w.users.t1, w.classes.c1, s, "leadership", { semester: 1, level: null })).status, 200);
      assert.deepEqual(await stored(s, "leadership"), []);
      const r = await report(w.users.t1, w.classes.c1, s, "?semester=1");
      assert.deepEqual(r.json.skills.ratings, {}, "a blank is unrated, never a default level");
    });

    it("keeps each semester separate", async () => {
      const s = await rosterRow("لجين");
      await rate(w.users.t1, w.classes.c1, s, "communication", { semester: 1, level: 1 });
      await rate(w.users.t1, w.classes.c1, s, "communication", { semester: 2, level: 4 });
      assert.deepEqual((await report(w.users.t1, w.classes.c1, s, "?semester=1")).json.skills.ratings, { communication: 1 });
      assert.deepEqual((await report(w.users.t1, w.classes.c1, s, "?semester=2")).json.skills.ratings, { communication: 4 });
    });

    it("400 for a skill outside the five, a level outside 1 to 4, and a semester outside 1 or 2, storing nothing", async () => {
      const s = await rosterRow("هبة");
      const bad = [
        await rate(w.users.t1, w.classes.c1, s, "swimming", { semester: 1, level: 3 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 5 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: 0 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 3, level: 3 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1 }),
        await rate(w.users.t1, w.classes.c1, s, "teamwork", { semester: 1, level: "3" }),
      ];
      for (const r of bad) assert.equal(r.status, 400, r.text);
      assert.equal((await q(`SELECT 1 FROM student_skill_ratings WHERE student_id = $1`, [s])).length, 0);
    });

    it("404 alike, and writes nothing, for another teacher, an archived class, another class's student and an archived student", async () => {
      const s = await rosterRow("سجى");
      const elsewhere = await rosterRow("شهد", { inClass: null });
      const archived = await rosterRow("غدير", { archived: true });
      const inArchivedClass = await rosterRow("ميار", { inClass: archivedClass });
      const body = { semester: 1, level: 2 };
      const refusals = [
        await rate(w.users.t2, w.classes.c1, s, "teamwork", body),
        await rate(w.users.t1, archivedClass, inArchivedClass, "teamwork", body),
        await rate(w.users.t1, w.classes.c1, elsewhere, "teamwork", body),
        await rate(w.users.t1, w.classes.c1, archived, "teamwork", body),
        await rate(w.users.t1, "not-a-uuid", s, "teamwork", body),
      ];
      for (const r of refusals) assert.equal(r.status, 404, r.text);
      assert.equal(new Set(refusals.map(r => r.text)).size, 1, "every refusal is the identical 404");
      assert.equal((await q(`SELECT 1 FROM student_skill_ratings WHERE student_id = ANY($1::uuid[])`, [[s, elsewhere, archived, inArchivedClass]])).length, 0);
    });

    it("401 without a token and 403 for a parent", async () => {
      const s = await rosterRow("إسراء");
      assert.equal((await rate(undefined, w.classes.c1, s, "teamwork", { semester: 1, level: 2 })).status, 401);
      assert.equal((await rate(w.users.parentA, w.classes.c1, s, "teamwork", { semester: 1, level: 2 })).status, 403);
    });
  });

  describe("PUT report note", () => {
    const putNote = (userId: string | undefined, classId: string, studentId: string, body: unknown) =>
      call(on, "PUT", `/classes/${classId}/students/${studentId}/report-note`, userId, body);

    it("stores the trimmed note, shows it in the report, replaces it, and clears it when empty", async () => {
      const s = await rosterRow("تالا");
      assert.equal((await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "  قادت المجموعة بثقة  " })).status, 200);
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=1")).json.note, "قادت المجموعة بثقة");
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=2")).json.note, "", "the other semester has none");
      await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "ملاحظة جديدة" });
      assert.equal((await q(`SELECT 1 FROM student_report_notes WHERE student_id = $1`, [s])).length, 1);
      await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "" });
      assert.equal((await q(`SELECT 1 FROM student_report_notes WHERE student_id = $1`, [s])).length, 0);
    });

    it("a whitespace-only note clears it, as an empty one does", async () => {
      const s = await rosterRow("رهف");
      await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "ملاحظة" });
      const r = await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "   " });
      assert.equal(r.status, 200, r.text);
      assert.equal((await q(`SELECT 1 FROM student_report_notes WHERE student_id = $1`, [s])).length, 0);
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=1")).json.note, "");
    });

    it("accepts 600 characters and refuses 601; stores markup as plain text", async () => {
      const s = await rosterRow("ياسمين");
      assert.equal((await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "ب".repeat(600) })).status, 200);
      assert.equal((await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "ب".repeat(601) })).status, 400);
      await putNote(w.users.t1, w.classes.c1, s, { semester: 1, note: "<script>x</script>" });
      assert.equal((await report(w.users.t1, w.classes.c1, s, "?semester=1")).json.note, "<script>x</script>");
    });

    it("404 alike, and writes nothing, for another teacher's class and an archived student", async () => {
      const s = await rosterRow("ضحى");
      const archived = await rosterRow("عبير", { archived: true });
      const refusals = [
        await putNote(w.users.t2, w.classes.c1, s, { semester: 1, note: "x" }),
        await putNote(w.users.t1, w.classes.c1, archived, { semester: 1, note: "x" }),
      ];
      for (const r of refusals) assert.equal(r.status, 404, r.text);
      assert.equal(new Set(refusals.map(r => r.text)).size, 1, "every refusal is the identical 404");
      assert.equal((await q(`SELECT 1 FROM student_report_notes WHERE student_id = ANY($1::uuid[])`, [[s, archived]])).length, 0);
    });
  });

  describe("GET skill-ratings (the class grid)", () => {
    const grid = (userId: string | undefined, classId: string, query = "") =>
      call(on, "GET", `/classes/${classId}/skill-ratings${query}`, userId);

    it("lists the live students of the class with their ratings, and not archived or other-class students", async () => {
      const a = await rosterRow("أمل");
      const b = await rosterRow("بسمة");
      const archived = await rosterRow("جود", { archived: true });
      const elsewhere = await rosterRow("دعاء", { inClass: null });
      await call(on, "PUT", `/classes/${w.classes.c1}/students/${a}/skill-ratings/teamwork`, w.users.t1, { semester: 1, level: 3 });
      const r = await grid(w.users.t1, w.classes.c1, "?semester=1");
      assert.equal(r.status, 200, r.text);
      const ids = (r.json.students as any[]).map(s => s.studentId);
      assert.ok(ids.includes(a) && ids.includes(b));
      assert.ok(!ids.includes(archived) && !ids.includes(elsewhere));
      assert.deepEqual((r.json.students as any[]).find(s => s.studentId === a).ratings, { teamwork: 3 });
      assert.deepEqual((r.json.students as any[]).find(s => s.studentId === b).ratings, {});
    });

    it("counts homework only for a row with a student account; the rest are trackable: false and all zeros, in the report and the grid", async () => {
      // A class of its own, so no other test's homework lands in these counts.
      const cls = (
        await q<{ id: string }>(
          `INSERT INTO class_groups (teacher_id, name, subject_id, subject_ids)
           VALUES ($1, 'responsibility', 'mathematics', '["mathematics"]'::jsonb) RETURNING id`,
          [w.users.t1],
        )
      )[0].id;
      const withAccount = await rosterRow("سارة", { inClass: cls });
      const noAccount = await rosterRow("مريم", { inClass: cls });
      await q(`INSERT INTO roster_links (student_id, user_id, relation) VALUES ($1, $2, 'self')`, [withAccount, w.users.studentA]);
      // Due (and past) in semester 1 on the Amman calendar; nobody ticked it.
      await q(`INSERT INTO homework (teacher_id, class_group_id, title, due_at) VALUES ($1, $2, 'تمارين', '2026-10-15T20:59:59.999Z')`, [
        w.users.t1,
        cls,
      ]);

      const tracked = { trackable: true, due: 1, onTime: 0, late: 0, missing: 1 };
      const untracked = { trackable: false, due: 0, onTime: 0, late: 0, missing: 0 };
      assert.deepEqual((await report(w.users.t1, cls, withAccount, "?semester=1")).json.skills.responsibility, tracked);
      assert.deepEqual((await report(w.users.t1, cls, noAccount, "?semester=1")).json.skills.responsibility, untracked);

      const r = await grid(w.users.t1, cls, "?semester=1");
      assert.equal(r.status, 200, r.text);
      const by = Object.fromEntries((r.json.students as any[]).map(s => [s.studentId, s.responsibility]));
      assert.deepEqual(by[withAccount], tracked);
      assert.deepEqual(by[noAccount], untracked, "an item nobody can tick is never missing");
    });

    it("404 for another teacher and an archived class; 400 for a bad semester; 401 without a token", async () => {
      const refusals = [await grid(w.users.t2, w.classes.c1), await grid(w.users.t1, archivedClass)];
      for (const r of refusals) assert.equal(r.status, 404, r.text);
      assert.equal(new Set(refusals.map(r => r.text)).size, 1, "every refusal is the identical 404");
      assert.equal((await grid(w.users.t1, w.classes.c1, "?semester=9")).status, 400);
      assert.equal((await grid(undefined, w.classes.c1)).status, 401);
    });
  });
});
