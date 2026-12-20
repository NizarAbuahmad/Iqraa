/**
 * `POST /question-bank/questions/:id/report`, against a real database and the built bundle.
 *
 * What it guards: only an approved catalog row can be reported (a teacher's own row, another teacher's,
 * a draft, a retired row and an unknown id are the same 404), one open report per teacher per question,
 * a repeat is a 200 that creates nothing, a report never touches the question, and the response carries
 * no report id. Run with row-level security on, and once with it off to check the explicit filters.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("the question bank report route", () => {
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

  const row = async (o: { owner?: string | null; visibility?: string; status?: string } = {}) => {
    const stem = crypto.randomUUID();
    return (
      await db.pool.query<{ id: string }>(
        `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, difficulty,
           key_basis, status, origin, stem_hash)
         VALUES ($1, $2, 'L1', 'short_answer', $3::jsonb, '{}'::jsonb, 'standard', 'book-key', $4, $6, $5)
         RETURNING id`,
        [
          o.owner ?? null,
          o.visibility ?? "catalog",
          JSON.stringify({ prompt: stem }),
          o.status ?? "approved",
          crypto.createHash("sha256").update(stem).digest("hex"),
          // A private row cannot have a catalog origin (bank_questions_catalog_origin_chk).
          (o.visibility ?? "catalog") === "catalog" ? "book" : "typed",
        ],
      )
    ).rows[0]!.id;
  };

  const report = (server: TestServer, who: string | undefined, id: string, body?: unknown) =>
    call(server, "POST", `/question-bank/questions/${id}/report`, who, body);
  const reports = async (questionId: string) =>
    (await db.pool.query(`SELECT * FROM bank_question_reports WHERE question_id = $1`, [questionId])).rows;
  const stored = async (id: string) =>
    (await db.pool.query(`SELECT * FROM bank_questions WHERE id = $1`, [id])).rows[0];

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

  it("is 401 without a token, 403 for a parent, and 404 for a teacher with the flag off", async () => {
    const t = await user();
    const q = await row();
    assert.equal((await report(off, undefined, q)).status, 401);
    assert.equal((await report(on, parent, q)).status, 403);
    assert.equal((await report(off, t, q)).status, 404);
    assert.equal((await reports(q)).length, 0);
  });

  for (const [name, server] of [["with RLS on", () => on], ["with RLS off", () => noRls]] as const) {
    describe(name, () => {
      it("files a first report (201), then answers a repeat with 200 and no second row", async () => {
        const t = await user();
        const q = await row();
        const first = await report(server(), t, q, { reason: "  المفتاح خاطئ  " });
        assert.equal(first.status, 201, first.text);
        assert.deepEqual(first.json, { reported: true, created: true });
        const again = await report(server(), t, q, { reason: "مرة أخرى" });
        assert.equal(again.status, 200, again.text);
        assert.deepEqual(again.json, { reported: true, created: false });
        const rows = await reports(q);
        assert.equal(rows.length, 1);
        assert.equal(rows[0].reporter_user_id, t);
        assert.equal(rows[0].reason, "المفتاح خاطئ");
        assert.equal(rows[0].status, "open");
      });

      it("takes a report with no body and stores an empty reason", async () => {
        const t = await user();
        const q = await row();
        assert.equal((await report(server(), t, q)).status, 201);
        assert.equal((await reports(q))[0].reason, "");
      });

      it("keeps one open report per teacher: two teachers make two", async () => {
        const [a, b] = [await user(), await user()];
        const q = await row();
        assert.equal((await report(server(), a, q)).status, 201);
        assert.equal((await report(server(), b, q)).status, 201);
        assert.equal((await reports(q)).length, 2);
      });

      it("files a new report once the earlier one is closed", async () => {
        const t = await user();
        const q = await row();
        assert.equal((await report(server(), t, q)).status, 201);
        await db.pool.query(`UPDATE bank_question_reports SET status = 'dismissed', resolved_at = now() WHERE question_id = $1`, [q]);
        assert.equal((await report(server(), t, q)).status, 201);
        assert.equal((await reports(q)).length, 2);
      });

      it("lets a system_admin file a report (201); whether admins are told is `shouldNotifyAdminsOfBankReport`, pinned in bankReportPush.test.ts", async () => {
        const admin = await user("system_admin");
        const q = await row();
        const res = await report(server(), admin, q, { reason: "x" });
        assert.equal(res.status, 201, res.text);
        assert.deepEqual(res.json, { reported: true, created: true });
        assert.equal((await reports(q)).length, 1);
      });

      it("never changes the question", async () => {
        const t = await user();
        const q = await row();
        const before = await stored(q);
        await report(server(), t, q, { reason: "x" });
        assert.deepEqual(await stored(q), before);
      });

      it("is the same 404 for a teacher's own row, another's, a draft, a retired row and an unknown id", async () => {
        const [a, b] = [await user(), await user()];
        const targets = [
          await row({ owner: a, visibility: "private" }),
          await row({ owner: b, visibility: "private" }),
          await row({ status: "draft" }),
          await row({ status: "retired" }),
          ID,
        ];
        for (const id of targets) {
          const res = await report(server(), a, id);
          assert.equal(res.status, 404, id);
          assert.equal(res.json.code, "not_found");
          assert.equal((await reports(id)).length, 0, id);
        }
      });

      it("is 404 for a malformed id and 400 for a bad reason, before any write", async () => {
        const t = await user();
        const q = await row();
        assert.equal((await report(server(), t, "nope")).status, 404);
        for (const body of [{ reason: "ا".repeat(501) }, { reason: 5 }, { reason: ["x"] }, ["x"]]) {
          const res = await report(server(), t, q, body);
          assert.equal(res.status, 400, JSON.stringify(body));
          assert.equal(res.json.code, "invalid_reason");
        }
        assert.equal((await reports(q)).length, 0);
        assert.equal((await report(server(), t, q, { reason: "ا".repeat(500) })).status, 201);
      });
    });
  }
});
