# Question Bank, PR 1 — Schema, Seed, Read API — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `bank_questions` table (with row-level security), copy the 237 verified/computed book items into it as the approved catalog, and expose a read-only, flag-gated `GET /question-bank/questions` for teachers.

**Architecture:** One table serves both the shared catalog (`owner_id IS NULL`) and a teacher's private questions (`owner_id = teacher`). RLS lets a teacher read approved catalog rows plus their own, and write only their own private rows. The catalog is written only through the owner connection (`systemDb`) by an idempotent seed. The API is a thin read router under `/question-bank`, guarded inside its own path prefix, and off unless `QUESTION_BANK_ENABLED=true`.

**Tech Stack:** Drizzle (Postgres), generated SQL migration + hand-added RLS SQL, Express, `node --test` with `--experimental-strip-types`, `@workspace/curriculum` book items.

**Spec:** `docs/superpowers/specs/2026-12-17-question-bank-design.md`

## Global Constraints

- Never `sed -i` / `perl -pi` on source (Arabic + `${}`); use the Edit tool.
- Schema changes are migrations only: `pnpm --filter @workspace/db run generate`, commit `lib/db/migrations/`. Never `push`. No destructive SQL (this PR is additive only).
- A new table is classified in `lib/db/src/__tests__/rlsCoverage.test.ts` (PROTECTED) and gets an **explicit** `GRANT … TO iqraa_app` in its migration.
- A router mounted without a path prefix sees every request: guard with `router.use("/question-bank", authMiddleware, requireRole(...TEACHER_ROLES))` inside the router, like `readiness.ts`.
- `key_basis`/`verified` honesty: a `computed` book item must never be stored as verified. Book `verified` → `key_basis = 'verified'`, `computed` → `'computed'`, `book-key` → `'book-key'`. `quarantined` items are never copied.
- Items join by KB `lessonId`, never by title.
- Flag `QUESTION_BANK_ENABLED` is read at call time, default off; with it off every `/question-bank/*` route answers 404 (after auth), and nothing in the app changes.
- No «ما الجديد» entry in this PR (no user-visible change; flag off). Say so in the PR body.
- Write-up goes at the TOP of `docs/status-log.md`. Do not edit `STATUS.md` unless a line stops being true.
- Latin product name "Iqrra" in copy; this PR has no user copy.
- Work in a separate worktree: `git worktree add ../wt-question-bank -b claude/question-bank-pr1 origin/main`, then a full `pnpm install` and `tsc --build` at its root. Stage named paths only (`git add <path>`), never `-A`.
- Push only after the user has said which branch to push to (this session may push only to `claude/bold-thompson-66337g` without explicit permission).

## File Structure

| File | Responsibility |
| --- | --- |
| `lib/db/src/schema/bankQuestions.ts` (new) | Table, types, check constraints, unique stem index |
| `lib/db/src/schema/index.ts` (modify) | `export * from "./bankQuestions"` |
| `lib/db/migrations/0038_*.sql` (generated + appended) | DDL, grants, RLS policies |
| `lib/db/src/__tests__/rlsCoverage.test.ts` (modify) | Add `bank_questions` to PROTECTED |
| `lib/db/src/__tests__/bankQuestionsRls.test.ts` (new) | Who can read/write which rows |
| `lib/curriculum/src/bookItems.ts` (modify) | Export `allBookItems()` |
| `artifacts/api-server/src/modules/questionBank/stemHash.ts` (new) | Pure stem normaliser + sha256 |
| `artifacts/api-server/src/modules/questionBank/fromBookItem.ts` (new) | Pure `BookItem → BankRowInput` |
| `artifacts/api-server/src/modules/questionBank/seedBook.ts` (new) | Idempotent upsert via `systemDb` |
| `artifacts/api-server/src/modules/questionBank/list.ts` (new) | Query parsing + `listBankQuestions` |
| `artifacts/api-server/src/routes/questionBank.ts` (new) | Router |
| `artifacts/api-server/src/routes/index.ts` (modify) | Mount router |
| `artifacts/api-server/src/lib/features.ts` (modify) | `questionBankEnabled()` |
| `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts` (modify) | Pin `seedBook.ts` |
| `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` (modify) | Unowned path → 404, not 401 |
| `docs/status-log.md` (modify) | Top entry |

---

### Task 1: Schema + migration + RLS coverage

**Files:**
- Create: `lib/db/src/schema/bankQuestions.ts`
- Modify: `lib/db/src/schema/index.ts` (append export)
- Create (generated): `lib/db/migrations/0038_<name>.sql`; then append RLS SQL to it
- Modify: `lib/db/src/__tests__/rlsCoverage.test.ts` (add `"bank_questions"` to `PROTECTED`, keep alphabetical-ish grouping)

**Interfaces:**
- Produces: `bankQuestions` table export and the types `BankKeyBasis`, `BankStatus`, `BankOrigin`, `BankVisibility`, `BankQuestionRow` (`typeof bankQuestions.$inferSelect`), used by Tasks 3–6.

- [ ] **Step 1: Write the schema**

