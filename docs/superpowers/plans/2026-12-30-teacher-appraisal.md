# Teacher Appraisal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A school manager records a scored appraisal of one of their teachers (six criteria, rated 1–4, drafts then a frozen final), and the appraised teacher sees their own finalised appraisals read-only.

**Architecture:** Two additive tables (`teacher_appraisals`, `teacher_appraisal_ratings`), RLS-deferred like `material_reviews`, read and written through plain `db` with access decided in one api-server module (`lib/teacherAppraisals.ts`) and six routes in `routes/school.ts`. The app gets a manager form (`/manage-school/appraisal/[id]`), a section on the teacher's manager page, and a «تقييماتي» section on the teacher's `/manager-notes`. The criteria are a code constant kept in two places (API and app) with a test that pins them equal.

**Tech Stack:** Drizzle + Postgres (migrations only), Express, Expo / React Native (RTL-first), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-29-teacher-appraisal-design.md` (read it first; this plan is its argument).

## Global Constraints

- **Never `db push`; schema changes are a migration only.** Edit `lib/db/src/schema`, run `pnpm --filter @workspace/db run generate`, commit `lib/db/migrations/`. Additive only: no `DROP`, `RENAME`, `SET NOT NULL` on an existing column, or type change.
- **A new table gets no grant to `iqraa_app` automatically.** Both new tables are DEFERRED in `lib/db/src/__tests__/rlsCoverage.test.ts` and get a hand-appended `GRANT SELECT, INSERT, UPDATE, DELETE … TO iqraa_app` in the migration, exactly like `0036_sleepy_surge.sql`.
- **A stranger gets 404, never 403.** The one 403 is a manager appraising themselves (`"You cannot appraise yourself"`).
- **A draft is never visible to the appraised teacher** (404). A final one is, read-only, only while they are still a member of the appraisal's school.
- **Final is frozen:** every write route answers 409 `"This appraisal is final"`.
- **No app metric ever feeds a rating.** The activity strip beside the form is read-only context; nothing in the payload is derived from it. The average is «المتوسط (للاطلاع فقط)», never a grade or a ranking.
- **Copy:** «طلبة» never «طلاب»; never «تم التحقق»; never "Iqraa" / "IQRA"; never «منزلي»; never "please ". Say «تقييم داخلي للمدرسة», never Ministry or official. Latin product name is "Iqrra".
- **Criteria wording is a DRAFT for the owner to approve** (spec §1). Do not describe it as the Ministry's form anywhere.
- **Colours from `useColors()`, never `palette`.** Text on a `colors.primary` fill is `colors.primaryForeground`, never `'#fff'`. Use `aria-checked` / `aria-disabled`, never `accessibilityState=`. Touch targets ≥ 44. Spacing and type from `SPACE` / `TYPE` tokens.
- **Routers:** register the fixed `/school/appraisals/mine` BEFORE `/school/appraisals/:id`. Do not add router-wide middleware.
- **File tools:** no `sed -i`, `perl -pi`, python or node replace scripts, no heredoc appends on source. Use Edit/Write. Stage named paths only (never `-A` / `.`) and check `git diff --cached --stat` for strangers and `Bin N -> M bytes` lines before each commit.
- **Imports:** api-server `lib/*` files import siblings with an explicit `.ts` extension; `routes/*` import `../lib/x.js`. Mobile files loaded by `node --test` import with explicit `.ts`.
- **Commits** end with:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`.
- **Where:** worktree `/home/user/wt-appraisal`, branch `claude/teacher-appraisal`. Do not push; the controller does.
- **Test commands** (from the worktree root unless stated):
  - api single test: `cd artifacts/api-server && OPENAI_API_KEY=dummy node --experimental-strip-types --test <path>`
  - api DB tests need `pnpm build` first and `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres` (an admin URL to a throwaway server; see `LOCAL_SETUP.md` §"DB-backed tests"). With no Postgres they SKIP locally and CI runs them with `REQUIRE_DB_TESTS=true`; if you cannot run them, say so plainly in your report — never call them passing.
  - mobile single test: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>.test.ts`
  - whole monorepo typecheck: `pnpm run typecheck` (check the exit code)

---

## File structure

| File | Responsibility |
| --- | --- |
| `lib/db/src/schema/teacherAppraisals.ts` (new) | the two tables and their row types |
| `lib/db/src/schema/index.ts` (modify) | export the new schema file |
| `lib/db/migrations/0039_*.sql` (generated + GRANTs) | the additive migration |
| `lib/db/src/__tests__/rlsCoverage.test.ts` (modify) | classify both tables as DEFERRED |
| `artifacts/api-server/src/lib/appraisalCriteria.ts` (new) | pure: criteria ids, version, limits, `isCriterion`, `isRating`, `averageRating` |
| `artifacts/api-server/src/lib/teacherAppraisals.ts` (new) | access rule + create / save / finalise / get / list |
| `artifacts/api-server/src/routes/school.ts` (modify) | six routes |
| `artifacts/api-server/src/lib/__tests__/appraisalCriteria.test.ts` (new) | pure tests |
| `artifacts/api-server/src/routes/__tests__/teacherAppraisals.db.test.ts` (new) | the access and lifecycle tests |
| `artifacts/mobile/services/teacherAppraisal.ts` (new) | pure: criteria with labels, scale, average, helpers |
| `artifacts/mobile/services/school.ts` (modify) | types + the six calls |
| `artifacts/mobile/services/schoolErrors.ts` (modify) | Arabic text for the new refusals |
| `artifacts/mobile/components/school/RatingPicker.tsx` (new) | four 44-pt rating targets |
| `artifacts/mobile/components/school/AppraisalReadOnly.tsx` (new) | a finished appraisal, read-only |
| `artifacts/mobile/components/school/AppraisalSection.tsx` (new) | «التقييم» section on a teacher's manager page |
| `artifacts/mobile/components/school/MyAppraisals.tsx` (new) | «تقييماتي» section for the teacher |
| `artifacts/mobile/app/manage-school/appraisal/[id].tsx` (new) | the manager's form |
| `artifacts/mobile/app/manager-notes/appraisal/[id].tsx` (new) | the teacher's read-only view |
| `artifacts/mobile/app/manage-school/teacher/[id].tsx`, `app/manager-notes/index.tsx` (modify) | mount the two sections |
| `artifacts/mobile/services/whatsNew.ts`, `services/locales/{ar,en}.ts` (modify) | the «ما الجديد» entry |
| `artifacts/mobile/services/managerGuide.ts` (modify) | guide section + labels |
| `artifacts/mobile/services/__tests__/{teacherAppraisal,appraisalScreens}.test.ts` (new) | pure + source-scan tests |
| `docs/status-log.md` (modify) | write-up at the TOP |

---

### Task 1: Schema, migration, RLS classification

**Files:**
- Create: `lib/db/src/schema/teacherAppraisals.ts`
- Modify: `lib/db/src/schema/index.ts` (add one export line after `export * from "./schoolReviews";`)
- Modify: `lib/db/src/__tests__/rlsCoverage.test.ts` (the `DEFERRED` array)
- Create (generated, then edited): `lib/db/migrations/0039_*.sql` plus `lib/db/migrations/meta/*`

**Interfaces:**
- Produces: `teacherAppraisals`, `teacherAppraisalRatings` tables; types `TeacherAppraisalRow`, `TeacherAppraisalRatingRow`, `AppraisalStatus` (all exported from `@workspace/db`).

- [ ] **Step 1: Write the schema file**

```ts
import { check, index, integer, pgTable, primaryKey, smallint, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { schools } from "./schools";
import { users } from "./users";

export type AppraisalStatus = "draft" | "final";

/**
 * A school manager's appraisal of one of the school's teachers (spec 2026-12-29-teacher-appraisal-design.md §3).
 * The appraisal belongs to the SCHOOL: when the teacher leaves it stays (read-only, «معلم سابق»), and
 * `teacher_id` goes null if the account is deleted. A final row is frozen — a correction is a NEW row that
 * names the old one in `supersedes_id`. Deferred from row-level security like material_reviews: access is
 * decided in code (api-server lib/teacherAppraisals.ts) because a manager reads other teachers' rows.
 */
export const teacherAppraisals = pgTable(
  "teacher_appraisals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    teacherId: uuid("teacher_id").references(() => users.id, { onDelete: "set null" }),
    managerId: uuid("manager_id").references(() => users.id, { onDelete: "set null" }),
    /** Which criteria list (api-server lib/appraisalCriteria.ts) the ratings were written against. */
    criteriaVersion: integer("criteria_version").notNull().default(1),
    status: text("status").$type<AppraisalStatus>().notNull().default("draft"),
    /** Empty string when there is none (not nullable: one less state to read). */
    overallComment: text("overall_comment").notNull().default(""),
    finalisedAt: timestamp("finalised_at", { withTimezone: true }),
    supersedesId: uuid("supersedes_id").references((): AnyPgColumn => teacherAppraisals.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    index("teacher_appraisals_school_teacher_idx").on(t.schoolId, t.teacherId, t.createdAt),
    index("teacher_appraisals_teacher_idx").on(t.teacherId),
    index("teacher_appraisals_supersedes_idx").on(t.supersedesId),
    check("teacher_appraisals_status_check", sql`${t.status} in ('draft', 'final')`),
  ],
);

/** One criterion's rating (1–4) and optional note. Written only while the appraisal is a draft. */
export const teacherAppraisalRatings = pgTable(
  "teacher_appraisal_ratings",
  {
    appraisalId: uuid("appraisal_id").notNull().references(() => teacherAppraisals.id, { onDelete: "cascade" }),
    /** An id from the criteria constant; validated by the route, not by a foreign key. */
    criterion: text("criterion").notNull(),
    rating: smallint("rating").notNull(),
    note: text("note").notNull().default(""),
  },
  t => [
    primaryKey({ columns: [t.appraisalId, t.criterion] }),
    check("teacher_appraisal_ratings_rating_range", sql`${t.rating} between 1 and 4`),
  ],
);

export type TeacherAppraisalRow = typeof teacherAppraisals.$inferSelect;
export type TeacherAppraisalRatingRow = typeof teacherAppraisalRatings.$inferSelect;
```

- [ ] **Step 2: Export it.** Edit `lib/db/src/schema/index.ts`: after the line `export * from "./schoolReviews";` add `export * from "./teacherAppraisals";`.

- [ ] **Step 3: Generate the migration.** Run `pnpm --filter @workspace/db run generate`. Expected: a new `lib/db/migrations/0039_<name>.sql` and updated `meta/`. Open the SQL and confirm it holds exactly two `CREATE TABLE` statements, the indexes, the foreign keys and both `CHECK` constraints, and **no** `DROP`, `RENAME`, `SET NOT NULL` or `ALTER COLUMN`. If the number is not 0039 because `main` moved, use whatever drizzle-kit chose.

- [ ] **Step 4: Append the grants.** With the Edit tool, add to the END of the new SQL file (after its last statement, keeping the `--> statement-breakpoint` separator convention of `0036_sleepy_surge.sql`):

```sql
--> statement-breakpoint
-- The app role reads and writes them like the other deferred tables (rlsCoverage.test.ts): a new table gets no grant on its own.
GRANT SELECT, INSERT, UPDATE, DELETE ON "teacher_appraisals" TO iqraa_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "teacher_appraisal_ratings" TO iqraa_app;
```

- [ ] **Step 5: Classify both tables.** In `lib/db/src/__tests__/rlsCoverage.test.ts`, in the `DEFERRED` array, insert `"teacher_appraisal_ratings", "teacher_appraisals",` immediately before `"teaching_plans",` (alphabetical: `teacher_` sorts before `teachin`).

- [ ] **Step 6: Verify.**
  - `pnpm --filter @workspace/db run generate` again → must report no schema changes (this is CI's "migrations match schema").
  - `pnpm run typecheck` → exit 0.
  - With a throwaway migrated Postgres 16: `RLS_TEST_DATABASE_URL=<url> pnpm --filter @workspace/db run test` → the coverage suite passes. If you have no Postgres, say so.

- [ ] **Step 7: Commit**

```bash
git add lib/db/src/schema/teacherAppraisals.ts lib/db/src/schema/index.ts lib/db/src/__tests__/rlsCoverage.test.ts lib/db/migrations
git diff --cached --stat
git commit -m "Add teacher_appraisals and teacher_appraisal_ratings (workshop item 16)"
```
(Add both commit trailers to the message.)

---

### Task 2: The criteria constant and its pure helpers (API)

**Files:**
- Create: `artifacts/api-server/src/lib/appraisalCriteria.ts`
- Test: `artifacts/api-server/src/lib/__tests__/appraisalCriteria.test.ts`

**Interfaces:**
- Produces (used by Task 3 and pinned by Task 4's test): `APPRAISAL_CRITERIA_VERSION = 1`, `APPRAISAL_CRITERIA_IDS` (readonly tuple of six ids, in display order), `type CriterionId`, `RATING_MIN = 1`, `RATING_MAX = 4`, `NOTE_MAX = 500`, `COMMENT_MAX = 2000`, `isCriterion(v: unknown): v is CriterionId`, `isRating(v: unknown): v is number`, `averageRating(ratings: readonly number[]): number | null`.

- [ ] **Step 1: Write the failing test**

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  APPRAISAL_CRITERIA_IDS, APPRAISAL_CRITERIA_VERSION, COMMENT_MAX, NOTE_MAX, RATING_MAX, RATING_MIN,
  averageRating, isCriterion, isRating,
} from "../appraisalCriteria.ts";

test("six criteria, version 1, in the spec's order", () => {
  assert.equal(APPRAISAL_CRITERIA_VERSION, 1);
  assert.deepEqual([...APPRAISAL_CRITERIA_IDS], ["planning", "methods", "assessment", "classroom", "tools", "conduct"]);
});

test("limits are the spec's", () => {
  assert.equal(RATING_MIN, 1);
  assert.equal(RATING_MAX, 4);
  assert.equal(NOTE_MAX, 500);
  assert.equal(COMMENT_MAX, 2000);
});

test("isCriterion accepts only the six ids", () => {
  for (const id of APPRAISAL_CRITERIA_IDS) assert.equal(isCriterion(id), true);
  for (const bad of ["", "Planning", "other", null, undefined, 1, {}]) assert.equal(isCriterion(bad), false);
});

test("isRating accepts whole numbers 1 to 4 only", () => {
  for (const ok of [1, 2, 3, 4]) assert.equal(isRating(ok), true);
  for (const bad of [0, 5, -1, 2.5, NaN, Infinity, "3", null, undefined]) assert.equal(isRating(bad), false);
});

test("averageRating is the mean to one decimal, and null for none", () => {
  assert.equal(averageRating([]), null);
  assert.equal(averageRating([3, 3, 3, 3, 3, 3]), 3);
  assert.equal(averageRating([4, 3, 3, 3, 3, 3]), 3.2);
  assert.equal(averageRating([1, 2]), 1.5);
  assert.equal(averageRating([3, 3, 3, 4]), 3.3);
});
```

