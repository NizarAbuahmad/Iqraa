/**
 * The platform admin naming a school's first manager (spec 2026-12-04-school-manager-design.md §1, §5).
 * What it guards: only a teacher who is in the school can be named; naming makes
 * the school's code; moving a teacher out of the school (the existing assignment
 * route) also ends their managing and their waiting request.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("an admin naming school managers", () => {
  let db: TestDb;
  let server: TestServer;
  let admin: string;

  const user = async (role = "teacher") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;
  const school = async () =>
    (await db.pool.query<{ id: string }>(`INSERT INTO schools (name) VALUES ('مدرسة') RETURNING id`)).rows[0]!.id;
  const join = (userId: string, schoolId: string) =>
    db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [userId, schoolId]);

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
    admin = await user("system_admin");
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("names a member teacher, makes the school's code, and lists the manager", async () => {
    const s = await school();
    const t = await user();
    await join(t, s);
    const res = await call(server, "PUT", `/admin/schools/${s}/managers/${t}`, admin);
    assert.equal(res.status, 200, res.text);
    assert.match(res.json.code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
    const list = await call(server, "GET", "/admin/schools", admin);
    const row = list.json.items.find((x: { id: string }) => x.id === s);
    assert.deepEqual(row.managers.map((x: { id: string }) => x.id), [t]);
  });

  it("refuses a teacher who is not in the school, and a non-teacher", async () => {
    const s = await school();
    const outsider = await user();
    assert.equal((await call(server, "PUT", `/admin/schools/${s}/managers/${outsider}`, admin)).status, 400);
    const parent = await user("parent");
    await join(parent, s);
    assert.equal((await call(server, "PUT", `/admin/schools/${s}/managers/${parent}`, admin)).status, 400);
  });

  it("only a system admin may name one", async () => {
    const s = await school();
    const t = await user();
    await join(t, s);
    const schoolAdmin = await user("school_admin");
    assert.equal((await call(server, "PUT", `/admin/schools/${s}/managers/${t}`, schoolAdmin)).status, 403);
    assert.equal((await call(server, "PUT", `/admin/schools/${s}/managers/${t}`, t)).status, 403);
  });

  it("may remove the last manager", async () => {
    const s = await school();
    const t = await user();
    await join(t, s);
    await call(server, "PUT", `/admin/schools/${s}/managers/${t}`, admin);
    assert.equal((await call(server, "DELETE", `/admin/schools/${s}/managers/${t}`, admin)).status, 200);
    const rows = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [t]);
    assert.equal(rows.rowCount, 0);
  });

  it("moving a teacher to another school ends their managing and their waiting request", async () => {
    const a = await school();
    const b = await school();
    const t = await user();
    await join(t, a);
    await call(server, "PUT", `/admin/schools/${a}/managers/${t}`, admin);
    await db.pool.query(`INSERT INTO school_join_requests (school_id, teacher_id) VALUES ($1, $2)`, [b, t]);
    const res = await call(server, "PUT", `/admin/users/${t}/school`, admin, { schoolId: b });
    assert.equal(res.status, 200, res.text);
    const staff = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [t]);
    assert.equal(staff.rowCount, 0);
    const reqs = await db.pool.query(`SELECT 1 FROM school_join_requests WHERE teacher_id = $1`, [t]);
    assert.equal(reqs.rowCount, 0);
  });

  it("removing a managing teacher from their school drops their managing and their waiting request", async () => {
    const a = await school();
    const b = await school();
    const t = await user();
    await join(t, a);
    await call(server, "PUT", `/admin/schools/${a}/managers/${t}`, admin);
    await db.pool.query(`INSERT INTO school_join_requests (school_id, teacher_id) VALUES ($1, $2)`, [b, t]);
    const res = await call(server, "PUT", `/admin/users/${t}/school`, admin, { schoolId: null });
    assert.equal(res.status, 200, res.text);
    const staff = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [t]);
    assert.equal(staff.rowCount, 0);
    const reqs = await db.pool.query(`SELECT 1 FROM school_join_requests WHERE teacher_id = $1`, [t]);
    assert.equal(reqs.rowCount, 0);
    const u = await db.pool.query(`SELECT school_id FROM users WHERE id = $1`, [t]);
    assert.equal(u.rows[0].school_id, null);
  });
});