```ts
// lib/db/src/schema/bankQuestions.ts
/**
 * The question bank: reusable questions a teacher can put on a paper.
 *
 * One table for two audiences. `owner_id IS NULL` is the shared catalog (book
 * items, admin-approved questions); a non-null `owner_id` is one teacher's own
 * question. RLS (migration 0038) lets a teacher read approved catalog rows and
 * their own, and write only their own private rows; the catalog is written
 * through the owner connection (systemDb) only.
 *
 * Question columns mirror `evaluation_questions` so a bank question can become
 * one without translation. `key_basis` says HOW the key was established —
 * never set 'verified' from a code-computed fallback.
 */
import { sql } from "drizzle-orm";
import {
  pgTable, text, timestamp, uuid, numeric, jsonb, index, uniqueIndex, check,
} from "drizzle-orm/pg-core";
import { users } from "./users";
import type { QuestionType, Difficulty } from "./evaluations";
import type { CompetencyKey } from "./assessmentConfig";

export type BankVisibility = "catalog" | "private"; // "school" is reserved: the API rejects it
export type BankStatus = "draft" | "approved" | "retired";
export type BankKeyBasis =
  | "verified" | "computed" | "book-key" | "admin_approved_ai" | "ai_unchecked" | "teacher";
export type BankOrigin = "book" | "ai_batch" | "saved_from_paper" | "typed";
export type BankGradingMode = "deterministic" | "math_equivalence" | "ai_rubric" | "manual";

export const bankQuestions = pgTable(
  "bank_questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** null = shared catalog. */
    ownerId: uuid("owner_id").references(() => users.id, { onDelete: "cascade" }),
    visibility: text("visibility").$type<BankVisibility>().notNull().default("private"),
    /** KB lesson id (never a title). */
    lessonId: text("lesson_id").notNull(),
    type: text("type").$type<QuestionType>().notNull(),
    body: jsonb("body").notNull(),
    expectedAnswer: jsonb("expected_answer").notNull(),
    rubric: jsonb("rubric"),
    difficulty: text("difficulty").$type<Difficulty>().notNull().default("standard"),
    marks: numeric("marks", { precision: 5, scale: 2 }).notNull().default("1"),
    gradingMode: text("grading_mode").$type<BankGradingMode>().notNull().default("manual"),
    objectiveId: text("objective_id"),
    competencyKey: text("competency_key").$type<CompetencyKey>(),
    keyBasis: text("key_basis").$type<BankKeyBasis>().notNull(),
    /** What a verifier or the book page said; shape is the source's own. */
    verification: jsonb("verification"),
    status: text("status").$type<BankStatus>().notNull().default("draft"),
    origin: text("origin").$type<BankOrigin>().notNull(),
    /** e.g. the book item id; makes a seed idempotent. */
    originRef: text("origin_ref"),
    /** sha256 of the normalised stem; see modules/questionBank/stemHash.ts. */
    stemHash: text("stem_hash").notNull(),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [
    // One stem once per owner per lesson. Catalog rows share owner NULL, which
    // a plain unique index treats as distinct — hence the COALESCE form.
    uniqueIndex("bank_questions_owner_lesson_stem_uq").on(
      sql`coalesce(${t.ownerId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      t.lessonId,
      t.stemHash,
    ),
    uniqueIndex("bank_questions_origin_ref_uq").on(t.origin, t.originRef).where(sql`${t.originRef} is not null`),
    index("bank_questions_lesson_idx").on(t.lessonId, t.status),
    index("bank_questions_owner_idx").on(t.ownerId),
    check("bank_questions_visibility_chk", sql`${t.visibility} in ('catalog','private')`),
    check("bank_questions_status_chk", sql`${t.status} in ('draft','approved','retired')`),
    check(
      "bank_questions_key_basis_chk",
      sql`${t.keyBasis} in ('verified','computed','book-key','admin_approved_ai','ai_unchecked','teacher')`,
    ),
    check("bank_questions_origin_chk", sql`${t.origin} in ('book','ai_batch','saved_from_paper','typed')`),
    // catalog rows have no owner; private rows must have one.
    check(
      "bank_questions_owner_visibility_chk",
      sql`(${t.visibility} = 'catalog' and ${t.ownerId} is null) or (${t.visibility} = 'private' and ${t.ownerId} is not null)`,
    ),
  ],
);

export type BankQuestionRow = typeof bankQuestions.$inferSelect;
export type BankQuestionInsert = typeof bankQuestions.$inferInsert;
```

- [ ] **Step 2: Export it.** Append to `lib/db/src/schema/index.ts`:

```ts
// Reusable questions: the shared catalog and a teacher's own — see bankQuestions.ts
export * from "./bankQuestions";
```

- [ ] **Step 3: Generate the migration**

Run: `pnpm --filter @workspace/db run generate`
Expected: a new `lib/db/migrations/0038_*.sql` containing `CREATE TABLE "bank_questions"`, the FKs and indexes. If drizzle names the unique expression index oddly, leave its name. Read the file; confirm the COALESCE index and the partial `origin_ref` index are present. If drizzle refuses expression columns in `.on(...)`, replace that index in the schema with a plain `index` and add the `CREATE UNIQUE INDEX … (coalesce(owner_id, …), lesson_id, stem_hash)` by hand in Step 4 (the "migrations match schema" CI check compares drizzle's snapshot, so prefer getting drizzle to emit it).

- [ ] **Step 4: Append grants and RLS to the generated file** (after the last statement, each separated by `--> statement-breakpoint`, the repo's style):

```sql
--> statement-breakpoint
ALTER TABLE "bank_questions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "bank_questions" TO iqraa_app;--> statement-breakpoint
-- A teacher reads the approved catalog and their own questions; nobody reads another teacher's.
CREATE POLICY "bank_questions_select" ON "bank_questions" FOR SELECT TO iqraa_app
  USING (
    owner_id = app_uid()
    OR (owner_id IS NULL AND visibility = 'catalog' AND status = 'approved'
        AND app_role() IN ('teacher', 'school_admin', 'system_admin'))
  );--> statement-breakpoint
