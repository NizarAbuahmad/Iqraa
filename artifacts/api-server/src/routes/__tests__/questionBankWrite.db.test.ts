/**
 * The question bank's write routes (save, edit, retire), against a real database and the built bundle.
 * save.ts imports `@workspace/db`, so `node --test` cannot load it: this file is its only runtime test.
 *
 * What it guards: the key basis is the server's alone (only the caller's OWN stored verifier result makes
 * `verified`; nothing a client sends does), another teacher's question is 404 exactly like a missing one,
 * a stem saved twice is one row (also when two saves race, and whichever path saved it), a retired stem
 * saved again comes back, and edit/retire reach only the caller's own live private rows. Row-level
 * security is enforced on the main server; a second server with it off checks the explicit owner filters.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

const SYMPY_OK = { verified: true, code: "verified", source: "sympy" };

const mc = (stem: string) => ({
  type: "multiple_choice",
  body: {
    stem,
    options: [
      { id: "a", text: "4" },
      { id: "b", text: "5" },
      { id: "c", text: "6" },
    ],
  },
  expectedAnswer: { optionIds: ["a"] },
});

const problem = {
  type: "problem_solving",
  body: { prompt: "احسب مساحة الحقل", scenario: "حقل مستطيل طوله 20 م وعرضه 15 م" },
  expectedAnswer: { modelAnswer: "300 م²", keyConcepts: ["المساحة"] },
  rubric: { criteria: [{ name: "الحل", marks: 2 }] },
};

describeDb("the question bank write routes", () => {
  let db: TestDb;
  let on: TestServer;
  let off: TestServer;
  let noRls: TestServer;
  let parent: string;

  const user = async (role = "teacher") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;

  /** One evaluation owned by `teacher` with one question in it; returns the question's id. */
  const evq = async (
    teacher: string,
    q: { type: string; body: unknown; expectedAnswer: unknown; rubric?: unknown },
    o: {
      source?: string;
      verification?: unknown;
      aiMetadata?: unknown;
      deleted?: boolean;
      marks?: string;
      gradingMode?: string;
    } = {},
  ) => {
    const ev = await db.pool.query<{ id: string }>(
      `INSERT INTO evaluations (teacher_id, grade_id, subject_id, book_id, lesson_id)
       VALUES ($1, 'grade-10', 'mathematics', 'book-1', 'L1') RETURNING id`,
      [teacher],
    );
    const res = await db.pool.query<{ id: string }>(
      `INSERT INTO evaluation_questions (evaluation_id, type, body, expected_answer, rubric, objective_id,
         competency_key, difficulty, marks, grading_mode, source, ai_metadata, verification, deleted_at)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, 'obj-7', 'application', 'advanced', $6, $7, $8,
         $9::jsonb, $10::jsonb, $11) RETURNING id`,
      [
        ev.rows[0]!.id,
        q.type,
        JSON.stringify(q.body),
        JSON.stringify(q.expectedAnswer),
        q.rubric === undefined ? null : JSON.stringify(q.rubric),
        o.marks ?? "3",
        o.gradingMode ?? "deterministic",
        o.source ?? "ai",
        o.aiMetadata === undefined ? null : JSON.stringify(o.aiMetadata),
        o.verification === undefined ? null : JSON.stringify(o.verification),
        o.deleted ? new Date() : null,
      ],
    );
    return res.rows[0]!.id;
  };

  const stored = async (id: string) =>
    (await db.pool.query(`SELECT * FROM bank_questions WHERE id = $1`, [id])).rows[0];
  const count = async () => (await db.pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM bank_questions`)).rows[0]!.n;
  const save = (server: TestServer, who: string, body: unknown) => call(server, "POST", "/question-bank/questions", who, body);
  const catalogRow = async (stem: string) =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, difficulty,
           key_basis, status, origin, stem_hash)
         VALUES (NULL, 'catalog', 'L1', 'short_answer', $1::jsonb, '{}'::jsonb, 'standard', 'book-key',
           'approved', 'book', $2) RETURNING id`,
        [JSON.stringify({ prompt: stem }), crypto.createHash("sha256").update(stem).digest("hex")],
      )
    ).rows[0]!.id;

  before(async () => {
    db = await setupTestDb();
    on = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: "true", RLS_ENFORCE: "on" } });
    noRls = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: "true", RLS_ENFORCE: undefined } });
    off = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: undefined } });
    parent = await user("parent");
  });
  after(async () => {
    await on?.stop();
    await off?.stop();
    await noRls?.stop();
    await db?.drop();
  });

  const ID = "6f1c2a4e-0b7d-4c1e-9a3f-2d5b8e7c6a10";

  describe("guards", () => {
    it("is 401 without a token, 403 for a parent, and 404 for a teacher with the flag off", async () => {
      const t = await user();
      const content = { lessonId: "L1", question: mc("س") };
      assert.equal((await call(off, "POST", "/question-bank/questions", undefined, content)).status, 401);
      assert.equal((await call(off, "PATCH", `/question-bank/questions/${ID}`, undefined, { marks: 2 })).status, 401);
      assert.equal((await call(off, "DELETE", `/question-bank/questions/${ID}`)).status, 401);
      assert.equal((await save(on, parent, content)).status, 403);
      assert.equal((await call(on, "PATCH", `/question-bank/questions/${ID}`, parent, { marks: 2 })).status, 403);
      assert.equal((await call(on, "DELETE", `/question-bank/questions/${ID}`, parent)).status, 403);
      const before = await count();
      assert.equal((await save(off, t, content)).status, 404);
      assert.equal((await call(off, "PATCH", `/question-bank/questions/${ID}`, t, { marks: 2 })).status, 404);
      assert.equal((await call(off, "DELETE", `/question-bank/questions/${ID}`, t)).status, 404);
      assert.equal(await count(), before);
    });

    it("refuses a malformed body before touching the database", async () => {
      const t = await user();
      const eq = await evq(t, mc("سؤال الشكل"));
      for (const body of [
        { evaluationQuestionId: "not-a-uuid", lessonId: "L1" },
        { evaluationQuestionId: eq },
        { evaluationQuestionId: eq, lessonId: "" },
        { evaluationQuestionId: eq, lessonId: "a".repeat(101) },
        { lessonId: "L1" },
        { lessonId: 5, question: mc("x") },
      ]) {
        const res = await save(on, t, body);
        assert.equal(res.status, 400, JSON.stringify(body));
        assert.equal(res.json.code, "invalid_request");
      }
      assert.equal((await call(on, "PATCH", "/question-bank/questions/nope", t, { marks: 2 })).status, 404);
      assert.equal((await call(on, "DELETE", "/question-bank/questions/nope", t)).status, 404);
    });

    it("has a per-teacher write limit of 60 a minute", async () => {
      const t = await user();
      let last = 0;
      for (let i = 0; i < 61; i++) last = (await call(on, "DELETE", `/question-bank/questions/${ID}`, t)).status;
      assert.equal(last, 429);
      // Another teacher has a bucket of their own.
      assert.equal((await call(on, "DELETE", `/question-bank/questions/${ID}`, await user())).status, 404);
    });
  });

  describe("saving an evaluation question", () => {
    it("stores the caller's private, approved copy, verified only by the stored verifier result", async () => {
      const a = await user();
      const eqId = await evq(a, mc("ما ناتج 2+2؟"), { verification: SYMPY_OK, marks: "3", gradingMode: "deterministic" });
      const res = await save(on, a, { evaluationQuestionId: eqId, lessonId: "L1" });
      assert.equal(res.status, 201, res.text);
      assert.equal(res.json.created, true);
      assert.equal(res.json.item.keyBasis, "verified");
      assert.equal(res.json.item.mine, true);
      assert.equal("ownerId" in res.json.item, false);
      const row = await stored(res.json.item.id);
      assert.equal(row.owner_id, a);
      assert.equal(row.visibility, "private");
      assert.equal(row.status, "approved");
      assert.equal(row.origin, "saved_from_paper");
      assert.equal(row.origin_ref, eqId);
      assert.equal(row.key_basis, "verified");
      assert.deepEqual(row.verification, { fromEvaluationQuestionId: eqId, evaluationVerification: SYMPY_OK });
      assert.equal(row.objective_id, "obj-7");
      assert.equal(row.competency_key, "application");
      assert.equal(row.grading_mode, "deterministic");
      assert.equal(row.difficulty, "advanced");
      assert.equal(Number(row.marks), 3);
      assert.equal(row.lesson_id, "L1");
      assert.deepEqual(row.expected_answer, { optionIds: ["a"] });

      const again = await save(on, a, { evaluationQuestionId: eqId, lessonId: "L1" });
      assert.equal(again.status, 200, again.text);
      assert.equal(again.json.created, false);
      assert.equal(again.json.item.id, res.json.item.id);
    });

    it("takes the key basis from the stored question's source", async () => {
      const a = await user();
      const cases: [string, Parameters<typeof evq>[2], string][] = [
        ["no verification", { source: "ai" }, "ai_unchecked"],
        ["a failed check", { source: "ai", verification: { verified: false, code: "answer_mismatch" } }, "ai_unchecked"],
        ["an edited key", { source: "ai_edited", verification: SYMPY_OK }, "ai_unchecked"],
        ["the teacher's own", { source: "teacher" }, "teacher"],
        ["a computed book item", { source: "ai", aiMetadata: { generator: "book", bookStatus: "computed" } }, "computed"],
      ];
      for (const [stem, o, want] of cases) {
        const eqId = await evq(a, mc(stem), o);
        const res = await save(on, a, { evaluationQuestionId: eqId, lessonId: "L1" });
        assert.equal(res.status, 201, `${stem}: ${res.text}`);
        assert.equal((await stored(res.json.item.id)).key_basis, want, stem);
      }
    });

    it("is 404, identically, for another teacher's, a missing or a deleted question, and inserts nothing", async () => {
      const a = await user();
      const b = await user();
      const theirs = await evq(a, mc("سؤال المعلم أ"), { verification: SYMPY_OK });
      const deleted = await evq(b, mc("سؤال محذوف"), { deleted: true });
      const before = await count();
      const bodies: string[] = [];
      for (const server of [on, noRls]) {
        for (const id of [theirs, crypto.randomUUID(), deleted]) {
          const res = await save(server, b, { evaluationQuestionId: id, lessonId: "L1" });
          assert.equal(res.status, 404, res.text);
          bodies.push(res.text);
        }
      }
      assert.equal(new Set(bodies).size, 1, bodies.join("\n"));
      assert.equal(await count(), before);
    });

    it("refuses a stored question the bank cannot hold, with the rebuild's own code", async () => {
      const a = await user();
      const readAloud = await evq(a, { type: "read_aloud", body: { passage: "نص" }, expectedAnswer: {} });
      const res = await save(on, a, { evaluationQuestionId: readAloud, lessonId: "L1" });
      assert.equal(res.status, 400, res.text);
      assert.equal(res.json.code, "type_not_supported");
    });

    it("ignores every server-owned key the client adds", async () => {
      const a = await user();
      const b = await user();
      const eqId = await evq(a, mc("مفاتيح زائدة"), { source: "ai" });
      const res = await save(on, a, {
        evaluationQuestionId: eqId,
        lessonId: "L1",
        key_basis: "verified",
        keyBasis: "verified",
        verification: SYMPY_OK,
        status: "draft",
        visibility: "catalog",
        ownerId: b,
        owner_id: b,
        origin: "book",
        stemHash: "x",
      });
      assert.equal(res.status, 201, res.text);
      const row = await stored(res.json.item.id);
      assert.equal(row.key_basis, "ai_unchecked");
      assert.equal(row.status, "approved");
      assert.equal(row.visibility, "private");
      assert.equal(row.owner_id, a);
      assert.equal(row.origin, "saved_from_paper");
      assert.deepEqual(row.verification, { fromEvaluationQuestionId: eqId, evaluationVerification: null });
    });
  });

  describe("saving content", () => {
    it("is teacher only when typed, ai_unchecked otherwise, and never verified whatever it claims", async () => {
      const a = await user();
      const b = await user();
      const sneaky = {
        key_basis: "verified",
        keyBasis: "verified",
        verification: SYMPY_OK,
        status: "draft",
        visibility: "catalog",
        ownerId: b,
        objectiveId: "obj-1",
        competencyKey: "knowledge",
      };
      const typed = await save(on, a, { lessonId: "L1", origin: "typed", question: mc("مكتوب"), ...sneaky });
      assert.equal(typed.status, 201, typed.text);
      const fromPaper = await save(on, a, { lessonId: "L1", origin: "saved_from_paper", question: mc("من ورقة"), ...sneaky });
      const noOrigin = await save(on, a, { lessonId: "L1", question: mc("بلا مصدر"), ...sneaky });
      const book = await save(on, a, { lessonId: "L1", origin: "book", question: mc("كتاب"), ...sneaky });
      const want: [typeof typed, string, string][] = [
        [typed, "teacher", "typed"],
        [fromPaper, "ai_unchecked", "saved_from_paper"],
        [noOrigin, "ai_unchecked", "saved_from_paper"],
        [book, "ai_unchecked", "saved_from_paper"],
      ];
      for (const [res, basis, origin] of want) {
        assert.equal(res.status, 201, res.text);
        const row = await stored(res.json.item.id);
        assert.equal(row.key_basis, basis);
        assert.equal(row.origin, origin);
        assert.equal(row.owner_id, a);
        assert.equal(row.visibility, "private");
        assert.equal(row.status, "approved");
        assert.equal(row.verification, null);
        assert.equal(row.objective_id, null);
        assert.equal(row.competency_key, null);
        assert.equal(row.origin_ref, null);
      }
    });

    it("refuses an unsupported type and an oversize question", async () => {
      const a = await user();
      const before = await count();
      for (const type of ["read_aloud", "dictation"]) {
        const res = await save(on, a, { lessonId: "L1", question: { type, body: { passage: "نص" } } });
        assert.equal(res.status, 400, res.text);
        assert.equal(res.json.code, "type_not_supported");
      }
      const big = await save(on, a, { lessonId: "L1", question: mc("س".repeat(4001)) });
      assert.equal(big.status, 400, big.text);
      assert.equal(big.json.code, "too_large");
      const broken = await save(on, a, { lessonId: "L1", question: { type: "multiple_choice", body: { stem: "س" } } });
      assert.equal(broken.status, 400, broken.text);
      assert.equal(broken.json.code, "invalid_question");
      assert.equal(await count(), before);
    });
  });

  describe("duplicates", () => {
    it("is one row per owner, lesson and stem", async () => {
      const a = await user();
      const b = await user();
      const first = await save(on, a, { lessonId: "L1", origin: "typed", question: mc("مكرر") });
      assert.equal(first.status, 201);
      // Different spacing and case: the same stem.
      const same = await save(on, a, { lessonId: "L1", origin: "typed", question: mc("  مكرر ") });
      assert.equal(same.status, 200, same.text);
      assert.equal(same.json.created, false);
      assert.equal(same.json.item.id, first.json.item.id);
      const otherLesson = await save(on, a, { lessonId: "L2", origin: "typed", question: mc("مكرر") });
      assert.equal(otherLesson.status, 201);
      assert.notEqual(otherLesson.json.item.id, first.json.item.id);
      const otherOwner = await save(on, b, { lessonId: "L1", origin: "typed", question: mc("مكرر") });
      assert.equal(otherOwner.status, 201);
      assert.notEqual(otherOwner.json.item.id, first.json.item.id);
    });

    it("two saves racing make one row, one created and one existing, and no 500", async () => {
      const a = await user();
      const body = { lessonId: "L1", origin: "typed", question: mc("سباق") };
      const [x, y] = await Promise.all([save(on, a, body), save(on, a, body)]);
      assert.deepEqual([x.status, y.status].sort(), [200, 201], `${x.text}\n${y.text}`);
      assert.equal(x.json.item.id, y.json.item.id);
      assert.deepEqual([x.json.created, y.json.created].sort(), [false, true]);
    });

    it("the same problem saved from a paper and as content is one row", async () => {
      const a = await user();
      const eqId = await evq(a, problem, { gradingMode: "ai_rubric" });
      const fromPaper = await save(on, a, { evaluationQuestionId: eqId, lessonId: "L1" });
      assert.equal(fromPaper.status, 201, fromPaper.text);
      const asContent = await save(on, a, { lessonId: "L1", question: { ...problem, marks: 3 } });
      assert.equal(asContent.status, 200, asContent.text);
      assert.equal(asContent.json.item.id, fromPaper.json.item.id);
    });

    it("never overwrites a live duplicate", async () => {
      const a = await user();
      const typed = await save(on, a, { lessonId: "L1", origin: "typed", question: mc("حي") });
      const eqId = await evq(a, { ...mc("حي"), expectedAnswer: { optionIds: ["b"] } }, { verification: SYMPY_OK });
      const res = await save(on, a, { evaluationQuestionId: eqId, lessonId: "L1" });
      assert.equal(res.status, 200, res.text);
      assert.equal(res.json.created, false);
      assert.equal(res.json.item.id, typed.json.item.id);
      const row = await stored(typed.json.item.id);
      assert.equal(row.key_basis, "teacher");
      assert.deepEqual(row.expected_answer, { optionIds: ["a"] });
      assert.equal(row.origin, "typed");
    });

    it("brings back a stem the teacher retired, with the new save's content and key basis", async () => {
      const a = await user();
      const typed = await save(on, a, { lessonId: "L1", origin: "typed", question: mc("متقاعد") });
      assert.equal((await call(on, "DELETE", `/question-bank/questions/${typed.json.item.id}`, a)).status, 204);
      const eqId = await evq(a, { ...mc("متقاعد"), expectedAnswer: { optionIds: ["c"] } }, { verification: SYMPY_OK });
      const res = await save(on, a, { evaluationQuestionId: eqId, lessonId: "L1" });
      assert.equal(res.status, 201, res.text);
      assert.equal(res.json.created, true);
      assert.equal(res.json.item.id, typed.json.item.id);
      const row = await stored(typed.json.item.id);
      assert.equal(row.status, "approved");
      assert.equal(row.key_basis, "verified");
      assert.deepEqual(row.expected_answer, { optionIds: ["c"] });
      assert.equal(row.origin, "saved_from_paper");
      assert.equal(row.origin_ref, eqId);
      assert.equal(row.objective_id, "obj-7");
      assert.equal(Number(row.marks), 3);
      assert.deepEqual(row.verification, { fromEvaluationQuestionId: eqId, evaluationVerification: SYMPY_OK });
      const listed = await call(on, "GET", "/question-bank/questions?lessonId=L1&scope=mine", a);
      assert.deepEqual(listed.json.items.map((i: { id: string }) => i.id), [typed.json.item.id]);
      // And it can be edited again.
      assert.equal((await call(on, "PATCH", `/question-bank/questions/${typed.json.item.id}`, a, { marks: 2 })).status, 200);
    });
  });

  describe("drawings", () => {
    const line = (to: number) => ({
      kind: "number-line",
      from: 0,
      to,
      step: 1,
      labels: "ends",
      points: [{ at: 3, show: "unknown", letter: "?" }],
    });
    const withVisual = (visual: unknown) => ({ ...mc("ما العدد المجهول؟"), body: { ...mc("ما العدد المجهول؟").body, visual } });

    it("keeps a stored drawing the gate accepts, and a different drawing under the same stem is another row", async () => {
      const a = await user();
      const first = await save(on, a, { evaluationQuestionId: await evq(a, withVisual(line(10)), { verification: SYMPY_OK }), lessonId: "L1" });
      assert.equal(first.status, 201, first.text);
      const row = await stored(first.json.item.id);
      assert.deepEqual(row.body.visual, line(10));
      assert.equal(row.key_basis, "verified");
      assert.deepEqual(first.json.item.body.visual, line(10));

      const other = await save(on, a, { evaluationQuestionId: await evq(a, withVisual(line(20)), { verification: SYMPY_OK }), lessonId: "L1" });
      assert.equal(other.status, 201, other.text);
      assert.notEqual(other.json.item.id, first.json.item.id);

      const same = await save(on, a, { evaluationQuestionId: await evq(a, withVisual(line(10))), lessonId: "L1" });
      assert.equal(same.status, 200, same.text);
      assert.equal(same.json.item.id, first.json.item.id);

      // The same stem with no drawing is a third question.
      const bare = await save(on, a, { lessonId: "L1", question: mc("ما العدد المجهول؟") });
      assert.equal(bare.status, 201, bare.text);
    });

    it("drops a stored drawing the gate refuses, and the key it was checked against stops claiming verified", async () => {
      const a = await user();
      const res = await save(on, a, {
        evaluationQuestionId: await evq(a, withVisual({ kind: "number-line", from: 0, to: 0 }), { verification: SYMPY_OK }),
        lessonId: "L1",
      });
      assert.equal(res.status, 201, res.text);
      const row = await stored(res.json.item.id);
      assert.equal("visual" in row.body, false);
      assert.equal(row.key_basis, "ai_unchecked");
      const book = await save(on, a, {
        evaluationQuestionId: await evq(a, { ...withVisual({ kind: "nope" }), body: { ...withVisual({ kind: "nope" }).body, stem: "كتاب بشكل" } }, {
          aiMetadata: { generator: "book", bookStatus: "computed" },
        }),
        lessonId: "L1",
      });
      assert.equal(book.status, 201, book.text);
      assert.equal((await stored(book.json.item.id)).key_basis, "ai_unchecked");
    });

    it("never takes a drawing from a client's content", async () => {
      const a = await user();
      const res = await save(on, a, { lessonId: "L1", origin: "typed", question: { ...withVisual(line(10)), body: { ...withVisual(line(10)).body, stem: "شكل من العميل" } } });
      assert.equal(res.status, 201, res.text);
      assert.equal("visual" in (await stored(res.json.item.id)).body, false);
    });

    it("a copy back onto a paper carries the drawing", async () => {
      const a = await user();
      const saved = await save(on, a, {
        evaluationQuestionId: await evq(a, { ...withVisual(line(10)), body: { ...withVisual(line(10)).body, stem: "انسخ الشكل" } }),
        lessonId: "L1",
      });
      assert.equal(saved.status, 201, saved.text);
      const ev = (
        await db.pool.query<{ id: string }>(
          `INSERT INTO evaluations (teacher_id, grade_id, subject_id, book_id, lesson_id, objective_ids)
           VALUES ($1, 'grade-10', 'mathematics', 'book-1', 'L1', '["obj-7"]'::jsonb) RETURNING id`,
          [a],
        )
      ).rows[0]!.id;
      const copied = await call(on, "POST", `/evaluations/${ev}/questions/from-bank`, a, { bankQuestionIds: [saved.json.item.id] });
      assert.equal(copied.status, 201, copied.text);
      const q = (await db.pool.query(`SELECT body FROM evaluation_questions WHERE evaluation_id = $1`, [ev])).rows[0];
      assert.deepEqual(q.body.visual, line(10));
    });
  });

  describe("editing and retiring", () => {
    it("edits only the four metadata fields of the caller's own row", async () => {
      const a = await user();
      const saved = await save(on, a, { lessonId: "L1", origin: "typed", question: mc("تعديل") });
      const id = saved.json.item.id;
      const res = await call(on, "PATCH", `/question-bank/questions/${id}`, a, {
        difficulty: "basic",
        marks: 4.5,
        objectiveId: "obj-2",
        competencyKey: "understanding",
        keyBasis: "verified",
        key_basis: "verified",
        status: "draft",
        body: { stem: "مختلف" },
      });
      assert.equal(res.status, 200, res.text);
      assert.equal(res.json.item.difficulty, "basic");
      assert.equal(res.json.item.marks, 4.5);
      const row = await stored(id);
      assert.equal(row.objective_id, "obj-2");
      assert.equal(row.competency_key, "understanding");
      assert.equal(row.key_basis, "teacher");
      assert.equal(row.status, "approved");
      assert.equal(row.body.stem, "تعديل");
      const listed = await call(on, "GET", "/question-bank/questions?lessonId=L1&scope=mine", a);
      assert.equal(listed.json.items[0].difficulty, "basic");
      assert.equal(listed.json.items[0].marks, 4.5);
      const cleared = await call(on, "PATCH", `/question-bank/questions/${id}`, a, { objectiveId: null, competencyKey: null });
      assert.equal(cleared.status, 200, cleared.text);
      assert.equal((await stored(id)).objective_id, null);
    });

    it("is 400 for nothing to change or a bad value, and changes nothing", async () => {
      const a = await user();
      const saved = await save(on, a, { lessonId: "L1", origin: "typed", question: mc("قيم سيئة") });
      const id = saved.json.item.id;
      for (const body of [{}, { keyBasis: "verified" }, { marks: 0 }, { marks: 21 }, { marks: "2" }, { difficulty: "hard" }, { competencyKey: "x" }]) {
        const res = await call(on, "PATCH", `/question-bank/questions/${id}`, a, body);
        assert.equal(res.status, 400, JSON.stringify(body));
      }
      const row = await stored(id);
      assert.equal(Number(row.marks), 1);
      assert.equal(row.difficulty, "standard");
    });

    it("is 404 for another teacher's, a retired or a catalog row, and leaves them unchanged", async () => {
      const a = await user();
      const b = await user();
      const theirs = (await save(on, b, { lessonId: "L1", origin: "typed", question: mc("ملك ب") })).json.item.id;
      const retired = (await save(on, a, { lessonId: "L1", origin: "typed", question: mc("متقاعد أ") })).json.item.id;
      assert.equal((await call(on, "DELETE", `/question-bank/questions/${retired}`, a)).status, 204);
      const catalog = await catalogRow(`كتالوج ${crypto.randomUUID()}`);
      for (const server of [on, noRls]) {
        for (const id of [theirs, retired, catalog, crypto.randomUUID()]) {
          const patch = await call(server, "PATCH", `/question-bank/questions/${id}`, a, { marks: 7 });
          assert.equal(patch.status, 404, patch.text);
        }
        for (const id of [theirs, catalog]) {
          assert.equal((await call(server, "DELETE", `/question-bank/questions/${id}`, a)).status, 404);
        }
      }
      // Checked through the owner connection, which sees every row.
      const t = await stored(theirs);
      assert.equal(Number(t.marks), 1);
      assert.equal(t.status, "approved");
      assert.equal(Number((await stored(retired)).marks), 1);
      const c = await stored(catalog);
      assert.equal(c.status, "approved");
      assert.equal(Number(c.marks), 1);
    });

    it("retires the caller's own row once: gone from the list, and a second retire is 404", async () => {
      const a = await user();
      const id = (await save(on, a, { lessonId: "L1", origin: "typed", question: mc("للحذف") })).json.item.id;
      const del = await call(on, "DELETE", `/question-bank/questions/${id}`, a);
      assert.equal(del.status, 204);
      assert.equal(del.text, "");
      const listed = await call(on, "GET", "/question-bank/questions?lessonId=L1", a);
      assert.equal(listed.json.items.some((i: { id: string }) => i.id === id), false);
      assert.equal((await stored(id)).status, "retired");
      assert.equal((await call(on, "DELETE", `/question-bank/questions/${id}`, a)).status, 404);
    });
  });
});