- [ ] **Step 2: Run it to see it fail.** `cd artifacts/api-server && OPENAI_API_KEY=dummy node --experimental-strip-types --test src/lib/__tests__/appraisalCriteria.test.ts` → FAIL, cannot find module `../appraisalCriteria.ts`.

- [ ] **Step 3: Write the module**

```ts
/**
 * The appraisal criteria (spec 2026-12-29-teacher-appraisal-design.md §1). The ids and limits live here and the
 * app keeps its own labelled copy (artifacts/mobile/services/teacherAppraisal.ts); a mobile test pins the two
 * id lists equal. The WORDING is a draft the owner approves, and an appraisal stores the version it was written
 * against, so improving a label later never changes what an old appraisal said.
 */
export const APPRAISAL_CRITERIA_VERSION = 1;

export const APPRAISAL_CRITERIA_IDS = ["planning", "methods", "assessment", "classroom", "tools", "conduct"] as const;
export type CriterionId = (typeof APPRAISAL_CRITERIA_IDS)[number];

export const RATING_MIN = 1;
export const RATING_MAX = 4;
export const NOTE_MAX = 500;
export const COMMENT_MAX = 2000;

export function isCriterion(v: unknown): v is CriterionId {
  return typeof v === "string" && (APPRAISAL_CRITERIA_IDS as readonly string[]).includes(v);
}

export function isRating(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= RATING_MIN && v <= RATING_MAX;
}

/** The mean of the ratings to one decimal, for reference only; null when there is none. */
export function averageRating(ratings: readonly number[]): number | null {
  if (ratings.length === 0) return null;
  const sum = ratings.reduce((a, b) => a + b, 0);
  return Math.round((sum / ratings.length) * 10) / 10;
}
```

- [ ] **Step 4: Run it to see it pass.** Same command → all five tests pass.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/lib/appraisalCriteria.ts artifacts/api-server/src/lib/__tests__/appraisalCriteria.test.ts
git diff --cached --stat
git commit -m "Add the appraisal criteria constant and helpers"
```

---

### Task 3: The data layer, the routes and the access tests

**Files:**
- Create: `artifacts/api-server/src/lib/teacherAppraisals.ts`
- Modify: `artifacts/api-server/src/routes/school.ts` (one import line, one block of routes)
- Test: `artifacts/api-server/src/routes/__tests__/teacherAppraisals.db.test.ts`

**Interfaces:**
- Consumes: Task 1 tables, Task 2 helpers, `SchoolRuleError`, `isManagerOf`, `lockSchool` from `./schoolMembership.ts`.
- Produces (route JSON, all consumed by Task 4's client): `AppraisalSummary`, `AppraisalDetail` as below; `POST /school/:schoolId/teachers/:teacherId/appraisals` → 201 `{ appraisal: AppraisalDetail }`; `PUT /school/appraisals/:id` → `{ appraisal }`; `POST /school/appraisals/:id/finalise` → `{ appraisal }`; `GET /school/appraisals/:id` → `{ appraisal }`; `GET /school/:schoolId/teachers/:teacherId/appraisals` → `{ items: AppraisalSummary[] }`; `GET /school/appraisals/mine` → `{ items: AppraisalSummary[] }`.

Refusal messages (exact strings; Task 4 maps them to Arabic):
`404 "Not found"`, `403 "You cannot appraise yourself"`, `400 "supersedesId must name a final appraisal of this teacher"`, `409 "This appraisal was already replaced"`, `400 "ratings must be a list of criterion, rating and note"`, `400 "Ratings must be whole numbers from 1 to 4"`, `400 "Write a note of up to 500 characters"`, `400 "Write a comment of up to 2000 characters"`, `409 "This appraisal is final"`, `409 "This teacher has left the school"`, `400 "Rate every criterion before finalising"`.

- [ ] **Step 1: Write the failing DB test** (`teacherAppraisals.db.test.ts`):

```ts
/**
 * A school manager appraises a teacher (spec 2026-12-29-teacher-appraisal-design.md §2-§4).
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { APPRAISAL_CRITERIA_IDS } from "../../lib/appraisalCriteria.ts";

describeDb("a school manager appraises a teacher", () => {
  let db: TestDb;
  let server: TestServer;
  const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
  const user = async (first: string, role = "teacher") =>
    (await q(`INSERT INTO users (first_name, last_name, role, email, email_verified) VALUES ($1, 'T', $2, $3, true) RETURNING id`,
      [first, role, `${crypto.randomUUID()}@example.test`]))[0].id as string;
  const school = async (code: string) => (await q(`INSERT INTO schools (name, join_code) VALUES ('مدرسة', $1) RETURNING id`, [code]))[0].id as string;
  const member = (u: string, s: string | null) => q(`UPDATE users SET school_id = $2 WHERE id = $1`, [u, s]);
  const manager = async (u: string, s: string) => {
    await member(u, s);
    await q(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [s, u]);
  };
  let sA = "", sB = "", mA = "", mA2 = "", tA = "", tA2 = "", tB = "", mB = "", outsider = "";

  const six = (rating = 3, note = "") => APPRAISAL_CRITERIA_IDS.map(criterion => ({ criterion, rating, note }));
  const create = (as: string, schoolId: string, teacherId: string, body?: Record<string, unknown>) =>
    call(server, "POST", `/school/${schoolId}/teachers/${teacherId}/appraisals`, as, body);
  const save = (as: string, id: string, body: Record<string, unknown>) => call(server, "PUT", `/school/appraisals/${id}`, as, body);
  const finalise = (as: string, id: string) => call(server, "POST", `/school/appraisals/${id}/finalise`, as);
  const get = (as: string, id: string) => call(server, "GET", `/school/appraisals/${id}`, as);
  /** A new draft by mA for `teacher`, returning its id. */
  const draftFor = async (teacher: string) => {
    const r = await create(mA, sA, teacher);
    assert.equal(r.status, 201, r.text);
    return r.json.appraisal.id as string;
  };
  /** A finished appraisal: draft, six ratings, finalised. */
  const finalFor = async (teacher: string, rating = 3) => {
    const id = await draftFor(teacher);
    assert.equal((await save(mA, id, { ratings: six(rating), overallComment: "جيد" })).status, 200);
    assert.equal((await finalise(mA, id)).status, 200);
    return id;
  };

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
    sA = await school("APRSCHA1"); sB = await school("APRSCHB1");
    mA = await user("Amal"); await manager(mA, sA);
    mA2 = await user("Noor"); await manager(mA2, sA);
    tA = await user("Basma"); await member(tA, sA);
    tA2 = await user("Huda"); await member(tA2, sA);
    tB = await user("Dana"); await member(tB, sB);
    mB = await user("Maha"); await manager(mB, sB);
    outsider = await user("Eman");
  });
  after(async () => { await server?.stop(); await db?.drop(); });

  it("a manager creates a draft for a teacher of their school", async () => {
    const r = await create(mA, sA, tA);
    assert.equal(r.status, 201, r.text);
    const a = r.json.appraisal;
    assert.equal(a.status, "draft");
    assert.equal(a.schoolId, sA);
    assert.equal(a.teacherId, tA);
    assert.equal(a.criteriaVersion, 1);
    assert.equal(a.ratedCount, 0);
    assert.equal(a.average, null);
    assert.equal(a.viewer, "manager");
    assert.equal(a.canEdit, true);
    assert.equal(a.canFinalise, false);
  });

  it("anyone else is told 404, never 403, on every route", async () => {
    const id = await draftFor(tA);
    for (const who of [outsider, tA, tA2, mB, tB]) {
      assert.equal((await create(who, sA, tA2)).status, 404, "create");
      assert.equal((await get(who, id)).status, 404, "get");
      assert.equal((await save(who, id, { overallComment: "x" })).status, 404, "save");
      assert.equal((await finalise(who, id)).status, 404, "finalise");
      assert.equal((await call(server, "GET", `/school/${sA}/teachers/${tA}/appraisals`, who)).status, 404, "list");
    }
    assert.equal((await get(mA, "not-a-uuid")).status, 404);
  });

  it("a teacher not in the manager's school, or not a member, cannot be appraised", async () => {
    assert.equal((await create(mA, sA, tB)).status, 404);
    assert.equal((await create(mA, sA, outsider)).status, 404);
  });

  it("a manager cannot appraise themselves (403), on any write route", async () => {
    assert.equal((await create(mA, sA, mA)).status, 403);
    // A co-manager is a teacher of the school too: mA appraises mA2, then mA2 may not write to it.
    const id = await draftFor(mA2);
    assert.equal((await save(mA2, id, { overallComment: "x" })).status, 403);
    assert.equal((await finalise(mA2, id)).status, 403);
    // …and their own draft is invisible to them.
    assert.equal((await get(mA2, id)).status, 404);
  });

  it("a draft is invisible to the appraised teacher", async () => {
    const id = await draftFor(tA2);
    assert.equal((await get(tA2, id)).status, 404);
    const mine = await call(server, "GET", "/school/appraisals/mine", tA2);
    assert.equal(mine.status, 200);
    assert.deepEqual(mine.json.items, []);
  });

  it("saving ratings and a comment on a draft", async () => {
    const id = await draftFor(tA);
    const r = await save(mA, id, { ratings: [{ criterion: "planning", rating: 4, note: "  خطط واضحة " }, { criterion: "methods", rating: 2 }], overallComment: " ملاحظة عامة " });
    assert.equal(r.status, 200, r.text);
    const a = r.json.appraisal;
    assert.equal(a.ratedCount, 2);
    assert.equal(a.average, 3);
    assert.equal(a.overallComment, "ملاحظة عامة");
    assert.deepEqual(a.ratings.map((x: { criterion: string }) => x.criterion), ["planning", "methods"]);
    assert.equal(a.ratings[0].note, "خطط واضحة");
    assert.equal(a.canFinalise, false);
    // Saving again REPLACES the set of ratings.
    const again = await save(mA, id, { ratings: [{ criterion: "classroom", rating: 1 }] });
    assert.equal(again.json.appraisal.ratedCount, 1);
    assert.equal(again.json.appraisal.overallComment, "ملاحظة عامة");
  });

  it("refuses bad input with 400", async () => {
    const id = await draftFor(tA);
    const bad = async (body: Record<string, unknown>) => (await save(mA, id, body)).status;
    assert.equal(await bad({ ratings: "x" }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "nope", rating: 3 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 5 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 0 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 2.5 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: "3" }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 3 }, { criterion: "planning", rating: 4 }] }), 400);
    assert.equal(await bad({ ratings: [{ criterion: "planning", rating: 3, note: "ا".repeat(501) }] }), 400);
    assert.equal(await bad({ overallComment: "ا".repeat(2001) }), 400);
    assert.equal(await bad({ overallComment: 5 }), 400);
    assert.equal((await save(mA, id, { ratings: [{ criterion: "planning", rating: 3, note: "ا".repeat(500) }] })).status, 200);
  });

  it("finalising needs all six ratings, then freezes the appraisal", async () => {
    const id = await draftFor(tA);
    await save(mA, id, { ratings: six().slice(0, 5) });
    const early = await finalise(mA, id);
    assert.equal(early.status, 400);
    assert.equal((await save(mA, id, { ratings: six(4) })).json.appraisal.canFinalise, true);
    const ok = await finalise(mA2, id); // a co-manager may finalise
    assert.equal(ok.status, 200, ok.text);
    const a = ok.json.appraisal;
    assert.equal(a.status, "final");
    assert.ok(a.finalisedAt);
    assert.equal(a.average, 4);
    assert.equal(a.canEdit, false);
    assert.equal((await save(mA, id, { overallComment: "تعديل" })).status, 409);
    assert.equal((await finalise(mA, id)).status, 409);
  });

  it("two finalises at once report one change", async () => {
    const id = await draftFor(tA);
    await save(mA, id, { ratings: six() });
    const [a, b] = await Promise.all([finalise(mA, id), finalise(mA2, id)]);
    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  });

  it("the teacher sees their final appraisal, read-only", async () => {
    const id = await finalFor(tA2, 4);
    const r = await get(tA2, id);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.appraisal.viewer, "teacher");
    assert.equal(r.json.appraisal.canEdit, false);
    assert.equal(r.json.appraisal.canFinalise, false);
    const mine = await call(server, "GET", "/school/appraisals/mine", tA2);
    assert.ok(mine.json.items.some((x: { id: string }) => x.id === id));
    // …and cannot write to it: a plain teacher gets 404.
    assert.equal((await save(tA2, id, { overallComment: "x" })).status, 404);
    assert.equal((await finalise(tA2, id)).status, 404);
  });

  it("a manager who is appraised sees their own final appraisal as a teacher", async () => {
    const id = await finalFor(mA2);
    const r = await get(mA2, id);
    assert.equal(r.status, 200);
    assert.equal(r.json.appraisal.viewer, "teacher");
    assert.equal(r.json.appraisal.canEdit, false);
  });

  it("a teacher who left loses sight of it; the manager keeps it, marked former", async () => {
    const leaver = await user("Layla"); await member(leaver, sA);
    const final = await finalFor(leaver);
    const draft = await draftFor(leaver);
    await member(leaver, null);
    assert.equal((await get(leaver, final)).status, 404);
    assert.deepEqual((await call(server, "GET", "/school/appraisals/mine", leaver)).json.items, []);
    const seen = await get(mA, final);
    assert.equal(seen.status, 200);
    assert.equal(seen.json.appraisal.former, true);
    assert.equal((await save(mA, draft, { overallComment: "x" })).status, 409);
    assert.equal((await create(mA, sA, leaver)).status, 404);
    const list = await call(server, "GET", `/school/${sA}/teachers/${leaver}/appraisals`, mA);
    assert.equal(list.status, 200);
    assert.equal(list.json.items.length, 2);
  });

  it("deleting the teacher's account keeps the appraisal with no teacher", async () => {
    const gone = await user("Zaid"); await member(gone, sA);
    const id = await finalFor(gone);
    await q(`DELETE FROM users WHERE id = $1`, [gone]);
    const r = await get(mA, id);
    assert.equal(r.status, 200);
    assert.equal(r.json.appraisal.teacherId, null);
    assert.equal(r.json.appraisal.former, true);
  });

  it("a correction supersedes the old appraisal once, and only a final one of the same teacher", async () => {
    const old = await finalFor(tA);
    const newer = await create(mA, sA, tA, { supersedesId: old });
    assert.equal(newer.status, 201, newer.text);
    assert.equal(newer.json.appraisal.supersedesId, old);
    assert.equal((await create(mA, sA, tA, { supersedesId: old })).status, 409);
    const draft = await draftFor(tA);
    assert.equal((await create(mA, sA, tA, { supersedesId: draft })).status, 400);
    const other = await finalFor(tA2);
    assert.equal((await create(mA, sA, tA, { supersedesId: other })).status, 400);
    assert.equal((await create(mA, sA, tA, { supersedesId: "nope" })).status, 400);
    // The manager's list marks the old one as replaced.
    const list = await call(server, "GET", `/school/${sA}/teachers/${tA}/appraisals`, mA);
    assert.equal(list.json.items.find((x: { id: string }) => x.id === old).supersededById, newer.json.appraisal.id);
  });

  it("the teacher is never told the id of a replacement that is still a draft", async () => {
    const t = await user("Rana"); await member(t, sA);
    const old = await finalFor(t);
    const replacement = await create(mA, sA, t, { supersedesId: old });
    const mine = await call(server, "GET", "/school/appraisals/mine", t);
    assert.equal(mine.json.items.find((x: { id: string }) => x.id === old).supersededById, null);
    await save(mA, replacement.json.appraisal.id, { ratings: six(4) });
    await finalise(mA, replacement.json.appraisal.id);
    const after = await call(server, "GET", "/school/appraisals/mine", t);
    assert.equal(after.json.items.find((x: { id: string }) => x.id === old).supersededById, replacement.json.appraisal.id);
  });

  it("the manager's list is newest first and closed to others", async () => {
    const t = await user("Sara"); await member(t, sA);
    const first = await draftFor(t);
    const second = await draftFor(t);
    const list = await call(server, "GET", `/school/${sA}/teachers/${t}/appraisals`, mA);
    assert.equal(list.status, 200);
    assert.deepEqual(list.json.items.map((x: { id: string }) => x.id), [second, first]);
    assert.equal((await call(server, "GET", `/school/${sA}/teachers/${mA}/appraisals`, mA)).status, 404);
  });

  it("an upper-case copy of one's own id does not get past the self-checks", async () => {
    assert.equal((await create(mA, sA, mA.toUpperCase())).status, 403);
    assert.equal((await create(mA, sA.toUpperCase(), mA.toUpperCase())).status, 403);
    assert.equal((await call(server, "GET", `/school/${sA}/teachers/${mA.toUpperCase()}/appraisals`, mA)).status, 404);
    // …and a legitimate target still works in upper case.
    assert.equal((await create(mA, sA.toUpperCase(), tA.toUpperCase())).status, 201);
  });

  it("a NUL character in a note or the comment is a 400, not a 500", async () => {
    const id = await draftFor(tA);
    const nul = String.fromCharCode(0);
    assert.equal((await save(mA, id, { ratings: [{ criterion: "planning", rating: 3, note: `a${nul}b` }] })).status, 400);
    assert.equal((await save(mA, id, { overallComment: `a${nul}b` })).status, 400);
  });

  it("strangers get 404 on a FINAL appraisal too, on every route", async () => {
    const id = await finalFor(tA);
    for (const who of [outsider, tA2, mB, tB]) {
      assert.equal((await get(who, id)).status, 404, "get");
      assert.equal((await save(who, id, { overallComment: "x" })).status, 404, "save");
      assert.equal((await finalise(who, id)).status, 404, "finalise");
      assert.equal((await call(server, "GET", `/school/${sA}/teachers/${tA}/appraisals`, who)).status, 404, "list");
    }
  });

  it("the response carries no email, join code or student data", async () => {
    const id = await finalFor(tA);
    const r = await get(mA, id);
    assert.doesNotMatch(r.text, /email|joinCode|join_code|shareCode|studentId/i);
  });
});
```

- [ ] **Step 2: Run it to see it fail.** Build, then run the DB test as the Global Constraints describe. Without Postgres: confirm the file at least typechecks with `pnpm run typecheck` (it will FAIL on the missing module `../../lib/appraisalCriteria.ts`'s siblings only after Task 2; Task 2 exists, so expect it to typecheck) and say the DB run was not possible. With Postgres, expect FAIL (404 on every create: the routes do not exist).

- [ ] **Step 3: Write `lib/teacherAppraisals.ts`**

```ts
/**
 * Teacher appraisals: a manager of a school rates one of its teachers on the fixed criteria
 * (spec 2026-12-29-teacher-appraisal-design.md). Plain `db`: the tables are RLS-deferred, so
 * access is decided HERE, in `accessFor`: the appraised teacher first (even if they also manage the
 * school), then a manager of the appraisal's school, and nobody else (404). Nothing in this file reads
 * app activity or lets it feed a rating.
 */