-- Writes: only your own private rows. The catalog is written through the owner connection.
CREATE POLICY "bank_questions_insert" ON "bank_questions" FOR INSERT TO iqraa_app
  WITH CHECK (owner_id = app_uid() AND visibility = 'private'
              AND app_role() IN ('teacher', 'school_admin', 'system_admin'));--> statement-breakpoint
CREATE POLICY "bank_questions_update" ON "bank_questions" FOR UPDATE TO iqraa_app
  USING (owner_id = app_uid() AND visibility = 'private')
  WITH CHECK (owner_id = app_uid() AND visibility = 'private');--> statement-breakpoint
CREATE POLICY "bank_questions_delete" ON "bank_questions" FOR DELETE TO iqraa_app
  USING (owner_id = app_uid() AND visibility = 'private');
```

- [ ] **Step 5: Classify the table.** In `rlsCoverage.test.ts`, change the PROTECTED line `"student_report_notes", "student_skill_ratings",` to `"student_report_notes", "student_skill_ratings", "bank_questions",`.

- [ ] **Step 6: Run the checks that need Postgres**

Run (needs a throwaway database; see CLAUDE.md note about the repo-root `.env`):
`RLS_TEST_DATABASE_URL=<throwaway> pnpm --filter @workspace/db run migrate -- --from-env` then `RLS_TEST_DATABASE_URL=<throwaway> pnpm --filter @workspace/db test -- src/__tests__/rlsCoverage.test.ts`
Expected: PASS. If no Postgres is available in the sandbox, install one (`apt-get install -y postgresql`) or say plainly in the PR that the DB suites ran only in CI.

- [ ] **Step 7: Commit**

```bash
git add lib/db/src/schema/bankQuestions.ts lib/db/src/schema/index.ts lib/db/migrations lib/db/src/__tests__/rlsCoverage.test.ts
git commit -m "feat(db): bank_questions table with row-level security"
```

---

### Task 2: RLS behaviour tests

**Files:**
- Create: `lib/db/src/__tests__/bankQuestionsRls.test.ts`

**Interfaces:**
- Consumes: `seed`, `TEST_URL`, `Fixture` from `../testing/rlsHarness.ts` (`ids.teacherA`, `ids.teacherB`; check the harness for the exact id names and a student id), `asUser` from `../identity.ts`, `ScopedPool` from `../scopedPool.ts` — same shape as `rlsMatrix.test.ts`.

- [ ] **Step 1: Write the test** (follow `rlsMatrix.test.ts` for the `before/after/as/col` helpers; copy them, do not import them):

```ts
// lib/db/src/__tests__/bankQuestionsRls.test.ts
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { asUser } from "../identity.ts";
import { ScopedPool } from "../scopedPool.ts";
import { seed, TEST_URL, type Fixture } from "../testing/rlsHarness.ts";

