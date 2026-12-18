/**
 * What this guards: the weekly class goal counts the right ticks for the right children. The ways it goes
 * wrong are about WHO is counted and WHICH tick is on time: a child with no account, a child who left the
 * class, an archived homework, a tick after the due moment, another teacher's class. Real rows, real database.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "pg";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { accessToken } from "../../test-support/tokens.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { weekBounds, weekStartOf } from "../../modules/homework/classGoal.ts";

async function call(server: TestServer, method: string, path: string, userId?: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (userId) headers["Authorization"] = `Bearer ${accessToken(userId)}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${server.base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: (text ? JSON.parse(text) : null) as any };
}

const THIS_WEEK = weekStartOf(new Date());
/** An instant inside LAST week: one hour before this week starts (Saturday 23:00 Amman). */
const LAST_WEEK_DUE = new Date(weekBounds(THIS_WEEK).from.getTime() - 3600_000);
/** A due moment inside this week: the Wednesday's end of day in Amman. */
const dueThisWeek = () => new Date(weekBounds(THIS_WEEK).from.getTime() + 3 * 86_400_000 + (24 * 3600_000 - 1));

async function one<T>(pool: Pool, sql: string, params: unknown[]): Promise<T> {
  return (await pool.query(sql, params)).rows[0] as T;
}

async function newClass(pool: Pool, teacherId: string, name: string): Promise<string> {
  return (await one<{ id: string }>(pool, `INSERT INTO class_groups (teacher_id, name, subject_id, subject_ids) VALUES ($1, $2, 'mathematics', '["mathematics"]'::jsonb) RETURNING id`, [teacherId, name])).id;
}

/** A roster row in the class; with `account` it also gets a student user linked `self`. Returns the ids. */
async function addStudent(pool: Pool, teacherId: string, classId: string, name: string, account: boolean) {
  const s = await one<{ id: string }>(pool, `INSERT INTO students (teacher_id, display_name) VALUES ($1, $2) RETURNING id`, [teacherId, name]);
  await pool.query(`INSERT INTO class_memberships (class_group_id, student_id) VALUES ($1, $2)`, [classId, s.id]);
  let userId: string | null = null;
  if (account) {
    const u = await one<{ id: string }>(pool, `INSERT INTO users (first_name, last_name, role) VALUES ($1, 'S', 'student') RETURNING id`, [name]);
    await pool.query(`INSERT INTO roster_links (student_id, user_id, relation) VALUES ($1, $2, 'self')`, [s.id, u.id]);
    userId = u.id;
  }
  return { studentId: s.id, userId };
}

async function addHomework(pool: Pool, teacherId: string, classId: string, title: string, dueAt: Date, archived = false): Promise<string> {
  return (await one<{ id: string }>(pool, `INSERT INTO homework (teacher_id, class_group_id, title, due_at, archived_at) VALUES ($1, $2, $3, $4, CASE WHEN $5::boolean THEN now() END) RETURNING id`, [teacherId, classId, title, dueAt, archived])).id;
}

const tick = (pool: Pool, homeworkId: string, studentId: string, doneAt: Date) =>
  pool.query(`INSERT INTO homework_completions (homework_id, student_id, done_at) VALUES ($1, $2, $3)`, [homeworkId, studentId, doneAt]);

