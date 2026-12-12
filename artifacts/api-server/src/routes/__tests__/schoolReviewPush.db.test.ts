/**
 * School-review pushes (spec 2026-12-04-school-manager-design.md §3 "Notifications"): a teacher
 * sending work rings the school's managers (one per school per window, never the sender); a
 * manager's note or approval rings the teacher; and /school/me counts what waits.
 */
import { after, before, beforeEach, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { startPushStub, type PushStub } from "../../test-support/pushStub.ts";

const M_PHONE = "ExponentPushToken[rv-manager-phone]";
const M_TABLET = "ExponentPushToken[rv-manager-tablet]";
const T1_PHONE = "ExponentPushToken[rv-teacher1]";
const T2_PHONE = "ExponentPushToken[rv-teacher2]";
const OTHER_PHONE = "ExponentPushToken[rv-other-manager]";

describeDb("school review pushes and the waiting count", () => {
  let db: TestDb;
  let server: TestServer;
  let stub: PushStub;
  let s = "", m = "", t1 = "", t2 = "";

  const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
  const user = async (first: string) =>
    (await q(`INSERT INTO users (first_name, last_name, role, email, email_verified) VALUES ($1, 'T', 'teacher', $2, true) RETURNING id`,
      [first, `${crypto.randomUUID()}@example.test`]))[0].id as string;
  const member = (u: string, sid: string) => q(`UPDATE users SET school_id = $2 WHERE id = $1`, [u, sid]);
  const device = (u: string, token: string) => q(`INSERT INTO device_push_tokens (user_id, expo_push_token, platform) VALUES ($1, $2, 'android')`, [u, token]);
  const plan = async (teacher: string, title = "خطة") =>
    (await q(`INSERT INTO teaching_plans (teacher_id, title) VALUES ($1, $2) RETURNING id`, [teacher, title]))[0].id as string;
  /** One push per school per window: move every review out of it, as if the window had passed. */
  const age = () => q(`UPDATE material_reviews SET created_at = now() - interval '1 hour'`);
  const pushedTo = () => stub.messages().map(x => x.to).sort();
  const send = (as: string, sourceId: string) => call(server, "POST", "/school/reviews", as, { kind: "teaching_plan", sourceId });
  const waiting = async () => (await call(server, "GET", "/school/me", m)).json.waiting;

  before(async () => {
    db = await setupTestDb();
    s = (await q(`INSERT INTO schools (name, join_code) VALUES ('مدرسة النور', 'RVPSHA11') RETURNING id`))[0].id;
    const sB = (await q(`INSERT INTO schools (name, join_code) VALUES ('مدرسة أخرى', 'RVPSHB11') RETURNING id`))[0].id;
    m = await user("Huda"); await member(m, s);
    await q(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [s, m]);
    t1 = await user("Salma"); await member(t1, s);
    t2 = await user("Rana"); await member(t2, s);
    const other = await user("Other"); await member(other, sB);
    await q(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [sB, other]);
    await device(m, M_PHONE); await device(m, M_TABLET);
    await device(t1, T1_PHONE); await device(t2, T2_PHONE); await device(other, OTHER_PHONE);
    stub = await startPushStub();
    server = await startServer({ databaseUrl: db.url, env: { EXPO_PUSH_URL: stub.url } });
  });
  after(async () => { await server?.stop(); await stub?.close(); await db?.drop(); });
  beforeEach(() => stub.clear());

  it("a send pushes every device of the school's manager, and not the sender or another school", async () => {
    await age();
    const res = await send(t1, await plan(t1, "خطة الجبر"));
    assert.equal(res.status, 201, `${res.text}\n${server.logs().slice(-1500)}`);
    assert.deepEqual(pushedTo(), [M_PHONE, M_TABLET].sort());
    for (const x of stub.messages()) {
      assert.match(x.body, /خطة الجبر/);
      assert.deepEqual(x.data, { screen: "school-reviews", reviewId: res.json.review.id, schoolId: s });
    }
  });

  it("a manager who sends their own work is not pushed", async () => {
    await age();
    const res = await send(m, await plan(m));
    assert.equal(res.status, 201, res.text);
    assert.deepEqual(await stub.settle(200), []);
  });

  it("a second send by another teacher inside the window is counted, not pushed", async () => {
    await age();
    assert.equal((await send(t1, await plan(t1, "أولى"))).status, 201);
    assert.equal(stub.messages().length, 2);
    stub.clear();
    assert.equal((await send(t2, await plan(t2, "ثانية"))).status, 201);
    assert.deepEqual(await stub.settle(200), []);
  });

  it("sending the unchanged item again pushes nothing", async () => {
    await age();
    const p = await plan(t1, "ثابتة");
    assert.equal((await send(t1, p)).status, 201);
    stub.clear();
    await age();
    const again = await send(t1, p);
    assert.equal(again.status, 200, again.text);
    assert.equal(again.json.created, false);
    assert.deepEqual(await stub.settle(200), []);
  });

  it("a manager's comment pushes the teacher; a teacher's reply pushes nobody", async () => {
    await age();
    const r = (await send(t2, await plan(t2, "للتعليق"))).json.review.id as string;
    stub.clear();
    const note = await call(server, "POST", `/school/reviews/${r}/comments`, m, { body: "أضيفي مثالاً" });
    assert.equal(note.status, 201, note.text);
    assert.deepEqual(pushedTo(), [T2_PHONE]);
    assert.deepEqual(stub.messages()[0]!.data, { screen: "manager-notes", reviewId: r, schoolId: s });
    stub.clear();
    assert.equal((await call(server, "POST", `/school/reviews/${r}/comments`, t2, { body: "تم" })).status, 201);
    assert.deepEqual(await stub.settle(200), []);
  });

  it("approve pushes the teacher once; approving again pushes nothing", async () => {
    await age();
    const r = (await send(t1, await plan(t1, "للاعتماد"))).json.review.id as string;
    stub.clear();
    assert.equal((await call(server, "POST", `/school/reviews/${r}/approve`, m)).status, 200);
    assert.deepEqual(pushedTo(), [T1_PHONE]);
    assert.match(stub.messages()[0]!.body, /اعتُمدت/);
    stub.clear();
    assert.equal((await call(server, "POST", `/school/reviews/${r}/approve`, m)).status, 200);
    assert.deepEqual(await stub.settle(200), []);
  });

  it("/school/me counts teacher-sent pending reviews only, for managers only", async () => {
    await q(`DELETE FROM review_comments`);
    await q(`DELETE FROM material_reviews`);
    assert.deepEqual((await waiting()).pendingReviews, 0);
    const a = (await send(t1, await plan(t1, "ا"))).json.review.id as string;
    await send(t2, await plan(t2, "ب"));
    assert.equal((await waiting()).pendingReviews, 2);
    // A manager-opened copy nobody acted on is not waiting.
    const exam = (await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status, published_at, share_code)
                           VALUES ($1, 'اختبار منشور', 'grade-10', 'mathematics', 'b', 'published', now(), 'RVPUSHEXAM') RETURNING id`, [t1]))[0].id as string;
    await q(`INSERT INTO evaluation_questions (evaluation_id, order_index, type, body, expected_answer, objective_id, competency_key)
             VALUES ($1, 0, 'multiple_choice', '{"prompt":"ما ناتج 2+2؟","options":["3","4"]}', '{"value":"4"}', 'o1', 'knowing')`, [exam]);
    const opened = await call(server, "POST", `/school/${s}/teachers/${t1}/reviews`, m, { kind: "evaluation", sourceId: exam });
    assert.equal(opened.status, 201, opened.text);
    assert.equal(opened.json.review.origin, "manager_opened");
    assert.equal((await waiting()).pendingReviews, 2, "manager_opened pending is not counted");
    // Touched (commented) or approved leaves the count.
    await call(server, "POST", `/school/reviews/${a}/comments`, m, { body: "ملاحظة" });
    assert.equal((await waiting()).pendingReviews, 1);
    assert.equal((await call(server, "GET", "/school/me", t1)).json.waiting, null);
  });
  it("the waiting count leaves out reviews a manager cannot act on: a teacher who left, and the viewer's own send", async () => {
    await q(`DELETE FROM review_comments`);
    await q(`DELETE FROM material_reviews`);
    const m2 = await user("Second");
    await member(m2, s);
    await q(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [s, m2]);
    const waitingFor = async (who: string) => (await call(server, "GET", "/school/me", who)).json.waiting.pendingReviews as number;
    try {
      await send(t1, await plan(t1, "ستغادر"));
      await send(t2, await plan(t2, "باقية"));
      const mine = (await send(m, await plan(m, "عملي"))).json.review.id as string;
      // The manager's own send counts for the other manager, not for its author (cannot approve own work).
      assert.equal(await waitingFor(m), 2);
      assert.equal(await waitingFor(m2), 3);
      // A teacher who left: the review is closed (409 on comment/approve), so it is not waiting.
      await q(`UPDATE users SET school_id = NULL WHERE id = $1`, [t1]);
      assert.equal(await waitingFor(m), 1);
      assert.equal(await waitingFor(m2), 2);
      // The pending TAB still lists the closed review (tagged as a former teacher): the two differ on purpose.
      const tab = (await call(server, "GET", `/school/${s}/reviews?status=pending`, m)).json.items as Array<{ formerTeacher: boolean }>;
      assert.equal(tab.length, 3);
      assert.equal(tab.filter(x => x.formerTeacher).length, 1);
      assert.equal((await call(server, "POST", `/school/reviews/${mine}/approve`, m)).status, 403);
    } finally {
      await member(t1, s);
      await q(`DELETE FROM school_staff WHERE user_id = $1`, [m2]);
    }
  });

  it("a manager's comment on their own sent work is a teacher-side reply: status stays, nobody is pushed", async () => {
    await q(`DELETE FROM review_comments`);
    await q(`DELETE FROM material_reviews`);
    await age();
    const r = (await send(m, await plan(m, "ذاتي"))).json.review.id as string;
    stub.clear();
    const c = await call(server, "POST", `/school/reviews/${r}/comments`, m, { body: "إضافة مني" });
    assert.equal(c.status, 201, c.text);
    assert.equal(c.json.comment.side, "teacher");
    assert.equal(c.json.review.status, "pending");
    assert.deepEqual(await stub.settle(200), []);
  });
});
