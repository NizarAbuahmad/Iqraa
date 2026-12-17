/**
 * The catalog seed is idempotent and conservative: a second run inserts nothing, a computed
 * item never becomes verified, and a row an admin retired stays retired.
 *
 * The seed runs in this process through `systemDb`, so DATABASE_URL is pointed at the throwaway
 * database BEFORE @workspace/db is first imported (it reads the variable at load).
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { rmSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { describeDb } from "../../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../../test-support/testDb.ts";

describeDb("question bank book seed", () => {
  let db: TestDb;
  let seedBookItems: () => Promise<{ inserted: number; updated: number; unchanged: number; skipped: number; basisChanged: Array<{ originRef: string; from: string; to: string }> }>;
  let outFile = "";
  let closePool: () => Promise<void>;
  before(async () => {
    db = await setupTestDb();
    process.env.DATABASE_URL = db.url;
    // @workspace/db is extensionless TS that node --test cannot load, so the seed is bundled first.
    // @ts-expect-error plain .mjs helper next to the scripts, no types
    const { bundleTs } = await import("../../../../scripts/run-bundled.mjs");
    const out: string = await bundleTs({
      stdin: {
        contents: `export { seedBookItems } from "./src/modules/questionBank/seedBook.ts"; export { pool, systemPool } from "@workspace/db";`,
      },
      outName: "seedBook.db.test-bundle.mjs",
    });
    outFile = out;
    const mod = await import(pathToFileURL(out).href);
    seedBookItems = mod.seedBookItems;
    closePool = async () => {
      await mod.pool.end();
      if (mod.systemPool !== mod.pool) await mod.systemPool.end();
    };
  });
  after(async () => {
    await closePool?.();
    if (outFile) rmSync(outFile, { force: true });
    await db?.drop();
  });

  it("a private saved_from_paper row whose origin_ref equals a book item id does not touch the seed", async () => {
    const { allBookItems } = await import("@workspace/curriculum/bookItems");
    const someId = allBookItems().find(i => i.status !== "quarantined")!.id;
    const u = await db.pool.query(
      `INSERT INTO users (first_name, last_name, role, email, email_verified)
       VALUES ('T', 'Teacher', 'teacher', $1, true) RETURNING id`,
      [`seed-${Date.now()}@example.test`],
    );
    const planted = await db.pool.query(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, status, origin, origin_ref, stem_hash)
       VALUES ($1,'private','L','short_answer','{}','{}','teacher','approved','saved_from_paper',$2,'planted') RETURNING id`,
      [u.rows[0].id, someId],
    );
    const r = await seedBookItems();
    assert.equal(r.inserted, 237);
    const n = await db.pool.query(`SELECT count(*)::int AS n FROM bank_questions WHERE origin='book' AND owner_id IS NULL`);
    assert.equal(n.rows[0].n, 237);
    const still = await db.pool.query(`SELECT origin, key_basis, owner_id FROM bank_questions WHERE id=$1`, [planted.rows[0].id]);
    assert.deepEqual(still.rows[0], { origin: "saved_from_paper", key_basis: "teacher", owner_id: u.rows[0].id });
    await db.pool.query(`DELETE FROM bank_questions WHERE origin='book'`);
  });

  it("inserts the catalog once and is a no-op the second time", async () => {
    const first = await seedBookItems();
    assert.ok(first.inserted > 200, `inserted ${first.inserted}`);
    const second = await seedBookItems();
    assert.equal(second.inserted, 0);
    const n = await db.pool.query(`SELECT count(*)::int AS n FROM bank_questions WHERE origin = 'book'`);
    assert.equal(n.rows[0].n, first.inserted);
  });

  it("keeps computed items computed", async () => {
    const r = await db.pool.query(
      `SELECT count(*)::int AS n FROM bank_questions WHERE origin='book' AND key_basis='computed' AND status='approved'`,
    );
    assert.ok(r.rows[0].n > 100);
    const bad = await db.pool.query(
      `SELECT count(*)::int AS n FROM bank_questions WHERE origin='book' AND key_basis='verified' AND verification->>'bookStatus' <> 'verified'`,
    );
    assert.equal(bad.rows[0].n, 0);
  });

  it("second run is a true no-op", async () => {
    const sample = await db.pool.query(`SELECT id, updated_at FROM bank_questions WHERE origin='book' ORDER BY origin_ref LIMIT 1`);
    const r = await seedBookItems();
    assert.deepEqual(
      { inserted: r.inserted, updated: r.updated, unchanged: r.unchanged, basisChanged: r.basisChanged },
      { inserted: 0, updated: 0, unchanged: 237, basisChanged: [] },
    );
    const after = await db.pool.query(`SELECT updated_at FROM bank_questions WHERE id = $1`, [sample.rows[0].id]);
    assert.equal(after.rows[0].updated_at.getTime(), sample.rows[0].updated_at.getTime());
  });

  it("an admin's status survives a re-seed (retired and draft), while content refreshes", async () => {
    const rows = await db.pool.query(`SELECT id FROM bank_questions WHERE origin='book' ORDER BY origin_ref LIMIT 2`);
    const [a, b] = rows.rows.map(r => r.id);
    await db.pool.query(`UPDATE bank_questions SET status='retired', body='{}'::jsonb WHERE id=$1`, [a]);
    await db.pool.query(`UPDATE bank_questions SET status='draft' WHERE id=$1`, [b]);
    const r = await seedBookItems();
    assert.equal(r.updated, 1);
    const got = await db.pool.query(`SELECT id, status, body FROM bank_questions WHERE id = ANY($1)`, [[a, b]]);
    const by = new Map(got.rows.map(x => [x.id, x]));
    assert.equal(by.get(a).status, "retired");
    assert.equal(by.get(b).status, "draft");
    assert.notDeepEqual(by.get(a).body, {});
    await db.pool.query(`UPDATE bank_questions SET status='approved' WHERE id = ANY($1)`, [[a, b]]);
  });

  it("reports a key-basis change loudly and follows the data; a verified item stays verified", async () => {
    const comp = await db.pool.query(`SELECT id, origin_ref FROM bank_questions WHERE origin='book' AND key_basis='computed' LIMIT 1`);
    await db.pool.query(`UPDATE bank_questions SET key_basis='verified' WHERE id=$1`, [comp.rows[0].id]);
    const r = await seedBookItems();
    assert.deepEqual(r.basisChanged, [{ originRef: comp.rows[0].origin_ref, from: "verified", to: "computed" }]);
    const back = await db.pool.query(`SELECT key_basis FROM bank_questions WHERE id=$1`, [comp.rows[0].id]);
    assert.equal(back.rows[0].key_basis, "computed");

    const ver = await db.pool.query(`SELECT count(*)::int AS n FROM bank_questions WHERE origin='book' AND key_basis='verified'`);
    const again = await seedBookItems();
    assert.deepEqual(again.basisChanged, []);
    const ver2 = await db.pool.query(`SELECT count(*)::int AS n FROM bank_questions WHERE origin='book' AND key_basis='verified'`);
    assert.equal(ver2.rows[0].n, ver.rows[0].n);
    assert.ok(ver.rows[0].n > 0);
  });
});