import { db, teacherAppraisalRatings, teacherAppraisals, users } from "@workspace/db";
import type { TeacherAppraisalRow } from "@workspace/db";
import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { SchoolRuleError, isManagerOf, lockSchool, type Tx } from "./schoolMembership.ts";
import {
  APPRAISAL_CRITERIA_IDS, APPRAISAL_CRITERIA_VERSION, COMMENT_MAX, NOTE_MAX, averageRating, isCriterion, isRating,
} from "./appraisalCriteria.ts";

const LIST_LIMIT = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Viewer = "manager" | "teacher";

export interface AppraisalRating { criterion: string; rating: number; note: string }

export interface AppraisalSummary {
  id: string;
  schoolId: string;
  teacherId: string | null;
  teacherName: string;
  managerName: string;
  status: "draft" | "final";
  criteriaVersion: number;
  ratedCount: number;
  /** The mean of the ratings to one decimal, for reference only. */
  average: number | null;
  finalisedAt: string | null;
  createdAt: string;
  updatedAt: string;
  supersedesId: string | null;
  supersededById: string | null;
  /** The teacher is no longer in the school (or the account is gone): «معلم سابق», read-only. */
  former: boolean;
}

export interface AppraisalDetail extends AppraisalSummary {
  ratings: AppraisalRating[];
  overallComment: string;
  viewer: Viewer;
  canEdit: boolean;
  canFinalise: boolean;
}

const teacherUser = alias(users, "appraisal_teacher");
const managerUser = alias(users, "appraisal_manager");
const fullName = (first: string | null, last: string | null) => `${first ?? ""} ${last ?? ""}`.trim();
const order = (c: string) => (APPRAISAL_CRITERIA_IDS as readonly string[]).indexOf(c);

interface Loaded { summary: AppraisalSummary; ratings: AppraisalRating[]; comment: string }

/**
 * Rows with names, ratings and the replacement marker. `teacherView` hides the id of a replacement that is
 * still a draft: a teacher must not learn that a draft about them exists.
 */
async function load(where: SQL | undefined, teacherView: boolean): Promise<Loaded[]> {
  const onlyFinal = teacherView ? sql`and s.status = 'final'` : sql``;
  const rows = await db
    .select({
      a: teacherAppraisals,
      tFirst: teacherUser.firstName, tLast: teacherUser.lastName, tSchool: teacherUser.schoolId,
      mFirst: managerUser.firstName, mLast: managerUser.lastName,
      supersededById: sql<string | null>`(select s.id from teacher_appraisals s where s.supersedes_id = ${teacherAppraisals.id} ${onlyFinal} limit 1)`,
    })
    .from(teacherAppraisals)
    .leftJoin(teacherUser, eq(teacherUser.id, teacherAppraisals.teacherId))
    .leftJoin(managerUser, eq(managerUser.id, teacherAppraisals.managerId))
    .where(where)
    .orderBy(desc(teacherAppraisals.createdAt), desc(teacherAppraisals.id))
    .limit(LIST_LIMIT);
  if (rows.length === 0) return [];
  const rated = await db.select().from(teacherAppraisalRatings)
    .where(inArray(teacherAppraisalRatings.appraisalId, rows.map(r => r.a.id)));
  return rows.map(r => {
    const ratings = rated
      .filter(x => x.appraisalId === r.a.id)
      .map(x => ({ criterion: x.criterion, rating: x.rating, note: x.note }))
      .sort((p, q) => order(p.criterion) - order(q.criterion));
    return {
      ratings,
      comment: r.a.overallComment,
      summary: {
        id: r.a.id,
        schoolId: r.a.schoolId,
        teacherId: r.a.teacherId,
        teacherName: fullName(r.tFirst, r.tLast),
        managerName: fullName(r.mFirst, r.mLast),
        status: r.a.status,
        criteriaVersion: r.a.criteriaVersion,
        ratedCount: ratings.length,
        average: averageRating(ratings.map(x => x.rating)),
        finalisedAt: r.a.finalisedAt ? r.a.finalisedAt.toISOString() : null,
        createdAt: r.a.createdAt.toISOString(),
        updatedAt: r.a.updatedAt.toISOString(),
        supersedesId: r.a.supersedesId,
        supersededById: r.supersededById,
        former: r.a.teacherId === null || r.tSchool !== r.a.schoolId,
      },
    };
  });
}

function detailOf(x: Loaded, viewer: Viewer): AppraisalDetail {
  const s = x.summary;
  const canEdit = viewer === "manager" && s.status === "draft" && !s.former;
  return {
    ...s,
    ratings: x.ratings,
    overallComment: x.comment,
    viewer,
    canEdit,
    canFinalise: canEdit && s.ratedCount === APPRAISAL_CRITERIA_IDS.length,
  };
}

async function isMember(userId: string, schoolId: string): Promise<boolean> {
  const [u] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, userId)).limit(1);
  return u?.schoolId === schoolId;
}

/** Who may touch this appraisal, and as what. The appraised teacher is a teacher here even if they also manage. */
async function accessFor(userId: string, id: string): Promise<{ row: TeacherAppraisalRow; viewer: Viewer } | null> {
  if (!UUID.test(id)) return null;
  const [row] = await db.select().from(teacherAppraisals).where(eq(teacherAppraisals.id, id)).limit(1);
  if (!row) return null;
  if (row.teacherId === userId) return { row, viewer: "teacher" };
  if (await isManagerOf(userId, row.schoolId)) return { row, viewer: "manager" };
  return null;
}

/** For the write routes: a manager of the school who is not the one being appraised. */
async function managerRef(userId: string, id: string): Promise<TeacherAppraisalRow> {
  const ref = await accessFor(userId, id);
  if (!ref) throw new SchoolRuleError(404, "Not found");
  if (ref.viewer === "teacher") {
    // A teacher who also manages the school learns why; anyone else just gets the stranger's answer.
    if (await isManagerOf(userId, ref.row.schoolId)) throw new SchoolRuleError(403, "You cannot appraise yourself");
    throw new SchoolRuleError(404, "Not found");
  }
  return ref.row;
}

