/**
 * A teacher asking to join with the school code pushes that school's managers — the
 * manager's Today card shows what waits (spec 2026-12-04-school-manager-design.md §3
 * "Notifications"). One push per NEW request, one per school per 10 minutes, every
 * device of every current manager, nobody else; a failing push never fails the request.
 */
import { after, before, beforeEach, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { startPushStub, type PushStub } from "../../test-support/pushStub.ts";

const CODE = "JKMNPQRS";
const OTHER_CODE = "TUVWXYZ2";
const M1_PHONE = "ExponentPushToken[m1-phone]";
const M1_TABLET = "ExponentPushToken[m1-tablet]";
const M2_PHONE = "ExponentPushToken[m2-phone]";
const PLAIN_PHONE = "ExponentPushToken[plain-phone]";
const OTHER_PHONE = "ExponentPushToken[other-manager-phone]";

describeDb("a school's managers hear of a new request to join", () => {
  let db: TestDb;
  let server: TestServer;
  let stub: PushStub;
  let s = "", m2 = "";

  const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
  const user = async (first: string) =>
    (await q(`INSERT INTO users (first_name, last_name, role, email, email_verified) VALUES ($1, 'T', 'teacher', $2, true) RETURNING id`,
      [first, `${crypto.randomUUID()}@example.test`]))[0].id as string;
  const school = async (code: string) => (await q(`INSERT INTO schools (name, join_code) VALUES ('مدرسة النور', $1) RETURNING id`, [code]))[0].id as string;
  const member = (u: string, sid: string) => q(`UPDATE users SET school_id = $2 WHERE id = $1`, [u, sid]);
  const manager = async (u: string, sid: string) => {
    await member(u, sid);
    await q(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [sid, u]);
  };
  const device = (u: string, token: string) => q(`INSERT INTO device_push_tokens (user_id, expo_push_token, platform) VALUES ($1, $2, 'android')`, [u, token]);
  /** One push per school per window: move every waiting request out of it, as if the window had passed. */
  const age = () => q(`UPDATE school_join_requests SET created_at = now() - interval '1 hour'`);
  const pushedTo = () => stub.messages().map(m => m.to).sort();
  const ask = async (first: string, code = CODE) => call(server, "POST", "/school/join", await user(first), { code });

  before(async () => {
    db = await setupTestDb();
    s = await school(CODE);
    const sB = await school(OTHER_CODE);
    const m1 = await user("Huda");
    m2 = await user("Omar");
    await manager(m1, s);
    await manager(m2, s);
    const plain = await user("Plain");
    await member(plain, s);
    const other = await user("Other");
    await manager(other, sB);
    await device(m1, M1_PHONE);
    await device(m1, M1_TABLET);
    await device(m2, M2_PHONE);
    await device(plain, PLAIN_PHONE);
    await device(other, OTHER_PHONE);
    stub = await startPushStub();
    server = await startServer({ databaseUrl: db.url, env: { EXPO_PUSH_URL: stub.url } });
  });
  after(async () => {
    await server?.stop();
    await stub?.close();
    await db?.drop();
  });
  beforeEach(() => stub.clear());

  it("goes to every device of every manager of that school, and nobody else", async () => {
    const res = await ask("Salma");
    assert.equal(res.status, 201, `${res.text}\n${server.logs().slice(-1500)}`);
    assert.deepEqual(pushedTo(), [M1_PHONE, M1_TABLET, M2_PHONE].sort());
    for (const m of stub.messages()) {
      assert.equal(m.title, "طلب انضمام إلى المدرسة");
      assert.match(m.body, /«Salma T»/);
      assert.equal(m.channelId, "requests");
      assert.deepEqual(m.data, { screen: "school-join-requests", schoolId: s });
    }
  });

  it("is not sent again for the same request", async () => {
    await age();
    const t = await user("Again");
    assert.equal((await call(server, "POST", "/school/join", t, { code: CODE })).status, 201);
    stub.clear();
    assert.equal((await call(server, "POST", "/school/join", t, { code: CODE })).status, 200);
    assert.deepEqual(await stub.settle(200), []);
  });

  it("rings once for a burst: a second request within the window is counted, not pushed", async () => {
    await age();
    assert.equal((await ask("First")).status, 201);
    assert.equal((await ask("Second")).status, 201);
    await stub.settle(200);
    assert.equal(stub.messages().length, 3, "one push, to each of the managers' three devices");
    assert.match(stub.messages()[0].body, /«First T»/);
  });

  it("a simultaneous burst still rings exactly once (nobody is left unrung)", async () => {
    await age();
    const tokens = await Promise.all(["B1", "B2", "B3"].map(n => user(n)));
    const results = await Promise.all(tokens.map(t => call(server, "POST", "/school/join", t, { code: CODE })));
    for (const r of results) assert.equal(r.status, 201, r.text);
    await stub.settle(300);
    assert.equal(stub.messages().length, 3, "one push, to each of the managers' three devices");
  });

  it("answers 201 even when the push service fails", async () => {
    await age();
    stub.failNext(500);
    const res = await ask("Failing");
    assert.equal(res.status, 201, res.text);
    assert.equal((await stub.settle(200)).length, 0, "nothing recorded from the failed call");
  });

  it("no longer rings a manager who left", async () => {
    await age();
    assert.equal((await call(server, "POST", "/school/leave", m2)).status, 200);
    assert.equal((await ask("Late")).status, 201);
    assert.deepEqual(pushedTo(), [M1_PHONE, M1_TABLET].sort());
  });
});
