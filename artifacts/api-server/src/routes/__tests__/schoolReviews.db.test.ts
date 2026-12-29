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

  it("a double-tap sends once: two concurrent sends make exactly one review", async () => {
    const p = (await q(`INSERT INTO teaching_plans (teacher_id, title) VALUES ($1, 'خطة سباق') RETURNING id`, [tA]))[0].id as string;
    const both = await Promise.all([send(tA, { kind: "teaching_plan", sourceId: p }), send(tA, { kind: "teaching_plan", sourceId: p })]);
    assert.deepEqual(both.map(r => r.status).sort(), [200, 201], both.map(r => r.text).join("\n"));
    assert.equal(both[0]!.json.review.id, both[1]!.json.review.id);
    assert.equal((await q(`SELECT count(*)::int AS n FROM material_reviews WHERE source_id = $1`, [p]))[0].n, 1);
  });

  it("an over-long note to the manager is a 400", async () => {
    const res = await send(tA, { kind: "teaching_plan", sourceId: plan, note: "x".repeat(1001) });
    assert.equal(res.status, 400);
    assert.equal(res.json.error, "Write a note of up to 1000 characters");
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

describeDb("a manager reviews, comments and approves", () => {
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

  const STUDENT = "طالبة_سرية_ريم";
  // Seconds stop at 59, so no timestamp in a response can spell this mark («…:17.253Z» once matched «17.25»).
  const MARK = "71.25";
  let sA = "", sB = "", mA = "", mB = "", tA = "", tB = "", plainTeacher = "";
  let klass = "", student = "";
  let publishedExam = "", draftExam = "", sharedMat = "", privateMat = "", resource = "", planA = "", hw0 = "";

  const inbox = (as: string, s: string, status = "pending") => call(server, "GET", `/school/${s}/reviews?status=${status}`, as);
  const open = (as: string, s: string, t: string, body: Record<string, unknown>) => call(server, "POST", `/school/${s}/teachers/${t}/reviews`, as, body);
  const send = (as: string, body: Record<string, unknown>) => call(server, "POST", "/school/reviews", as, body);
  const detail = (as: string, id: string, srv: TestServer = server) => call(srv, "GET", `/school/reviews/${id}`, as);
  const comment = (as: string, id: string, body: string) => call(server, "POST", `/school/reviews/${id}/comments`, as, { body });
  const approveIt = (as: string, id: string) => call(server, "POST", `/school/reviews/${id}/approve`, as);
  const newHomework = async (title = "واجب جديد") =>
    (await q(`INSERT INTO homework (teacher_id, class_group_id, title, due_at) VALUES ($1, $2, $3, now() + interval '2 days') RETURNING id`, [tA, klass, title]))[0].id as string;
  const touch = (table: string, id: string) => q(`UPDATE ${table} SET updated_at = now() + interval '5 minutes' WHERE id = $1`, [id]);

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
    sA = await school("RVWMGRA1"); sB = await school("RVWMGRB1");
    mA = await user("Amal"); await manager(mA, sA);
    mB = await user("Carim"); await manager(mB, sB);
    tA = await user("Basma"); await member(tA, sA);
    tB = await user("Dana"); await member(tB, sB);
    plainTeacher = await user("Eman"); await member(plainTeacher, sA);
    klass = (await q(
      `INSERT INTO class_groups (teacher_id, name, name_ar, grade_id, subject_id, subject_ids, join_code)
       VALUES ($1, 'Class', 'العاشر أ', 'grade-10', 'mathematics', '["mathematics"]', 'JOINSECRET1') RETURNING id`, [tA]))[0].id;
    student = (await q(`INSERT INTO students (teacher_id, display_name) VALUES ($1, $2) RETURNING id`, [tA, STUDENT]))[0].id;
    await q(`INSERT INTO class_memberships (class_group_id, student_id) VALUES ($1, $2)`, [klass, student]);
    publishedExam = (await q(
      `INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status, published_at, share_code, class_group_id)
       VALUES ($1, 'اختبار الوحدة', 'grade-10', 'mathematics', 'b', 'published', now(), 'EXAMSECRET', $2) RETURNING id`, [tA, klass]))[0].id;
    await q(`INSERT INTO evaluation_questions (evaluation_id, order_index, type, body, expected_answer, objective_id, competency_key)
             VALUES ($1, 0, 'multiple_choice', '{"prompt":"ما ناتج 3+3؟","options":["5","6"]}', '{"value":"6"}', 'o1', 'knowing')`, [publishedExam]);
    const attempt = (await q(`INSERT INTO attempts (evaluation_id, student_id) VALUES ($1, $2) RETURNING id`, [publishedExam, student]))[0].id;
    await q(`INSERT INTO attempt_results (attempt_id, earned_marks, total_marks, percent) VALUES ($1, $2, 80, 89.06)`, [attempt, MARK]);
    draftExam = (await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status) VALUES ($1, 'مسودة', 'grade-10', 'mathematics', 'b', 'draft') RETURNING id`, [tA]))[0].id;
    hw0 = await newHomework("واجب الصفحة 10");
    await q(`INSERT INTO homework_completions (homework_id, student_id) VALUES ($1, $2)`, [hw0, student]);
    sharedMat = (await q(`INSERT INTO saved_materials (user_id, type, title, share_code, shared_at) VALUES ($1, 'worksheet', 'ورقة عمل مشاركة', 'MATSECRET', now()) RETURNING id`, [tA]))[0].id;
    privateMat = (await q(`INSERT INTO saved_materials (user_id, type, title) VALUES ($1, 'worksheet', 'مادة خاصة') RETURNING id`, [tA]))[0].id;
    resource = (await q(`INSERT INTO class_resources (class_group_id, teacher_id, kind, title, media_kind) VALUES ($1, $2, 'library', 'فيديو الدرس', 'video') RETURNING id`, [klass, tA]))[0].id;
    planA = (await q(`INSERT INTO teaching_plans (teacher_id, title) VALUES ($1, 'خطة الفصل') RETURNING id`, [tA]))[0].id;
  });
  after(async () => { await server?.stop(); await db?.drop(); });

  it("the inbox lists what teachers sent, newest first, and only to a manager of that school", async () => {
    const first = await send(tA, { kind: "teaching_plan", sourceId: planA, note: "للمراجعة" });
    const second = await send(tA, { kind: "homework", sourceId: hw0 });
    assert.equal(first.status, 201, first.text);
    assert.equal(second.status, 201, second.text);
    const res = await inbox(mA, sA);
    assert.equal(res.status, 200, res.text);
    assert.equal(res.json.status, "pending");
    assert.deepEqual(res.json.items.map((r: { id: string }) => r.id), [second.json.review.id, first.json.review.id]);
    assert.equal(res.json.items[1].teacherNote, "للمراجعة");
    assert.equal((await inbox(mA, sA)).json.items[0].teacherName, "Basma T");
    assert.equal((await inbox(mB, sA)).status, 404);
    assert.equal((await inbox(mB, sB)).json.items.length, 0);
    assert.equal((await inbox(tA, sA)).status, 404);
    assert.equal((await inbox(plainTeacher, sA)).status, 404);
    assert.equal((await inbox(mA, sA, "bogus")).status, 400);
    assert.equal((await inbox(mB, sA, "bogus")).status, 404, "a stranger gets 404 before the status is read");
  });

  it("a manager opens something that reached students and gets a copy; a draft, a private material and another school's teacher are 404", async () => {
    const ok = await open(mA, sA, tA, { kind: "evaluation", sourceId: publishedExam });
    assert.equal(ok.status, 201, ok.text);
    assert.equal(ok.json.created, true);
    assert.equal(ok.json.review.origin, "manager_opened");
    assert.equal(ok.json.review.status, "pending");
    assert.equal((await open(mA, sA, tA, { kind: "evaluation", sourceId: draftExam })).status, 404);
    assert.equal((await open(mA, sA, tA, { kind: "saved_material", sourceId: privateMat })).status, 404);
    assert.equal((await open(mA, sA, tA, { kind: "teaching_plan", sourceId: planA })).status, 404, "a plan never reached students");
    assert.equal((await open(mA, sA, tB, { kind: "evaluation", sourceId: publishedExam })).status, 404);
    assert.equal((await open(mB, sB, tA, { kind: "evaluation", sourceId: publishedExam })).status, 404);
    assert.equal((await open(mB, sA, tA, { kind: "evaluation", sourceId: publishedExam })).status, 404);
    assert.equal((await open(tA, sA, tA, { kind: "evaluation", sourceId: publishedExam })).status, 404, "a plain teacher cannot open");
    assert.equal((await open(mA, sA, tA, { kind: "nonsense", sourceId: publishedExam })).status, 400);
    assert.equal((await open(mA, sA, tA, { kind: "evaluation", sourceId: crypto.randomUUID() })).status, 404);
  });

  it("a closed exam that was never published is not something a manager can open", async () => {
    const closed = (await q(
      `INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status, published_at)
       VALUES ($1, 'مغلق بلا نشر', 'grade-10', 'mathematics', 'b', 'closed', NULL) RETURNING id`, [tA]))[0].id;
    assert.equal((await open(mA, sA, tA, { kind: "evaluation", sourceId: closed })).status, 404);
    await q(`UPDATE evaluations SET published_at = now() WHERE id = $1`, [closed]);
    assert.equal((await open(mA, sA, tA, { kind: "evaluation", sourceId: closed })).status, 201);
  });

  it("opening the same unchanged item again reuses the review; after an edit it takes a new copy", async () => {
    const hw = await newHomework("واجب للفتح");
    const a = await open(mA, sA, tA, { kind: "homework", sourceId: hw });
    assert.equal(a.status, 201, a.text);
    const b = await open(mA, sA, tA, { kind: "homework", sourceId: hw });
    assert.equal(b.status, 200);
    assert.equal(b.json.created, false);
    assert.equal(b.json.review.id, a.json.review.id);
    await touch("homework", hw);
    const c = await open(mA, sA, tA, { kind: "homework", sourceId: hw });
    assert.equal(c.status, 201);
    assert.notEqual(c.json.review.id, a.json.review.id);
    assert.equal((await q(`SELECT count(*)::int AS n FROM material_reviews WHERE source_id = $1`, [hw]))[0].n, 2);
  });

  it("a manager-opened review that nobody has acted on is not in the inbox or the waiting count", async () => {
    const hw = await newHomework("واجب لم يُتصرف به");
    const opened = await open(mA, sA, tA, { kind: "homework", sourceId: hw });
    assert.ok(!(await inbox(mA, sA)).json.items.some((r: { id: string }) => r.id === opened.json.review.id));
    assert.equal((await q(`SELECT count(*)::int AS n FROM material_reviews WHERE school_id = $1 AND status = 'pending' AND origin = 'teacher_sent'`, [sA]))[0].n,
      (await inbox(mA, sA)).json.items.length, "the inbox is exactly the waiting count");
    // Once the manager writes on it, it is acted on and moves to the commented tab.
    assert.equal((await comment(mA, opened.json.review.id, "ملاحظة")).status, 201);
    assert.ok((await inbox(mA, sA, "commented")).json.items.some((r: { id: string }) => r.id === opened.json.review.id));
  });

  it("a manager's note moves pending to commented; a teacher's reply does not", async () => {
    const hw = await newHomework("واجب التعليق");
    const sent = await send(tA, { kind: "homework", sourceId: hw });
    const id = sent.json.review.id as string;
    assert.ok((await inbox(mA, sA)).json.items.some((r: { id: string }) => r.id === id));
    const c = await comment(mA, id, "يرجى توضيح السؤال الثاني");
    assert.equal(c.status, 201, c.text);
    assert.equal(c.json.comment.side, "manager");
    assert.equal(c.json.review.status, "commented");
    assert.ok(!(await inbox(mA, sA)).json.items.some((r: { id: string }) => r.id === id));
    assert.ok((await inbox(mA, sA, "commented")).json.items.some((r: { id: string }) => r.id === id));
    const reply = await comment(tA, id, "تم");
    assert.equal(reply.json.comment.side, "teacher");
    assert.equal(reply.json.review.status, "commented");
    // And a teacher's reply on a still-pending review leaves it pending.
    const sent2 = await send(tA, { kind: "homework", sourceId: await newHomework("واجب ثانٍ") });
    assert.equal((await comment(tA, sent2.json.review.id, "أضفت ملاحظة")).json.review.status, "pending");
  });

  it("approving sets approved, by and at; approving twice changes nothing; the teacher cannot approve; a manager cannot approve their own work (403)", async () => {
    const sent = await send(tA, { kind: "homework", sourceId: await newHomework("واجب للاعتماد") });
    const id = sent.json.review.id as string;
    assert.equal((await approveIt(tA, id)).status, 404, "the teacher is not a manager");
    assert.equal((await approveIt(plainTeacher, id)).status, 404);
    assert.equal((await approveIt(mB, id)).status, 404);
    const ok = await approveIt(mA, id);
    assert.equal(ok.status, 200, ok.text);
    assert.equal(ok.json.review.status, "approved");
    assert.ok(ok.json.review.approvedAt);
    const row = (await q(`SELECT approved_by, approved_at FROM material_reviews WHERE id = $1`, [id]))[0];
    assert.equal(row.approved_by, mA);
    const again = await approveIt(mA, id);
    assert.equal(again.status, 200);
    assert.equal(again.json.review.approvedAt, ok.json.review.approvedAt, "the second approval changes nothing");
    assert.equal((await q(`SELECT approved_by FROM material_reviews WHERE id = $1`, [id]))[0].approved_by, mA);
    assert.ok((await inbox(mA, sA, "approved")).json.items.some((r: { id: string }) => r.id === id));
    assert.equal((await approveIt(mA, crypto.randomUUID())).status, 404);

    // A manager who is also a teacher with their own work: they cannot approve it.
    const mine = await send(mA, { kind: "teaching_plan", sourceId: (await q(`INSERT INTO teaching_plans (teacher_id, title) VALUES ($1, 'خطة المديرة') RETURNING id`, [mA]))[0].id });
    assert.equal(mine.status, 201, mine.text);
    const self = await approveIt(mA, mine.json.review.id);
    assert.equal(self.status, 403, self.text);
    assert.equal((await detail(mA, mine.json.review.id)).json.canApprove, false);
  });

  it("two concurrent approvals leave one approver and one time, and both answer 200 with it", async () => {
    // `changed` is not in the HTTP body, so the deterministic check is that the loser did not overwrite the winner's row.
    const co = await user("Hadi"); await manager(co, sA);
    const id = (await send(tA, { kind: "homework", sourceId: await newHomework("واجب اعتماد متزامن") })).json.review.id as string;
    const both = await Promise.all([approveIt(mA, id), approveIt(co, id)]);
    assert.deepEqual(both.map(r => r.status), [200, 200]);
    const row = (await q(`SELECT approved_by, approved_at FROM material_reviews WHERE id = $1`, [id]))[0];
    for (const r of both) assert.equal(r.json.review.approvedAt, row.approved_at.toISOString(), "both see the winner's time");
    assert.ok([mA, co].includes(row.approved_by));
  });

  it("the copy never carries a student, a mark, a share code or an email, in any manager response", async () => {
    const bodies: string[] = [];
    const ids: string[] = [];
    for (const [kind, sourceId] of [["evaluation", publishedExam], ["homework", hw0], ["saved_material", sharedMat], ["class_resource", resource]] as const) {
      const o = await open(mA, sA, tA, { kind, sourceId });
      assert.ok(o.status === 200 || o.status === 201, `${kind}: ${o.text}`);
      bodies.push(o.text);
      ids.push(o.json.review.id);
    }
    for (const id of ids) {
      const d = await detail(mA, id);
      assert.equal(d.status, 200, d.text);
      bodies.push(d.text);
    }
    for (const status of ["pending", "commented", "approved"]) bodies.push((await inbox(mA, sA, status)).text);
    bodies.push((await call(server, "GET", "/school/reviews/mine", tA)).text);
    for (const text of bodies) {
      for (const secret of [STUDENT, MARK, "EXAMSECRET", "MATSECRET", "JOINSECRET1", "@example.test", student]) {
        assert.ok(!text.includes(secret), `a response carries «${secret}»`);
      }
      assert.doesNotMatch(text, /shareCode|joinCode|email|studentId/);
    }
    assert.match(bodies.join(""), /ما ناتج 3\+3/, "the exam copy does carry its questions");
  });

  it("staleness: edit the original after the copy and the review says so; an approved one still reads approved; re-sending is a new review and the old one stays", async () => {
    const hw = await newHomework("واجب التقادم");
    const sent = await send(tA, { kind: "homework", sourceId: hw });
    const id = sent.json.review.id as string;
    assert.equal((await detail(mA, id)).json.stale, false);
    await approveIt(mA, id);
    await touch("homework", hw);
    const after = await detail(mA, id);
    assert.equal(after.json.stale, true);
    assert.equal(after.json.status, "approved");
    assert.equal((await detail(tA, id)).json.stale, true, "the teacher sees the same banner");
    const resent = await send(tA, { kind: "homework", sourceId: hw });
    assert.equal(resent.status, 201);
    assert.notEqual(resent.json.review.id, id);
    assert.equal((await detail(mA, id)).json.status, "approved", "the old review stays");
    assert.equal((await detail(mA, resent.json.review.id)).json.stale, false);
    // The original deleted: staleness cannot be told.
    await q(`DELETE FROM homework WHERE id = $1`, [hw]);
    assert.equal((await detail(mA, resent.json.review.id)).json.stale, null);
  });

  it("when the teacher leaves, live reads stop but the review stays readable to the school, read-only", async () => {
    const leaver = await user("Ghada"); await member(leaver, sA);
    const p = (await q(`INSERT INTO teaching_plans (teacher_id, title) VALUES ($1, 'خطة الراحلة') RETURNING id`, [leaver]))[0].id as string;
    const sent = await send(leaver, { kind: "teaching_plan", sourceId: p });
    const id = sent.json.review.id as string;
    await member(leaver, null);
    const d = await detail(mA, id);
    assert.equal(d.status, 200, d.text);
    assert.equal(d.json.formerTeacher, true);
    assert.equal(d.json.stale, null);
    assert.equal(d.json.canComment, false);
    assert.equal(d.json.canApprove, false);
    const c = await comment(mA, id, "ملاحظة");
    assert.equal(c.status, 409);
    assert.equal(c.json.error, "This review is closed");
    const a = await approveIt(mA, id);
    assert.equal(a.status, 409);
    assert.equal(a.json.error, "This review is closed");
    assert.equal((await open(mA, sA, leaver, { kind: "evaluation", sourceId: publishedExam })).status, 404);
    // The leaver is in no school now: they still read their own review, and cannot comment.
    assert.equal((await detail(leaver, id)).status, 200);
    assert.equal((await comment(leaver, id, "وداعًا")).status, 409);
    assert.ok((await inbox(mA, sA)).json.items.some((r: { id: string; formerTeacher: boolean }) => r.id === id && r.formerTeacher));
  });

  it("a manager who loses the permission loses the inbox and every review at once", async () => {
    const co = await user("Fadi"); await manager(co, sA);
    const sent = await send(tA, { kind: "homework", sourceId: await newHomework("واجب المدير الثاني") });
    const id = sent.json.review.id as string;
    assert.equal((await inbox(co, sA)).status, 200);
    assert.equal((await detail(co, id)).status, 200);
    await q(`DELETE FROM school_staff WHERE user_id = $1`, [co]);
    assert.equal((await inbox(co, sA)).status, 404);
    assert.equal((await detail(co, id)).status, 404);
    assert.equal((await comment(co, id, "x")).status, 404);
    assert.equal((await approveIt(co, id)).status, 404);
  });

  it("the same answers with row-level security enforced", async () => {
    const enforcing = await startServer({ databaseUrl: db.url, env: { RLS_ENFORCE: "on" } });
    try {
      const plainInbox = await inbox(mA, sA, "pending");
      const rlsInbox = await call(enforcing, "GET", `/school/${sA}/reviews?status=pending`, mA);
      assert.equal(rlsInbox.status, 200, `${rlsInbox.text}\n${enforcing.logs().slice(-1500)}`);
      assert.deepEqual(rlsInbox.json, plainInbox.json);
      assert.ok(rlsInbox.json.items.length > 0, "not quietly empty");
      const id = rlsInbox.json.items[0].id as string;
      const rlsDetail = await detail(mA, id, enforcing);
      assert.equal(rlsDetail.status, 200, rlsDetail.text);
      assert.deepEqual(rlsDetail.json, (await detail(mA, id)).json);
      // Opening reads another user's original, which only systemDb can see.
      const hw = await newHomework("واجب تحت الحماية");
      const opened = await call(enforcing, "POST", `/school/${sA}/teachers/${tA}/reviews`, mA, { kind: "homework", sourceId: hw });
      assert.equal(opened.status, 201, `${opened.text}\n${enforcing.logs().slice(-1500)}`);
      assert.equal((await call(enforcing, "GET", `/school/${sB}/reviews`, mA)).status, 404);
    } finally {
      await enforcing.stop();
    }
  });
});