describe("bank_questions row-level security", { skip: !TEST_URL && "RLS_TEST_DATABASE_URL not set" }, () => {
  let owner!: pg.Pool; let scoped!: ScopedPool; let fx!: Fixture; let ids: Fixture["ids"];
  const created: string[] = [];

  const insertAsOwner = async (ownerId: string | null, vis: "catalog" | "private", status: string, hash: string) => {
    const r = await owner.query(
      `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, status, origin, stem_hash)
       VALUES ($1,$2,'kb-test-lesson','short_answer','{"prompt":"p"}','{"modelAnswer":"a"}','teacher',$3,'typed',$4) RETURNING id`,
      [ownerId, vis, status, hash]);
    created.push(r.rows[0].id);
    return r.rows[0].id as string;
  };

  before(async () => {
    owner = new pg.Pool({ connectionString: TEST_URL, max: 2 });
    scoped = new ScopedPool({ connectionString: TEST_URL, max: 4 }, true);
    fx = await seed(owner); ids = fx.ids;
  });
  after(async () => {
    if (created.length) await owner?.query(`DELETE FROM bank_questions WHERE id = ANY($1)`, [created]);
    await fx?.cleanup(); await scoped?.end(); await owner?.end();
  });

  const as = <T>(key: keyof Fixture["ids"], role: string, fn: () => Promise<T>) =>
    asUser({ userId: ids[key]!, role }, fn);
  const col = async (sql: string, values: unknown[] = []) =>
    (await scoped.query(sql, values)).rows.map((r: Record<string, unknown>) => Object.values(r)[0]);

  test("a teacher sees approved catalog rows and their own, not drafts, retired rows or another teacher's", async () => {
    const cat = await insertAsOwner(null, "catalog", "approved", "h-cat");
    const draft = await insertAsOwner(null, "catalog", "draft", "h-draft");
    const retired = await insertAsOwner(null, "catalog", "retired", "h-ret");
    const mineA = await insertAsOwner(ids.teacherA, "private", "approved", "h-a");
    const mineB = await insertAsOwner(ids.teacherB, "private", "approved", "h-b");
    const all = [cat, draft, retired, mineA, mineB];
    await as("teacherA", "teacher", async () => {
      const seen = await col(`SELECT id FROM bank_questions WHERE id = ANY($1)`, [all]);
      assert.deepEqual([...seen].sort(), [cat, mineA].sort());
    });
  });

  test("no identity reads anything", async () => {
    assert.deepEqual(await col(`SELECT id FROM bank_questions WHERE id = ANY($1)`, [created]), []);
  });

  test("a student account reads nothing, catalog included", () =>
    as("teacherA", "student", async () => {
      assert.deepEqual(await col(`SELECT id FROM bank_questions WHERE owner_id IS NULL AND id = ANY($1)`, [created]), []);
    }));

  test("a teacher inserts their own private row, and cannot insert a catalog row or one in another's name", () =>
    as("teacherA", "teacher", async () => {
      await scoped.query(
        `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, origin, stem_hash)
         VALUES ($1,'private','kb-test-lesson','short_answer','{}','{}','teacher','typed','h-ins')`, [ids.teacherA]);
      await assert.rejects(scoped.query(
        `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, origin, stem_hash)
         VALUES (NULL,'catalog','kb-test-lesson','short_answer','{}','{}','teacher','typed','h-cat2')`), /row-level security|violates/);
      await assert.rejects(scoped.query(
        `INSERT INTO bank_questions (owner_id, visibility, lesson_id, type, body, expected_answer, key_basis, origin, stem_hash)
         VALUES ($1,'private','kb-test-lesson','short_answer','{}','{}','teacher','typed','h-x')`, [ids.teacherB]), /row-level security/);
    }));

  test("a teacher cannot update or delete a catalog row or another teacher's row", async () => {
    const cat = await insertAsOwner(null, "catalog", "approved", "h-cat3");
    const other = await insertAsOwner(ids.teacherB, "private", "approved", "h-b2");
    await as("teacherA", "teacher", async () => {
      for (const id of [cat, other]) {
        const u = await scoped.query(`UPDATE bank_questions SET marks = 9 WHERE id = $1`, [id]);
        assert.equal(u.rowCount, 0);
        const d = await scoped.query(`DELETE FROM bank_questions WHERE id = $1`, [id]);
        assert.equal(d.rowCount, 0);
      }
    });
    const still = await owner.query(`SELECT count(*)::int AS n FROM bank_questions WHERE id = ANY($1)`, [[cat, other]]);
    assert.equal(still.rows[0].n, 2);
  });

  test("a teacher cannot hand their row to the catalog by update", async () => {
    const mine = await insertAsOwner(ids.teacherA, "private", "draft", "h-promote");
    await as("teacherA", "teacher", async () => {
      await assert.rejects(
        scoped.query(`UPDATE bank_questions SET visibility = 'catalog', owner_id = NULL WHERE id = $1`, [mine]),
        /row-level security|violates/);
    });
  });

  test("the same stem twice for one owner and lesson is refused; the catalog counts as one owner", async () => {
    await insertAsOwner(null, "catalog", "approved", "h-dup");
    await assert.rejects(insertAsOwner(null, "catalog", "approved", "h-dup"), /unique|duplicate/);
  });
});
```

- [ ] **Step 2: Run it.** `RLS_TEST_DATABASE_URL=<throwaway> pnpm --filter @workspace/db test -- src/__tests__/bankQuestionsRls.test.ts`
Expected: PASS (7 tests). If the harness uses different fixture id names, adjust to the real ones (read `testing/rlsHarness.ts`); do not weaken an assertion to make it pass. If the "student reads nothing" test fails because `as("teacherA","student")` is the wrong shape, use whichever fixture user the matrix test uses for a student and keep the assertion.

- [ ] **Step 3: Commit**

```bash
git add lib/db/src/__tests__/bankQuestionsRls.test.ts
git commit -m "test(db): who can read and write bank_questions"
```

---

### Task 3: Pure mapping — stem hash and book item → bank row

**Files:**
- Modify: `lib/curriculum/src/bookItems.ts` (add `allBookItems`)
- Create: `artifacts/api-server/src/modules/questionBank/stemHash.ts`
- Create: `artifacts/api-server/src/modules/questionBank/fromBookItem.ts`
- Test: `artifacts/api-server/src/modules/questionBank/__tests__/fromBookItem.test.ts`

**Interfaces:**
- Consumes: `BookItem`, `displayMath`, `bookCitation`, `bookStatusLabel`, `SERVED_STATUSES` from `@workspace/curriculum`.
- Produces:
  - `allBookItems(): readonly BookItem[]` (curriculum) — every item, any status.
  - `stemHash(stem: string): string` — sha256 hex of `normalizeStem(stem)`.
  - `bookItemToBankRow(item: BookItem): BankRowInput | null`, with
    `type BankRowInput = Omit<BankQuestionInsert, "id" | "createdAt" | "updatedAt">`; returns `null` for a `quarantined` item or a malformed MCQ (fewer than 3 options or key not among options).

- [ ] **Step 1: Export the accessor.** In `lib/curriculum/src/bookItems.ts`, after `ALL` is built, add:

```ts
/** Every book item whatever its status. For seeding the question bank; a paper draws through `takeBookItem`. */
export function allBookItems(): readonly BookItem[] {
  return ALL;
}
```
Make sure `lib/curriculum/src/index.ts` re-exports it if `bookItems.ts` is re-exported by name (check with `grep -n bookItems lib/curriculum/src/index.ts`).

- [ ] **Step 2: Failing test**

```ts
// artifacts/api-server/src/modules/questionBank/__tests__/fromBookItem.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { allBookItems } from "@workspace/curriculum";
import { bookItemToBankRow } from "../fromBookItem.ts";
import { stemHash } from "../stemHash.ts";

describe("stemHash", () => {
  it("ignores spacing and case, keeps numbers", () => {
    assert.equal(stemHash("  Find  x:  2x+3=7 "), stemHash("find x: 2x+3=7"));
    assert.notEqual(stemHash("2x+3=7"), stemHash("2x+3=9"));
  });
});