function parseRatings(v: unknown): AppraisalRating[] {
  const shape = "ratings must be a list of criterion, rating and note";
  if (!Array.isArray(v) || v.length > APPRAISAL_CRITERIA_IDS.length) throw new SchoolRuleError(400, shape);
  const seen = new Set<string>();
  return v.map(x => {
    const o = (x ?? {}) as Record<string, unknown>;
    const criterion = o["criterion"];
    const rating = o["rating"];
    const rawNote = o["note"] ?? "";
    if (!isCriterion(criterion) || seen.has(criterion)) throw new SchoolRuleError(400, shape);
    seen.add(criterion);
    if (!isRating(rating)) throw new SchoolRuleError(400, "Ratings must be whole numbers from 1 to 4");
    if (typeof rawNote !== "string" || rawNote.includes("\u0000") || rawNote.trim().length > NOTE_MAX) throw new SchoolRuleError(400, `Write a note of up to ${NOTE_MAX} characters`);
    return { criterion, rating, note: rawNote.trim() };
  });
}

function parseComment(v: unknown): string {
  if (typeof v !== "string" || v.includes("\u0000") || v.trim().length > COMMENT_MAX) throw new SchoolRuleError(400, `Write a comment of up to ${COMMENT_MAX} characters`);
  return v.trim();
}

/** A manager starts a draft for a teacher of their school (optionally correcting an earlier final one). */
export async function createDraft(userId: string, schoolIdIn: string, teacherIdIn: string, input: { supersedesId?: unknown }): Promise<AppraisalDetail> {
  // Ids are compared as strings below: lower-case them so an upper-case copy of one cannot slip past the self-check.
  const me = userId.toLowerCase();
  const schoolId = schoolIdIn.toLowerCase();
  const teacherId = teacherIdIn.toLowerCase();
  if (!(await isManagerOf(userId, schoolId))) throw new SchoolRuleError(404, "Not found");
  if (teacherId === me) throw new SchoolRuleError(403, "You cannot appraise yourself");
  const raw = input.supersedesId ?? null;
  const badSupersedes = new SchoolRuleError(400, "supersedesId must name a final appraisal of this teacher");
  if (raw !== null && (typeof raw !== "string" || !UUID.test(raw))) throw badSupersedes;
  const wanted = raw === null ? null : (raw as string).toLowerCase();
  const id = await db.transaction(async tx => {
    // One lock per school: two managers correcting the same appraisal at once cannot both succeed.
    await lockSchool(tx, schoolId);
    // Still a manager now, under the lock (a demotion or removal may have landed since the check above).
    if (!(await isManagerOf(userId, schoolId, tx))) throw new SchoolRuleError(404, "Not found");
    const [t] = await tx.select({ schoolId: users.schoolId, role: users.role }).from(users).where(eq(users.id, teacherId)).limit(1);
    if (!t || t.schoolId !== schoolId || t.role !== "teacher") throw new SchoolRuleError(404, "Not found");
    if (wanted !== null) {
      const [old] = await tx.select().from(teacherAppraisals).where(eq(teacherAppraisals.id, wanted)).limit(1);
      if (!old || old.schoolId !== schoolId || old.teacherId !== teacherId || old.status !== "final") throw badSupersedes;
      const [taken] = await tx.select({ id: teacherAppraisals.id }).from(teacherAppraisals).where(eq(teacherAppraisals.supersedesId, wanted)).limit(1);
      if (taken) throw new SchoolRuleError(409, "This appraisal was already replaced");
    }
    const [row] = await tx.insert(teacherAppraisals)
      .values({ schoolId, teacherId, managerId: userId, criteriaVersion: APPRAISAL_CRITERIA_VERSION, supersedesId: wanted })
      .returning({ id: teacherAppraisals.id });
    return row!.id;
  });
  return detailOrNotFound(userId, id);
}

/** The appraisal as `userId` sees it; never null: a vanished row is the stranger's 404. */
async function detailOrNotFound(userId: string, id: string): Promise<AppraisalDetail> {
  const d = await getAppraisal(userId, id);
  if (!d) throw new SchoolRuleError(404, "Not found");
  return d;
}

/**
 * Lock order is always the school row, then the appraisal row. The caller read `ref` without a lock only to learn
 * the school; once both locks are held the row is re-read and must still belong to it, and the caller must still manage it.
 */
async function lockedDraftRow(tx: Tx, userId: string, ref: TeacherAppraisalRow): Promise<TeacherAppraisalRow> {
  await lockSchool(tx, ref.schoolId);
  if (!(await isManagerOf(userId, ref.schoolId, tx))) throw new SchoolRuleError(404, "Not found");
  const [row] = await tx.select().from(teacherAppraisals).where(eq(teacherAppraisals.id, ref.id)).limit(1).for("update");
  if (!row || row.schoolId !== ref.schoolId) throw new SchoolRuleError(404, "Not found");
  return row;
}

/** Saves ratings and/or the overall comment on a draft. A `ratings` list REPLACES the draft's whole set. */
export async function saveDraft(userId: string, id: string, input: { ratings?: unknown; overallComment?: unknown }): Promise<AppraisalDetail> {
  const ref = await managerRef(userId, id);
  const ratings = input.ratings === undefined ? null : parseRatings(input.ratings);
  const comment = input.overallComment === undefined ? null : parseComment(input.overallComment);
  await db.transaction(async tx => {
    const row = await lockedDraftRow(tx, userId, ref);
    if (row.status !== "draft") throw new SchoolRuleError(409, "This appraisal is final");
    if (!(await teacherStillIn(tx, row))) throw new SchoolRuleError(409, "This teacher has left the school");
    if (ratings) {
      await tx.delete(teacherAppraisalRatings).where(eq(teacherAppraisalRatings.appraisalId, id));
      if (ratings.length > 0) await tx.insert(teacherAppraisalRatings).values(ratings.map(r => ({ appraisalId: id, ...r })));
    }
    await tx.update(teacherAppraisals)
      .set({ ...(comment === null ? {} : { overallComment: comment }), updatedAt: new Date() })
      .where(eq(teacherAppraisals.id, id));
  });
  return detailOrNotFound(userId, id);
}

/** Freezes a draft that has all six criteria rated. The row lock makes two finalises at once report one change. */
export async function finalise(userId: string, id: string): Promise<AppraisalDetail> {
  const ref = await managerRef(userId, id);
  await db.transaction(async tx => {
    const row = await lockedDraftRow(tx, userId, ref);
    if (row.status !== "draft") throw new SchoolRuleError(409, "This appraisal is final");
    if (!(await teacherStillIn(tx, row))) throw new SchoolRuleError(409, "This teacher has left the school");
    const [n] = await tx.select({ n: sql<number>`count(*)::int` }).from(teacherAppraisalRatings).where(eq(teacherAppraisalRatings.appraisalId, id));
    if ((n?.n ?? 0) !== APPRAISAL_CRITERIA_IDS.length) throw new SchoolRuleError(400, "Rate every criterion before finalising");
    const now = new Date();
    await tx.update(teacherAppraisals).set({ status: "final", finalisedAt: now, updatedAt: now })
      .where(and(eq(teacherAppraisals.id, id), eq(teacherAppraisals.status, "draft")));
  });
  return detailOrNotFound(userId, id);
}

async function teacherStillIn(tx: Tx, row: TeacherAppraisalRow): Promise<boolean> {
  if (row.teacherId === null) return false;
  const [u] = await tx.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, row.teacherId)).limit(1);
  return u?.schoolId === row.schoolId;
}

/** One appraisal for a manager of its school, or for the appraised teacher once it is final and they are still a member. */
export async function getAppraisal(userId: string, id: string): Promise<AppraisalDetail | null> {
  const ref = await accessFor(userId, id);
  if (!ref) return null;
  if (ref.viewer === "teacher" && (ref.row.status !== "final" || !(await isMember(userId, ref.row.schoolId)))) return null;
  const [one] = await load(eq(teacherAppraisals.id, id), ref.viewer === "teacher");
  return one ? detailOf(one, ref.viewer) : null;
}

/** A manager's list of one teacher's appraisals, drafts included, newest first. Not for the teacher themselves. */
export async function listForTeacher(userId: string, schoolIdIn: string, teacherIdIn: string): Promise<AppraisalSummary[]> {
  const schoolId = schoolIdIn.toLowerCase();
  const teacherId = teacherIdIn.toLowerCase();
  if (!(await isManagerOf(userId, schoolId))) throw new SchoolRuleError(404, "Not found");
  if (teacherId === userId.toLowerCase()) throw new SchoolRuleError(404, "Not found");
  const rows = await load(and(eq(teacherAppraisals.schoolId, schoolId), eq(teacherAppraisals.teacherId, teacherId)), false);
  return rows.map(x => x.summary);
}

/** The teacher's own FINAL appraisals in the school they are in now. */
export async function listMine(userId: string): Promise<AppraisalSummary[]> {
  const [me] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, userId)).limit(1);
  if (!me?.schoolId) return [];
  const rows = await load(
    and(eq(teacherAppraisals.teacherId, userId), eq(teacherAppraisals.schoolId, me.schoolId), eq(teacherAppraisals.status, "final")),
    true,
  );
  return rows.map(x => x.summary);
}
```

- [ ] **Step 4: Register the routes.** First make the existing `uuidParam` in `artifacts/api-server/src/routes/school.ts` end with `return v.toLowerCase();` (ids are compared as strings in the self-checks; an upper-case copy must not slip past them. This also closes the same hole in the existing `DELETE /school/:schoolId/teachers/:teacherId` self-removal guard). Then, in the same file:
  1. After the `import { notifyManagersOfReview, … }` line, add:
     `import { createDraft as createAppraisal, finalise as finaliseAppraisal, getAppraisal, listForTeacher as listTeacherAppraisals, listMine as listMyAppraisals, saveDraft as saveAppraisal } from "../lib/teacherAppraisals.js";`
  2. Immediately BEFORE the line `/** POST /school/join { code } — ask to join; a manager approves. */` add this block (it must stay above any `/school/:schoolId/…` route that could swallow `appraisals`; the fixed `mine` comes first):

```ts
// ── Teacher appraisals (spec 2026-12-29-teacher-appraisal-design.md §4) ──────────────────────────────

/** GET /school/appraisals/mine — the teacher's own FINAL appraisals. Registered before `:id` so `mine` is not read as an id. */
router.get("/school/appraisals/mine", async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ items: await listMyAppraisals(req.user!.id) });
  } catch (err) {
    refuse(res, err, "my appraisals failed");
  }
});

/** GET /school/appraisals/:id — a manager of its school, or the appraised teacher once it is final. */
router.get("/school/appraisals/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const appraisal = await getAppraisal(req.user!.id, uuidParam(req, "id"));
    if (!appraisal) throw new SchoolRuleError(404, "Not found");
    res.json({ appraisal });
  } catch (err) {
    refuse(res, err, "get appraisal failed");
  }
});

/** PUT /school/appraisals/:id { ratings?, overallComment? } — save a draft; a `ratings` list replaces the set. */
router.put("/school/appraisals/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const b = (req.body ?? {}) as Record<string, unknown>;
    res.json({ appraisal: await saveAppraisal(req.user!.id, uuidParam(req, "id"), { ratings: b["ratings"], overallComment: b["overallComment"] }) });
  } catch (err) {
    refuse(res, err, "save appraisal failed");
  }
});

/** POST /school/appraisals/:id/finalise — freeze a draft that has all six criteria rated. */
router.post("/school/appraisals/:id/finalise", async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ appraisal: await finaliseAppraisal(req.user!.id, uuidParam(req, "id")) });
  } catch (err) {
    refuse(res, err, "finalise appraisal failed");
  }
});

/** POST /school/:schoolId/teachers/:teacherId/appraisals { supersedesId? } — a manager starts a draft. */
router.post("/school/:schoolId/teachers/:teacherId/appraisals", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    const teacherId = uuidParam(req, "teacherId");
    const b = (req.body ?? {}) as Record<string, unknown>;
    res.status(201).json({ appraisal: await createAppraisal(req.user!.id, schoolId, teacherId, { supersedesId: b["supersedesId"] }) });
  } catch (err) {
    refuse(res, err, "create appraisal failed");
  }
});

