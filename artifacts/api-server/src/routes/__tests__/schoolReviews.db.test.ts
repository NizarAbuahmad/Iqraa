/**
 * A teacher sends work to the school's manager (spec 2026-12-04-school-manager-design.md §1-§4).
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("a teacher sends work to the school's manager", () => {
  let db: TestDb;
  let server: TestServer;
  const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
  const user = async (first: string, role = "teacher") =>
    (await q(`INSERT INTO users (first_name, last_name, role, email, email_verified) VALUES ($1, 'T', $2, $3, true) RETURNING id`,
      [first, role, `${crypto.randomUUID()}@example.test`]))[0].id as string;
  const school = async (code: string) => (await q(`INSERT INTO schools (name, join_code) VALUES ('مدرسة', $1) RETURNING id`, [code]))[0].id as string;
  const member = (u: string, s: string | null) => q(`UPDATE users SET school_id = $2 WHERE id = $1`, [u, s]);
  const manager = async (u: string, s: string) => {
    await member(u, s);
    await q(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [s, u]);
  };
  let sA = "", sB = "", mA = "", tA = "", tB = "", outsider = "";
  let plan = "", planOther = "", exam = "", draftExam = "";

  const send = (as: string, body: Record<string, unknown>) => call(server, "POST", "/school/reviews", as, body);

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
    sA = await school("RVWSCHA1"); sB = await school("RVWSCHB1");
    mA = await user("Amal"); await manager(mA, sA);
    tA = await user("Basma"); await member(tA, sA);
    tB = await user("Dana"); await member(tB, sB);
    outsider = await user("Eman"); // a teacher in no school
    plan = (await q(`INSERT INTO teaching_plans (teacher_id, title, notes) VALUES ($1, 'خطة', 'ملاحظة_خاصة_عن_طالبة') RETURNING id`, [tA]))[0].id;
    planOther = (await q(`INSERT INTO teaching_plans (teacher_id, title) VALUES ($1, 'خطة معلمة أخرى') RETURNING id`, [tB]))[0].id;
    exam = (await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status, published_at, share_code)
                     VALUES ($1, 'اختبار', 'grade-10', 'mathematics', 'b', 'published', now(), 'EXAMSECRET') RETURNING id`, [tA]))[0].id;
    draftExam = (await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status) VALUES ($1, 'مسودة', 'grade-10', 'mathematics', 'b', 'draft') RETURNING id`, [tA]))[0].id;
    await q(`INSERT INTO evaluation_questions (evaluation_id, order_index, type, body, expected_answer, objective_id, competency_key)
             VALUES ($1, 0, 'multiple_choice', '{"prompt":"ما ناتج 2+2؟","options":["3","4"]}', '{"value":"4"}', 'o1', 'knowing')`, [exam]);
  });
  after(async () => { await server?.stop(); await db?.drop(); });

  it("a teacher in a school sends a plan; the copy has no notes and the response no codes", async () => {
    const res = await send(tA, { kind: "teaching_plan", sourceId: plan, note: "أرجو المراجعة" });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.json.created, true);
    assert.equal(res.json.review.status, "pending");
    assert.equal(res.json.review.origin, "teacher_sent");
    const detail = await call(server, "GET", `/school/reviews/${res.json.review.id}`, tA);
    assert.equal(detail.status, 200);
    assert.ok(!detail.text.includes("ملاحظة_خاصة_عن_طالبة"));
    assert.doesNotMatch(detail.text, /shareCode|joinCode|email|studentId|EXAMSECRET/);
  });

  it("sending the same unchanged item again returns the same review", async () => {
    const a = await send(tA, { kind: "teaching_plan", sourceId: plan });
    assert.equal(a.status, 200);
    assert.equal(a.json.created, false);
    const mine = await call(server, "GET", "/school/reviews/mine", tA);
    assert.equal(mine.json.items.filter((r: { sourceId: string }) => r.sourceId === plan).length, 1);
  });

  it("editing it and sending again makes a new review and keeps the old one", async () => {
    await q(`UPDATE teaching_plans SET title = 'خطة معدلة', updated_at = now() + interval '1 minute' WHERE id = $1`, [plan]);
    const b = await send(tA, { kind: "teaching_plan", sourceId: plan });
    assert.equal(b.status, 201);
    const mine = await call(server, "GET", "/school/reviews/mine", tA);
    assert.equal(mine.json.items.filter((r: { sourceId: string }) => r.sourceId === plan).length, 2);
  });

  it("an exam copy carries its questions and keys, never its share code", async () => {
    const res = await send(tA, { kind: "evaluation", sourceId: exam });
    assert.equal(res.status, 201, res.text);
    const detail = await call(server, "GET", `/school/reviews/${res.json.review.id}`, tA);
    assert.match(detail.text, /ما ناتج/);
    assert.ok(!detail.text.includes("EXAMSECRET"));
  });

  it("refuses: not in a school (409), someone else's item (404), a bad kind (400), an unknown id (404)", async () => {
    assert.equal((await send(outsider, { kind: "teaching_plan", sourceId: plan })).status, 409);
    assert.equal((await send(tA, { kind: "teaching_plan", sourceId: planOther })).status, 404);
    assert.equal((await send(tA, { kind: "nonsense", sourceId: plan })).status, 400);
    assert.equal((await send(tA, { kind: "teaching_plan", sourceId: crypto.randomUUID() })).status, 404);
  });

  it("a teacher may send a draft exam (their own choice, ruling 4)", async () => {
    assert.equal((await send(tA, { kind: "evaluation", sourceId: draftExam })).status, 201);
  });

  it("only the review's teacher or a manager of its school can read it", async () => {
    const id = (await call(server, "GET", "/school/reviews/mine", tA)).json.items[0].id;
    assert.equal((await call(server, "GET", `/school/reviews/${id}`, mA)).status, 200);
    assert.equal((await call(server, "GET", `/school/reviews/${id}`, tB)).status, 404);
    assert.equal((await call(server, "GET", `/school/reviews/${id}`, outsider)).status, 404);
    assert.equal((await call(server, "GET", "/school/reviews/not-a-uuid", tA)).status, 404);
  });

  it("a note needs 1 to 2000 characters and both sides may write one", async () => {
    const id = (await call(server, "GET", "/school/reviews/mine", tA)).json.items[0].id;
    assert.equal((await call(server, "POST", `/school/reviews/${id}/comments`, tA, { body: "  " })).status, 400);
    assert.equal((await call(server, "POST", `/school/reviews/${id}/comments`, tA, { body: "x".repeat(2001) })).status, 400);
    const ok = await call(server, "POST", `/school/reviews/${id}/comments`, tA, { body: "شكرًا" });
    assert.equal(ok.status, 201);
    assert.equal(ok.json.comment.side, "teacher");
    assert.equal(ok.json.review.status, "pending"); // a teacher's reply never moves the status
    assert.equal((await call(server, "POST", `/school/reviews/${id}/comments`, tB, { body: "x" })).status, 404);
  });
});