describe("bookItemToBankRow", () => {
  const items = allBookItems();
  it("copies every non-quarantined item, once each", () => {
    const rows = items.map(bookItemToBankRow).filter(Boolean);
    const expected = items.filter(i => i.status !== "quarantined").length;
    assert.ok(rows.length <= expected && rows.length >= expected - 5, `${rows.length} of ${expected}`);
    const refs = rows.map(r => r!.originRef);
    assert.equal(new Set(refs).size, refs.length);
  });
  it("never labels a computed item verified", () => {
    for (const item of items) {
      const row = bookItemToBankRow(item);
      if (!row) continue;
      if (item.status === "computed") assert.equal(row.keyBasis, "computed");
      if (item.status === "verified") assert.equal(row.keyBasis, "verified");
      assert.equal(row.status, "approved");
      assert.equal(row.origin, "book");
      assert.equal(row.ownerId ?? null, null);
      assert.equal(row.visibility, "catalog");
    }
  });
  it("carries the lesson id, the book citation and a per-owner-unique hash", () => {
    const row = bookItemToBankRow(items.find(i => i.status === "verified")!)!;
    assert.match(row.lessonId, /\S/);
    assert.equal((row.verification as { bookItemId: string }).bookItemId, row.originRef);
    assert.match(row.stemHash, /^[0-9a-f]{64}$/);
  });
  it("drops a multiple-choice item whose key is not among its options", () => {
    const mcq = items.find(i => i.kind === "unit-test-mcq")!;
    const broken = { ...mcq, computedAnswer: "__not an option__" };
    assert.equal(bookItemToBankRow(broken), null);
  });
  it("skips quarantined items", () => {
    const any = items[0]!;
    assert.equal(bookItemToBankRow({ ...any, status: "quarantined" }), null);
  });
});
```
Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/questionBank/__tests__/fromBookItem.test.ts`
Expected: FAIL (modules missing).

- [ ] **Step 3: Implement `stemHash.ts`**

```ts
// artifacts/api-server/src/modules/questionBank/stemHash.ts
import { createHash } from "node:crypto";

/** Lower-case, collapse whitespace; digits and operators are kept ("same sentence, different numbers" is a different question). */
export function normalizeStem(stem: string): string {
  return stem.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
}

export function stemHash(stem: string): string {
  return createHash("sha256").update(normalizeStem(stem)).digest("hex");
}
```

- [ ] **Step 4: Implement `fromBookItem.ts`** (body shapes are the ones `buildBookQuestion` in `modules/assessment/mockGenerator.ts` produces, so a bank row can later be copied into an evaluation question unchanged):

```ts
// artifacts/api-server/src/modules/questionBank/fromBookItem.ts
import { bookCitation, bookStatusLabel, displayMath, type BookItem } from "@workspace/curriculum";
import type { BankKeyBasis, BankQuestionInsert } from "@workspace/db";
import { stemHash } from "./stemHash.ts";

export type BankRowInput = Omit<BankQuestionInsert, "id" | "createdAt" | "updatedAt">;

const KEY_BASIS: Record<string, BankKeyBasis | undefined> = {
  verified: "verified",
  computed: "computed",
  "book-key": "book-key",
};
const DIFFICULTY = { easy: "basic", medium: "standard", hard: "advanced" } as const;

/** One book item as an approved catalog row, or null when it must not be served. */
export function bookItemToBankRow(item: BookItem): BankRowInput | null {
  const keyBasis = KEY_BASIS[item.status];
  if (!keyBasis) return null; // quarantined (or anything unknown) is never copied
  const prompt = displayMath(`${item.instruction}\n${item.stem}`);
  const visual = item.visual ? { visual: item.visual } : {};
  const verification = {
    bookItemId: item.id,
    bookStatus: item.status,
    verificationSource: item.verificationSource,
    citationAr: bookCitation(item, "ar"),
    citationEn: bookCitation(item, "en"),
    labelAr: bookStatusLabel(item, "ar"),
    labelEn: bookStatusLabel(item, "en"),
  };
  const common = {
    ownerId: null,
    visibility: "catalog" as const,
    lessonId: item.lessonId,
    difficulty: DIFFICULTY[item.tier],
    marks: "1",
    keyBasis,
    verification,
    status: "approved" as const,
    origin: "book" as const,
    originRef: item.id,
    stemHash: stemHash(prompt),
  };

  if (item.kind === "unit-test-mcq") {
    const raw = item.options ?? [];
    const correct = raw.findIndex(o => o === item.computedAnswer);
    if (raw.length < 3 || correct < 0) return null;
    const options = raw.map((text, i) => ({ id: `o${i}`, text: displayMath(text) }));
    return {
      ...common,
      type: "multiple_choice",
      body: { stem: prompt, multiSelect: false, options, ...visual },
      expectedAnswer: { optionIds: [options[correct]!.id] },
      rubric: null,
      gradingMode: "deterministic",
    };
  }
  return {
    ...common,
    type: "short_answer",
    body: { prompt, ...visual },
    expectedAnswer: { modelAnswer: displayMath(item.computedAnswer), keyConcepts: [displayMath(item.computedAnswer)] },
    rubric: null,
    gradingMode: "manual",
  };
}
```
Before finalising: check `QUESTION_TYPES["multiple_choice"].defaultGradingMode` and `["short_answer"].defaultGradingMode` in `modules/assessment/questionTypes.ts` and use those exact values instead of the two literals above; check `BookItem.tier` values match `easy|medium|hard`.

