/**
 * The batch's writer: catalog drafts through the owner connection, with ON CONFLICT DO NOTHING and no
 * conflict target, so BOTH unique indexes (one catalog stem per lesson; one origin_ref) make a re-run a no-op,
 * and a retired stem keeps its slot instead of being resurrected.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { describeDb } from "../../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../../test-support/testDb.ts";
import type { BankRowInput } from "../fromBookItem.ts";

const LESSON = "kbl-math-s1-test_l1";

function row(stem: string, over: Partial<BankRowInput> = {}): BankRowInput {
  const hash = `h-${stem}`;
  return {
    ownerId: null, visibility: "catalog", lessonId: LESSON, type: "true_false",
    body: { statement: stem }, expectedAnswer: { value: true }, rubric: null, difficulty: "standard", marks: "1",
    gradingMode: "deterministic", objectiveId: "o1", competencyKey: "knowledge", keyBasis: "ai_unchecked",
    verification: { key: { code: "no_key" } }, status: "draft", origin: "ai_batch",
    originRef: `m:${LESSON}:${hash}`, stemHash: hash, ...over,
  };
}

describeDb("question bank AI batch store", () => {
  let db: TestDb;
  let outFile = "";
  let mod: {
    insertDrafts(rows: BankRowInput[]): Promise<{ insertedRefs: string[]; conflicted: number }>;
    existingCatalogStems(lessonId: string): Promise<string[]>;
    countAiBatch(lessonId: string): Promise<number>;
    pool: { end(): Promise<void> };
    systemPool: { end(): Promise<void> };
  };
  let teacherId = "";
  const count = async () => (await db.pool.query(`SELECT count(*)::int n FROM bank_questions`)).rows[0].n as number;

  before(async () => {
    db = await setupTestDb();
    process.env.DATABASE_URL = db.url;
    // @ts-expect-error plain .mjs helper next to the scripts, no types
    const { bundleTs } = await import("../../../../scripts/run-bundled.mjs");
    outFile = await bundleTs({
      stdin: {
        contents: `export * from "./src/modules/questionBank/aiBatchStore.ts"; export { pool, systemPool } from "@workspace/db";`,
      },
      outName: "aiBatchStore.db.test-bundle.mjs",
    });
    mod = await import(pathToFileURL(outFile).href);
    const u = await db.pool.query(
      `INSERT INTO users (first_name, last_name, role, email, email_verified)
       VALUES ('T', 'Teacher', 'teacher', $1, true) RETURNING id`,
      [`batch-${Date.now()}@example.test`],
    );
    teacherId = u.rows[0].id;
  });
  after(async () => {
    await mod?.pool.end();
    if (mod && mod.systemPool !== mod.pool) await mod.systemPool.end();
    if (outFile) rmSync(outFile, { force: true });
    await db?.drop();
  });

  it("inserts catalog drafts the table's constraints accept, and a second call changes nothing", async () => {
    const rows = [row("a"), row("b"), row("c")];
    const first = await mod.insertDrafts(rows);
    assert.equal(first.insertedRefs.length, 3);
    assert.equal(first.conflicted, 0);
    const stored = await db.pool.query(
      `SELECT DISTINCT owner_id IS NULL AS no_owner, visibility, status, origin FROM bank_questions`,
    );
    assert.deepEqual(stored.rows, [{ no_owner: true, visibility: "catalog", status: "draft", origin: "ai_batch" }]);
    const n = await count();
    const second = await mod.insertDrafts(rows);
    assert.deepEqual(second, { insertedRefs: [], conflicted: 3 });
    assert.equal(await count(), n);
  });

  it("an empty list is a no-op", async () => {
    assert.deepEqual(await mod.insertDrafts([]), { insertedRefs: [], conflicted: 0 });
  });

  it("a retired stem is not resurrected, and a partly new batch inserts only the new rows", async () => {
    await db.pool.query(`UPDATE bank_questions SET status='retired' WHERE stem_hash='h-a'`);
    const r = await mod.insertDrafts([row("a"), row("d")]);
    assert.deepEqual(r.insertedRefs, [`m:${LESSON}:h-d`]);
    assert.equal(r.conflicted, 1);
    const a = await db.pool.query(`SELECT status FROM bank_questions WHERE stem_hash='h-a'`);
    assert.deepEqual(a.rows, [{ status: "retired" }]);
  });

  it("a fresh stem with a repeated origin_ref is skipped too (the other unique index)", async () => {
    const n = await count();
    const r = await mod.insertDrafts([row("brand-new", { originRef: `m:${LESSON}:h-b` })]);
    assert.deepEqual(r, { insertedRefs: [], conflicted: 1 });
    assert.equal(await count(), n);
  });

  it("a teacher's private row with the same stem does not block it", async () => {
    await db.pool.query(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, status, origin, stem_hash)
       VALUES ($1,'private',$2,'true_false','{"statement":"private only"}','{}','teacher','approved','typed','h-shared')`,
      [teacherId, LESSON],
    );
    const r = await mod.insertDrafts([row("shared", { stemHash: "h-shared", originRef: `m:${LESSON}:h-shared` })]);
    assert.equal(r.insertedRefs.length, 1);
  });

  it("existingCatalogStems returns draft, approved and retired catalog stems, never a teacher's", async () => {
    await db.pool.query(`UPDATE bank_questions SET status='approved' WHERE stem_hash='h-c'`);
    const stems = await mod.existingCatalogStems(LESSON);
    for (const s of ["a", "b", "c", "d", "shared"]) assert.ok(stems.includes(s), s);
    assert.ok(!stems.includes("private only"));
    assert.deepEqual(await mod.existingCatalogStems("kbl-other"), []);
  });

  it("countAiBatch ignores retired rows, book rows and other lessons", async () => {
    await db.pool.query(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, status, origin, origin_ref, stem_hash)
       VALUES (NULL,'catalog',$1,'true_false','{"statement":"book"}','{}','book-key','approved','book','bk-1','h-book')`,
      [LESSON],
    );
    // a, b, c, d, shared were inserted; a is retired
    assert.equal(await mod.countAiBatch(LESSON), 4);
    assert.equal(await mod.countAiBatch("kbl-other"), 0);
  });
});