/** GET /school/:schoolId/teachers/:teacherId/appraisals — one teacher's appraisals, for the school's managers. */
router.get("/school/:schoolId/teachers/:teacherId/appraisals", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    const teacherId = uuidParam(req, "teacherId");
    res.json({ items: await listTeacherAppraisals(req.user!.id, schoolId, teacherId) });
  } catch (err) {
    refuse(res, err, "list appraisals failed");
  }
});
```

- [ ] **Step 5: Run the checks.**
  - `pnpm run typecheck` → exit 0.
  - `cd artifacts/api-server && pnpm build && pnpm test` → mount-order suite and everything else pass (the mount-order test must still show unowned paths answering 404, not 401).
  - With Postgres: `TEST_DATABASE_URL=… OPENAI_API_KEY=dummy node --experimental-strip-types --test src/routes/__tests__/teacherAppraisals.db.test.ts` → all pass. Also run `schoolReviews.db.test.ts` and `schoolManager.db.test.ts` to confirm the new routes shadow nothing. If you cannot run DB tests, say so; do not call the task verified on access control.

- [ ] **Step 6: Commit**

```bash
git add artifacts/api-server/src/lib/teacherAppraisals.ts artifacts/api-server/src/routes/school.ts artifacts/api-server/src/routes/__tests__/teacherAppraisals.db.test.ts
git diff --cached --stat
git commit -m "Add teacher appraisal routes: draft, save, finalise, read, list"
```

---

### Task 4: The app's pure module, API client and refusal text

**Files:**
- Create: `artifacts/mobile/services/teacherAppraisal.ts`
- Modify: `artifacts/mobile/services/school.ts` (append types and calls)
- Modify: `artifacts/mobile/services/schoolErrors.ts` (the `KNOWN_AR` table)
- Test: `artifacts/mobile/services/__tests__/teacherAppraisal.test.ts`

**Interfaces:**
- Consumes: the route JSON of Task 3.
- Produces: `APPRAISAL_CRITERIA` (`{ id, ar, en }[]`), `APPRAISAL_SCALE` (`{ value, ar, en, meaningAr, meaningEn }[]`), `averageRating`, `canFinalise(ratings)`, `ratingLabel(value, lang)`, `criterionLabel(id, lang)`, `setRating(list, criterion, rating)`, `setNote(list, criterion, note)`, `toPayload(list)`, `appraisalLine(a, lang, dayText)`; and in `school.ts`: types `AppraisalRating`, `AppraisalSummary`, `AppraisalDetail` and functions `createAppraisal(schoolId, teacherId, supersedesId?)`, `getAppraisal(id)`, `saveAppraisal(id, body)`, `finaliseAppraisal(id)`, `listTeacherAppraisals(schoolId, teacherId)`, `listMyAppraisals()`.

- [ ] **Step 1: Write the failing test** (`teacherAppraisal.test.ts`):

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  APPRAISAL_CRITERIA, APPRAISAL_SCALE, appraisalLine, averageRating, canFinalise, criterionLabel, ratingLabel, setNote, setRating, toPayload,
} from '../teacherAppraisal.ts';

const API = readFileSync(join(import.meta.dirname, '..', '..', '..', 'api-server', 'src', 'lib', 'appraisalCriteria.ts'), 'utf8');

test('the app and the API carry the same criteria ids in the same order', () => {
  const m = /APPRAISAL_CRITERIA_IDS\s*=\s*\[([^\]]*)\]/.exec(API);
  assert.ok(m, 'the API constant is readable');
  const ids = [...m[1]!.matchAll(/"([a-z]+)"/g)].map(x => x[1]);
  assert.deepEqual(ids, APPRAISAL_CRITERIA.map(c => c.id));
});

test('the scale is 1 to 4 and the API agrees on the bounds', () => {
  assert.deepEqual(APPRAISAL_SCALE.map(s => s.value), [1, 2, 3, 4]);
  assert.match(API, /RATING_MIN\s*=\s*1\b/);
  assert.match(API, /RATING_MAX\s*=\s*4\b/);
  assert.match(API, /NOTE_MAX\s*=\s*500\b/);
  assert.match(API, /COMMENT_MAX\s*=\s*2000\b/);
});

test('every criterion and every level has Arabic and English text', () => {
  for (const c of APPRAISAL_CRITERIA) { assert.ok(c.ar.trim()); assert.ok(c.en.trim()); }
  for (const s of APPRAISAL_SCALE) { assert.ok(s.ar.trim() && s.en.trim() && s.meaningAr.trim() && s.meaningEn.trim()); }
});

test('the wording never says official, Ministry, or uses the banned words', () => {
  const all = JSON.stringify([APPRAISAL_CRITERIA, APPRAISAL_SCALE]);
  assert.doesNotMatch(all, /طلاب|تم التحقق|Iqraa|منزلي|Ministry|وزارة/);
});

test('labels look up by id and value', () => {
  assert.equal(criterionLabel('planning', 'ar'), APPRAISAL_CRITERIA[0]!.ar);
  assert.equal(criterionLabel('classroom', 'en'), 'Classroom management');
  assert.equal(ratingLabel(3, 'en'), 'Meets expectations');
  assert.equal(ratingLabel(9, 'en'), '');
});

test('average is the mean to one decimal, null for none', () => {
  assert.equal(averageRating([]), null);
  assert.equal(averageRating([4, 3, 3, 3, 3, 3]), 3.2);
  assert.equal(averageRating([1, 2]), 1.5);
});

test('canFinalise needs all six criteria rated', () => {
  const six = APPRAISAL_CRITERIA.map(c => ({ criterion: c.id, rating: 3, note: '' }));
  assert.equal(canFinalise(six), true);
  assert.equal(canFinalise(six.slice(1)), false);
  assert.equal(canFinalise([]), false);
});

test('setRating adds or replaces one criterion and keeps the display order', () => {
  let l = setRating([], 'methods', 2);
  l = setRating(l, 'planning', 4);
  assert.deepEqual(l.map(x => x.criterion), ['planning', 'methods']);
  l = setRating(l, 'planning', 1);
  assert.equal(l.find(x => x.criterion === 'planning')!.rating, 1);
  assert.equal(l.length, 2);
});

test('setNote only touches a criterion that is already rated, and clips at 500', () => {
  const l = setRating([], 'planning', 3);
  assert.equal(setNote(l, 'planning', 'ملاحظة')[0]!.note, 'ملاحظة');
  assert.deepEqual(setNote(l, 'methods', 'x'), l);
  assert.equal(setNote(l, 'planning', 'ا'.repeat(600))[0]!.note.length, 500);
});

test('toPayload sends only criterion, rating and trimmed note', () => {
  const l = setNote(setRating([], 'planning', 3), 'planning', '  ملاحظة ');
  assert.deepEqual(toPayload(l), [{ criterion: 'planning', rating: 3, note: 'ملاحظة' }]);
});

test('appraisalLine joins status, day and average, and marks a replaced or former one', () => {
  const base = { status: 'final' as const, average: 3.2, former: false, supersededById: null };
  assert.equal(appraisalLine(base, 'en', '3 Jan'), 'Final · 3 Jan · Average 3.2');
  assert.equal(appraisalLine({ ...base, status: 'draft', average: null }, 'ar', '3 كانون الثاني'), 'مسودة · 3 كانون الثاني');
  assert.match(appraisalLine({ ...base, supersededById: 'x' }, 'en', 'd'), /Replaced by a newer appraisal/);
  assert.match(appraisalLine({ ...base, former: true }, 'ar', 'd'), /معلم سابق/);
});
```

- [ ] **Step 2: Run it to see it fail** (module not found).

- [ ] **Step 3: Write `services/teacherAppraisal.ts`**

```ts
/**
 * The appraisal criteria as the app shows them, and the small pure helpers the screens use
 * (spec 2026-12-29-teacher-appraisal-design.md §1, §5). The WORDING is a draft the owner approves; it is
 * an internal school appraisal, never the Ministry's. The ids and limits are pinned equal to
 * artifacts/api-server/src/lib/appraisalCriteria.ts by teacherAppraisal.test.ts.
 */
export type Lang = 'ar' | 'en';

export const APPRAISAL_CRITERIA = [
  { id: 'planning', ar: 'التخطيط والإعداد للدروس', en: 'Lesson planning and preparation' },
  { id: 'methods', ar: 'أساليب التدريس وإشراك الطلبة', en: 'Teaching methods and student engagement' },
  { id: 'assessment', ar: 'التقويم والتغذية الراجعة للطلبة', en: 'Assessment and feedback to students' },
  { id: 'classroom', ar: 'إدارة الصف', en: 'Classroom management' },
  { id: 'tools', ar: 'استخدام أدوات التطبيق ومواده في التعليم', en: 'Using the app’s tools and materials in teaching' },
  { id: 'conduct', ar: 'السلوك المهني والتعاون', en: 'Professional conduct and collaboration' },
] as const;

export type CriterionId = (typeof APPRAISAL_CRITERIA)[number]['id'];

export const APPRAISAL_SCALE = [
  { value: 1, ar: 'يحتاج إلى دعم كبير', en: 'Needs significant support', meaningAr: 'لم يتحقق المطلوب بعد، ويلزمه دعم مباشر.', meaningEn: 'The expectation is not yet met and direct support is needed.' },
  { value: 2, ar: 'في طور التطور', en: 'Developing', meaningAr: 'يتقدّم نحو المطلوب لكنه لا يبلغه بثبات.', meaningEn: 'Moving toward the expectation but not yet consistent.' },
  { value: 3, ar: 'يحقق التوقعات', en: 'Meets expectations', meaningAr: 'يحقق المطلوب بثبات.', meaningEn: 'Meets the expectation consistently.' },
  { value: 4, ar: 'يتجاوز التوقعات', en: 'Exceeds expectations', meaningAr: 'يتجاوز المطلوب ويمكن أن يكون مثالًا لزملائه.', meaningEn: 'Goes beyond the expectation and can be an example to colleagues.' },
] as const;

export const NOTE_MAX = 500;
export const COMMENT_MAX = 2000;

export type AppraisalRatingLike = { criterion: string; rating: number; note: string };

export function criterionLabel(id: string, lang: Lang): string {
  const c = APPRAISAL_CRITERIA.find(x => x.id === id);
  return c ? c[lang] : '';
}

export function ratingLabel(value: number, lang: Lang): string {
  const s = APPRAISAL_SCALE.find(x => x.value === value);
  return s ? s[lang] : '';
}

export function ratingMeaning(value: number, lang: Lang): string {
  const s = APPRAISAL_SCALE.find(x => x.value === value);
  return s ? (lang === 'ar' ? s.meaningAr : s.meaningEn) : '';
}

/** The mean to one decimal, for reference only; null when nothing is rated. */
export function averageRating(ratings: readonly number[]): number | null {
  if (ratings.length === 0) return null;
  return Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10;
}

/** An appraisal can be finalised only when every criterion is rated. */
export function canFinalise(list: readonly AppraisalRatingLike[]): boolean {
  return APPRAISAL_CRITERIA.every(c => list.some(r => r.criterion === c.id));
}

const orderOf = (id: string) => APPRAISAL_CRITERIA.findIndex(c => c.id === id);

/** Adds or replaces one criterion's rating, keeping the criteria in display order and any note already written. */
export function setRating(list: readonly AppraisalRatingLike[], criterion: string, rating: number): AppraisalRatingLike[] {
  const existing = list.find(r => r.criterion === criterion);
  const rest = list.filter(r => r.criterion !== criterion);
  return [...rest, { criterion, rating, note: existing?.note ?? '' }].sort((a, b) => orderOf(a.criterion) - orderOf(b.criterion));
}

/** Sets the note of a criterion that is already rated; anything else is returned unchanged. Clipped at NOTE_MAX. */
export function setNote(list: readonly AppraisalRatingLike[], criterion: string, note: string): AppraisalRatingLike[] {
  if (!list.some(r => r.criterion === criterion)) return [...list];
  return list.map(r => (r.criterion === criterion ? { ...r, note: note.slice(0, NOTE_MAX) } : r));
}

/** What the save call sends: only the three fields, the note trimmed. */
export function toPayload(list: readonly AppraisalRatingLike[]): AppraisalRatingLike[] {
  return list.map(r => ({ criterion: r.criterion, rating: r.rating, note: r.note.trim() }));
}

export function appraisalLine(
  a: { status: 'draft' | 'final'; average: number | null; former: boolean; supersededById: string | null },
  lang: Lang,
  dayText: string,
): string {
  const ar = lang === 'ar';
  const parts = [a.status === 'final' ? (ar ? 'نهائي' : 'Final') : (ar ? 'مسودة' : 'Draft'), dayText];
  if (a.average !== null) parts.push(`${ar ? 'المتوسط' : 'Average'} ${a.average.toFixed(1)}`);
  if (a.supersededById) parts.push(ar ? 'حلّ محله تقييم أحدث' : 'Replaced by a newer appraisal');
  if (a.former) parts.push(ar ? 'معلم سابق' : 'Former teacher');
  return parts.join(' · ');
}
```

- [ ] **Step 4: Run it to see it pass.** Same single-test command; all tests pass.

