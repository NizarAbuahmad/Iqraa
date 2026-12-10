/**
 * A school's manager following up their teachers (spec 2026-12-04-school-manager-design.md
 * §2, §3). What it guards: counts are of what reached students only (never a draft or a
 * private material); a manager of one school is a stranger to every other (404); a
 * teacher who left and a manager who was removed stop at once; no response carries a
 * student, a mark, an email or any share or join code; and the reads give the same
 * answer with row-level security enforced (they cross users, so they need systemDb).
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { ammanDay } from "../../lib/dailyActivity.ts";

const SECRETS = {
  student: "طالبة_سرية_ريم",
  mark: "17.25",
  draft: "مسودة_لم_تنشر",
  privateMaterial: "مادة_خاصة_بالمعلم",
  examCode: "EXSECRET",
  materialCode: "MTSECRET",
  classCode: "CLSECRET",
  schoolCode: "SCHLCODE",
};

describeDb("a manager follows up their school's teachers", () => {
  let db: TestDb;
  let server: TestServer;
  let sA = "", sB = "", mA = "", tA = "", mB = "", tB = "";
  let studentA = "";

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

  /** One of each thing that reached students, one old exam, and what must never show: a student with a mark, a draft, a private material, codes. */
  const world = async (teacher: string, tag: string) => {
    const klass = (await q(
      `INSERT INTO class_groups (teacher_id, name, name_ar, grade_id, subject_id, subject_ids, join_code)
       VALUES ($1, 'Class', 'العاشر أ', 'grade-10', 'mathematics', '["mathematics","chemistry"]', $2) RETURNING id`,
      [teacher, `${SECRETS.classCode}${tag}`]))[0].id as string;
    const student = (await q(`INSERT INTO students (teacher_id, display_name) VALUES ($1, $2) RETURNING id`, [teacher, `${SECRETS.student}${tag}`]))[0].id as string;
    await q(`INSERT INTO class_memberships (class_group_id, student_id) VALUES ($1, $2)`, [klass, student]);
    await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status, published_at)
             VALUES ($1, 'اختبار العام الماضي', 'grade-10', 'mathematics', 'b', 'closed', now() - interval '400 days')`, [teacher]);
    const exam = (await q(
      `INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status, published_at, share_code, class_group_id)
       VALUES ($1, 'اختبار الوحدة', 'grade-10', 'mathematics', 'b', 'published', now(), $2, $3) RETURNING id`,
      [teacher, `${SECRETS.examCode}${tag}`, klass]))[0].id as string;
    await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status) VALUES ($1, $2, 'grade-10', 'mathematics', 'b', 'draft')`,
      [teacher, SECRETS.draft]);
    const attempt = (await q(`INSERT INTO attempts (evaluation_id, student_id) VALUES ($1, $2) RETURNING id`, [exam, student]))[0].id as string;
    await q(`INSERT INTO attempt_results (attempt_id, earned_marks, total_marks, percent) VALUES ($1, $2, 20, 86.25)`, [attempt, SECRETS.mark]);
    await q(`INSERT INTO homework (teacher_id, class_group_id, title, due_at) VALUES ($1, $2, 'واجب الصفحة 10', now() + interval '2 days')`, [teacher, klass]);
    await q(`INSERT INTO saved_materials (user_id, type, title, share_code, shared_at) VALUES ($1, 'worksheet', 'ورقة عمل مشاركة', $2, now())`,
      [teacher, `${SECRETS.materialCode}${tag}`]);
    await q(`INSERT INTO saved_materials (user_id, type, title) VALUES ($1, 'worksheet', $2)`, [teacher, SECRETS.privateMaterial]);
    await q(`INSERT INTO class_resources (class_group_id, teacher_id, kind, title, media_kind) VALUES ($1, $2, 'library', 'فيديو الدرس', 'video')`, [klass, teacher]);
    await q(`INSERT INTO teaching_plans (teacher_id, title) VALUES ($1, 'خطة الفصل')`, [teacher]);
    await q(`INSERT INTO usage_minutes (user_id, day, area, platform, minutes) VALUES ($1, $2, 'chat', 'web', 25), ($1, $2, 'gen-quiz', 'web', 15)`,
      [teacher, ammanDay(new Date())]);
    return { klass, student };
  };

  const assertPrivate = (text: string) => {
    for (const secret of [...Object.values(SECRETS), "@example.test", studentA]) {
      assert.ok(!text.includes(secret), `the response carries «${secret}»`);
    }
    assert.doesNotMatch(text, /shareCode|joinCode|email|studentId/);
  };
  const activity = (as: string, s: string, period = "week") => call(server, "GET", `/school/${s}/activity?period=${period}`, as);

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
    sA = await school(`${SECRETS.schoolCode}A`);
    sB = await school(`${SECRETS.schoolCode}B`);
    mA = await user("Amal"); await manager(mA, sA);
    tA = await user("Basma"); await member(tA, sA);
    studentA = (await world(tA, "A")).student;
    mB = await user("Carim"); await manager(mB, sB);
    tB = await user("Dana"); await member(tB, sB);
    await world(tB, "B");
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("counts what reached students this week, per teacher, sorted by name", async () => {
    const res = await activity(mA, sA);
    assert.equal(res.status, 200, res.text);
    assert.equal(res.json.period, "week");
    assert.deepEqual(res.json.teachers.map((t: { firstName: string }) => t.firstName), ["Amal", "Basma"]);
    const [amal, basma] = res.json.teachers;
    assert.equal(amal.isManager, true);
    assert.deepEqual(amal.counts, { examsPublished: 0, homeworkPosted: 0, materialsShared: 0, classResources: 0, teachingPlans: 0, minutes: 0 });
    // Two exams besides the draft — the old one is outside the week; the draft and the private material never count.
    assert.deepEqual(basma.counts, { examsPublished: 1, homeworkPosted: 1, materialsShared: 1, classResources: 1, teachingPlans: 1, minutes: 40 });
    assert.deepEqual(basma.gradeIds, ["grade-10"]);
    assert.deepEqual([...basma.subjectIds].sort(), ["chemistry", "mathematics"]);
  });

  it("carries no student, mark, draft, email or code, in any period", async () => {
    for (const period of ["week", "month", "semester"]) {
      const res = await activity(mA, sA, period);
      assert.equal(res.status, 200, res.text);
      assertPrivate(res.text);
    }
  });

  it("is a stranger to another school, and to a teacher who only teaches there", async () => {
    assert.equal((await activity(mA, sB)).status, 404);
    assert.equal((await activity(tA, sA)).status, 404, "a teacher who does not manage sees nothing");
    assert.equal((await activity(mA, crypto.randomUUID())).status, 404);
    assert.equal((await call(server, "GET", "/school/not-a-uuid/activity", mA)).status, 404);
    const b = await activity(mB, sB);
    assert.deepEqual(b.json.teachers.map((t: { id: string }) => t.id).sort(), [mB, tB].sort());
  });

  it("drops a teacher who left, and a manager who was removed, at once", async () => {
    const gone = await user("Ehab");
    await member(gone, sA);
    assert.ok((await activity(mA, sA)).json.teachers.some((t: { id: string }) => t.id === gone));
    await member(gone, null);
    assert.ok(!(await activity(mA, sA)).json.teachers.some((t: { id: string }) => t.id === gone));

    const co = await user("Fadi");
    await manager(co, sA);
    assert.equal((await activity(co, sA)).status, 200);
    await q(`DELETE FROM school_staff WHERE user_id = $1`, [co]);
    assert.equal((await activity(co, sA)).status, 404);
  });

  it("answers a non-manager 404 even for a bad period", async () => {
    assert.equal((await activity(tA, sA, "year")).status, 404);
    assert.equal((await activity(mA, sB, "year")).status, 404);
  });

  it("leaves out a school member who is not a teacher", async () => {
    const parent = await user("Gamal", "parent");
    await member(parent, sA);
    assert.ok(!(await activity(mA, sA)).json.teachers.some((t: { id: string }) => t.id === parent));
    await member(parent, null);
  });

  it("refuses an unknown period", async () => {
    const res = await activity(mA, sA, "year");
    assert.equal(res.status, 400, res.text);
    assert.equal(res.json.error, "period must be week, month or semester");
  });

  const overview = (as: string, s: string, t: string) => call(server, "GET", `/school/${s}/teachers/${t}?period=week`, as);

  it("shows one teacher: counts, classes without students, and what reached students — no draft", async () => {
    const res = await overview(mA, sA, tA);
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.json.teacher, { id: tA, firstName: "Basma", lastName: "T" });
    assert.equal(res.json.counts.examsPublished, 1);
    assert.equal(res.json.classes.length, 1);
    assert.deepEqual(Object.keys(res.json.classes[0]).sort(), ["gradeId", "id", "name", "nameAr", "subjectIds"]);
    const kinds = res.json.published.map((p: { kind: string }) => p.kind).sort();
    assert.deepEqual(kinds, ["exam", "exam", "homework", "material", "resource"]);
    assert.equal(res.json.published.at(-1).title, "اختبار العام الماضي", "newest first; the old exam is listed though not counted");
    const titles = res.json.published.map((p: { title: string }) => p.title);
    assert.ok(titles.includes("اختبار الوحدة") && titles.includes("ورقة عمل مشاركة"));
    assertPrivate(res.text);
  });

  it("answers 404 for a teacher of another school, by either path, and for one who left", async () => {
    assert.equal((await overview(mA, sA, tB)).status, 404);
    assert.equal((await overview(mA, sB, tB)).status, 404);
    assert.equal((await overview(tA, sA, tA)).status, 404, "a teacher cannot read themselves through the manager route");
    const leaver = await user("Ghada");
    await member(leaver, sA);
    assert.equal((await overview(mA, sA, leaver)).status, 200);
    await member(leaver, null);
    assert.equal((await overview(mA, sA, leaver)).status, 404);
  });

  it("lists no archived homework and no material whose share link was switched off; items carry exactly the expected keys", async () => {
    const t = await user("Hala");
    await member(t, sA);
    const { klass } = await world(t, "H");
    await q(`INSERT INTO homework (teacher_id, class_group_id, title, due_at, archived_at) VALUES ($1, $2, 'واجب مؤرشف', now() + interval '2 days', now())`, [t, klass]);
    await q(`INSERT INTO saved_materials (user_id, type, title, share_code, shared_at) VALUES ($1, 'worksheet', 'مادة أُلغيت مشاركتها', NULL, now())`, [t]);
    const res = await overview(mA, sA, t);
    assert.equal(res.status, 200, res.text);
    const titles = res.json.published.map((p: { title: string }) => p.title);
    assert.ok(!titles.includes("واجب مؤرشف"), "archived homework is not listed");
    assert.ok(!titles.includes("مادة أُلغيت مشاركتها"), "a material with no live share link is not listed");
    assert.equal(res.json.published.length, 5);
    for (const item of res.json.published) {
      assert.deepEqual(Object.keys(item).sort(), ["at", "className", "gradeId", "id", "kind", "subjectId", "title"]);
    }
    await member(t, null);
  });

  it("answers a non-manager 404 on the teacher route even for a bad period", async () => {
    assert.equal((await call(server, "GET", `/school/${sA}/teachers/${tA}?period=year`, tA)).status, 404);
    assert.equal((await call(server, "GET", `/school/${sB}/teachers/${tB}?period=year`, mA)).status, 404);
  });

  it("gives the same teacher with row-level security enforced", async () => {
    const enforcing = await startServer({ databaseUrl: db.url, env: { RLS_ENFORCE: "on" } });
    try {
      const onRls = await call(enforcing, "GET", `/school/${sA}/teachers/${tA}?period=semester`, mA);
      const plain = await call(server, "GET", `/school/${sA}/teachers/${tA}?period=semester`, mA);
      assert.equal(onRls.status, 200, onRls.text);
      assert.deepEqual(onRls.json, plain.json);
      assert.equal(onRls.json.published.length, 5);
    } finally {
      await enforcing.stop();
    }
  });

  it("answers the same with row-level security enforced", async () => {
    const enforcing = await startServer({ databaseUrl: db.url, env: { RLS_ENFORCE: "on" } });
    try {
      const onRls = await call(enforcing, "GET", `/school/${sA}/activity?period=semester`, mA);
      const plain = await activity(mA, sA, "semester");
      assert.equal(onRls.status, 200, `${onRls.text}\n${enforcing.logs().slice(-1500)}`);
      assert.deepEqual(onRls.json, plain.json);
      assert.equal(onRls.json.teachers.find((t: { id: string }) => t.id === tA).counts.examsPublished, 1, "not quietly empty");
    } finally {
      await enforcing.stop();
    }
  });
  it("/school/me tells a manager what is waiting, and nobody else", async () => {
    const asker = await user("Hiba");
    await q(`INSERT INTO school_join_requests (school_id, teacher_id) VALUES ($1, $2)`, [sA, asker]);
    const mine = await call(server, "GET", "/school/me", mA);
    assert.equal(mine.status, 200, mine.text);
    assert.deepEqual(mine.json.waiting, { joinRequests: 1, pendingReviews: 0 });
    assert.equal((await call(server, "GET", "/school/me", tA)).json.waiting, null);
    assert.equal((await call(server, "GET", "/school/me", asker)).json.waiting, null);
    await q(`DELETE FROM school_join_requests WHERE teacher_id = $1`, [asker]);
    assert.deepEqual((await call(server, "GET", "/school/me", mA)).json.waiting, { joinRequests: 0, pendingReviews: 0 });
  });
});
