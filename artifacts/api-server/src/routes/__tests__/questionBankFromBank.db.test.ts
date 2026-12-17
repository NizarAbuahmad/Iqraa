/**
 * `POST /evaluations/:id/questions/from-bank`: copying bank questions onto a draft paper, against a real
 * database and the built bundle (the route reads the bank through `@workspace/db`).
 *
 * What it guards: only bank rows the caller may see (approved catalog, their own live rows) are copied,
 * and one they may not see is 404 for the whole request with nothing inserted; the copy is the teacher's,
 * appended in the order asked for, and keeps a book question's item id; only the caller's own draft takes
 * it; the 50-question cap counts what is asked for. Row-level security is on for the main server; a second
 * server with it off checks the explicit visibility filter.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("copying bank questions into an evaluation", () => {
  let db: TestDb;
  let on: TestServer;
  let off: TestServer;
  let noRls: TestServer;

  const user = async () =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', 'teacher', $1, true) RETURNING id`,
        [`${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;

  /** A draft (or `status`) evaluation over obj-1 and obj-2 holding `existing` questions at 0..n-1. */
  const evaluation = async (teacher: string, existing = 0, status = "draft") => {
    const ev = await db.pool.query<{ id: string }>(
      `INSERT INTO evaluations (teacher_id, grade_id, subject_id, book_id, lesson_id, objective_ids, status)
       VALUES ($1, 'grade-10', 'mathematics', 'book-1', 'L1', '["obj-1","obj-2"]'::jsonb, $2) RETURNING id`,
      [teacher, status],
    );
    const id = ev.rows[0]!.id;
    for (let i = 0; i < existing; i++) {
      await db.pool.query(
        `INSERT INTO evaluation_questions (evaluation_id, order_index, type, body, expected_answer, objective_id,
           competency_key, difficulty, marks, grading_mode, source)
         VALUES ($1, $2, 'open_ended', '{}'::jsonb, '{}'::jsonb, 'obj-1', 'knowledge', 'standard', '1', 'manual', 'teacher')`,
        [id, i],
      );
    }
    return id;
  };

  const bankRow = async (o: {
    owner?: string | null;
    origin?: string;
    status?: string;
    stem?: string;
    marks?: string;
    keyBasis?: string;
    verification?: unknown;
    objectiveId?: string | null;
    competencyKey?: string | null;
  }) => {
    const stem = o.stem ?? `سؤال ${crypto.randomUUID()}`;
    const catalog = o.owner == null;
    const res = await db.pool.query<{ id: string }>(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, difficulty, marks,
         grading_mode, objective_id, competency_key, key_basis, verification, status, origin, origin_ref, stem_hash)
       VALUES ($1, $2, 'L1', 'short_answer', $3::jsonb, $4::jsonb, 'standard', $5, 'math_equivalence', $6, $7, $8,
         $9::jsonb, $10, $11, $12, $13) RETURNING id`,
      [
        o.owner ?? null,
        catalog ? "catalog" : "private",
        JSON.stringify({ prompt: stem }),
        JSON.stringify({ modelAnswer: "3", keyConcepts: ["3"] }),
        o.marks ?? "1",
        o.objectiveId === undefined ? "obj-1" : o.objectiveId,
        o.competencyKey === undefined ? "application" : o.competencyKey,
        o.keyBasis ?? (catalog ? "computed" : "teacher"),
        o.verification === undefined ? null : JSON.stringify(o.verification),
        o.status ?? "approved",
        o.origin ?? (catalog ? "book" : "typed"),
        catalog ? crypto.randomUUID() : null,
        crypto.createHash("sha256").update(stem).digest("hex"),
      ],
    );
    return res.rows[0]!.id;
  };

  const bookRow = (itemId: string, marks = "1") =>
    bankRow({
      owner: null,
      marks,
      verification: {
        bookItemId: itemId,
        bookStatus: "computed",
        citationAr: "كتاب الطالب ص ٧٧، س ١٥",
        citationEn: "Student book p.77 #15",
        labelAr: "الحل محسوب من نص السؤال",
        labelEn: "Key computed from the question",
      },
    });

  const live = async (evaluationId: string) =>
    (
      await db.pool.query(
        `SELECT * FROM evaluation_questions WHERE evaluation_id = $1 AND deleted_at IS NULL ORDER BY order_index`,
        [evaluationId],
      )
    ).rows;
  const questionCount = async () =>
    (await db.pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM evaluation_questions`)).rows[0]!.n;
  const copy = (server: TestServer, who: string, evaluationId: string, body: unknown) =>
    call(server, "POST", `/evaluations/${evaluationId}/questions/from-bank`, who, body);

  before(async () => {
    db = await setupTestDb();
    on = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: "true", RLS_ENFORCE: "on" } });
    noRls = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: "true", RLS_ENFORCE: undefined } });
    off = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: undefined } });
  });
  after(async () => {
    await on?.stop();
    await off?.stop();
    await noRls?.stop();
    await db?.drop();
  });

  it("appends two catalog book questions and one of the caller's own, in the order asked, as the teacher's", async () => {
    const a = await user();
    const ev = await evaluation(a, 2);
    const book1 = await bookRow("g10-u6l2-t15", "2");
    const own = await bankRow({ owner: a, marks: "3", competencyKey: null, objectiveId: "obj-9" });
    const book2 = await bookRow("g10-u6l2-t16");

    const res = await copy(on, a, ev, {
      bankQuestionIds: [book1, own, book2],
      objectiveId: "obj-2",
      competencyKey: "critical_thinking",
    });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.json.created.length, 3);
    assert.equal(res.json.totalMarks, 2 + 2 + 3 + 1);

    const rows = await live(ev);
    assert.equal(rows.length, 5);
    assert.deepEqual(rows.map(r => r.order_index), [0, 1, 2, 3, 4]);
    const copied = rows.slice(2);
    assert.deepEqual(copied.map(r => r.ai_metadata.bankQuestionId), [book1, own, book2]);
    assert.deepEqual(res.json.created.map((q: { id: string }) => q.id), copied.map(r => r.id));
    for (const r of copied) {
      assert.equal(r.source, "teacher");
      assert.equal(r.verification, null);
      // The registry's mode for a short answer, never the bank's math_equivalence.
      assert.notEqual(r.grading_mode, "math_equivalence");
      assert.ok(r.rubric, "a short answer with no rubric gets one");
    }
    assert.equal(copied[0].ai_metadata.generator, "book");
    assert.equal(copied[0].ai_metadata.bookItemId, "g10-u6l2-t15");
    assert.equal(copied[0].ai_metadata.bookCitationAr, "كتاب الطالب ص ٧٧، س ١٥");
    assert.equal(copied[2].ai_metadata.bookItemId, "g10-u6l2-t16");
    assert.equal(copied[1].ai_metadata.generator, "bank");
    assert.equal(copied[1].ai_metadata.bookItemId, undefined);
    // The own row's objective was outside the paper and its competency unset: the request's fill in.
    assert.equal(copied[1].objective_id, "obj-2");
    assert.equal(copied[1].competency_key, "critical_thinking");
    assert.equal(copied[0].objective_id, "obj-1");
    assert.equal(copied[0].competency_key, "application");
    assert.equal(Number(copied[1].marks), 3);

    const stored = await db.pool.query(`SELECT total_marks FROM evaluations WHERE id = $1`, [ev]);
    assert.equal(Number(stored.rows[0].total_marks), 8);
  });

  it("is 404 for another teacher's evaluation, and inserts nothing", async () => {
    const a = await user();
    const b = await user();
    const theirs = await evaluation(b);
    const book = await bookRow("g10-x1");
    const before = await questionCount();
    const res = await copy(on, a, theirs, { bankQuestionIds: [book] });
    assert.equal(res.status, 404, res.text);
    assert.equal(await questionCount(), before);
  });

  it("is 409 for a published evaluation", async () => {
    const a = await user();
    const ev = await evaluation(a, 0, "published");
    const res = await copy(on, a, ev, { bankQuestionIds: [await bookRow("g10-x2")] });
    assert.equal(res.status, 409, res.text);
    assert.equal(res.json.code, "no_longer_draft");
    assert.equal((await live(ev)).length, 0);
  });

  it("is 404 for another teacher's private row or a retired one, with no partial insert", async () => {
    const a = await user();
    const b = await user();
    const ev = await evaluation(a, 1);
    const book = await bookRow("g10-x3");
    const theirs = await bankRow({ owner: b });
    const retired = await bankRow({ owner: a, status: "retired" });
    const before = await questionCount();
    for (const server of [on, noRls]) {
      for (const bad of [theirs, retired, crypto.randomUUID()]) {
        const res = await copy(server, a, ev, { bankQuestionIds: [book, bad] });
        assert.equal(res.status, 404, res.text);
        assert.equal(res.json.code, "bank_question_not_found");
      }
    }
    assert.equal(await questionCount(), before);
    assert.equal((await live(ev)).length, 1);
  });

  it("copies a repeated id once within a request, and again in a later one", async () => {
    const a = await user();
    const ev = await evaluation(a);
    const book = await bookRow("g10-x4");
    const once = await copy(on, a, ev, { bankQuestionIds: [book, book] });
    assert.equal(once.status, 201, once.text);
    assert.equal(once.json.created.length, 1);
    const again = await copy(on, a, ev, { bankQuestionIds: [book] });
    assert.equal(again.status, 201, again.text);
    const rows = await live(ev);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map(r => r.ai_metadata.bankQuestionId), [book, book]);
    assert.deepEqual(rows.map(r => r.order_index), [0, 1]);
  });

  it("refuses a request that would pass 50 questions, and inserts nothing", async () => {
    const a = await user();
    const ev = await evaluation(a, 49);
    const res = await copy(on, a, ev, { bankQuestionIds: [await bookRow("g10-x5"), await bookRow("g10-x6")] });
    assert.equal(res.status, 400, res.text);
    assert.equal((await live(ev)).length, 49);
    const fits = await copy(on, a, ev, { bankQuestionIds: [await bookRow("g10-x7")] });
    assert.equal(fits.status, 201, fits.text);
    assert.equal((await live(ev)).length, 50);
  });

  it("is objective_required / competency_required when a row needs one the request does not give", async () => {
    const a = await user();
    const ev = await evaluation(a);
    const noObjective = await bankRow({ owner: a, objectiveId: null });
    const noCompetency = await bankRow({ owner: a, competencyKey: null });
    const r1 = await copy(on, a, ev, { bankQuestionIds: [noObjective], objectiveId: "obj-9" });
    assert.equal(r1.status, 400, r1.text);
    assert.equal(r1.json.code, "objective_required");
    const r2 = await copy(on, a, ev, { bankQuestionIds: [noCompetency] });
    assert.equal(r2.status, 400, r2.text);
    assert.equal(r2.json.code, "competency_required");
    assert.equal((await live(ev)).length, 0);
  });

  it("refuses a malformed body", async () => {
    const a = await user();
    const ev = await evaluation(a);
    const ids = Array.from({ length: 21 }, () => crypto.randomUUID());
    for (const body of [{}, { bankQuestionIds: [] }, { bankQuestionIds: ["nope"] }, { bankQuestionIds: "x" }, { bankQuestionIds: ids }]) {
      const res = await copy(on, a, ev, body);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.json.code, "invalid_request");
    }
  });

  it("a rewritten copy stops citing the book; a marks-only edit leaves its provenance alone", async () => {
    const a = await user();
    const ev = await evaluation(a);
    const book = await bookRow("g10-u6l2-t20");
    const own = await bankRow({ owner: a });
    const res = await copy(on, a, ev, { bankQuestionIds: [book, own] });
    assert.equal(res.status, 201, res.text);
    const [bookQ, ownQ] = await live(ev);
    const before = bookQ.ai_metadata;
    assert.equal(before.generator, "book");

    const marks = await call(on, "PATCH", `/evaluations/${ev}/questions/${bookQ.id}`, a, { marks: 2 });
    assert.equal(marks.status, 200, marks.text);
    assert.deepEqual((await live(ev))[0].ai_metadata, before);

    const edited = await call(on, "PATCH", `/evaluations/${ev}/questions/${bookQ.id}`, a, {
      body: { prompt: "سؤال كتبه المعلم من جديد" },
    });
    assert.equal(edited.status, 200, edited.text);
    const meta = (await live(ev))[0].ai_metadata;
    assert.equal(meta.generator, "bank_edited");
    for (const k of ["bookCitationAr", "bookCitationEn", "bookLabelAr", "bookLabelEn", "bankKeyBasis"]) {
      assert.equal(k in meta, false, k);
    }
    assert.equal(meta.bookItemId, "g10-u6l2-t20");
    assert.equal(meta.bankQuestionId, book);

    const ownEdit = await call(on, "PATCH", `/evaluations/${ev}/questions/${ownQ.id}`, a, {
      expectedAnswer: { modelAnswer: "4", keyConcepts: ["4"] },
    });
    assert.equal(ownEdit.status, 200, ownEdit.text);
    assert.deepEqual((await live(ev))[1].ai_metadata, { generator: "bank_edited", bankQuestionId: own });
  });

  it("is 404 with the flag off, and inserts nothing", async () => {
    const a = await user();
    const ev = await evaluation(a);
    const res = await copy(off, a, ev, { bankQuestionIds: [await bookRow("g10-x8")] });
    assert.equal(res.status, 404, res.text);
    assert.equal((await live(ev)).length, 0);
  });
});
