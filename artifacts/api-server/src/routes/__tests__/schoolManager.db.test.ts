/**
 * A school's manager running it (spec 2026-12-04-school-manager-design.md §2).
 * What it guards: a manager of one school is a stranger to every other (404, not
 * 403), approval re-checks the requester, removal and demotion keep at least one
 * manager, and a rotated code stops working at once.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("a manager running their school", () => {
  let db: TestDb;
  let server: TestServer;
  let codeSeq = 0;
  const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const nextCode = () => {
    codeSeq += 1;
    let n = codeSeq;
    let s = "";
    for (let i = 0; i < 8; i++) { s += ALPHA[n % ALPHA.length]; n = Math.floor(n / ALPHA.length); }
    return s;
  };

  const user = async (role = "teacher") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;
  const school = async () =>
    (await db.pool.query<{ id: string }>(`INSERT INTO schools (name, join_code) VALUES ('مدرسة', $1) RETURNING id`, [nextCode()]))
      .rows[0]!.id;
  const join = (userId: string, schoolId: string) =>
    db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [userId, schoolId]);
  const makeManager = async (userId: string, schoolId: string) => {
    await join(userId, schoolId);
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [schoolId, userId]);
  };
  const request = async (teacherId: string, schoolId: string) =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO school_join_requests (school_id, teacher_id) VALUES ($1, $2) RETURNING id`,
        [schoolId, teacherId],
      )
    ).rows[0]!.id;
  const schoolOf = async (userId: string) =>
    (await db.pool.query<{ school_id: string | null }>(`SELECT school_id FROM users WHERE id = $1`, [userId])).rows[0]!.school_id;

  /** A school with one manager, for a test of its own. */
  const setup = async () => {
    const s = await school();
    const m = await user();
    await makeManager(m, s);
    return { s, m };
  };

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("lists and approves a request; the teacher becomes a member", async () => {
    const { s, m } = await setup();
    const t = await user();
    const rid = await request(t, s);
    const list = await call(server, "GET", `/school/${s}/requests`, m);
    assert.equal(list.status, 200, list.text);
    assert.deepEqual(list.json.items.map((r: { id: string }) => r.id), [rid]);
    const ok = await call(server, "POST", `/school/${s}/requests/${rid}/approve`, m);
    assert.equal(ok.status, 200, ok.text);
    assert.equal(await schoolOf(t), s);
    const left = await db.pool.query(`SELECT 1 FROM school_join_requests WHERE id = $1`, [rid]);
    assert.equal(left.rowCount, 0);
  });

  it("rejecting deletes the request and grants nothing", async () => {
    const { s, m } = await setup();
    const t = await user();
    const rid = await request(t, s);
    assert.equal((await call(server, "POST", `/school/${s}/requests/${rid}/reject`, m)).status, 200);
    assert.equal(await schoolOf(t), null);
  });

  it("approval re-checks that the requester is still a teacher", async () => {
    const { s, m } = await setup();
    const t = await user();
    const rid = await request(t, s);
    await db.pool.query(`UPDATE users SET role = 'parent' WHERE id = $1`, [t]);
    const res = await call(server, "POST", `/school/${s}/requests/${rid}/approve`, m);
    assert.equal(res.status, 409, res.text);
    assert.equal(await schoolOf(t), null);
    const kept = await db.pool.query(`SELECT 1 FROM school_join_requests WHERE id = $1`, [rid]);
    assert.equal(kept.rowCount, 1, "the request survives the 409");
    assert.equal((await call(server, "POST", `/school/${s}/requests/${rid}/reject`, m)).status, 200);
    const gone = await db.pool.query(`SELECT 1 FROM school_join_requests WHERE id = $1`, [rid]);
    assert.equal(gone.rowCount, 0);
  });

  it("a manager of school A is a stranger to school B: 404 everywhere", async () => {
    const a = await setup();
    const b = await setup();
    const t = await user();
    const rid = await request(t, b.s);
    for (const [method, path, body] of [
      ["GET", `/school/${b.s}/requests`],
      ["POST", `/school/${b.s}/requests/${rid}/approve`],
      ["POST", `/school/${b.s}/requests/${rid}/reject`],
      ["GET", `/school/${b.s}/teachers`],
      ["DELETE", `/school/${b.s}/teachers/${b.m}`],
      ["GET", `/school/${b.s}/code`],
      ["POST", `/school/${b.s}/code`],
      ["POST", `/school/${b.s}/managers`, { userId: b.m }],
      ["DELETE", `/school/${b.s}/managers/${b.m}`],
    ] as const) {
      const res = await call(server, method, path, a.m, body);
      assert.equal(res.status, 404, `${method} ${path}: ${res.text}`);
    }
    assert.equal(await schoolOf(t), null);
  });

  it("a request of school B cannot be approved through school A's path", async () => {
    const a = await setup();
    const b = await setup();
    const t = await user();
    const rid = await request(t, b.s);
    assert.equal((await call(server, "POST", `/school/${a.s}/requests/${rid}/approve`, a.m)).status, 404);
    assert.equal(await schoolOf(t), null);
  });

  it("a plain member is not a manager", async () => {
    const { s } = await setup();
    const t = await user();
    await join(t, s);
    assert.equal((await call(server, "GET", `/school/${s}/teachers`, t)).status, 404);
  });

  it("a manager row without membership grants nothing", async () => {
    const s = await school();
    const ghost = await user();
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [s, ghost]);
    assert.equal((await call(server, "GET", `/school/${s}/teachers`, ghost)).status, 404);
  });

  it("lists teachers with who manages, and removes one", async () => {
    const { s, m } = await setup();
    const t = await user();
    await join(t, s);
    const list = await call(server, "GET", `/school/${s}/teachers`, m);
    assert.equal(list.status, 200, list.text);
    const byId = Object.fromEntries(list.json.items.map((r: { id: string; isManager: boolean }) => [r.id, r.isManager]));
    assert.deepEqual(byId, { [m]: true, [t]: false });
    assert.equal((await call(server, "DELETE", `/school/${s}/teachers/${t}`, m)).status, 200);
    assert.equal(await schoolOf(t), null);
  });

  it("a manager removes themselves only by leaving", async () => {
    const { s, m } = await setup();
    assert.equal((await call(server, "DELETE", `/school/${s}/teachers/${m}`, m)).status, 400);
  });

  it("names a co-manager from the members, and never an outsider", async () => {
    const { s, m } = await setup();
    const t = await user();
    const outsider = await user();
    await join(t, s);
    assert.equal((await call(server, "POST", `/school/${s}/managers`, m, { userId: outsider })).status, 404);
    assert.equal((await call(server, "POST", `/school/${s}/managers`, m, { userId: t })).status, 200);
    const list = await call(server, "GET", `/school/${s}/teachers`, m);
    assert.equal(list.json.items.find((r: { id: string }) => r.id === t).isManager, true);
  });

  it("the last manager cannot be demoted", async () => {
    const { s, m } = await setup();
    assert.equal((await call(server, "DELETE", `/school/${s}/managers/${m}`, m)).status, 409);
    const t = await user();
    await join(t, s);
    await call(server, "POST", `/school/${s}/managers`, m, { userId: t });
    assert.equal((await call(server, "DELETE", `/school/${s}/managers/${m}`, t)).status, 200);
  });

  it("removing a co-manager from the school also ends their managing", async () => {
    const { s, m } = await setup();
    const t = await user();
    await makeManager(t, s);
    assert.equal((await call(server, "DELETE", `/school/${s}/teachers/${t}`, m)).status, 200);
    const rows = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [t]);
    assert.equal(rows.rowCount, 0);
  });

  it("a rotated code stops working at once", async () => {
    const { s, m } = await setup();
    const before = (await call(server, "GET", `/school/${s}/code`, m)).json.code as string;
    const rotated = await call(server, "POST", `/school/${s}/code`, m);
    assert.equal(rotated.status, 200, rotated.text);
    assert.notEqual(rotated.json.code, before);
    const t = await user();
    assert.equal((await call(server, "POST", "/school/join", t, { code: before })).status, 404);
    assert.equal((await call(server, "POST", "/school/join", t, { code: rotated.json.code })).status, 201);
  });

  it("approving a teacher who holds a stale staff row elsewhere clears it and leaves others alone", async () => {
    const { s: sB, m } = await setup();
    const a = await setup(); // school A with its own manager
    const t = await user();
    // stale: a manager row for school A, but t is not a member of A (users.school_id null)
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [a.s, t]);
    const rid = await request(t, sB);
    const ok = await call(server, "POST", `/school/${sB}/requests/${rid}/approve`, m);
    assert.equal(ok.status, 200, ok.text);
    assert.equal(await schoolOf(t), sB);
    const staffT = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [t]);
    assert.equal(staffT.rowCount, 0, "A's stale row is gone");
    const others = await db.pool.query(`SELECT user_id FROM school_staff WHERE user_id = ANY($1)`, [[m, a.m]]);
    assert.equal(others.rowCount, 2, "other users' staff rows are untouched");
  });

  it("a withdrawn request cannot be approved", async () => {
    const { s, m } = await setup();
    const t = await user();
    const rid = await request(t, s);
    assert.equal((await call(server, "DELETE", "/school/join", t)).status, 200);
    const res = await call(server, "POST", `/school/${s}/requests/${rid}/approve`, m);
    assert.equal(res.status, 404, res.text);
    assert.equal(await schoolOf(t), null);
  });

  it("a teacher moved elsewhere while the approval waits is not pulled back", async () => {
    const { s, m } = await setup();
    const other = await school();
    const t = await user();
    const rid = await request(t, s);
    // Someone else (the admin, say) is moving t right now and holds t's row.
    const mover = await db.pool.connect();
    try {
      await mover.query("BEGIN");
      await mover.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [t, other]);
      const pending = call(server, "POST", `/school/${s}/requests/${rid}/approve`, m);
      // Wait until the approval is blocked on t's row, then let the move land.
      for (let i = 0; i < 100; i++) {
        const w = await db.pool.query(
          `SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        if (w.rowCount) break;
        await new Promise(r => setTimeout(r, 20));
      }
      await mover.query("COMMIT");
      const res = await pending;
      assert.equal(res.status, 409, res.text);
      assert.equal(await schoolOf(t), other, "the move stands");
    } finally {
      mover.release();
    }
  });

  it("a manager row without membership does not count as a manager", async () => {
    const { s, m } = await setup();
    const stray = await user();
    // stale: a staff row for s, but stray is not a member of s
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [s, stray]);
    assert.equal((await call(server, "POST", "/school/leave", m)).status, 409, "m is still the only real manager");
    assert.equal(await schoolOf(m), s);
  });
});