describeDb("the weekly class goal over HTTP, against a real database", () => {
  let db: TestDb;
  let server: TestServer;
  let w: FamilyWorld;

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    // The roster router gates every write under /classes on the teacher's consent attestation (lib/rosterConsent.ts),
    // which includes setting the goal; the fixture teachers have attested.
    await db.pool.query(`UPDATE users SET roster_consent_at = now() WHERE id = ANY($1::uuid[])`, [[w.users.t1, w.users.t2]]);
    server = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  const get = (userId: string | undefined, classId: string) => call(server, "GET", `/classes/${classId}/homework-goal`, userId);
  const put = (userId: string | undefined, classId: string, body: unknown) => call(server, "PUT", `/classes/${classId}/homework-goal`, userId, body);

  describe("who may call", () => {
    it("refuses no token, a student and a parent", async () => {
      for (const userId of [undefined, w.users.studentA, w.users.parentA]) {
        const expected = userId ? 403 : 401;
        assert.equal((await get(userId, w.classes.c1)).status, expected);
        assert.equal((await put(userId, w.classes.c1, { percent: 80 })).status, expected);
      }
    });
    it("answers 404 for another teacher's class, a missing one and an archived one, and 400 for a bad percent on a real one", async () => {
      assert.equal((await get(w.users.t2, w.classes.c1)).status, 404);
      assert.equal((await get(w.users.t1, "7c1f3a52-0d4e-4b8a-9c36-2e5f8a1b7d90")).status, 404);
      assert.equal((await get(w.users.t1, w.classes.c4)).status, 404, "c4 is archived");
      assert.equal((await put(w.users.t2, w.classes.c1, { percent: 80 })).status, 404);
      for (const percent of [75, "80", 101, undefined]) {
        assert.equal((await put(w.users.t1, w.classes.c1, { percent })).status, 400, String(percent));
      }
    });
  });

  describe("a teacher who has not attested to roster consent", () => {
    it("can read the goal (reads are not gated) but the PUT answers 403 roster_consent_required, and nothing is stored", async () => {
      // A teacher of their own, so no other test's consent state is touched. `roster_consent_at` stays null.
      const u = await one<{ id: string }>(db.pool, `INSERT INTO users (first_name, last_name, role) VALUES ('no-consent', 'T', 'teacher') RETURNING id`, []);
      const c = await newClass(db.pool, u.id, "goal-no-consent");
      const read = await get(u.id, c);
      assert.equal(read.status, 200);
      assert.equal(read.json.target, null);
      const write = await put(u.id, c, { percent: 80 });
      assert.equal(write.status, 403);
      assert.equal(write.json.code, "roster_consent_required");
      assert.equal((await get(u.id, c)).json.target, null, "the refused write stored nothing");
    });
  });

  describe("setting and clearing", () => {
    it("stores the target, returns the view and clears it with null", async () => {
      const c = await newClass(db.pool, w.users.t1, "goal-set");
      assert.equal((await get(w.users.t1, c)).json.target, null);
      const set = await put(w.users.t1, c, { percent: 80 });
      assert.equal(set.status, 200);
      assert.equal(set.json.target, 80);
      assert.equal((await get(w.users.t1, c)).json.target, 80);
      assert.equal((await put(w.users.t1, c, { percent: null })).json.target, null);
    });
  });

  describe("what counts", () => {
    it("counts on-time ticks of students with an account, and nothing else", async () => {
      const t = w.users.t1;
      const c = await newClass(db.pool, t, "goal-count");
      const a = await addStudent(db.pool, t, c, "a", true);
      const b = await addStudent(db.pool, t, c, "b", true);
      await addStudent(db.pool, t, c, "no-account", false); // cannot tick: never counted as missing
      const left = await addStudent(db.pool, t, c, "left", true);
      await db.pool.query(`DELETE FROM class_memberships WHERE class_group_id = $1 AND student_id = $2`, [c, left.studentId]);
      const due = dueThisWeek();
      const hw1 = await addHomework(db.pool, t, c, "hw1", due);
      const hw2 = await addHomework(db.pool, t, c, "hw2", due);
      await addHomework(db.pool, t, c, "archived", due, true); // not counted at all
      await addHomework(db.pool, t, c, "last-week", LAST_WEEK_DUE); // belongs to last week
      const early = new Date(due.getTime() - 3600_000);
      const late = new Date(due.getTime() + 3600_000);
      await tick(db.pool, hw1, a.studentId, early); // on time
      await tick(db.pool, hw1, b.studentId, late); // late: not counted
      await tick(db.pool, hw2, a.studentId, due); // exactly at the due moment: on time
      await tick(db.pool, hw1, left.studentId, early); // left the class: not counted
      await put(t, c, { percent: 50 });

      const r = (await get(t, c)).json;
      assert.equal(r.thisWeek.possible, 2 * 2, "2 homework × 2 students with an account in the class");
      assert.equal(r.thisWeek.done, 2);
      assert.equal(r.thisWeek.percent, 50);
      assert.equal(r.thisWeek.reached, true, "2 × 100 >= 50 × 4");
      assert.equal(r.lastWeek.possible, 2, "the one homework due last week × 2 students");
      assert.equal(r.lastWeek.done, 0);
    });

    it("counts a tick 1 ms before the due moment and at it, and not a tick 1 ms after it", async () => {
      // Its own class, homework and students, so the counts above do not move. `done_at` is written in SQL, to the
      // millisecond (a timestamptz keeps microseconds, so one millisecond is well inside its resolution).
      const t = w.users.t1;
      const c = await newClass(db.pool, t, "goal-ms");
      const before = await addStudent(db.pool, t, c, "before", true);
      const at = await addStudent(db.pool, t, c, "at", true);
      const after = await addStudent(db.pool, t, c, "after", true);
      const due = dueThisWeek();
      const hw = await addHomework(db.pool, t, c, "hw", due);
      const dueSql = `(SELECT due_at FROM homework WHERE id = $1)`;
      await db.pool.query(`INSERT INTO homework_completions (homework_id, student_id, done_at) VALUES ($1, $2, ${dueSql} - interval '1 millisecond')`, [hw, before.studentId]);
      await db.pool.query(`INSERT INTO homework_completions (homework_id, student_id, done_at) VALUES ($1, $2, ${dueSql})`, [hw, at.studentId]);
      await db.pool.query(`INSERT INTO homework_completions (homework_id, student_id, done_at) VALUES ($1, $2, ${dueSql} + interval '1 millisecond')`, [hw, after.studentId]);

      const r = (await get(t, c)).json;
      assert.equal(r.thisWeek.possible, 3);
      assert.equal(r.thisWeek.done, 2, "1 ms before and exactly at the due moment count; 1 ms after does not");
    });

    it("does not count a student whose roster row is archived, though still a member with an account", async () => {
      const t = w.users.t1;
      const c = await newClass(db.pool, t, "goal-archived-student");
      const a = await addStudent(db.pool, t, c, "a", true);
      const gone = await addStudent(db.pool, t, c, "archived", true);
      await db.pool.query(`UPDATE students SET archived_at = now() WHERE id = $1`, [gone.studentId]);
      const due = dueThisWeek();
      const early = new Date(due.getTime() - 3600_000);
      const hw = await addHomework(db.pool, t, c, "hw", due);
      await tick(db.pool, hw, a.studentId, early);
      await tick(db.pool, hw, gone.studentId, early); // still a membership and a self link, but archived

      const r = (await get(t, c)).json;
      assert.equal(r.thisWeek.possible, 1, "only the live student is possible");
      assert.equal(r.thisWeek.done, 1, "the archived student's tick is not counted");
    });

    it("never lets done pass possible: a tick of a student with no account is not counted", async () => {
      const t = w.users.t1;
      const c = await newClass(db.pool, t, "goal-bound");
      const a = await addStudent(db.pool, t, c, "a", true);
      const ghost = await addStudent(db.pool, t, c, "no-account", false);
      const due = dueThisWeek();
      const early = new Date(due.getTime() - 3600_000);
      const hw1 = await addHomework(db.pool, t, c, "hw1", due);
      const hw2 = await addHomework(db.pool, t, c, "hw2", due);
      await tick(db.pool, hw1, a.studentId, early);
      await tick(db.pool, hw2, a.studentId, early);
      // A completion row can exist for a child with no account (a teacher's import, a link that was later removed).
      await tick(db.pool, hw1, ghost.studentId, early);
      await tick(db.pool, hw2, ghost.studentId, early);

      const r = (await get(t, c)).json;
      assert.equal(r.thisWeek.possible, 2, "2 homework × the one student with an account");
      assert.equal(r.thisWeek.done, 2, "the two ticks of the child with no account are not counted");
      assert.equal(r.thisWeek.percent, 100);
    });

    it("counts a child once when a parent is linked as well as the child's own account", async () => {
      // `hasSelfLink` is an `exists`, so extra links of another kind must neither add a student nor a tick.
      const t = w.users.t1;
      const c = await newClass(db.pool, t, "goal-other-links");
      const a = await addStudent(db.pool, t, c, "a", true);
      await db.pool.query(`INSERT INTO roster_links (student_id, user_id, relation) VALUES ($1, $2, 'guardian')`, [a.studentId, w.users.parentA]);
      const due = dueThisWeek();
      const hw = await addHomework(db.pool, t, c, "hw", due);
      await tick(db.pool, hw, a.studentId, new Date(due.getTime() - 3600_000));

      const r = (await get(t, c)).json;
      assert.equal(r.thisWeek.possible, 1);
      assert.equal(r.thisWeek.done, 1);
    });

    it("reports no percent for a week with no homework", async () => {
      const c = await newClass(db.pool, w.users.t1, "goal-empty");
      await addStudent(db.pool, w.users.t1, c, "a", true);
      await put(w.users.t1, c, { percent: 80 });
      const r = (await get(w.users.t1, c)).json;
      assert.equal(r.thisWeek.possible, 0);
      assert.equal(r.thisWeek.percent, null);
      assert.equal(r.thisWeek.reached, false);
    });
  });

  describe("the student's view", () => {
    const list = (userId: string | undefined) => call(server, "GET", "/student/class-goals", userId);

    async function classWithStudents(n: number, name: string) {
      const t = w.users.t1;
      const c = await newClass(db.pool, t, name);
      const kids = [];
      for (let i = 0; i < n; i++) kids.push(await addStudent(db.pool, t, c, `${name}-${i}`, true));
      const hw = await addHomework(db.pool, t, c, `${name}-hw`, dueThisWeek());
      return { t, c, kids, hw };
    }

    it("is refused without a token and to a teacher", async () => {
      assert.equal((await list(undefined)).status, 401);
      assert.equal((await list(w.users.t1)).status, 403);
    });

    it("shows a class with a goal and at least five students, as percentages only", async () => {
      const { t, c, kids, hw } = await classWithStudents(5, "goal-five");
      await put(t, c, { percent: 80 });
      await tick(db.pool, hw, kids[0]!.studentId, new Date(dueThisWeek().getTime() - 3600_000));
      await tick(db.pool, hw, kids[1]!.studentId, new Date(dueThisWeek().getTime() - 3600_000));
      const r = await list(kids[0]!.userId!);
      assert.equal(r.status, 200);
      const goal = r.json.goals.find((g: any) => g.classGroupId === c);
      assert.ok(goal, "the class is listed");
      assert.equal(goal.target, 80);
      assert.equal(goal.thisWeek.percent, 40);
      assert.equal(goal.thisWeek.reached, false);
      // No counts, no names, no ids of any student — only these keys.
      assert.deepEqual(Object.keys(goal).sort(), ["classGroupId", "lastWeek", "name", "nameAr", "target", "thisWeek"]);
      assert.deepEqual(Object.keys(goal.thisWeek).sort(), ["percent", "reached", "weekStart"]);
      assert.deepEqual(Object.keys(goal.lastWeek).sort(), ["percent", "weekStart"]);
      const text = JSON.stringify(r.json);
      for (const k of kids) assert.ok(!text.includes(k.studentId), "no roster id in the payload");
    });

    it("shows nothing for a class with four students, and nothing for a class with no goal", async () => {
      const small = await classWithStudents(4, "goal-four");
      await put(small.t, small.c, { percent: 80 });
      assert.equal((await list(small.kids[0]!.userId!)).json.goals.find((g: any) => g.classGroupId === small.c), undefined);
      const none = await classWithStudents(5, "goal-none");
      assert.equal((await list(none.kids[0]!.userId!)).json.goals.find((g: any) => g.classGroupId === none.c), undefined);
    });

    it("shows a student only the classes their own roster rows are in, and not an archived class", async () => {
      const a = await classWithStudents(5, "goal-own-a");
      const b = await classWithStudents(5, "goal-own-b");
      await put(a.t, a.c, { percent: 70 });
      await put(b.t, b.c, { percent: 70 });
      const ids = (await list(a.kids[0]!.userId!)).json.goals.map((g: any) => g.classGroupId);
      assert.deepEqual(ids, [a.c]);
      await db.pool.query(`UPDATE class_groups SET archived_at = now() WHERE id = $1`, [a.c]);
      assert.deepEqual((await list(a.kids[0]!.userId!)).json.goals, []);
    });

    it("shows nothing when only four of five members have an account (four counted students)", async () => {
      const c = await classWithStudents(4, "goal-four-of-five");
      await addStudent(db.pool, c.t, c.c, "goal-four-of-five-no-account", false);
      await put(c.t, c.c, { percent: 80 });
      assert.equal((await list(c.kids[0]!.userId!)).json.goals.find((g: any) => g.classGroupId === c.c), undefined);
    });

    it("is refused to a parent", async () => {
      assert.equal((await list(w.users.parentA)).status, 403);
    });

    describe("with the feature flag off and with row-level security on", () => {
      let off: TestServer;
      let enforcing: TestServer;
      before(async () => {
        off = await startServer({ databaseUrl: db.url, env: { STUDENT_ACCOUNTS: undefined } });
        enforcing = await startServer({ databaseUrl: db.url, env: { RLS_ENFORCE: "on" } });
      });
      after(async () => {
        await off?.stop();
        await enforcing?.stop();
      });

      it("answers student_accounts_disabled while the flag is off", async () => {
        const r = await call(off, "GET", "/student/class-goals", w.users.studentA);
        assert.equal(r.status, 403);
        assert.equal(r.json.code, "student_accounts_disabled");
      });

      it("counts the OTHER students' ticks when row-level security is enforced", async () => {
        // The reason the route reads on the owner connection: a student's own identity cannot read the other
        // students' completions, so under enforcement an app-role read would come back short, not fail.
        const { t, c, kids, hw } = await classWithStudents(5, "goal-rls");
        await put(t, c, { percent: 80 });
        const early = new Date(dueThisWeek().getTime() - 3600_000);
        for (const k of kids.slice(0, 3)) await tick(db.pool, hw, k.studentId, early);
        // Seen by a student who did NOT tick: the three ticks are all other children's.
        const r = await call(enforcing, "GET", "/student/class-goals", kids[4]!.userId!);
        assert.equal(r.status, 200, JSON.stringify(r.json));
        const goal = r.json.goals.find((g: any) => g.classGroupId === c);
        assert.ok(goal, "the class is listed");
        assert.equal(goal.thisWeek.percent, 60, "3 of 5 on time, counted from other students' rows");
      });
    });
  });
});
