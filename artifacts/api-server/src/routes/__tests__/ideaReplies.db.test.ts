/**
 * What this guards: the idea-reply routes against a real database — a teacher sees only their own ideas,
 * the unseen count and the seen marker, and the admin list carrying status and reply.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";

describeDb("idea replies over HTTP, against a real database", () => {
  let db: TestDb;
  let on: TestServer;
  let w: FamilyWorld;
  let t1Idea: string;
  let t1Answered: string;
  let t1Thumb: string;
  let t2Idea: string;

  const insert = async (userId: string, rating: string, comment: string) =>
    (await db.pool.query<{ id: string }>(
      `INSERT INTO feedback (user_id, material_type, tool_id, rating, comment)
       VALUES ($1, $2, '', $3, $4) RETURNING id`,
      [userId, rating === "idea" ? "feature_request" : "quiz", rating, comment],
    )).rows[0]!.id;

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    t1Idea = await insert(w.users.t1, "idea", "idea one");
    t1Answered = await insert(w.users.t1, "idea", "idea two");
    await db.pool.query(`UPDATE feedback SET status = 'planned', reply = 'قريبًا', answered_at = now() WHERE id = $1`, [t1Answered]);
    t1Thumb = await insert(w.users.t1, "up", "nice");
    t2Idea = await insert(w.users.t2, "idea", "someone else's idea");
    on = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await on?.stop();
    await db?.drop();
  });

  it("is refused without a session", async () => {
    assert.equal((await call(on, "GET", "/feedback/mine", undefined)).status, 401);
    assert.equal((await call(on, "POST", "/feedback/mine/seen", undefined)).status, 401);
  });

  it("lists only the caller's own ideas, never thumbs or someone else's", async () => {
    const r = await call(on, "GET", "/feedback/mine", w.users.t1);
    assert.equal(r.status, 200, on.logs().slice(-1500));
    const ids = r.json.items.map((i: { id: string }) => i.id).sort();
    assert.deepEqual(ids, [t1Idea, t1Answered].sort());
    assert.ok(!ids.includes(t1Thumb) && !ids.includes(t2Idea));
    const answered = r.json.items.find((i: { id: string }) => i.id === t1Answered);
    assert.equal(answered.status, "planned");
    assert.equal(answered.reply, "قريبًا");
    assert.equal(answered.unseen, true);
    assert.equal(r.json.items.find((i: { id: string }) => i.id === t1Idea).unseen, false);
  });

  it("the summary counts ideas and unseen replies", async () => {
    const r = await call(on, "GET", "/feedback/mine?summary=1", w.users.t1);
    assert.deepEqual(r.json, { total: 2, unseen: 1 });
  });

  it("seen clears the unseen count, and a later answer makes it unseen again", async () => {
    assert.equal((await call(on, "POST", "/feedback/mine/seen", w.users.t1)).status, 200);
    assert.deepEqual((await call(on, "GET", "/feedback/mine?summary=1", w.users.t1)).json, { total: 2, unseen: 0 });
    await db.pool.query(`UPDATE feedback SET answered_at = now() + interval '1 second' WHERE id = $1`, [t1Answered]);
    assert.deepEqual((await call(on, "GET", "/feedback/mine?summary=1", w.users.t1)).json, { total: 2, unseen: 1 });
  });

  it("another teacher's seen call does not touch this one's ideas", async () => {
    await call(on, "POST", "/feedback/mine/seen", w.users.t2);
    assert.deepEqual((await call(on, "GET", "/feedback/mine?summary=1", w.users.t1)).json, { total: 2, unseen: 1 });
  });
});
