/**
 * The question bank's read route, against a real database and the built bundle.
 * Row-level security is enforced on the flag-on server, since isolation is its job.
 * What it guards: 404 while the flag is off (after auth), 400 for a bad query,
 * the catalog plus only the caller's own rows, narrowing filters, a total that
 * follows them, and a DTO with no owner identity in it.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("the question bank read route", () => {
  let db: TestDb;
  let on: TestServer;
  let off: TestServer;
  let noRls: TestServer;
  let teacherA: string;
  let teacherB: string;
  let parent: string;

  const user = async (role = "teacher") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;
  const row = (ownerId: string | null, lesson: string, stem: string, o: { type?: string; difficulty?: string; status?: string } = {}) =>
    db.pool.query(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, difficulty,
         key_basis, status, origin, stem_hash)
       VALUES ($1, $2, $3, $4, $5::jsonb, '"x"'::jsonb, $6, $7, $8, $9, $10)`,
      [
        ownerId,
        ownerId ? "private" : "catalog",
        lesson,
        o.type ?? "short_answer",
        JSON.stringify({ prompt: stem }),
        o.difficulty ?? "standard",
        ownerId ? "teacher" : "book-key",
        o.status ?? "approved",
        ownerId ? "typed" : "book",
        crypto.createHash("sha256").update(`${ownerId}${lesson}${stem}`).digest("hex"),
      ],
    );

  before(async () => {
    db = await setupTestDb();
    on = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: "true", RLS_ENFORCE: "on" } });
    noRls = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: "true", RLS_ENFORCE: undefined } });
    off = await startServer({ databaseUrl: db.url, env: { QUESTION_BANK_ENABLED: undefined } });
    teacherA = await user();
    teacherB = await user();
    parent = await user("parent");
    await row(null, "L1", "catalog one");
    await row(null, "L1", "catalog two", { type: "multiple_choice", difficulty: "advanced" });
    await row(null, "L1", "catalog retired", { status: "retired" });
    await row(null, "L1", "catalog draft", { status: "draft" });
    await row(teacherA, "L1", "A's own");
    await row(teacherA, "L1", "A's draft", { status: "draft" });
    await row(teacherA, "L1", "A's retired", { status: "retired" });
    await row(teacherB, "L1", "B's own");
    await row(null, "L2", "other lesson");
  });
  after(async () => {
    await on?.stop();
    await off?.stop();
    await noRls?.stop();
    await db?.drop();
  });

  const path = (q: string) => `/question-bank/questions?${q}`;

  it("is 401 without a token even with the flag off, and 404 for a teacher with it off", async () => {
    assert.equal((await call(off, "GET", path("lessonId=L1"))).status, 401);
    assert.equal((await call(off, "GET", path("lessonId=L1"), teacherA)).status, 404);
  });

  it("refuses a non-teacher", async () => {
    assert.equal((await call(on, "GET", path("lessonId=L1"), parent)).status, 403);
  });

  it("is 400 for a missing lessonId or an unknown filter value", async () => {
    for (const q of ["", "lessonId=L1&scope=school", "lessonId=L1&type=essay", "lessonId=L1&difficulty=extreme"]) {
      assert.equal((await call(on, "GET", path(q), teacherA)).status, 400, q);
    }
  });

  it("returns the approved catalog plus the caller's own rows, never another teacher's", async () => {
    const res = await call(on, "GET", path("lessonId=L1"), teacherA);
    assert.equal(res.status, 200, res.text);
    const prompts = res.json.items.map((i: { body: { prompt: string } }) => i.body.prompt).sort();
    assert.deepEqual(prompts, ["A's draft", "A's own", "catalog one", "catalog two"]);
    assert.equal(res.json.total, 4);
  });

  it("scope and filters only narrow, and total follows them", async () => {
    const mine = await call(on, "GET", path("lessonId=L1&scope=mine"), teacherA);
    assert.equal(mine.json.total, 2);
    assert.equal(mine.json.items[0].mine, true);
    const cat = await call(on, "GET", path("lessonId=L1&scope=catalog"), teacherA);
    assert.equal(cat.json.total, 2);
    assert.ok(cat.json.items.every((i: { mine: boolean }) => i.mine === false));
    const typed = await call(on, "GET", path("lessonId=L1&type=multiple_choice"), teacherA);
    assert.equal(typed.json.total, 1);
    const hard = await call(on, "GET", path("lessonId=L1&difficulty=advanced"), teacherB);
    assert.equal(hard.json.total, 1);
    const page = await call(on, "GET", path("lessonId=L1&limit=1&offset=1"), teacherA);
    assert.equal(page.json.items.length, 1);
    assert.equal(page.json.total, 4);
  });

  it("exposes no owner identity", async () => {
    const res = await call(on, "GET", path("lessonId=L1"), teacherA);
    for (const item of res.json.items) {
      for (const k of ["ownerId", "owner_id", "stemHash", "approvedBy", "approvedAt", "createdAt", "status", "visibility"]) {
        assert.equal(k in item, false, k);
      }
      assert.equal(typeof item.marks, "number");
    }
    assert.doesNotMatch(res.text, new RegExp(teacherB));
  });

  it("does not depend on RLS: with enforcement off, no one else's private, draft or retired row appears", async () => {
    const res = await call(noRls, "GET", path("lessonId=L1"), teacherA);
    assert.equal(res.status, 200, res.text);
    const prompts = res.json.items.map((i: { body: { prompt: string } }) => i.body.prompt).sort();
    assert.deepEqual(prompts, ["A's draft", "A's own", "catalog one", "catalog two"]);
    assert.equal(res.json.total, 4);
    assert.equal((await call(noRls, "GET", path("lessonId=L1&scope=mine"), teacherB)).json.total, 1);
  });

  it("answers a huge offset or an over-long lessonId with 400, not 500", async () => {
    assert.equal((await call(on, "GET", path("lessonId=L1&offset=99999999999999999999"), teacherA)).status, 400);
    assert.equal((await call(on, "GET", path(`lessonId=${"a".repeat(101)}`), teacherA)).status, 400);
  });
});
