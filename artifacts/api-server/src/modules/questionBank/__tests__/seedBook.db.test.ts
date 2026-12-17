/**
 * The catalog seed is idempotent and conservative: a second run inserts nothing, a computed
 * item never becomes verified, and a row an admin retired stays retired.
 *
 * The seed runs in this process through `systemDb`, so DATABASE_URL is pointed at the throwaway
 * database BEFORE @workspace/db is first imported (it reads the variable at load).
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";

import { pathToFileURL } from "node:url";

import { describeDb } from "../../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../../test-support/testDb.ts";

describeDb("question bank book seed", () => {
  let db: TestDb;
  let seedBookItems: () => Promise<{ inserted: number; updated: number; skipped: number }>;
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
    const mod = await import(pathToFileURL(out).href);
    seedBookItems = mod.seedBookItems;
    closePool = async () => {
      await mod.pool.end();
      if (mod.systemPool !== mod.pool) await mod.systemPool.end();
    };
  });
  after(async () => {
    await closePool?.();
    await db?.drop();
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

  it("never un-retires a row on re-seed", async () => {
    const one = await db.pool.query(`SELECT id FROM bank_questions WHERE origin='book' LIMIT 1`);
    await db.pool.query(`UPDATE bank_questions SET status='retired', body = '{}'::jsonb WHERE id = $1`, [one.rows[0].id]);
    await seedBookItems();
    const r = await db.pool.query(`SELECT status, body FROM bank_questions WHERE id = $1`, [one.rows[0].id]);
    assert.equal(r.rows[0].status, "retired");
    assert.notDeepEqual(r.rows[0].body, {}); // content refreshed, status kept
  });
});
