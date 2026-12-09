/**
 * Joining a school with its code and leaving it (spec 2026-12-04-school-manager-design.md),
 * against a real database through the built bundle. What it guards: a waiting
 * request grants nothing (users.school_id stays null), a code is the only way in,
 * and the last manager cannot walk away from the school.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("a teacher joining and leaving a school", () => {
  let db: TestDb;
  let server: TestServer;

  const user = async (role = "teacher") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;
  const school = async (code: string | null) =>
    (await db.pool.query<{ id: string }>(`INSERT INTO schools (name, join_code) VALUES ('مدرسة', $1) RETURNING id`, [code]))
      .rows[0]!.id;
  const makeManager = async (userId: string, schoolId: string) => {
    await db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [userId, schoolId]);
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [schoolId, userId]);
  };
  const schoolOf = async (userId: string) =>
    (await db.pool.query<{ school_id: string | null }>(`SELECT school_id FROM users WHERE id = $1`, [userId])).rows[0]!.school_id;
  const pendingCount = async (userId: string) =>
    (await db.pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM school_join_requests WHERE teacher_id = $1`, [userId]))
      .rows[0]!.n;

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("a code makes a request, and the request grants no membership", async () => {
    await school("ABCDEFGH");
    const t = await user();
    const res = await call(server, "POST", "/school/join", t, { code: "abcd-efgh" });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.json.pending.schoolName, "مدرسة");
    assert.equal(await schoolOf(t), null);
    const me = await call(server, "GET", "/school/me", t);
    assert.equal(me.status, 200, me.text);
    assert.equal(me.json.school, null);
    assert.equal(me.json.pending.schoolName, "مدرسة");
    assert.deepEqual(me.json.managesSchoolIds, []);
  });

  it("asking again for the same school is not a second request", async () => {
    await school("JKMNPQRS");
    const t = await user();
    assert.equal((await call(server, "POST", "/school/join", t, { code: "JKMNPQRS" })).status, 201);
    const again = await call(server, "POST", "/school/join", t, { code: "JKMNPQRS" });
    assert.equal(again.status, 200, again.text);
    assert.equal(await pendingCount(t), 1);
  });

  it("refuses an unknown or malformed code, and a second school while one waits", async () => {
    await school("TUVWXYZ2");
    await school("ABCDEFG3");
    const t = await user();
    assert.equal((await call(server, "POST", "/school/join", t, { code: "ZZZZZZZZ" })).status, 404);
    assert.equal((await call(server, "POST", "/school/join", t, { code: "nope" })).status, 400);
    assert.equal((await call(server, "POST", "/school/join", t, { code: "TUVWXYZ2" })).status, 201);
    const other = await call(server, "POST", "/school/join", t, { code: "ABCDEFG3" });
    assert.equal(other.status, 409, other.text);
  });

  it("a school with no code yet cannot be joined by any code", async () => {
    await school(null);
    const t = await user();
    assert.equal((await call(server, "POST", "/school/join", t, { code: "ABCDEFG4" })).status, 404);
  });

  it("only a teacher may ask", async () => {
    await school("ABCDEFG5");
    const parent = await user("parent");
    assert.equal((await call(server, "POST", "/school/join", parent, { code: "ABCDEFG5" })).status, 403);
  });

  it("a teacher already in a school must leave first", async () => {
    const s = await school("ABCDEFG6");
    await school("ABCDEFG7");
    const t = await user();
    await db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [t, s]);
    assert.equal((await call(server, "POST", "/school/join", t, { code: "ABCDEFG7" })).status, 409);
    assert.equal((await call(server, "POST", "/school/join", t, { code: "ABCDEFG6" })).status, 409);
  });

  it("withdrawing deletes the request", async () => {
    await school("ABCDEFG8");
    const t = await user();
    await call(server, "POST", "/school/join", t, { code: "ABCDEFG8" });
    const res = await call(server, "DELETE", "/school/join", t);
    assert.equal(res.status, 200, res.text);
    assert.equal(await pendingCount(t), 0);
  });

  it("leaving clears membership; the last manager may not leave", async () => {
    const s = await school("ABCDEFG9");
    const m = await user();
    const t = await user();
    await makeManager(m, s);
    await db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [t, s]);

    const left = await call(server, "POST", "/school/leave", t);
    assert.equal(left.status, 200, left.text);
    assert.equal(await schoolOf(t), null);

    const last = await call(server, "POST", "/school/leave", m);
    assert.equal(last.status, 409, last.text);
    assert.equal(await schoolOf(m), s);
  });

  it("a manager who leaves while another remains loses the manager row too", async () => {
    const s = await school("ABCDEFH2");
    const a = await user();
    const b = await user();
    await makeManager(a, s);
    await makeManager(b, s);
    assert.equal((await call(server, "POST", "/school/leave", a)).status, 200);
    const rows = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [a]);
    assert.equal(rows.rowCount, 0);
  });

  it("leaving clears a pending request too", async () => {
    const s = await school("ABCDEFH3");
    await school("ABCDEFH4");
    const t = await user();
    await db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [t, s]);
    await db.pool.query(
      `INSERT INTO school_join_requests (school_id, teacher_id) SELECT id, $1 FROM schools WHERE join_code = 'ABCDEFH4'`,
      [t],
    );
    assert.equal((await call(server, "POST", "/school/leave", t)).status, 200);
    assert.equal(await pendingCount(t), 0);
  });

  it("two managers leaving at once cannot both succeed", async () => {
    const s = await school("ABCDEFH5");
    const a = await user();
    const b = await user();
    await makeManager(a, s);
    await makeManager(b, s);
    const [ra, rb] = await Promise.all([
      call(server, "POST", "/school/leave", a),
      call(server, "POST", "/school/leave", b),
    ]);
    assert.deepEqual([ra.status, rb.status].sort(), [200, 409]);
    const n = await db.pool.query(`SELECT 1 FROM school_staff WHERE school_id = $1`, [s]);
    assert.equal(n.rowCount, 1);
  });

  it("concurrent identical join requests make one request and no 500", async () => {
    await school("ABCDEFH6");
    const t = await user();
    const rs = await Promise.all([1, 2, 3].map(() => call(server, "POST", "/school/join", t, { code: "ABCDEFH6" })));
    for (const r of rs) assert.ok(r.status === 200 || r.status === 201, r.text);
    assert.equal(await pendingCount(t), 1);
  });

  it("leaving drops every manager row, a stale one for another school included", async () => {
    const a = await school("ABCDEFH7");
    const b = await school("ABCDEFH8");
    const t = await user();
    const keeper = await user();
    await makeManager(keeper, a);
    await makeManager(t, a);
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [b, t]);
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [b, keeper]);
    assert.equal((await call(server, "POST", "/school/leave", t)).status, 200);
    const mine = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [t]);
    assert.equal(mine.rowCount, 0);
    const theirs = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [keeper]);
    assert.equal(theirs.rowCount, 2, "other users' rows are untouched");
  });

  it("leaving when in no school is refused", async () => {
    const t = await user();
    assert.equal((await call(server, "POST", "/school/leave", t)).status, 409);
  });
});