- [ ] **Step 5: Add the client calls.** Read the end of `services/school.ts`, then with Edit (anchored on its final export's exact last line) append:

```ts
export type AppraisalRating = { criterion: string; rating: number; note: string };
export type AppraisalSummary = {
  id: string; schoolId: string; teacherId: string | null; teacherName: string; managerName: string;
  status: 'draft' | 'final'; criteriaVersion: number; ratedCount: number; average: number | null;
  finalisedAt: string | null; createdAt: string; updatedAt: string;
  supersedesId: string | null; supersededById: string | null; former: boolean;
};
export type AppraisalDetail = AppraisalSummary & {
  ratings: AppraisalRating[]; overallComment: string; viewer: 'manager' | 'teacher'; canEdit: boolean; canFinalise: boolean;
};

export const createAppraisal = (schoolId: string, teacherId: string, supersedesId?: string) =>
  apiJson<{ appraisal: AppraisalDetail }>(`/school/${schoolId}/teachers/${teacherId}/appraisals`, post(supersedesId ? { supersedesId } : undefined));
export const getAppraisal = (id: string) => apiJson<{ appraisal: AppraisalDetail }>(`/school/appraisals/${id}`);
export const saveAppraisal = (id: string, body: { ratings?: AppraisalRating[]; overallComment?: string }) =>
  apiJson<{ appraisal: AppraisalDetail }>(`/school/appraisals/${id}`, { method: 'PUT', body: JSON.stringify(body) });
export const finaliseAppraisal = (id: string) => apiJson<{ appraisal: AppraisalDetail }>(`/school/appraisals/${id}/finalise`, post());
export const listTeacherAppraisals = (schoolId: string, teacherId: string) =>
  apiJson<{ items: AppraisalSummary[] }>(`/school/${schoolId}/teachers/${teacherId}/appraisals`);
export const listMyAppraisals = () => apiJson<{ items: AppraisalSummary[] }>('/school/appraisals/mine');
```

- [ ] **Step 6: Arabic refusal text.** In `services/schoolErrors.ts`, add these entries inside `KNOWN_AR` (after the `'400|status must be pending, commented or approved'` line):

```ts
  '403|You cannot appraise yourself': 'لا يمكنك تقييم نفسك.',
  '400|supersedesId must name a final appraisal of this teacher': 'تعذّر تحديد التقييم المراد استبداله.',
  '409|This appraisal was already replaced': 'حلّ محلّ هذا التقييم تقييم آخر.',
  '400|ratings must be a list of criterion, rating and note': 'تعذّر قراءة التقديرات المرسلة.',
  '400|Ratings must be whole numbers from 1 to 4': 'التقدير عدد صحيح من 1 إلى 4.',
  '400|Write a note of up to 500 characters': 'اكتب ملاحظة لا تتجاوز 500 حرف.',
  '400|Rate every criterion before finalising': 'قيّم المعايير الستة كلها قبل الاعتماد.',
  '409|This appraisal is final': 'هذا التقييم معتمد ولا يمكن تعديله.',
  '409|This teacher has left the school': 'غادر هذا المعلم المدرسة.',
```
Then run the existing `schoolErrors` test if there is one (`ls services/__tests__ | grep -i schoolErr`).

- [ ] **Step 7: Verify.** Run `teacherAppraisal.test.ts`, the school-errors test, `i18nTerminology` test, and `pnpm run typecheck` (exit 0).

- [ ] **Step 8: Commit**

```bash
git add artifacts/mobile/services/teacherAppraisal.ts artifacts/mobile/services/school.ts artifacts/mobile/services/schoolErrors.ts artifacts/mobile/services/__tests__/teacherAppraisal.test.ts
git diff --cached --stat
git commit -m "Add the appraisal criteria, helpers and client calls to the app"
```

---

### Task 5: The manager's screens

**Files:**
- Create: `artifacts/mobile/components/school/RatingPicker.tsx`
- Create: `artifacts/mobile/components/school/AppraisalReadOnly.tsx`
- Create: `artifacts/mobile/components/school/AppraisalSection.tsx`
- Create: `artifacts/mobile/app/manage-school/appraisal/[id].tsx`
- Modify: `artifacts/mobile/app/manage-school/teacher/[id].tsx` (import + one line)
- Test: `artifacts/mobile/services/__tests__/appraisalScreens.test.ts`

**Interfaces:**
- Consumes: Task 4's module and client; `ManagerPage`, `Chip`, `ListCard`, `CountsBlock`, `useManagerText` from `@/components/school/ManagerPage`; `confirm` from `@/services/confirm`; `getTeacherOverview` from `@/services/school`.
- Produces: `RatingPicker({ value, onChange, disabled, label, lang })`, `AppraisalReadOnly({ appraisal, lang })` (also used by Task 6), `AppraisalSection({ schoolId, teacherId })`.

- [ ] **Step 1: Write the failing source-scan test** (`appraisalScreens.test.ts`). The runner cannot load react-native, so screens are pinned by reading their source (as `generatorScreens.test.ts` does):

```ts
// The appraisal screens (docs/superpowers/specs/2026-12-29-teacher-appraisal-design.md §5): pinned by reading
// their source, because bare `node --test` cannot load react-native. How they LOOK is checked in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
/** Code only: a comment may name `palette` or a colour to explain why it is not used. */
const code = (src: string) => src.split('\n').filter(l => !/^\s*(\/\/|\/?\*)/.test(l)).join('\n');

/** Task 6 adds `components/school/MyAppraisals.tsx` and `app/manager-notes/appraisal/[id].tsx` to this list. */
const FILES = [
  'components/school/RatingPicker.tsx',
  'components/school/AppraisalReadOnly.tsx',
  'components/school/AppraisalSection.tsx',
  'app/manage-school/appraisal/[id].tsx',
];

test('every appraisal screen exists', () => {
  for (const f of FILES) assert.ok(existsSync(join(ROOT, f)), f);
});

test('no hand-written palette, accessibilityState or banned wording', () => {
  for (const f of FILES) {
    if (!existsSync(join(ROOT, f))) continue;
    const src = code(read(f));
    assert.doesNotMatch(src, /\bpalette\b/, `${f} must take colours from useColors()`);
    assert.doesNotMatch(src, /accessibilityState\s*=/, `${f} uses aria-* instead`);
    assert.doesNotMatch(src, /طلاب|تم التحقق|Iqraa|منزلي|please /i, `${f} uses banned wording`);
    assert.doesNotMatch(src, /Ministry|وزارة/, `${f} must not call this an official appraisal`);
  }
});

test('a rating target is at least 44 points and reports its state with aria-checked', () => {
  const src = code(read('components/school/RatingPicker.tsx'));
  assert.match(src, /minHeight:\s*44/);
  assert.match(src, /aria-checked=/);
  assert.match(src, /primaryForeground/);
});

test('the manager form says it is internal, asks before freezing, and never feeds activity into a rating', () => {
  const src = read('app/manage-school/appraisal/[id].tsx');
  assert.match(src, /تقييم داخلي للمدرسة/);
  assert.match(src, /confirm\(/);
  assert.match(src, /لا يمكن تعديله/);
  // The activity strip is context only: its counts never reach the save payload.
  assert.doesNotMatch(src, /saveAppraisal\([^)]*counts/);
  assert.match(src, /للاطلاع فقط/);
});

test('the teacher page mounts the appraisal section', () => {
  const src = read('app/manage-school/teacher/[id].tsx');
  assert.match(src, /<AppraisalSection\b/);
});
```

- [ ] **Step 2: Run it to see it fail** (files missing).

- [ ] **Step 3: `components/school/RatingPicker.tsx`**

```tsx
/**
 * Four rating targets, 1 to 4, one per level of the appraisal scale (spec 2026-12-29-teacher-appraisal-design.md §5).
 * Each is a radio with its level's name as its accessible label, so a manager rates by meaning, not a bare number.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useManagerText } from '@/components/school/ManagerPage';
import { APPRAISAL_SCALE, type Lang } from '@/services/teacherAppraisal';
import { SPACE, TYPE } from '@/constants/theme';

export function RatingPicker({ value, onChange, disabled, label, lang }: {
  value: number | null;
  onChange: (v: number) => void;
  disabled?: boolean;
  label: string;
  lang: Lang;
}) {
  const colors = useColors();
  const { row } = useManagerText();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: row, gap: SPACE.sm }}>
      {APPRAISAL_SCALE.map(s => {
        const selected = value === s.value;
        return (
          <Pressable
            key={s.value}
            accessibilityRole="radio"
            accessibilityLabel={`${s.value}. ${s[lang]}`}
            aria-checked={selected}
            aria-disabled={!!disabled}
            disabled={disabled}
            onPress={() => onChange(s.value)}
            style={{
              flex: 1, minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center',
              borderWidth: 1, borderRadius: colors.radius,
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.primary : colors.card,
              opacity: disabled && !selected ? 0.5 : 1,
            }}>
            <Text style={{ color: selected ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label }}>
              {s.value}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
```

- [ ] **Step 4: `components/school/AppraisalReadOnly.tsx`**

```tsx
/**
 * A finished (or any read-only) appraisal: its internal-school banner, the six ratings with their level and
 * note, the overall comment and the reference average. Used for the teacher's own view and for a manager
 * opening a final or former appraisal (spec 2026-12-29-teacher-appraisal-design.md §5).
 */
import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useManagerText } from '@/components/school/ManagerPage';
import type { AppraisalDetail } from '@/services/school';
import { APPRAISAL_CRITERIA, averageRating, criterionLabel, ratingLabel, ratingMeaning, type Lang } from '@/services/teacherAppraisal';
import { dateLocale } from '@/services/dateLabels';
import { readableOn } from '@/services/readableColor';
import { SPACE } from '@/constants/theme';

export function AppraisalReadOnly({ appraisal, lang }: { appraisal: AppraisalDetail; lang: Lang }) {
  const colors = useColors();
  const { ar, row, body, caption, heading } = useManagerText();
  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Amman' });
  const avg = averageRating(appraisal.ratings.map(r => r.rating));
  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={caption}>{ar ? 'تقييم داخلي للمدرسة، وليس تقييمًا رسميًا.' : 'An internal school appraisal, not an official one.'}</Text>
      <View style={{ gap: SPACE.xxs }}>
        <Text style={heading}>{appraisal.teacherName}</Text>
        <Text style={caption}>
          {[appraisal.managerName, appraisal.finalisedAt ? day(appraisal.finalisedAt) : day(appraisal.updatedAt)].filter(Boolean).join(' · ')}
        </Text>
        {appraisal.supersededById ? <Text style={caption}>{ar ? 'حلّ محله تقييم أحدث.' : 'A newer appraisal replaces this one.'}</Text> : null}
      </View>
      {APPRAISAL_CRITERIA.map(c => {
        const r = appraisal.ratings.find(x => x.criterion === c.id);
        return (
          <View key={c.id} accessible accessibilityLabel={`${criterionLabel(c.id, lang)}. ${r ? `${r.rating}. ${ratingLabel(r.rating, lang)}` : ar ? 'بلا تقدير' : 'Not rated'}`}
            style={{ gap: SPACE.xxs, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: SPACE.md }}>
            <Text style={body}>{criterionLabel(c.id, lang)}</Text>
            {r ? (
              <>
                <View style={{ flexDirection: row, gap: SPACE.sm, alignItems: 'center' }}>
                  <Text style={[heading, { color: readableOn(colors.primary, colors.card) }]}>{r.rating}</Text>
                  <Text style={body}>{ratingLabel(r.rating, lang)}</Text>
                </View>
                <Text style={caption}>{ratingMeaning(r.rating, lang)}</Text>
                {r.note ? <Text style={body}>{r.note}</Text> : null}
              </>
            ) : <Text style={caption}>{ar ? 'بلا تقدير' : 'Not rated'}</Text>}
          </View>
        );
      })}
      {avg !== null ? <Text style={caption}>{ar ? `المتوسط (للاطلاع فقط): ${avg.toFixed(1)}` : `Average (for reference only): ${avg.toFixed(1)}`}</Text> : null}
      {appraisal.overallComment ? (
        <View style={{ gap: SPACE.xxs }}>
          <Text style={heading}>{ar ? 'تعليق عام' : 'Overall comment'}</Text>
          <Text style={body}>{appraisal.overallComment}</Text>
        </View>
      ) : null}
    </View>
  );
}
```
(`SPACE.lg`, `SPACE.md`, `SPACE.xxs` must exist; they are used elsewhere as `SPACE.md`, `SPACE.xxs`. If `SPACE.lg` does not exist, use `SPACE.xl`.)

- [ ] **Step 5: `components/school/AppraisalSection.tsx`**

```tsx
/**
 * «التقييم» on a teacher's page in the manager's follow-up (spec 2026-12-29-teacher-appraisal-design.md §5):
 * this teacher's appraisals, newest first, and the button that starts a new draft. A row opens its form
 * (editable while a draft, read-only once final).
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { createAppraisal, listTeacherAppraisals, type AppraisalSummary } from '@/services/school';
import { appraisalLine } from '@/services/teacherAppraisal';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { dateLocale } from '@/services/dateLabels';
import { Chip, ListCard, useManagerText } from '@/components/school/ManagerPage';
import { PressableScale } from '@/components/ui/PressableScale';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

export function AppraisalSection({ schoolId, teacherId }: { schoolId: string; teacherId: string }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [items, setItems] = useState<AppraisalSummary[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const seq = useRef(0);
  const busy = useRef(false);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError('');
    listTeacherAppraisals(schoolId, teacherId).then(
      r => { if (mine === seq.current) setItems(r.items); },
      e => { if (mine === seq.current) setError(schoolErrorMessage(e, lang)); },
    );
  }, [schoolId, teacherId, lang]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  const start = async () => {
    if (busy.current) return;
    busy.current = true;
    setCreating(true);
    setError('');
    try {
      const r = await createAppraisal(schoolId, teacherId);
      router.push(`/manage-school/appraisal/${r.appraisal.id}` as never);
    } catch (e) {
      setError(schoolErrorMessage(e, lang));
    } finally {
      busy.current = false;
      setCreating(false);
    }
  };

  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  return (
    <View style={{ gap: SPACE.md }}>
      <Text style={heading}>{ar ? 'التقييم' : 'Appraisal'}</Text>
      <Text style={caption}>{ar ? 'تقييم داخلي للمدرسة. يراه المعلم بعد الاعتماد فقط.' : 'An internal school appraisal. The teacher sees it only once it is finalised.'}</Text>
      {!!error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{error}</Text>}
      <View style={{ alignItems: 'flex-start' }}>
        <Chip label={ar ? 'تقييم جديد' : 'New appraisal'} color={colors.primary} onPress={() => void start()} disabled={creating} />
      </View>
      {!items && !error && <ActivityIndicator color={colors.primary} />}
      {items && items.length === 0 && <Text style={caption}>{ar ? 'لا تقييمات بعد.' : 'No appraisals yet.'}</Text>}
      {items && items.length > 0 && (
        <ListCard rows={items.map(a => {
          const line = appraisalLine(a, lang, day(a.finalisedAt ?? a.updatedAt));
          return (
            <PressableScale key={a.id} accessibilityRole="button" accessibilityLabel={`${ar ? 'تقييم' : 'Appraisal'}. ${line}`}
              onPress={() => router.push(`/manage-school/appraisal/${a.id}` as never)}
              style={{ flexDirection: row, gap: SPACE.sm, alignItems: 'center', minHeight: 44 }}>
              <View style={{ flex: 1, gap: SPACE.xxs }}>
                <Text style={body}>{line}</Text>
              </View>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
            </PressableScale>
          );
        })} />
      )}
    </View>
  );
}
```

- [ ] **Step 6: Mount it.** In `app/manage-school/teacher/[id].tsx` add `import { AppraisalSection } from '@/components/school/AppraisalSection';` after the existing `import { Chip, CountsBlock, ListCard, ManagerPage, useManagerText } from '@/components/school/ManagerPage';` line, and add `<AppraisalSection schoolId={schoolId} teacherId={teacherId} />` as the last child inside the fragment, immediately before the closing `</>` of `Teacher`'s return.

- [ ] **Step 7: `app/manage-school/appraisal/[id].tsx`**

```tsx
/**
 * One appraisal, as the school's manager fills it in (spec 2026-12-29-teacher-appraisal-design.md §5).
 * Editable while a draft; once final (or if the teacher has left) it is read-only. The strip of the
 * teacher's recent activity is context only: nothing in it reaches the ratings.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import {
  createAppraisal, finaliseAppraisal, getAppraisal, getTeacherOverview, saveAppraisal,
  type AppraisalDetail, type AppraisalRating,
} from '@/services/school';
import {
  APPRAISAL_CRITERIA, COMMENT_MAX, NOTE_MAX, averageRating, canFinalise, criterionLabel, ratingMeaning, setNote, setRating, toPayload,
} from '@/services/teacherAppraisal';
import type { ActivityCounts } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { confirm } from '@/services/confirm';
import { Chip, CountsBlock, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { RatingPicker } from '@/components/school/RatingPicker';
import { AppraisalReadOnly } from '@/components/school/AppraisalReadOnly';
import { SPACE, TYPE } from '@/constants/theme';

export default function AppraisalScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const appraisalId = (Array.isArray(id) ? id[0] : id) ?? '';
  return <ManagerPage>{() => <Appraisal appraisalId={appraisalId} />}</ManagerPage>;
}

function Appraisal({ appraisalId }: { appraisalId: string }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [detail, setDetail] = useState<AppraisalDetail | null>(null);
  const [ratings, setRatings] = useState<AppraisalRating[]>([]);
  const [comment, setComment] = useState('');
  const [counts, setCounts] = useState<ActivityCounts | null>(null);
  const [error, setError] = useState('');
  const [note, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const seq = useRef(0);

  const apply = useCallback((d: AppraisalDetail) => {
    setDetail(d);
    setRatings(d.ratings);
    setComment(d.overallComment);
  }, []);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError('');
    getAppraisal(appraisalId).then(
      r => { if (mine === seq.current) apply(r.appraisal); },
      e => { if (mine === seq.current) setError(schoolErrorMessage(e, lang)); },
    );
  }, [appraisalId, apply, lang]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  // Recent activity, beside the form and nowhere else. A teacher who has left has no overview (404): skip it quietly.
  const teacherId = detail?.teacherId ?? null;
  const schoolId = detail?.schoolId ?? '';
  const former = detail?.former ?? true;
  useEffect(() => {
    setCounts(null);
    if (!teacherId || former) return;
    let live = true;
    getTeacherOverview(schoolId, teacherId, 'month').then(o => { if (live) setCounts(o.counts); }, () => {});
    return () => { live = false; };
  }, [schoolId, teacherId, former]);

  const run = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    if (working.current) return null;
    working.current = true;
    setBusy(true);
    setError('');
    setNoteText('');
    try {
      return await fn();
    } catch (e) {
      setError(schoolErrorMessage(e, lang));
      return null;
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const save = () => run(async () => {
    const r = await saveAppraisal(appraisalId, { ratings: toPayload(ratings), overallComment: comment });
    apply(r.appraisal);
    setNoteText(ar ? 'حُفظت المسودة.' : 'Draft saved.');
    return r.appraisal;
  });

  const finalise = async () => {
    const saved = await save();
    if (!saved) return;
    if (!canFinalise(saved.ratings)) { setError(ar ? 'قيّم المعايير الستة كلها أولًا.' : 'Rate all six criteria first.'); return; }
    const ok = await confirm({
      title: ar ? 'اعتماد التقييم؟' : 'Finalise this appraisal?',
      message: ar ? 'سيراه المعلم، ولا يمكن تعديله بعد الاعتماد.' : 'The teacher will see it, and it cannot be edited afterwards.',
      confirmLabel: ar ? 'اعتماد التقييم' : 'Finalise',
      cancelLabel: ar ? 'إلغاء' : 'Cancel',
    });
    if (!ok) return;
    await run(async () => { apply((await finaliseAppraisal(appraisalId)).appraisal); });
  };

  const replace = () => run(async () => {
    if (!detail?.teacherId) return;
    const r = await createAppraisal(detail.schoolId, detail.teacherId, detail.id);
    router.replace(`/manage-school/appraisal/${r.appraisal.id}` as never);
  });

  if (!detail) {
    if (error) {
      return (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{error}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      );
    }
    return <ActivityIndicator color={colors.primary} />;
  }

  if (!detail.canEdit) {
    return (
      <View style={{ gap: SPACE.lg }}>
        <AppraisalReadOnly appraisal={detail} lang={lang} />
        {!!error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{error}</Text>}
        {detail.status === 'final' && !detail.supersededById && !detail.former ? (
          <View style={{ alignItems: 'flex-start' }}>
            <Chip label={ar ? 'كتابة تقييم بديل' : 'Write a replacement'} color={colors.primary} onPress={() => void replace()} disabled={busy} />
          </View>
        ) : null}
      </View>
    );
  }

  const avg = averageRating(ratings.map(r => r.rating));
  return (
    <View style={{ gap: SPACE.lg }}>
      <Text accessibilityRole="header" style={heading}>{detail.teacherName}</Text>
      <Text style={caption}>{ar ? 'تقييم داخلي للمدرسة، وليس تقييمًا رسميًا. لا يراه المعلم إلا بعد الاعتماد.' : 'An internal school appraisal, not an official one. The teacher sees it only once it is finalised.'}</Text>
      {counts ? (
        <View style={{ gap: SPACE.xs }}>
          <Text style={caption}>{ar ? 'نشاط المعلم في آخر شهر (للاطلاع فقط، ولا يدخل في أي تقدير)' : 'The teacher’s activity this month (for reference only; it feeds no rating)'}</Text>
          <CountsBlock counts={counts} />
        </View>
      ) : null}
      {APPRAISAL_CRITERIA.map(c => {
        const r = ratings.find(x => x.criterion === c.id);
        return (
          <View key={c.id} style={{ gap: SPACE.sm }}>
            <Text style={body}>{criterionLabel(c.id, lang)}</Text>
            <RatingPicker value={r?.rating ?? null} lang={lang} label={criterionLabel(c.id, lang)} disabled={busy}
              onChange={v => setRatings(list => setRating(list, c.id, v))} />
            {r ? (
              <>
                <Text style={caption}>{ratingMeaning(r.rating, lang)}</Text>
                <TextInput value={r.note} onChangeText={t => setRatings(list => setNote(list, c.id, t))} multiline maxLength={NOTE_MAX}
                  editable={!busy} placeholder={ar ? 'ملاحظة قصيرة (اختياري)' : 'A short note (optional)'} placeholderTextColor={colors.mutedForeground}
                  accessibilityLabel={`${criterionLabel(c.id, lang)}. ${ar ? 'ملاحظة' : 'Note'}`}
                  style={{ minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, padding: SPACE.sm, color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }} />
              </>
            ) : null}
          </View>
        );
      })}
      {avg !== null ? <Text style={caption}>{ar ? `المتوسط (للاطلاع فقط): ${avg.toFixed(1)}` : `Average (for reference only): ${avg.toFixed(1)}`}</Text> : null}
      <View style={{ gap: SPACE.sm }}>
        <Text style={body}>{ar ? 'تعليق عام' : 'Overall comment'}</Text>
        <TextInput value={comment} onChangeText={t => setComment(t.slice(0, COMMENT_MAX))} multiline maxLength={COMMENT_MAX} editable={!busy}
          placeholder={ar ? 'تعليق عام (اختياري)' : 'An overall comment (optional)'} placeholderTextColor={colors.mutedForeground}
          accessibilityLabel={ar ? 'تعليق عام' : 'Overall comment'}
          style={{ minHeight: 88, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, padding: SPACE.sm, color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }} />
      </View>
      {!!error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{error}</Text>}
      {!!note && <Text accessibilityRole="alert" style={caption}>{note}</Text>}
      <View style={{ flexDirection: row, gap: SPACE.sm, flexWrap: 'wrap' }}>
        <Chip label={ar ? 'حفظ المسودة' : 'Save draft'} color={colors.primary} onPress={() => void save()} disabled={busy} />
        <Chip label={ar ? 'اعتماد التقييم' : 'Finalise appraisal'} color={colors.primary} onPress={() => void finalise()} disabled={busy || !canFinalise(ratings)} />
      </View>
    </View>
  );
}
```

- [ ] **Step 8: Run the source-scan test** (`appraisalScreens.test.ts`) → all five tests pass.

- [ ] **Step 9: Typecheck and neighbouring tests.** `pnpm run typecheck` → exit 0. Run `i18nTerminology`, `designScale` and `iconSystem` tests (`ls services/__tests__ | grep -E "i18nTerm|designScale|iconSystem"`). Fix anything they flag in the new files.

- [ ] **Step 10: Commit**

```bash
git add artifacts/mobile/components/school/RatingPicker.tsx artifacts/mobile/components/school/AppraisalReadOnly.tsx artifacts/mobile/components/school/AppraisalSection.tsx "artifacts/mobile/app/manage-school/appraisal/[id].tsx" "artifacts/mobile/app/manage-school/teacher/[id].tsx" artifacts/mobile/services/__tests__/appraisalScreens.test.ts
git diff --cached --stat
git commit -m "Add the manager's appraisal form and the section on a teacher's page"
```

---

### Task 6: The teacher's «تقييماتي»

**Files:**
- Create: `artifacts/mobile/components/school/MyAppraisals.tsx`
- Create: `artifacts/mobile/app/manager-notes/appraisal/[id].tsx`
- Modify: `artifacts/mobile/app/manager-notes/index.tsx`

**Interfaces:**
- Consumes: `listMyAppraisals`, `getAppraisal` (Task 4), `AppraisalReadOnly` (Task 5), `TeacherNotesPage`.
- Produces: `MyAppraisals({ enabled })`.

- [ ] **Step 1: Write the failing test.** In `services/__tests__/appraisalScreens.test.ts`, add `'components/school/MyAppraisals.tsx'` and `'app/manager-notes/appraisal/[id].tsx'` to `FILES` (and delete the comment above it that says Task 6 will), then append this test:

```ts
test('the teacher page mounts «تقييماتي» and the teacher view is read-only', () => {
  assert.match(read('app/manager-notes/index.tsx'), /<MyAppraisals\b/);
  const view = code(read('app/manager-notes/appraisal/[id].tsx'));
  assert.match(view, /<AppraisalReadOnly\b/);
  assert.doesNotMatch(view, /saveAppraisal|finaliseAppraisal|createAppraisal|TextInput/);
});
```
Run it → FAIL: the existence test and the new one fail on the two missing files.

- [ ] **Step 2: `components/school/MyAppraisals.tsx`**

```tsx
/**
 * «تقييماتي» on the teacher's «ملاحظات المدير» page (spec 2026-12-29-teacher-appraisal-design.md §5):
 * the appraisals about me that my school's manager has finalised. Drawn only when there is at least one,
 * so a teacher with none sees nothing new; a failed load offers a retry. No unread count (that needs a
 * "seen" marker and another migration).
 */
import React, { useCallback, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { listMyAppraisals, type AppraisalSummary } from '@/services/school';
import { appraisalLine } from '@/services/teacherAppraisal';
import { dateLocale } from '@/services/dateLabels';
import { Chip, ListCard, useManagerText } from '@/components/school/ManagerPage';
import { PressableScale } from '@/components/ui/PressableScale';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

export function MyAppraisals({ enabled }: { enabled: boolean }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [items, setItems] = useState<AppraisalSummary[]>([]);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);

  const load = useCallback(() => {
    if (!enabled) { setItems([]); return; }
    const mine = ++seq.current;
    setFailed(false);
    listMyAppraisals().then(
      r => { if (mine === seq.current) setItems(r.items); },
      () => { if (mine === seq.current) setFailed(true); },
    );
  }, [enabled]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });
  if (!enabled || (items.length === 0 && !failed)) return null;
  return (
    <View style={{ gap: SPACE.md }}>
      <Text accessibilityRole="header" style={heading}>{ar ? 'تقييماتي' : 'My appraisals'}</Text>
      <Text style={caption}>{ar ? 'تقييمات داخلية كتبها مدير مدرستك واعتمدها.' : 'Internal appraisals your school manager has written and finalised.'}</Text>
      {failed ? (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{ar ? 'تعذّر تحميل التقييمات.' : "Couldn't load your appraisals."}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      ) : (
        <ListCard rows={items.map(a => {
          const line = appraisalLine(a, lang, day(a.finalisedAt ?? a.updatedAt));
          return (
            <PressableScale key={a.id} accessibilityRole="button" accessibilityLabel={`${ar ? 'تقييم' : 'Appraisal'}. ${line}`}
              onPress={() => router.push(`/manager-notes/appraisal/${a.id}` as never)}
              style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}>
              <View style={{ flex: 1, gap: SPACE.xxs }}>
                <Text style={body}>{line}</Text>
              </View>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
            </PressableScale>
          );
        })} />
      )}
    </View>
  );
}
```

- [ ] **Step 3: `app/manager-notes/appraisal/[id].tsx`**

```tsx
/**
 * One finalised appraisal about me, read-only (spec 2026-12-29-teacher-appraisal-design.md §5). The server
 * answers 404 for a draft, for someone else's, and once I have left the school; all three read «لم يُعثر على المطلوب».
 */
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { getAppraisal, type AppraisalDetail } from '@/services/school';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { Chip, useManagerText } from '@/components/school/ManagerPage';
import { AppraisalReadOnly } from '@/components/school/AppraisalReadOnly';
import { TeacherNotesPage } from '@/components/school/TeacherNotesPage';
import { SPACE } from '@/constants/theme';

export default function MyAppraisalScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const appraisalId = String((Array.isArray(id) ? id[0] : id) ?? '');
  const colors = useColors();
  const { ar, lang, body } = useManagerText();
  const [detail, setDetail] = useState<AppraisalDetail | null>(null);
  const [error, setError] = useState('');
  const seq = useRef(0);

  const load = useCallback(() => {
    const mine = ++seq.current;
    setError('');
    getAppraisal(appraisalId).then(
      r => { if (mine === seq.current) setDetail(r.appraisal); },
      e => { if (mine === seq.current) setError(schoolErrorMessage(e, lang)); },
    );
  }, [appraisalId, lang]);
  useFocusEffect(useCallback(() => { load(); return () => { seq.current++; }; }, [load]));

  return (
    <TeacherNotesPage title={ar ? 'تقييمي' : 'My appraisal'}>
      {detail ? <AppraisalReadOnly appraisal={detail} lang={lang} /> : error ? (
        <View style={{ gap: SPACE.sm, alignItems: 'flex-start' }}>
          <Text style={[body, { color: colors.destructive }]}>{error}</Text>
          <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} color={colors.primary} onPress={load} />
        </View>
      ) : <ActivityIndicator color={colors.primary} />}
    </TeacherNotesPage>
  );
}
```

- [ ] **Step 4: Mount the section.** In `app/manager-notes/index.tsx`: add `import { MyAppraisals } from '@/components/school/MyAppraisals';` after the `TeacherNotesPage` import, and add `<MyAppraisals enabled={inSchool} />` as the first child inside `<TeacherNotesPage …>` (so appraisals show above the review list). Do not touch the existing empty-state text.

- [ ] **Step 5: Verify.** Run `appraisalScreens.test.ts` → all pass. `pnpm run typecheck` → exit 0. Run `usageAreas.test.ts` and `notificationDeepLink.test.ts` (no change expected; `manager-notes` and `manage-school` already map).

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/components/school/MyAppraisals.tsx "artifacts/mobile/app/manager-notes/appraisal/[id].tsx" artifacts/mobile/app/manager-notes/index.tsx
git diff --cached --stat
git commit -m "Add «تقييماتي» for the appraised teacher"
```

---

### Task 7: «ما الجديد», the manager guide, the write-up

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts` (one entry at the top of `WHATS_NEW`)
- Modify: `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts` (two keys each, beside `whatsNewSchoolReviewTitle`)
- Modify: `artifacts/mobile/services/managerGuide.ts` (a section and labels)
- Modify: `docs/status-log.md` (a section at the TOP)

- [ ] **Step 1: Locale keys.** In `services/locales/ar.ts` after the `whatsNewSchoolReviewBody` line add:

```ts
  whatsNewAppraisalTitle: 'تقييمات من مدير مدرستك',
  whatsNewAppraisalBody: 'يستطيع مدير مدرستك الآن أن يكتب تقييمًا داخليًا للمعلم على ستة معايير. لا ترى إلا التقييم الذي اعتُمد، وتجده في «ملاحظات المدير» ثم «تقييماتي».',
```
and in `services/locales/en.ts` after `whatsNewSchoolReviewBody`:
```ts
  whatsNewAppraisalTitle: 'Appraisals from your school manager',
  whatsNewAppraisalBody: 'A school manager can now write an internal appraisal of a teacher on six criteria. You only see one once it is finalised, under Manager notes, then My appraisals.',
```

- [ ] **Step 2: The entry.** Read the top of the `WHATS_NEW` array in `services/whatsNew.ts` (newest first; the array's first element is the newest) and add, as its new first element:

```ts
  {
    id: 'teacher-appraisal',
    date: '2026-12-30',
    roles: ['teacher'],
    titleKey: 'whatsNewAppraisalTitle',
    bodyKey: 'whatsNewAppraisalBody',
    route: '/manager-notes',
  },
```
(No `toolId`: it is not a Tools-grid tool. Never change an existing entry's `id`. The date is the day it is expected to merge; the controller re-dates it if the merge is later.) Run `whatsNew.test.ts`: it checks the keys, the date and that `/manager-notes` may be opened by `teacher`. If the test says the entry's date must not precede the newest entry, set it to the newest existing date or later.

- [ ] **Step 3: The guide.** In `services/managerGuide.ts`, add after the `reviewing` section (before `leaving`) this section:

```ts
  {
    id: 'appraising',
    title: { ar: 'تقييم المعلم', en: 'Appraising a teacher' },
    body: {
      ar: [
        'من صفحة المعلم اضغط «تقييم جديد» لتبدأ مسودة. تقيّم ستة معايير بمقياس من 1 إلى 4، ويمكنك أن تكتب ملاحظة قصيرة لكل معيار وتعليقًا عامًا.',
        'احفظ المسودة متى شئت ولا يراها المعلم. وحين تضغط «اعتماد التقييم» لا يعود قابلًا للتعديل ويظهر للمعلم في «ملاحظات المدير» ثم «تقييماتي». وإن وقع خطأ فاكتب «تقييمًا بديلًا» يحلّ محله.',
        'هذا تقييم داخلي للمدرسة وليس تقييمًا رسميًا. المتوسط للاطلاع فقط، ولا يرتّب التطبيق المعلمين ولا يقارن بينهم، وأرقام النشاط الظاهرة بجانب النموذج لا تدخل في أي تقدير.',
      ],
      en: [
        'From the teacher’s page tap “New appraisal” to start a draft. You rate six criteria from 1 to 4, and can add a short note to each and an overall comment.',
        'Save the draft whenever you like; the teacher cannot see it. When you tap “Finalise appraisal” it can no longer be edited and the teacher sees it under “Manager notes”, then “My appraisals”. If you made a mistake, write a “replacement” and it takes its place.',
        'This is an internal school appraisal, not an official one. The average is for reference only, nothing ranks one teacher against another, and the activity figures beside the form feed no rating.',
      ],
    },
  },
```
Do not change any existing sentence. Then append to `GUIDE_LABELS` (before the closing `];`), keeping each `label` identical to the Arabic text drawn in that file:

```ts
  { label: 'تقييم جديد', en: 'New appraisal', file: 'components/school/AppraisalSection.tsx' },
  { label: 'اعتماد التقييم', en: 'Finalise appraisal', file: 'app/manage-school/appraisal/[id].tsx' },
  { label: 'كتابة تقييم بديل', en: 'Write a replacement', file: 'app/manage-school/appraisal/[id].tsx' },
  { label: 'تقييماتي', en: 'My appraisals', file: 'components/school/MyAppraisals.tsx' },
```
Run `managerGuide.test.ts`. The guide says «تقييمًا بديلًا» in prose while the button reads «كتابة تقييم بديل»: if the test requires every label to appear verbatim in the guide text, adjust the PROSE (not the button) so each label appears as written.

- [ ] **Step 4: The write-up.** Add a section at the very TOP of `docs/status-log.md` (below its intro, above the newest entry), titled `## A school manager appraises a teacher — 2026-12-30`, covering: what was built (the two tables and migration number, the six routes, the manager form, the teacher's «تقييماتي», the entry and guide section); the access rules (404 for strangers, 403 only for self-appraisal, a draft invisible to the teacher, final frozen, a leaver's appraisals stay with the school); **what was verified** (the exact test commands and the counts you actually saw — api-server `pnpm test`, mobile `pnpm test`, the DB test file and whether Postgres was available, root typecheck exit code); **what was not** (nothing viewed in a browser or on a device; RTL, dark mode, phone vs desktop of the form and the rating targets; Android keyboard behaviour of the two text boxes; whether `aria-checked` on a `radio` is announced by a screen reader; the DB tests if Postgres was not available); **known limits** (the criteria and scale wording is a draft awaiting the owner's approval; no push on finalising; no unread count; no export, print or school-wide report; no edit after finalising; the activity strip is context a manager may still let colour a rating; a manager's notes are plain text with no moderation and never enter an AI prompt or the shared pool). Dates are 2026-12-30; say they need re-dating if it merges later.

- [ ] **Step 5: Run the whole gate** (what CI runs, per CLAUDE.md):
  - `pnpm run typecheck` → exit 0
  - `cd artifacts/api-server && pnpm build && pnpm test`
  - `cd artifacts/mobile && pnpm test` (silent for 10+ minutes; that is not a hang)
  - `cd lib/curriculum && pnpm test && pnpm run verify` (nothing here changed; confirm still green)
  - `cd artifacts/math-verifier && python -X utf8 test_equations.py` (unchanged; skip only if `sympy` is missing, and say so)
  - the DB-backed suites if a throwaway Postgres is available (`TEST_DATABASE_URL` for api-server, `RLS_TEST_DATABASE_URL` for `lib/db`)
  - `git diff origin/main --stat` shows no `Bin N -> M bytes` and no files you did not intend; scan the changed files for NUL / U+FFFD.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/managerGuide.ts docs/status-log.md
git diff --cached --stat
git commit -m "Add the appraisal «ما الجديد» entry, guide section and write-up"
```

---

## Self-review (run against the spec before dispatching)

- **Spec §1 form:** six ids/labels → Task 2 (ids) and Task 4 (labels, scale, average, `canFinalise`); note ≤ 500 / comment ≤ 2000 → Task 2 constants, Task 3 validation, Task 5 `maxLength`; all-six-to-finalise → Task 3 (`finalise`) and Task 4/5 (`canFinalise`).
- **Spec §2 who sees what:** table rows → Task 3 `accessFor` / `managerRef` / `getAppraisal` and the tests "anyone else is told 404", "cannot appraise themselves", "a draft is invisible", "teacher who left", "deleting the account".
- **Spec §3 data model:** Task 1. One deviation, ruled: `overall_comment` is `NOT NULL DEFAULT ''` (the spec said nullable) — same meaning, one fewer state; additive either way.
- **Spec §4 routes:** all six in Task 3, with `mine` before `:id`; refusal strings listed once and mapped to Arabic in Task 4.
- **Spec §5 app:** manager section, form, confirmation before freezing, activity strip as context, «معلم سابق» read-only → Task 5; teacher section and read-only view → Task 6; «ما الجديد», guide → Task 7; the "mobile/API criteria pinned equal" test → Task 4.
- **Spec §6 tests:** API DB test, pure tests, source-scan, `rlsCoverage` → Tasks 1–6.
- **Spec §7 limits:** carried into the status-log entry (Task 7, Step 4).
- **No placeholders:** every step names its code or exact command. The two places that read a file first (end of `services/school.ts`, top of `WHATS_NEW`) say what to anchor on.
- **Type consistency:** `AppraisalSummary` / `AppraisalDetail` field names match between `lib/teacherAppraisals.ts` (Task 3) and `services/school.ts` (Task 4); `appraisalLine`'s argument shape is a structural subset of `AppraisalSummary`; route function names (`createAppraisal`, `getAppraisal`, `saveAppraisal`, `finaliseAppraisal`, `listTeacherAppraisals`, `listMyAppraisals`) are the same in Tasks 4, 5 and 6.

## Rulings made while planning

1. `overall_comment` is `NOT NULL DEFAULT ''`, not nullable (cost if wrong: none; one-line schema edit before the migration is committed).
2. The appraised teacher is a **teacher viewer even if they also manage the school**: they cannot edit or finalise their own appraisal (403) and cannot see their own draft (404). Cost if wrong: a co-manager scored by a colleague cannot see a draft about themselves.
3. A teacher is never shown the id of a replacement that is still a draft (so a draft's existence is not leaked). Cost if wrong: a one-clause SQL change.
4. `PUT` with a `ratings` list **replaces** the draft's whole set; omitting `ratings` leaves it. Cost if wrong: a client that sends a partial list would erase other ratings; the app always sends the full set.
5. `lockSchool` serialises `createDraft`, so two managers cannot both correct the same appraisal. Cost if wrong: a rare duplicate replacement.
6. The «ما الجديد» entry goes to all teachers (a manager is a teacher) and points at `/manager-notes`, worded so it makes sense to a teacher who is not a manager. Cost if wrong: managers see a line aimed at appraised teachers; re-word or re-role it.
7. The activity strip uses the **month** period. Cost if wrong: one argument.
8. The app/API criteria pin is a text read of the API file from a mobile test (as `paperOrder.test.ts` does for the quiz screen), not a shared package. Cost if wrong: a reviewer may prefer a shared lib; extracting later is mechanical.