- [ ] **Step 5: Run the test.** Same command. Expected: PASS. If the "copies every non-quarantined item" count assertion fails by more than a malformed MCQ or two, print which ids returned null and decide with the user whether those items are legitimately malformed; do not widen the tolerance silently.

- [ ] **Step 6: Commit**

```bash
git add lib/curriculum/src/bookItems.ts lib/curriculum/src/index.ts artifacts/api-server/src/modules/questionBank
git commit -m "feat(question-bank): map book items to bank rows"
```

---

### Task 4: Idempotent seed

**Files:**
- Create: `artifacts/api-server/src/modules/questionBank/seedBook.ts`
- Create: `artifacts/api-server/scripts/seed-question-bank.ts`
- Modify: `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts` (pin the new file; read the test to see its format)
- Modify: `artifacts/api-server/package.json` (script `"seed:question-bank": "node --experimental-strip-types scripts/seed-question-bank.ts"`; mirror how the other scripts here are invoked)
- Test: `artifacts/api-server/src/modules/questionBank/__tests__/seedBook.db.test.ts`

**Interfaces:**
- Consumes: `bookItemToBankRow`, `allBookItems`, `systemDb`, `bankQuestions`.
- Produces: `seedBookItems(): Promise<{ inserted: number; updated: number; skipped: number }>`.

- [ ] **Step 1: Failing DB test** (pattern of `grade1EvaluationTypesMigration.db.test.ts`: `describeDb`, `setupTestDb` from `test-support`; read `test-support/testDb.ts` to see whether `systemDb` can be pointed at the test database — if it reads `DATABASE_URL`, set it before importing, as other `.db.test.ts` files do):

```ts
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import { describeDb } from "../../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../../test-support/testDb.ts";

describeDb("question bank book seed", () => {
  let db: TestDb;
  before(async () => { db = await setupTestDb(); });
  after(async () => { await db?.close?.(); });

  it("inserts the catalog once and is a no-op the second time", async () => {
    const { seedBookItems } = await import("../seedBook.ts");
    const first = await seedBookItems();
    assert.ok(first.inserted > 200, `inserted ${first.inserted}`);
    const second = await seedBookItems();
    assert.equal(second.inserted, 0);
    const n = await db.pool.query(`SELECT count(*)::int AS n FROM bank_questions WHERE origin = 'book'`);
    assert.equal(n.rows[0].n, first.inserted + first.updated);
  });

  it("keeps computed items computed", async () => {
    const r = await db.pool.query(`SELECT count(*)::int AS n FROM bank_questions WHERE origin='book' AND key_basis='computed' AND status='approved'`);
    assert.ok(r.rows[0].n > 100);
    const bad = await db.pool.query(`SELECT count(*)::int AS n FROM bank_questions WHERE origin='book' AND key_basis='verified' AND verification->>'bookStatus' <> 'verified'`);
    assert.equal(bad.rows[0].n, 0);
  });
});
```
Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/questionBank/__tests__/seedBook.db.test.ts` — Expected: FAIL (module missing) or skip if no DB URL (then note it).

- [ ] **Step 2: Implement**

```ts
// artifacts/api-server/src/modules/questionBank/seedBook.ts
/**
 * Copies the NCCD book items into the shared catalog. Uses systemDb because the
 * catalog has no owner and RLS gives the app role no catalog write. Idempotent:
 * keyed by (origin='book', origin_ref=item id); a re-run refreshes the content
 * of a row that changed and never creates a second one.
 */
import { sql } from "drizzle-orm";
import { systemDb, bankQuestions } from "@workspace/db";
import { allBookItems } from "@workspace/curriculum";
import { bookItemToBankRow } from "./fromBookItem.ts";

export async function seedBookItems(): Promise<{ inserted: number; updated: number; skipped: number }> {
  let inserted = 0, updated = 0, skipped = 0;
  for (const item of allBookItems()) {
    const row = bookItemToBankRow(item);
    if (!row) { skipped++; continue; }
    const res = await systemDb
      .insert(bankQuestions)
      .values(row)
      .onConflictDoUpdate({
        target: [bankQuestions.origin, bankQuestions.originRef],
        targetWhere: sql`${bankQuestions.originRef} is not null`,
        set: {
          lessonId: row.lessonId, type: row.type, body: row.body, expectedAnswer: row.expectedAnswer,
          rubric: row.rubric ?? null, difficulty: row.difficulty, gradingMode: row.gradingMode,
          keyBasis: row.keyBasis, verification: row.verification, stemHash: row.stemHash,
          status: sql`CASE WHEN ${bankQuestions.status} = 'retired' THEN 'retired' ELSE 'approved' END`,
          updatedAt: sql`now()`,
        },
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });
    if (res[0]?.inserted) inserted++; else updated++;
  }
  return { inserted, updated, skipped };
}
```
Notes: a book question an admin later retires stays retired on re-seed (the CASE). Check the real export name for the owner connection (`grep -rn "export const systemDb" lib/db/src`) and that `@workspace/db` re-exports it.

- [ ] **Step 3: Script**

```ts
// artifacts/api-server/scripts/seed-question-bank.ts
import { seedBookItems } from "../src/modules/questionBank/seedBook.ts";
const r = await seedBookItems();
console.log(JSON.stringify(r));
process.exit(0);
```

- [ ] **Step 4: Pin the file in `systemDbFiles.test.ts`** (read it first; add `modules/questionBank/seedBook.ts` to its list in the same format and place).

- [ ] **Step 5: Run** the DB test, then `systemDbFiles.test.ts`. Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add artifacts/api-server/src/modules/questionBank artifacts/api-server/scripts/seed-question-bank.ts artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts artifacts/api-server/package.json
git commit -m "feat(question-bank): idempotent catalog seed from book items"
```

