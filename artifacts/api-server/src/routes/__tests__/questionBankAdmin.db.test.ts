/**
 * The question-bank approval queue (`/moderation/question-bank/*`), against a real database and the
 * built bundle. The admin server runs with QUESTION_BANK_ENABLED unset on purpose: an admin reviews
 * while the bank is off. The teacher-visibility checks run on a flag-on server, with and without RLS.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

const MATH = "kbl-math-s1-nccd-u1_l1";
const CHEM = "kbl-chem-s1-nccd-u1_l1";
const DRAFTS = "/moderation/question-bank/drafts";
const APPROVE = "/moderation/question-bank/approve";
const RETIRE = "/moderation/question-bank/retire";

describeDb("the question bank approval routes", () => {
  let db: TestDb;
  let admin: TestServer;
  let on: TestServer;
  let noRls: TestServer;
  let sysAdmin: string;
  let schoolAdmin: string;
  let teacher: string;
  let teacher2: string;
  let parent: string;

  const user = async (role: string) =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', $1, $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;

  const bank = async (o: {
    lesson?: string; stem?: string; status?: string; origin?: string; owner?: string | null; keyBasis?: string;
    verification?: unknown; marks?: string;
  } = {}) => {
    const stem = o.stem ?? `سؤال ${crypto.randomUUID()}`;
    const owner = o.owner ?? null;
    const origin = o.origin ?? "ai_batch";
    const res = await db.pool.query<{ id: string }>(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, difficulty, marks,
         grading_mode, key_basis, verification, status, origin, origin_ref, stem_hash)
       VALUES ($1, $2, $3, 'true_false', $4::jsonb, '{"value":true}'::jsonb, 'standard', $5, 'deterministic', $6,
         $7::jsonb, $8, $9, $10, $11) RETURNING id`,
      [
        owner, owner ? "private" : "catalog", o.lesson ?? MATH, JSON.stringify({ statement: stem }), o.marks ?? "1",
        o.keyBasis ?? "ai_unchecked",
        JSON.stringify(o.verification === undefined
          ? { key: { code: "no_key" }, grounding: { status: "weak", support: 0.2 }, batch: { model: "m-1", promptVersion: "p", generatedAt: "t" } }
          : o.verification),
        o.status ?? "draft", origin, owner ? null : `ref-${crypto.randomUUID()}`,
        crypto.createHash("sha256").update(`${o.lesson ?? MATH}${stem}${crypto.randomUUID()}`).digest("hex"),
      ],
    );
    return res.rows[0]!.id;
  };
  const snapshot = async (ids: string[]) =>
    (await db.pool.query(`SELECT to_jsonb(b) AS r FROM bank_questions b WHERE id = ANY($1::uuid[]) ORDER BY id`, [ids])).rows.map(r => r.r);
  const rowOf = async (id: string) => (await db.pool.query(`SELECT * FROM bank_questions WHERE id=$1`, [id])).rows[0];

  before(async () => {
    db = await setupTestDb();
    admin = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: undefined } });
    on = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: "true", RLS_ENFORCE: "on" } });
    noRls = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: "true", RLS_ENFORCE: undefined } });
    sysAdmin = await user("system_admin");
    schoolAdmin = await user("school_admin");
    teacher = await user("teacher");
    teacher2 = await user("teacher");
    parent = await user("parent");
  });
  after(async () => {
    await admin?.stop();
    await on?.stop();
    await noRls?.stop();
    await db?.drop();
  });

  it("guards all three routes: 401 without a token, 403 for everyone but a system admin", async () => {
    const body = { ids: [crypto.randomUUID()] };
    for (const [method, path, b] of [["GET", DRAFTS, undefined], ["POST", APPROVE, body], ["POST", RETIRE, body]] as const) {
      assert.equal((await call(admin, method, path, undefined, b)).status, 401, `${path} anon`);
      for (const who of [teacher, schoolAdmin, parent]) {
        assert.equal((await call(admin, method, path, who, b)).status, 403, `${path} ${who}`);
      }
      assert.equal((await call(admin, method, path, sysAdmin, b)).status, 200, `${path} admin`);
    }
  });

  it("GET lists only owner-NULL catalog ai_batch rows, filtered, paged, labelled", async () => {
    const d1 = await bank({ stem: "الأول" });
    const d2 = await bank({ stem: "الثاني" });
    const chem = await bank({ lesson: CHEM, stem: "كيمياء", verification: { key: { code: "no_key" }, grounding: { status: "supported", support: 0.9 }, batch: { model: "m-2" } } });
    const approved = await bank({ status: "approved", stem: "معتمد", keyBasis: "admin_approved_ai" });
    const noGround = await bank({ stem: "بلا استناد", verification: { key: { code: "no_key" } } });
    const book = await bank({ origin: "book", status: "draft", keyBasis: "book-key", verification: { bookItemId: "x" } });
    const priv = await bank({ origin: "saved_from_paper", owner: teacher, status: "draft", keyBasis: "teacher" });
    const retired = await bank({ status: "retired" });

    const all = await call(admin, "GET", `${DRAFTS}?limit=200`, sysAdmin);
    const ids = all.json.items.map((i: { id: string }) => i.id);
    for (const id of [d1, d2, chem, noGround]) assert.ok(ids.includes(id), id);
    for (const id of [approved, book, priv, retired]) assert.ok(!ids.includes(id), id);
    assert.equal(all.json.total, ids.length);
    assert.equal(all.json.openCount, ids.length);

    const item = all.json.items.find((i: { id: string }) => i.id === d1);
    assert.equal(item.lessonId, MATH);
    assert.equal(item.subject, "math");
    assert.ok(item.lessonLabel.ar && item.lessonLabel.en && item.lessonLabel.unitAr);
    assert.deepEqual(item.grounding, { status: "weak", support: 0.2 });
    assert.equal(item.model, "m-1");
    assert.equal(typeof item.marks, "number");
    assert.equal(item.status, "draft");
    assert.equal(item.verification.key.code, "no_key");
    assert.equal(all.json.items.find((i: { id: string }) => i.id === noGround).grounding, null);

    const onlyChem = await call(admin, "GET", `${DRAFTS}?subject=chem`, sysAdmin);
    assert.deepEqual(onlyChem.json.items.map((i: { id: string }) => i.id), [chem]);
    assert.equal(onlyChem.json.openCount, all.json.openCount); // every draft, whatever the filters

    const narrow = await call(admin, "GET", `${DRAFTS}?lessonId=${CHEM}`, sysAdmin);
    assert.equal(narrow.json.total, 1);

    const page = await call(admin, "GET", `${DRAFTS}?limit=1&offset=1`, sysAdmin);
    assert.equal(page.json.items.length, 1);
    assert.equal(page.json.total, all.json.total);

    const appr = await call(admin, "GET", `${DRAFTS}?status=approved`, sysAdmin);
    assert.deepEqual(appr.json.items.map((i: { id: string }) => i.id), [approved]);
    assert.equal(appr.json.openCount, all.json.openCount);

    for (const q of ["status=retired", "subject=physics", "limit=0", "lessonId=L1"]) {
      assert.equal((await call(admin, "GET", `${DRAFTS}?${q}`, sysAdmin)).status, 400, q);
    }
    await db.pool.query(`DELETE FROM bank_questions`);
  });

  it("approve moves only catalog ai_batch drafts, stamps the admin, and never downgrades verified", async () => {
    const draft = await bank({ stem: "مسودة" });
    const verified = await bank({ stem: "محقق", keyBasis: "verified", verification: { key: { code: "verified", verified: true }, grounding: { status: "uncheckable" } } });
    const book = await bank({ origin: "book", status: "draft", keyBasis: "book-key" });
    const priv = await bank({ origin: "saved_from_paper", owner: teacher, status: "draft", keyBasis: "teacher" });
    const retired = await bank({ status: "retired" });
    const approvedAlready = await bank({ status: "approved", keyBasis: "admin_approved_ai" });
    const untouched = [book, priv, retired, approvedAlready];
    const before = await snapshot(untouched);
    const draftVerification = (await rowOf(draft)).verification;

    const res = await call(admin, "POST", APPROVE, sysAdmin, {
      ids: [draft, verified, ...untouched, crypto.randomUUID(), draft.toUpperCase()],
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { requested: 7, approved: 2 }); // 7 distinct ids; the upper-case copy collapsed
    assert.deepEqual(await snapshot(untouched), before);

    const d = await rowOf(draft);
    assert.equal(d.status, "approved");
    assert.equal(d.approved_by, sysAdmin);
    assert.ok(d.approved_at);
    assert.equal(d.key_basis, "admin_approved_ai");
    assert.deepEqual(d.verification, draftVerification);
    const v = await rowOf(verified);
    assert.equal(v.status, "approved");
    assert.equal(v.key_basis, "verified");

    const again = await snapshot([draft, verified]);
    const second = await call(admin, "POST", APPROVE, sysAdmin, { ids: [draft, verified] });
    assert.deepEqual(second.json, { requested: 2, approved: 0 });
    assert.deepEqual(await snapshot([draft, verified]), again); // updated_at included

    for (const bad of [{ ids: [] }, { ids: Array.from({ length: 201 }, () => crypto.randomUUID()) }, { ids: ["nope"] }, {}]) {
      const r = await call(admin, "POST", APPROVE, sysAdmin, bad);
      assert.equal(r.status, 400);
      assert.equal(r.json.code, "invalid_ids");
    }
    await db.pool.query(`DELETE FROM bank_questions`);
  });

  it("retire is soft: private and already-retired rows and unknown ids are untouched, a copy on a paper is unchanged", async () => {
    const draft = await bank();
    const approved = await bank({ status: "approved", keyBasis: "admin_approved_ai" });
    const book = await bank({ origin: "book", status: "approved", keyBasis: "book-key" });
    const priv = await bank({ origin: "saved_from_paper", owner: teacher, status: "approved", keyBasis: "teacher" });
    const retired = await bank({ status: "retired" });

    // a teacher's evaluation already holds a copy of the approved question
    const ev = (await db.pool.query<{ id: string }>(
      `INSERT INTO evaluations (teacher_id, grade_id, subject_id, book_id, lesson_id, objective_ids, status)
       VALUES ($1, 'grade-10', 'mathematics', 'book-1', $2, '[]'::jsonb, 'published') RETURNING id`,
      [teacher, MATH],
    )).rows[0]!.id;
    await db.pool.query(
      `INSERT INTO evaluation_questions (evaluation_id, order_index, type, body, expected_answer, objective_id,
         competency_key, difficulty, marks, grading_mode, source)
       VALUES ($1, 0, 'true_false', '{"statement":"copy"}'::jsonb, '{"value":true}'::jsonb, 'obj-1', 'knowledge', 'standard', '1', 'deterministic', 'ai')`,
      [ev],
    );
    const copyBefore = (await db.pool.query(`SELECT to_jsonb(q) r FROM evaluation_questions q WHERE evaluation_id=$1`, [ev])).rows;
    const skipped = [priv, retired];
    const skippedBefore = await snapshot(skipped);

    const res = await call(admin, "POST", RETIRE, sysAdmin, { ids: [draft, approved, book, priv, retired, crypto.randomUUID()] });
    assert.deepEqual(res.json, { requested: 6, retired: 3 }); // a catalog book row is retired too: documented, the screen lists only ai_batch
    for (const id of [draft, approved, book]) assert.equal((await rowOf(id)).status, "retired");
    assert.deepEqual(await snapshot(skipped), skippedBefore);
    assert.deepEqual((await db.pool.query(`SELECT to_jsonb(q) r FROM evaluation_questions q WHERE evaluation_id=$1`, [ev])).rows, copyBefore);

    assert.deepEqual((await call(admin, "POST", RETIRE, sysAdmin, { ids: [draft] })).json, { requested: 1, retired: 0 });
    assert.equal((await call(admin, "POST", RETIRE, sysAdmin, { ids: [] })).status, 400);

    // a retired stem keeps its slot: the same stem cannot be inserted again
    const r = await rowOf(draft);
    const again = await db.pool.query(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, status, origin, origin_ref, stem_hash)
       VALUES (NULL,'catalog',$1,'true_false','{}','{}','ai_unchecked','draft','ai_batch','another-ref',$2) ON CONFLICT DO NOTHING RETURNING id`,
      [r.lesson_id, r.stem_hash],
    );
    assert.equal(again.rowCount, 0);
    await db.pool.query(`DELETE FROM evaluation_questions; DELETE FROM evaluations; DELETE FROM bank_questions`);
  });

  for (const [label, server] of [["RLS on", () => on], ["RLS off", () => noRls]] as const) {
    it(`a teacher sees an AI row only while it is approved (${label})`, async () => {
      const id = await bank({ lesson: MATH, status: "draft", stem: `ظهور ${label}` });
      const list = async () =>
        (await call(server(), "GET", `/question-bank/questions?lessonId=${MATH}`, teacher)).json.items as Array<Record<string, unknown>>;
      assert.ok(!(await list()).some(i => i["id"] === id), "draft is invisible");
      await call(admin, "POST", APPROVE, sysAdmin, { ids: [id] });
      const seen = (await list()).find(i => i["id"] === id)!;
      assert.ok(seen, "approved is visible");
      assert.equal(seen["keyBasis"], "admin_approved_ai");
      assert.equal(seen["origin"], "ai_batch");
      assert.equal(seen["mine"], false);
      assert.ok(!JSON.stringify(seen).includes(sysAdmin), "no approver identity");
      assert.ok(!("ownerId" in seen) && !("approvedBy" in seen));
      await call(admin, "POST", RETIRE, sysAdmin, { ids: [id] });
      assert.ok(!(await list()).some(i => i["id"] === id), "retired is invisible");
    });
  }

  it("a teacher cannot create a catalog AI row, nor patch or delete one", async () => {
    const approved = await bank({ status: "approved", keyBasis: "admin_approved_ai" });
    const before = (await db.pool.query(`SELECT count(*)::int n FROM bank_questions WHERE origin='ai_batch'`)).rows[0].n;
    const res = await call(on, "POST", "/question-bank/questions", teacher, {
      lessonId: MATH, origin: "ai_batch",
      question: { type: "true_false", body: { statement: "عبارة من المعلم" }, expectedAnswer: { value: true } },
    });
    assert.ok(res.status === 201 || res.status === 200 || res.status === 400, res.text);
    const after = (await db.pool.query(`SELECT count(*)::int n FROM bank_questions WHERE origin='ai_batch'`)).rows[0].n;
    assert.equal(after, before, "no ai_batch row can be made through the teacher route");
    if (res.status < 300) {
      const made = (await db.pool.query(`SELECT origin, owner_id, visibility FROM bank_questions WHERE body->>'statement'='عبارة من المعلم'`)).rows;
      assert.deepEqual(made, [{ origin: "saved_from_paper", owner_id: teacher, visibility: "private" }]);
    }
    const snap = await snapshot([approved]);
    assert.equal((await call(on, "PATCH", `/question-bank/questions/${approved}`, teacher, { marks: 5 })).status, 404);
    assert.equal((await call(on, "DELETE", `/question-bank/questions/${approved}`, teacher2)).status, 404);
    assert.deepEqual(await snapshot([approved]), snap);
  });
});
