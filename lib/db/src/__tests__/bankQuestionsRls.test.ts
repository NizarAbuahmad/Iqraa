// lib/db/src/__tests__/bankQuestionsRls.test.ts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { asUser } from "../identity.ts";
import { ScopedPool } from "../scopedPool.ts";
import { seed, TEST_URL, type Fixture } from "../testing/rlsHarness.ts";

// Needs a migrated Postgres (RLS_TEST_DATABASE_URL), like the matrix suite. Every query under test goes
// through the ScopedPool (role iqraa_app, RLS enforced); the owner pool only plants and cleans rows.
describe("bank_questions row-level security", { skip: !TEST_URL && "RLS_TEST_DATABASE_URL not set" }, () => {
  let owner!: pg.Pool;
  let scoped!: ScopedPool;
  let fx!: Fixture;
  let ids: Fixture["ids"];
  const created: string[] = [];
  // Catalog rows are not tied to a throwaway user, so their stem hashes carry a per-run suffix: a row left
  // behind by a crashed run can never collide with this one on the unique index.
  const run = randomUUID().slice(0, 8);
  const h = (name: string) => `${name}-${run}`;

  const insertAsOwner = async (ownerId: string | null, vis: "catalog" | "private", status: string, hash: string, marks = 1) => {
    const r = await owner.query(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, status, origin, stem_hash, marks)
       VALUES ($1,$2,'kb-test-lesson','short_answer','{"prompt":"p"}','{"modelAnswer":"a"}','teacher',$3,'typed',$4,$5) RETURNING id`,
      [ownerId, vis, status, h(hash), marks]);
    created.push(r.rows[0].id);
    return r.rows[0].id as string;
  };

  before(async () => {
    owner = new pg.Pool({ connectionString: TEST_URL, max: 2 });
    scoped = new ScopedPool({ connectionString: TEST_URL, max: 4 }, true);
    fx = await seed(owner);
    ids = fx.ids;
  });
  after(async () => {
    if (created.length) await owner?.query(`DELETE FROM bank_questions WHERE id = ANY($1)`, [created]);
    await fx?.cleanup();
    await scoped?.end();
    await owner?.end();
  });

  const as = <T>(key: keyof Fixture["ids"], role: string, fn: () => Promise<T>) =>
    asUser({ userId: ids[key]!, role }, fn);
  const col = async (sql: string, values: unknown[] = []) =>
    (await scoped.query(sql, values)).rows.map((r: Record<string, unknown>) => Object.values(r)[0]);
  const insertSql = `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, origin, stem_hash)
         VALUES ($1,$2,'kb-test-lesson','short_answer','{}','{}','teacher','typed',$3)`;

  test("a teacher sees approved catalog rows and their own, not drafts, retired rows or another teacher's", async () => {
    const cat = await insertAsOwner(null, "catalog", "approved", "h-cat");
    const draft = await insertAsOwner(null, "catalog", "draft", "h-draft");
    const retired = await insertAsOwner(null, "catalog", "retired", "h-ret");
    const mineA = await insertAsOwner(ids.teacherA, "private", "approved", "h-a");
    const mineB = await insertAsOwner(ids.teacherB, "private", "approved", "h-b");
    const all = [cat, draft, retired, mineA, mineB];
    await as("teacherA", "teacher", async () => {
      const seen = (await col(`SELECT id FROM bank_questions WHERE id = ANY($1)`, [all])) as string[];
      assert.deepEqual([...seen].sort(), [cat, mineA].sort());
    });
  });

  test("no identity reads anything", async () => {
    assert.ok(created.length > 0, "earlier tests planted rows to look for");
    assert.deepEqual(await col(`SELECT id FROM bank_questions WHERE id = ANY($1)`, [created]), []);
  });

  test("a student account reads no catalog row", async () => {
    const cat = await insertAsOwner(null, "catalog", "approved", "h-stu-cat");
    await as("teacherA", "teacher", async () => {
      assert.deepEqual(await col(`SELECT id FROM bank_questions WHERE id = $1`, [cat]), [cat], "a teacher would see it");
    });
    await as("studentUser", "student", async () => {
      assert.deepEqual(await col(`SELECT id FROM bank_questions WHERE id = $1`, [cat]), []);
    });
  });

  test("a teacher inserts their own private row, and cannot insert a catalog row or one in another's name", () =>
    as("teacherA", "teacher", async () => {
      const ok = await scoped.query(insertSql, [ids.teacherA, "private", h("h-ins")]);
      assert.equal(ok.rowCount, 1);
      await assert.rejects(scoped.query(insertSql, [null, "catalog", h("h-cat2")]), /row-level security/);
      await assert.rejects(scoped.query(insertSql, [ids.teacherB, "private", h("h-x")]), /row-level security/);
    }));

  test("a student account cannot insert, even in their own name", () =>
    as("studentUser", "student", async () => {
      await assert.rejects(scoped.query(insertSql, [ids.studentUser, "private", h("h-stu")]), /row-level security/);
    }));

  test("a teacher cannot update or delete a catalog row or another teacher's row", async () => {
    const cat = await insertAsOwner(null, "catalog", "approved", "h-cat3", 7.5);
    const other = await insertAsOwner(ids.teacherB, "private", "approved", "h-b2", 7.5);
    await as("teacherA", "teacher", async () => {
      for (const id of [cat, other]) {
        const u = await scoped.query(`UPDATE bank_questions SET marks = 9 WHERE id = $1`, [id]);
        assert.equal(u.rowCount, 0);
        const d = await scoped.query(`DELETE FROM bank_questions WHERE id = $1`, [id]);
        assert.equal(d.rowCount, 0);
      }
    });
    const still = await owner.query(`SELECT id, marks::text AS marks, owner_id FROM bank_questions WHERE id = ANY($1) ORDER BY owner_id NULLS FIRST`, [[cat, other]]);
    assert.deepEqual(still.rows, [
      { id: cat, marks: "7.50", owner_id: null },
      { id: other, marks: "7.50", owner_id: ids.teacherB },
    ]);
  });

  test("a teacher can update and delete their own private row", async () => {
    const mine = await insertAsOwner(ids.teacherA, "private", "draft", "h-own");
    await as("teacherA", "teacher", async () => {
      assert.equal((await scoped.query(`UPDATE bank_questions SET marks = 3 WHERE id = $1`, [mine])).rowCount, 1);
      assert.equal((await scoped.query(`DELETE FROM bank_questions WHERE id = $1`, [mine])).rowCount, 1);
    });
  });

  test("a teacher cannot hand their row to the catalog by update", async () => {
    const mine = await insertAsOwner(ids.teacherA, "private", "draft", "h-promote");
    await as("teacherA", "teacher", async () => {
      await assert.rejects(
        scoped.query(`UPDATE bank_questions SET visibility = 'catalog', owner_id = NULL WHERE id = $1`, [mine]),
        /row-level security/);
    });
    const row = await owner.query(`SELECT visibility, owner_id FROM bank_questions WHERE id = $1`, [mine]);
    assert.deepEqual(row.rows, [{ visibility: "private", owner_id: ids.teacherA }]);
  });

  test("a teacher cannot give their private row to another teacher by update", async () => {
    const mine = await insertAsOwner(ids.teacherA, "private", "draft", "h-give");
    await as("teacherA", "teacher", async () => {
      await assert.rejects(
        scoped.query(`UPDATE bank_questions SET owner_id = $2 WHERE id = $1`, [mine, ids.teacherB]),
        /row-level security/);
    });
    const row = await owner.query(`SELECT owner_id FROM bank_questions WHERE id = $1`, [mine]);
    assert.equal(row.rows[0].owner_id, ids.teacherA);
  });

  test("the same stem twice for one owner and lesson is refused; the catalog counts as one owner", async () => {
    await insertAsOwner(null, "catalog", "approved", "h-dup");
    await assert.rejects(insertAsOwner(null, "catalog", "approved", "h-dup"), /unique|duplicate/);
  });

  const refSql = `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, origin, origin_ref, stem_hash)
         VALUES ($1,$2,'kb-test-lesson','short_answer','{}','{}',$3,$4,$5,$6) RETURNING id`;

  test("a teacher cannot plant a private row with a catalog-only origin (book, ai_batch)", async () => {
    await as("teacherA", "teacher", async () => {
      for (const origin of ["book", "ai_batch"]) {
        await assert.rejects(
          scoped.query(refSql, [ids.teacherA, "private", "verified", origin, `ref-${run}`, h(`h-co-${origin}`)]),
          /bank_questions_catalog_origin_chk/,
          origin,
        );
      }
    });
  });

  test("origin_ref is unique within the catalog only: private saved_from_paper rows may share it", async () => {
    const ref = `paper-${run}`;
    await as("teacherA", "teacher", async () => {
      const a = await scoped.query(refSql, [ids.teacherA, "private", "teacher", "saved_from_paper", ref, h("h-sp-1")]);
      const b = await scoped.query(refSql, [ids.teacherA, "private", "teacher", "saved_from_paper", ref, h("h-sp-2")]);
      created.push(a.rows[0].id, b.rows[0].id);
    });
    await as("teacherB", "teacher", async () => {
      const c = await scoped.query(refSql, [ids.teacherB, "private", "teacher", "saved_from_paper", ref, h("h-sp-1")]);
      created.push(c.rows[0].id);
    });
  });

  test("the catalog still refuses a second book row with the same origin_ref", async () => {
    const ref = `book-${run}`;
    const first = await owner.query(refSql, [null, "catalog", "book-key", "book", ref, h("h-bk-1")]);
    created.push(first.rows[0].id);
    await assert.rejects(owner.query(refSql, [null, "catalog", "book-key", "book", ref, h("h-bk-2")]), /bank_questions_origin_ref_uq/);
  });
});