---

### Task 5: Flag, list query and route

**Files:**
- Modify: `artifacts/api-server/src/lib/features.ts`
- Create: `artifacts/api-server/src/modules/questionBank/list.ts`
- Create: `artifacts/api-server/src/routes/questionBank.ts`
- Modify: `artifacts/api-server/src/routes/index.ts`
- Tests: `artifacts/api-server/src/lib/__tests__/features.test.ts` (add a case), `artifacts/api-server/src/modules/questionBank/__tests__/list.test.ts`, `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` (add cases)

**Interfaces:**
- Produces: `questionBankEnabled(): boolean`; `parseListQuery(q: Record<string, unknown>): { ok: true; value: ListQuery } | { ok: false; error: string }`;
  `interface ListQuery { lessonId: string; scope: "catalog" | "mine" | "all"; type?: QuestionType; difficulty?: Difficulty; limit: number; offset: number }`; route `GET /question-bank/questions` returning `{ items: BankQuestionDto[], total: number }`.
- `BankQuestionDto` = `{ id, lessonId, type, body, expectedAnswer, rubric, difficulty, marks: number, gradingMode, keyBasis, verification, origin, mine: boolean }` — no `ownerId`, `stemHash`, `approvedBy` (another teacher's identity must not leak).

- [ ] **Step 1: Flag + test.** In `features.ts`:

```ts
/** The question bank (`/question-bank/*`). Off unless QUESTION_BANK_ENABLED=true; read per call so a deploy can flip it. */
export function questionBankEnabled(): boolean {
  return process.env.QUESTION_BANK_ENABLED === "true";
}
```
Add to `features.test.ts` (same restore-env pattern): unset → false; `"false"`, `"1"`, `"TRUE"` → false; `"true"` → true.

- [ ] **Step 2: Failing test for `parseListQuery`**

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseListQuery } from "../list.ts";

describe("parseListQuery", () => {
  it("needs a lessonId", () => assert.equal(parseListQuery({}).ok, false));
  it("defaults to all scopes, 50 rows", () => {
    const r = parseListQuery({ lessonId: "kbl-1" });
    assert.ok(r.ok && r.value.scope === "all" && r.value.limit === 50 && r.value.offset === 0);
  });
  it("rejects an unknown scope, type or difficulty rather than ignoring it", () => {
    for (const q of [{ scope: "school" }, { type: "essay" }, { difficulty: "extreme" }])
      assert.equal(parseListQuery({ lessonId: "kbl-1", ...q }).ok, false);
  });
  it("caps limit at 100 and floors offset at 0", () => {
    const r = parseListQuery({ lessonId: "kbl-1", limit: "9999", offset: "-3" });
    assert.ok(r.ok && r.value.limit === 100 && r.value.offset === 0);
  });
});
```

- [ ] **Step 3: Implement `list.ts`** — `parseListQuery` (valid types from `QUESTION_TYPES` keys in `modules/assessment/questionTypes`; difficulties `basic|standard|advanced`; scope `catalog|mine|all`, anything else → error) and:

```ts
export async function listBankQuestions(userId: string, q: ListQuery): Promise<{ items: BankQuestionDto[]; total: number }> {
  const conds = [eq(bankQuestions.lessonId, q.lessonId), ne(bankQuestions.status, "retired")];
  if (q.type) conds.push(eq(bankQuestions.type, q.type));
  if (q.difficulty) conds.push(eq(bankQuestions.difficulty, q.difficulty));
  if (q.scope === "catalog") conds.push(isNull(bankQuestions.ownerId));
  if (q.scope === "mine") conds.push(eq(bankQuestions.ownerId, userId));
  // RLS already limits rows to the approved catalog + the caller's own; the filters above only narrow.
  const where = and(...conds);
  const rows = await db.select().from(bankQuestions).where(where)
    .orderBy(asc(bankQuestions.createdAt), asc(bankQuestions.id)).limit(q.limit).offset(q.offset);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(bankQuestions).where(where);
  return { items: rows.map(r => toDto(r, userId)), total: n };
}
```
with `toDto` mapping `marks: Number(r.marks)`, `mine: r.ownerId === userId`. Use the RLS-scoped `db` (as `readiness.ts` imports it), never `systemDb`.

- [ ] **Step 4: Route**

```ts
// artifacts/api-server/src/routes/questionBank.ts
import { Router, type Response } from "express";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { questionBankEnabled } from "../lib/features.ts";
import { parseListQuery, listBankQuestions } from "../modules/questionBank/list.ts";

const router = Router();

// Path-scoped: this router is mounted without a prefix and must not guard anything else.
router.use("/question-bank", authMiddleware, requireRole(...TEACHER_ROLES));
router.use("/question-bank", (_req, res: Response, next) => {
  if (!questionBankEnabled()) { res.status(404).json({ error: "not_found" }); return; }
  next();
});

router.get("/question-bank/questions", async (req: AuthenticatedRequest, res: Response) => {
  const parsed = parseListQuery(req.query);
  if (!parsed.ok) { res.status(400).json({ error: "invalid_query", detail: parsed.error }); return; }
  res.json(await listBankQuestions(req.user!.id, parsed.value));
});

export default router;
```
Check `req.user!.id` against how `readiness.ts` reads the caller id, and match its error-body shape and async-error handling (does it use `asyncHandler` or try/catch?).

- [ ] **Step 5: Mount** in `routes/index.ts`: `import questionBankRouter from "./questionBank";` and, next to the readiness mount, `router.use(questionBankRouter);` with a one-line comment «The question bank (/question-bank/*): guarded inside, path-scoped, off by default.»

- [ ] **Step 6: mountOrder cases** (read the file's helpers; add inside the existing describe): with the flag unset, `GET /question-bank/questions?lessonId=x` without a token → 401; an unowned path such as `/question-bankz/x` → 404 (not 401); `GET /health`-style existing routes unaffected. If the harness can sign a teacher token, add: flag off → 404; flag on, no `lessonId` → 400; flag on, bad `scope=school` → 400. Set/restore `process.env.QUESTION_BANK_ENABLED` per test.

- [ ] **Step 7: Run** `cd artifacts/api-server && pnpm build && pnpm test` (build first — the mount-order suite boots the bundle). Expected: all pass. Also run `pnpm run typecheck` at the root.

- [ ] **Step 8: Commit**

```bash
git add artifacts/api-server/src/lib/features.ts artifacts/api-server/src/lib/__tests__/features.test.ts artifacts/api-server/src/modules/questionBank artifacts/api-server/src/routes/questionBank.ts artifacts/api-server/src/routes/index.ts artifacts/api-server/src/routes/__tests__/mountOrder.test.ts
git commit -m "feat(question-bank): flag-gated read API"
```

---

### Task 6: Route-level isolation test, write-up, full checks

**Files:**
- Test: `artifacts/api-server/src/routes/__tests__/questionBank.db.test.ts` (only if the repo has a pattern for DB-backed route tests with RLS enforced — look at how `homework.db.test.ts` boots; if it is not practical, cover isolation by Task 2 alone and say so)
- Modify: `docs/status-log.md` (new section at the very top)

- [ ] **Step 1 (conditional): route isolation.** With `RLS_ENFORCE` on and two teachers, teacher B's private row is absent from teacher A's `scope=mine` and `scope=all` lists, and `scope=catalog` lists only `owner_id IS NULL` approved rows. If not practical, skip and record it under "not verified".

- [ ] **Step 2: Status-log entry**, titled «Question bank, PR 1 — schema, book seed and read API — 2026-12-17», with the sections the log uses: *What changed*, *Verified* (commands actually run and their results), *Not verified* (no data in production yet; the seed has not run against the real database; the flag is off; the migration has run only on a throwaway database; RLS under `RLS_ENFORCE` in production not exercised), *Known limits* (read-only; no teacher write path; no UI; seed is a manual step: `pnpm --filter @workspace/api-server run seed:question-bank` with `DATABASE_URL` of the target, run by a person, never in `deploy.yml`).

- [ ] **Step 3: Full checks, read the output**

```bash
pnpm run typecheck
cd artifacts/api-server && pnpm build && pnpm test
cd ../mobile && pnpm test
```
Plus, if Postgres is available, the whole `lib/db` suite. Expected: green. A mobile failure unrelated to this change is reported, not hidden.

- [ ] **Step 4: Diff hygiene.** `git diff --stat origin/main...HEAD` — no `Bin N -> M bytes` lines; `git diff --cached --stat` shows only named paths; grep the diff for Arabic corruption (NUL bytes: `git diff | grep -c $'\x00'` → 0).

- [ ] **Step 5: Commit, then open a draft PR** (only after the user names the branch; PR body: what/why, the flag is off, no «ما الجديد» entry because nothing is user-visible, migration is additive, the seed is a manual follow-up with the command above, list of what was not verified, session footer).

```bash
git add docs/status-log.md artifacts/api-server/src/routes/__tests__
git commit -m "docs: status-log entry for question bank PR 1"
```

---

## Self-review (against the spec)

- Single `bank_questions` table, owner NULL = catalog, `visibility catalog|private`, `school` reserved → Task 1 (check constraint rejects it at DB level; API has no write path yet, so nothing to reject).
- Columns mirror `evaluation_questions`; `key_basis`, `verification`, `status`, `origin`/`origin_ref`, `stem_hash` unique per (owner, lesson), approved_by/at → Task 1.
- RLS: teacher reads approved catalog + own; writes own private only; catalog via systemDb → Tasks 1–2, seed in Task 4.
- Seed of 237 items keeping verified/computed, never upgrading computed → Tasks 3–4 (tests assert it).
- Read API under `/question-bank`, TEACHER_ROLES, path-scoped, flag default off → Task 5.
- Out of PR 1 (belongs to PR 2/3): teacher write endpoints, screen, «ما الجديد», AI batch, admin approval, save-from-paper. The two open spec items (chemistry key check; retired questions not marking copies) are untouched here.
- Names consistent across tasks: `bankQuestions`, `BankQuestionInsert`, `BankRowInput`, `bookItemToBankRow`, `stemHash`, `allBookItems`, `seedBookItems`, `parseListQuery`, `ListQuery`, `listBankQuestions`, `BankQuestionDto`, `questionBankEnabled`.
- Known unknowns the executor must resolve by reading, not guessing: the harness fixture id names (Task 2), `defaultGradingMode` values (Task 3), the `systemDb` export and how DB tests point it at the test database (Task 4), `req.user` shape and async handler convention (Task 5).
