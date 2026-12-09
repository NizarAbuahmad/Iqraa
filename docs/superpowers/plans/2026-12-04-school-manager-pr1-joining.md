# School manager, PR 1 — schema and joining — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A platform admin names a teacher as their school's manager; teachers join the school with a code and wait for that manager's approval; the manager approves, removes teachers, names co-managers and rotates the code.

**Architecture:** Membership stays on `users.school_id` (it already drives the exam calendar). Two new tables — `school_staff` (the manager permission) and `school_join_requests` (a waiting request is a row, never a status) — plus a join code on `schools`. One API router, `routes/school.ts`, holds the teacher and manager endpoints; every manager endpoint answers 404 unless the caller manages that school *now*. All of PR 1's tables are RLS-deferred like `schools` and `users`, so plain `db` is correct here and no file joins the `systemDb` allowlist (PR 2's oversight reads will).

**Tech Stack:** Express + drizzle-orm (Postgres) in `artifacts/api-server`, schema and migrations in `lib/db`, Expo Router / React Native in `artifacts/mobile`; tests with `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-04-school-manager-design.md` (§1, §2, §4 joining, §5 admin, §6 PR 1).

## Global Constraints

- Migrations only: edit `lib/db/src/schema`, run `pnpm --filter @workspace/db run generate`, commit `lib/db/migrations/`. Additive SQL only — no `DROP`/`RENAME`/`SET NOT NULL`/type change.
- A new table gets no grant on its own: the migration ends with `GRANT SELECT, INSERT, UPDATE, DELETE ON "<table>" TO iqraa_app;` and the table is added to `DEFERRED` in `lib/db/src/__tests__/rlsCoverage.test.ts`.
- A waiting join request is a row in `school_join_requests`, never a status column on membership. An unapproved teacher has `users.school_id = null`.
- Manager endpoints answer **404 "Not found"** (never 403) to anyone who does not manage that school now.
- Only `role = 'teacher'` accounts join, are approved, or are named managers.
- A school always keeps at least one manager, except that a `system_admin` may remove the last one.
- In v1 a manager must be a member (`users.school_id`) of the school they manage. Moving or removing a teacher from a school deletes their `school_staff` rows for other schools and any pending request (`setTeacherSchool`).
- Join codes use `SHARE_CODE_ALPHABET` (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`), length 8. No timed expiry; rotating replaces it.
- No `sed -i`/`perl -pi` on source; use the Edit tool. `git add` named paths only.
- Router guards are path-scoped (`router.use("/school", …)`), never a bare `router.use(mw)`.
- UI: colours from `useColors()`, never `palette`; text on a `colors.primary` fill is `colors.primaryForeground`; icon sizes from `ICON`; RTL first; Arabic copy as written below.
- No push notification in PR 1 (moved to PR 2 with the Today card). No «ما الجديد» entry in PR 1 — the PR body says why: nobody can join until an admin names a manager, and the feature is announced in PR 3.
- Run before the PR: `pnpm run typecheck`; `cd artifacts/api-server && pnpm build && pnpm test` (with `TEST_DATABASE_URL`); `cd artifacts/mobile && pnpm test`.

## File Structure

| File | Responsibility |
| --- | --- |
| `lib/db/src/schema/schools.ts` (modify) | `join_code`, `join_code_rotated_at` on `schools` |
| `lib/db/src/schema/schoolStaff.ts` (create) | `school_staff`, `school_join_requests` (own file: they import `users`, which imports `schools`) |
| `lib/db/src/schema/index.ts` (modify) | export the new file |
| `lib/db/migrations/00NN_*.sql` (generated + grants) | the migration |
| `lib/db/src/__tests__/rlsCoverage.test.ts` (modify) | classify the two tables |
| `artifacts/api-server/src/lib/schoolCode.ts` (create) | pure: generate / normalise a code |
| `artifacts/api-server/src/lib/schoolMembership.ts` (create) | DB rules: manager check, manager count, `setTeacherSchool`, `ensureJoinCode`, `SchoolRuleError` |
| `artifacts/api-server/src/routes/school.ts` (create) | teacher + manager endpoints |
| `artifacts/api-server/src/routes/index.ts` (modify) | mount it |
| `artifacts/api-server/src/routes/admin.ts` (modify) | managers in the list, name/remove a manager, move via `setTeacherSchool` |
| `artifacts/api-server/src/middlewares/auth.ts` (modify) | comment on `school_admin` |
| `artifacts/mobile/services/schoolCodeInput.ts` (create) | pure: clean what a teacher typed |
| `artifacts/mobile/services/school.ts` (create) | typed API calls |
| `artifacts/mobile/hooks/useMySchool.ts` (create) | load `/school/me` on focus |
| `artifacts/mobile/app/my-school.tsx` (create) | teacher: join / waiting / member / leave |
| `artifacts/mobile/app/school/settings.tsx` (create) | manager: code, requests, teachers, managers |
| `artifacts/mobile/app/(tabs)/profile.tsx` (modify) | «مدرستي» and «إدارة المدرسة» rows |
| `artifacts/mobile/services/i18n.ts` (modify) | the two row labels |
| `artifacts/mobile/app/admin/schools.tsx` (modify) | «تعيين مديرًا» / «إلغاء الإدارة» per member |

---

### Task 1: Schema, migration, RLS classification

**Files:**
- Modify: `lib/db/src/schema/schools.ts`
- Create: `lib/db/src/schema/schoolStaff.ts`
- Modify: `lib/db/src/schema/index.ts` (after `export * from "./schools";`)
- Create (generated): `lib/db/migrations/00NN_<name>.sql` and its `meta/` snapshot
- Modify: `lib/db/src/__tests__/rlsCoverage.test.ts:26-30` (`DEFERRED`)

**Interfaces:**
- Produces (from `@workspace/db`): `schools.joinCode`, `schools.joinCodeRotatedAt`; tables `schoolStaff` (`schoolId`, `userId`, `role`, `subjectIds`, `grantedBy`, `createdAt`) and `schoolJoinRequests` (`id`, `schoolId`, `teacherId`, `createdAt`); type `SchoolStaffRole = "manager"`.

- [ ] **Step 1: Add the columns to `schools`**

Replace the table in `lib/db/src/schema/schools.ts` (keep the existing doc comment, and add the paragraph shown):

```ts
import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * …existing comment unchanged…
 *
 * Since the school-manager work (docs/superpowers/specs/2026-12-04-school-manager-design.md)
 * a teacher can also ask to join with `join_code`; a manager of the school
 * (`school_staff`) approves. Membership is still only `users.school_id`.
 */
export const schools = pgTable("schools", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  /** Set when the first manager is named; a manager may replace it. Null = nobody can join yet. */
  joinCode: text("join_code").unique(),
  joinCodeRotatedAt: timestamp("join_code_rotated_at", { withTimezone: true }),
});
```

- [ ] **Step 2: Create `lib/db/src/schema/schoolStaff.ts`**

```ts
import { index, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { users } from "./users";

export type SchoolStaffRole = "manager";

/**
 * Who manages a school — a permission on an ordinary teacher account, not a role
 * (spec 2026-12-04-school-manager-design.md §1). In v1 a manager is also a member
 * (`users.school_id`) of the school; moving a teacher out deletes the row
 * (api-server lib/schoolMembership.ts `setTeacherSchool`). `subject_ids` is for
 * subject coordinators later: null means every subject, and nothing reads it yet.
 */
export const schoolStaff = pgTable(
  "school_staff",
  {
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<SchoolStaffRole>().notNull().default("manager"),
    subjectIds: jsonb("subject_ids").$type<string[] | null>(),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [primaryKey({ columns: [t.schoolId, t.userId] }), index("school_staff_user_idx").on(t.userId)],
);

/**
 * A teacher waiting to join a school. A row here, never a status on membership —
 * the same rule as `roster_link_requests`: nothing that reads `users.school_id`
 * (the exam calendar, every manager read) can see it, so waiting grants nothing
 * by construction. One open request per teacher.
 */
export const schoolJoinRequests = pgTable(
  "school_join_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    teacherId: uuid("teacher_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [unique("school_join_requests_teacher_unique").on(t.teacherId), index("school_join_requests_school_idx").on(t.schoolId)],
);
```

- [ ] **Step 3: Export it**

In `lib/db/src/schema/index.ts`, directly after `export * from "./users";`, add:

```ts
export * from "./schoolStaff";
```

- [ ] **Step 4: Generate the migration and add the grants**

Run: `pnpm --filter @workspace/db run generate`
Expected: one new `lib/db/migrations/00NN_<random>.sql` (NN = next number after `0033`) creating `school_staff`, `school_join_requests`, and `ALTER TABLE "schools" ADD COLUMN "join_code" …`, `ADD COLUMN "join_code_rotated_at" …`, a unique constraint on `join_code`. Read it: it must contain no `DROP`, `RENAME`, `SET NOT NULL` or `ALTER … TYPE`.

Append to the end of that file (Edit tool):

```sql
--> statement-breakpoint
-- The app role reads and writes them like the other deferred tables (rlsCoverage.test.ts): a new table gets no grant on its own.
GRANT SELECT, INSERT, UPDATE, DELETE ON "school_staff" TO iqraa_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "school_join_requests" TO iqraa_app;
```

- [ ] **Step 5: Classify the tables**

In `lib/db/src/__tests__/rlsCoverage.test.ts`, in `DEFERRED`, replace `"schedule_periods", "schedule_slots", "schools",` with:

```ts
  "schedule_periods", "schedule_slots", "school_join_requests", "school_staff", "schools",
```

- [ ] **Step 6: Typecheck and apply**

Run: `pnpm run typecheck`
Expected: no errors.

If a throwaway database is available (`RLS_TEST_DATABASE_URL`, as in CI's `row-level security` job): `pnpm --filter @workspace/db exec node --experimental-strip-types --test src/__tests__/rlsCoverage.test.ts` → PASS. Otherwise CI's `migrations match schema` and `row-level security` jobs verify it.

- [ ] **Step 7: Commit**

```bash
git add lib/db/src/schema/schools.ts lib/db/src/schema/schoolStaff.ts lib/db/src/schema/index.ts lib/db/migrations lib/db/src/__tests__/rlsCoverage.test.ts
git diff --cached --stat
git commit -m "School join codes, managers and join requests: schema"
```

---

### Task 2: The school code (pure)

**Files:**
- Create: `artifacts/api-server/src/lib/schoolCode.ts`
- Test: `artifacts/api-server/src/lib/__tests__/schoolCode.test.ts`

**Interfaces:**
- Produces: `SCHOOL_CODE_LENGTH = 8`; `generateSchoolCode(): string`; `normalizeSchoolCode(raw: unknown): string | null`.

- [ ] **Step 1: Write the failing test**

```ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SHARE_CODE_ALPHABET } from "../shareCodeAlphabet.ts";
import { SCHOOL_CODE_LENGTH, generateSchoolCode, normalizeSchoolCode } from "../schoolCode.ts";

describe("school codes", () => {
  it("are eight characters from the share-code alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateSchoolCode();
      assert.equal(code.length, SCHOOL_CODE_LENGTH);
      for (const ch of code) assert.ok(SHARE_CODE_ALPHABET.includes(ch), `${ch} is not in the alphabet`);
    }
  });

  it("normalise what a teacher typed: case, spaces and dashes", () => {
    assert.equal(normalizeSchoolCode(" abcd-efgh "), "ABCDEFGH");
    assert.equal(normalizeSchoolCode("abcd efgh"), "ABCDEFGH");
  });

  it("refuse anything that is not exactly a code", () => {
    assert.equal(normalizeSchoolCode("ABCDEFG"), null); // too short
    assert.equal(normalizeSchoolCode("ABCDEFGHJ"), null); // too long
    assert.equal(normalizeSchoolCode("ABCDEFGO"), null); // O is not in the alphabet
    assert.equal(normalizeSchoolCode(12345678), null);
    assert.equal(normalizeSchoolCode(undefined), null);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/lib/__tests__/schoolCode.test.ts`
Expected: FAIL — cannot find module `../schoolCode.ts`.

- [ ] **Step 3: Implement**

```ts
/**
 * A school's join code (spec 2026-12-04-school-manager-design.md §1). Shared in a
 * staff WhatsApp group and typed on a phone, so it uses the share-code alphabet
 * (no I, L, O, 0, 1) and forgives case, spaces and dashes. It does not expire; a
 * manager replaces it when it leaks.
 */
import crypto from "node:crypto";
import { SHARE_CODE_ALPHABET } from "./shareCodeAlphabet.ts";

export const SCHOOL_CODE_LENGTH = 8;

export function generateSchoolCode(): string {
  return Array.from({ length: SCHOOL_CODE_LENGTH }, () =>
    SHARE_CODE_ALPHABET[crypto.randomInt(SHARE_CODE_ALPHABET.length)],
  ).join("");
}

const CODE_RE = new RegExp(`^[${SHARE_CODE_ALPHABET}]{${SCHOOL_CODE_LENGTH}}$`);

/** Upper-cased, spaces and dashes removed; null unless it is exactly a code. */
export function normalizeSchoolCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.replace(/[\s-]/g, "").toUpperCase();
  return CODE_RE.test(code) ? code : null;
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/lib/__tests__/schoolCode.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/lib/schoolCode.ts artifacts/api-server/src/lib/__tests__/schoolCode.test.ts
git commit -m "School join code: generate and normalise"
```

---

### Task 3: Membership rules and the teacher's endpoints

**Files:**
- Create: `artifacts/api-server/src/lib/schoolMembership.ts`
- Create: `artifacts/api-server/src/routes/school.ts`
- Modify: `artifacts/api-server/src/routes/index.ts` (import + `router.use(schoolRouter);` directly after `router.use(examCalendarRouter);`)
- Modify: `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` (the exam-calendar test near line 322)
- Test: `artifacts/api-server/src/routes/__tests__/schoolMembership.db.test.ts`

**Interfaces:**
- Consumes: `normalizeSchoolCode`, `generateSchoolCode` (Task 2); `schoolStaff`, `schoolJoinRequests`, `schools.joinCode` (Task 1).
- Produces:
  - `class SchoolRuleError extends Error { status: number }`
  - `type Tx` (a drizzle transaction)
  - `isManagerOf(userId: string, schoolId: string, q?: Tx): Promise<boolean>`
  - `managerCount(q: Tx, schoolId: string): Promise<number>`
  - `setTeacherSchool(tx: Tx, teacherId: string, schoolId: string | null): Promise<void>`
  - `ensureJoinCode(tx: Tx, schoolId: string): Promise<string>`
  - `rotateJoinCode(tx: Tx, schoolId: string): Promise<string>`
  - HTTP: `GET /school/me` → `{ school: {id,name}|null, pending: {schoolName, createdAt}|null, managesSchoolIds: string[] }`; `POST /school/join {code}` → 201 `{ pending }` (200 if the same request already waits); `DELETE /school/join` → `{ ok: true }`; `POST /school/leave` → `{ ok: true }`.

- [ ] **Step 1: Write the failing DB test**

`artifacts/api-server/src/routes/__tests__/schoolMembership.db.test.ts`:

```ts
/**
 * Joining a school with its code and leaving it (spec 2026-12-04-school-manager-design.md),
 * against a real database through the built bundle. What it guards: a waiting
 * request grants nothing (users.school_id stays null), a code is the only way in,
 * and the last manager cannot walk away from the school.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("a teacher joining and leaving a school", () => {
  let db: TestDb;
  let server: TestServer;

  const user = async (role = "teacher") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;
  const school = async (code: string | null) =>
    (await db.pool.query<{ id: string }>(`INSERT INTO schools (name, join_code) VALUES ('مدرسة', $1) RETURNING id`, [code]))
      .rows[0]!.id;
  const makeManager = async (userId: string, schoolId: string) => {
    await db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [userId, schoolId]);
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [schoolId, userId]);
  };
  const schoolOf = async (userId: string) =>
    (await db.pool.query<{ school_id: string | null }>(`SELECT school_id FROM users WHERE id = $1`, [userId])).rows[0]!.school_id;
  const pendingCount = async (userId: string) =>
    (await db.pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM school_join_requests WHERE teacher_id = $1`, [userId]))
      .rows[0]!.n;

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("a code makes a request, and the request grants no membership", async () => {
    const s = await school("ABCDEFGH");
    const t = await user();
    const res = await call(server, "POST", "/school/join", t, { code: "abcd-efgh" });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.json.pending.schoolName, "مدرسة");
    assert.equal(await schoolOf(t), null);
    const me = await call(server, "GET", "/school/me", t);
    assert.equal(me.status, 200, me.text);
    assert.equal(me.json.school, null);
    assert.equal(me.json.pending.schoolName, "مدرسة");
    assert.deepEqual(me.json.managesSchoolIds, []);
    void s;
  });

  it("asking again for the same school is not a second request", async () => {
    await school("JKMNPQRS");
    const t = await user();
    assert.equal((await call(server, "POST", "/school/join", t, { code: "JKMNPQRS" })).status, 201);
    const again = await call(server, "POST", "/school/join", t, { code: "JKMNPQRS" });
    assert.equal(again.status, 200, again.text);
    assert.equal(await pendingCount(t), 1);
  });

  it("refuses an unknown or malformed code, and a second school while one waits", async () => {
    await school("TUVWXYZ2");
    await school("ABCDEFG3");
    const t = await user();
    assert.equal((await call(server, "POST", "/school/join", t, { code: "ZZZZZZZZ" })).status, 404);
    assert.equal((await call(server, "POST", "/school/join", t, { code: "nope" })).status, 400);
    assert.equal((await call(server, "POST", "/school/join", t, { code: "TUVWXYZ2" })).status, 201);
    const other = await call(server, "POST", "/school/join", t, { code: "ABCDEFG3" });
    assert.equal(other.status, 409, other.text);
  });

  it("a school with no code yet cannot be joined by any code", async () => {
    await school(null);
    const t = await user();
    assert.equal((await call(server, "POST", "/school/join", t, { code: "ABCDEFG4" })).status, 404);
  });

  it("only a teacher may ask", async () => {
    await school("ABCDEFG5");
    const parent = await user("parent");
    assert.equal((await call(server, "POST", "/school/join", parent, { code: "ABCDEFG5" })).status, 403);
  });

  it("a teacher already in a school must leave first", async () => {
    const s = await school("ABCDEFG6");
    await school("ABCDEFG7");
    const t = await user();
    await db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [t, s]);
    assert.equal((await call(server, "POST", "/school/join", t, { code: "ABCDEFG7" })).status, 409);
    assert.equal((await call(server, "POST", "/school/join", t, { code: "ABCDEFG6" })).status, 409);
  });

  it("withdrawing deletes the request", async () => {
    await school("ABCDEFG8");
    const t = await user();
    await call(server, "POST", "/school/join", t, { code: "ABCDEFG8" });
    const res = await call(server, "DELETE", "/school/join", t);
    assert.equal(res.status, 200, res.text);
    assert.equal(await pendingCount(t), 0);
  });

  it("leaving clears membership; the last manager may not leave", async () => {
    const s = await school("ABCDEFG9");
    const m = await user();
    const t = await user();
    await makeManager(m, s);
    await db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [t, s]);

    const left = await call(server, "POST", "/school/leave", t);
    assert.equal(left.status, 200, left.text);
    assert.equal(await schoolOf(t), null);

    const last = await call(server, "POST", "/school/leave", m);
    assert.equal(last.status, 409, last.text);
    assert.equal(await schoolOf(m), s);
  });

  it("a manager who leaves while another remains loses the manager row too", async () => {
    const s = await school("ABCDEFH2");
    const a = await user();
    const b = await user();
    await makeManager(a, s);
    await makeManager(b, s);
    assert.equal((await call(server, "POST", "/school/leave", a)).status, 200);
    const rows = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [a]);
    assert.equal(rows.rowCount, 0);
  });

  it("leaving when in no school is refused", async () => {
    const t = await user();
    assert.equal((await call(server, "POST", "/school/leave", t)).status, 409);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/schoolMembership.db.test.ts`
Expected: FAIL — `/school/join` answers 404 (no route).

- [ ] **Step 3: Write `lib/schoolMembership.ts`**

```ts
/**
 * The rules of school membership (spec 2026-12-04-school-manager-design.md §1–§2),
 * shared by routes/school.ts and routes/admin.ts so a teacher leaves a school the
 * same way whoever moves them.
 *
 * Plain `db`: `users`, `schools`, `school_staff` and `school_join_requests` are all
 * RLS-deferred (lib/db rlsCoverage.test.ts), like the admin school routes.
 */
import { db, schoolJoinRequests, schoolStaff, schools, users } from "@workspace/db";
import { and, eq, ne, sql } from "drizzle-orm";
import { generateSchoolCode } from "./schoolCode.ts";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Q = typeof db | Tx;

/** A refusal the route turns into `status` with `message` as the error. */
export class SchoolRuleError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function isManagerOf(userId: string, schoolId: string, q: Q = db): Promise<boolean> {
  const rows = await q
    .select({ one: sql<number>`1` })
    .from(schoolStaff)
    .innerJoin(users, and(eq(users.id, schoolStaff.userId), eq(users.schoolId, schoolStaff.schoolId)))
    .where(and(eq(schoolStaff.userId, userId), eq(schoolStaff.schoolId, schoolId), eq(users.role, "teacher")))
    .limit(1);
  return rows.length > 0;
}

export async function managerCount(q: Q, schoolId: string): Promise<number> {
  const [row] = await q
    .select({ n: sql<number>`count(*)::int` })
    .from(schoolStaff)
    .where(eq(schoolStaff.schoolId, schoolId));
  return row?.n ?? 0;
}

/**
 * Put a teacher in `schoolId`, or in no school (null). Whoever does it — the
 * teacher leaving, a manager approving or removing, the platform admin moving —
 * the teacher's pending request goes, and so does every manager row for a school
 * they are no longer in. Call inside a transaction.
 */
export async function setTeacherSchool(tx: Tx, teacherId: string, schoolId: string | null): Promise<void> {
  await tx
    .delete(schoolStaff)
    .where(and(eq(schoolStaff.userId, teacherId), schoolId ? ne(schoolStaff.schoolId, schoolId) : undefined));
  await tx.delete(schoolJoinRequests).where(eq(schoolJoinRequests.teacherId, teacherId));
  await tx.update(users).set({ schoolId }).where(eq(users.id, teacherId));
}

/** The school's code, made now if it has none. */
export async function ensureJoinCode(tx: Tx, schoolId: string): Promise<string> {
  const [row] = await tx.select({ code: schools.joinCode }).from(schools).where(eq(schools.id, schoolId)).limit(1);
  if (!row) throw new SchoolRuleError(404, "Not found");
  if (row.code) return row.code;
  return rotateJoinCode(tx, schoolId);
}

/**
 * A new code; the old one stops working at once. 31⁸ codes make a clash
 * vanishingly rare, and the unique constraint turns one into a 500 rather than
 * two schools sharing a code.
 */
export async function rotateJoinCode(tx: Tx, schoolId: string): Promise<string> {
  const code = generateSchoolCode();
  await tx.update(schools).set({ joinCode: code, joinCodeRotatedAt: new Date() }).where(eq(schools.id, schoolId));
  return code;
}
```

- [ ] **Step 4: Write `routes/school.ts` (teacher endpoints)**

```ts
/**
 * A teacher's school, and — for its managers — running it
 * (spec docs/superpowers/specs/2026-12-04-school-manager-design.md).
 *
 * Teacher: GET /school/me, POST|DELETE /school/join, POST /school/leave.
 * Manager endpoints (Task 4) live under /school/:schoolId/… and answer 404 to
 * anyone who does not manage that school now.
 */
import { Router } from "express";
import { db, schoolJoinRequests, schoolStaff, schools, users } from "@workspace/db";
import { eq } from "drizzle-orm";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { normalizeSchoolCode } from "../lib/schoolCode.js";
import { SchoolRuleError, managerCount, setTeacherSchool, isManagerOf } from "../lib/schoolMembership.js";

const router = Router();

// Scoped to this router's own path — a bare `router.use(mw)` here would guard
// every router mounted after it. routes/__tests__/mountOrder.test.ts asserts it.
router.use("/school", authMiddleware, requireRole(...TEACHER_ROLES));

function refuse(res: import("express").Response, err: unknown, what: string): void {
  if (err instanceof SchoolRuleError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  logger.error({ err }, what);
  res.status(500).json({ error: "Something went wrong" });
}

async function pendingOf(teacherId: string) {
  const [row] = await db
    .select({ schoolName: schools.name, createdAt: schoolJoinRequests.createdAt })
    .from(schoolJoinRequests)
    .innerJoin(schools, eq(schools.id, schoolJoinRequests.schoolId))
    .where(eq(schoolJoinRequests.teacherId, teacherId))
    .limit(1);
  return row ?? null;
}

/** GET /school/me — my school, my waiting request, and which schools I manage. */
router.get("/school/me", async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.id;
    const [me] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, uid)).limit(1);
    const [school] = me?.schoolId
      ? await db.select({ id: schools.id, name: schools.name }).from(schools).where(eq(schools.id, me.schoolId)).limit(1)
      : [];
    const staff = await db.select({ schoolId: schoolStaff.schoolId }).from(schoolStaff).where(eq(schoolStaff.userId, uid));
    res.json({ school: school ?? null, pending: await pendingOf(uid), managesSchoolIds: staff.map(s => s.schoolId) });
  } catch (err) {
    refuse(res, err, "school me failed");
  }
});

/** POST /school/join { code } — ask to join; a manager approves. */
router.post("/school/join", async (req: AuthenticatedRequest, res) => {
  try {
    if (req.user!.role !== "teacher") throw new SchoolRuleError(403, "Only a teacher can join a school");
    const code = normalizeSchoolCode((req.body as { code?: unknown } | undefined)?.code);
    if (!code) throw new SchoolRuleError(400, "That is not a school code");
    const uid = req.user!.id;

    const outcome = await db.transaction(async tx => {
      const [school] = await tx.select({ id: schools.id }).from(schools).where(eq(schools.joinCode, code)).limit(1);
      if (!school) throw new SchoolRuleError(404, "No school has this code");
      const [me] = await tx.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, uid)).limit(1);
      if (me?.schoolId === school.id) throw new SchoolRuleError(409, "You are already in this school");
      if (me?.schoolId) throw new SchoolRuleError(409, "Leave your school before joining another");
      const [open] = await tx
        .select({ schoolId: schoolJoinRequests.schoolId })
        .from(schoolJoinRequests)
        .where(eq(schoolJoinRequests.teacherId, uid))
        .limit(1);
      if (open && open.schoolId !== school.id) throw new SchoolRuleError(409, "Cancel your request to the other school first");
      if (open) return "same" as const;
      await tx.insert(schoolJoinRequests).values({ schoolId: school.id, teacherId: uid });
      return "created" as const;
    });

    logger.info({ actorId: uid, outcome }, "school join requested");
    res.status(outcome === "created" ? 201 : 200).json({ pending: await pendingOf(uid) });
  } catch (err) {
    refuse(res, err, "school join failed");
  }
});

/** DELETE /school/join — withdraw my waiting request (never touches membership). */
router.delete("/school/join", async (req: AuthenticatedRequest, res) => {
  try {
    await db.delete(schoolJoinRequests).where(eq(schoolJoinRequests.teacherId, req.user!.id));
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school join withdraw failed");
  }
});

/** POST /school/leave — leave my school. The last manager must name another first. */
router.post("/school/leave", async (req: AuthenticatedRequest, res) => {
  try {
    const uid = req.user!.id;
    await db.transaction(async tx => {
      const [me] = await tx.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, uid)).limit(1);
      if (!me?.schoolId) throw new SchoolRuleError(409, "You are not in a school");
      if ((await isManagerOf(uid, me.schoolId, tx)) && (await managerCount(tx, me.schoolId)) <= 1) {
        throw new SchoolRuleError(409, "Name another manager before you leave");
      }
      await setTeacherSchool(tx, uid, null);
    });
    logger.info({ actorId: uid }, "teacher left school");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school leave failed");
  }
});

export default router;
```

(The route files import siblings with `.js`, as `examCalendar.ts` does; the bundler resolves them.)

- [ ] **Step 5: Mount it**

In `artifacts/api-server/src/routes/index.ts` add `import schoolRouter from "./school";` after `import examCalendarRouter from "./examCalendar";`, and `router.use(schoolRouter);` directly after `router.use(examCalendarRouter);`.

- [ ] **Step 6: Guard it in the mount-order test**

In `mountOrder.test.ts`, inside the test `"guards the exam calendar and school assignment, and leaves unowned paths alone"`, before its final `unowned` check, add:

```ts
    const mySchool = await fetch(`${base}/school/me`);
    assert.equal(mySchool.status, 401, "a teacher's school must require a token");
    const notSchool = await fetch(`${base}/school-nothing-lives-here`);
    assert.equal(notSchool.status, 404, "the /school guard must not swallow other paths");
```

- [ ] **Step 7: Run the tests to verify they pass**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/schoolMembership.db.test.ts src/routes/__tests__/mountOrder.test.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add artifacts/api-server/src/lib/schoolMembership.ts artifacts/api-server/src/routes/school.ts artifacts/api-server/src/routes/index.ts artifacts/api-server/src/routes/__tests__/mountOrder.test.ts artifacts/api-server/src/routes/__tests__/schoolMembership.db.test.ts
git commit -m "A teacher asks to join a school with its code, withdraws, and leaves"
```

---

### Task 4: The manager's endpoints

**Files:**
- Modify: `artifacts/api-server/src/routes/school.ts` (add before `export default router;`)
- Test: `artifacts/api-server/src/routes/__tests__/schoolManager.db.test.ts`

**Interfaces:**
- Consumes: Task 3's `isManagerOf`, `managerCount`, `setTeacherSchool`, `ensureJoinCode`, `rotateJoinCode`, `SchoolRuleError`, `refuse`.
- Produces (all 404 unless the caller manages `:schoolId` now):
  - `GET /school/:schoolId/requests` → `{ items: { id, teacherId, firstName, lastName, email, createdAt }[] }`
  - `POST /school/:schoolId/requests/:requestId/approve` → `{ ok: true }`; `…/reject` → `{ ok: true }`
  - `GET /school/:schoolId/teachers` → `{ school: { id, name }, items: { id, firstName, lastName, email, isManager }[] }`
  - `DELETE /school/:schoolId/teachers/:teacherId` → `{ ok: true }`
  - `POST /school/:schoolId/managers { userId }` → `{ ok: true }`; `DELETE /school/:schoolId/managers/:userId` → `{ ok: true }`
  - `GET /school/:schoolId/code` → `{ code }`; `POST /school/:schoolId/code` → `{ code }` (new)

- [ ] **Step 1: Write the failing DB test**

`artifacts/api-server/src/routes/__tests__/schoolManager.db.test.ts`:

```ts
/**
 * A school's manager running it (spec 2026-12-04-school-manager-design.md §2).
 * What it guards: a manager of one school is a stranger to every other (404, not
 * 403), approval re-checks the requester, removal and demotion keep at least one
 * manager, and a rotated code stops working at once.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("a manager running their school", () => {
  let db: TestDb;
  let server: TestServer;
  let codeSeq = 0;
  const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const nextCode = () => {
    codeSeq += 1;
    let n = codeSeq;
    let s = "";
    for (let i = 0; i < 8; i++) { s += ALPHA[n % ALPHA.length]; n = Math.floor(n / ALPHA.length); }
    return s;
  };

  const user = async (role = "teacher") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;
  const school = async () =>
    (await db.pool.query<{ id: string }>(`INSERT INTO schools (name, join_code) VALUES ('مدرسة', $1) RETURNING id`, [nextCode()]))
      .rows[0]!.id;
  const join = (userId: string, schoolId: string) =>
    db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [userId, schoolId]);
  const makeManager = async (userId: string, schoolId: string) => {
    await join(userId, schoolId);
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [schoolId, userId]);
  };
  const request = async (teacherId: string, schoolId: string) =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO school_join_requests (school_id, teacher_id) VALUES ($1, $2) RETURNING id`,
        [schoolId, teacherId],
      )
    ).rows[0]!.id;
  const schoolOf = async (userId: string) =>
    (await db.pool.query<{ school_id: string | null }>(`SELECT school_id FROM users WHERE id = $1`, [userId])).rows[0]!.school_id;

  /** A school with one manager, for a test of its own. */
  const setup = async () => {
    const s = await school();
    const m = await user();
    await makeManager(m, s);
    return { s, m };
  };

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("lists and approves a request; the teacher becomes a member", async () => {
    const { s, m } = await setup();
    const t = await user();
    const rid = await request(t, s);
    const list = await call(server, "GET", `/school/${s}/requests`, m);
    assert.equal(list.status, 200, list.text);
    assert.deepEqual(list.json.items.map((r: { id: string }) => r.id), [rid]);
    const ok = await call(server, "POST", `/school/${s}/requests/${rid}/approve`, m);
    assert.equal(ok.status, 200, ok.text);
    assert.equal(await schoolOf(t), s);
    const left = await db.pool.query(`SELECT 1 FROM school_join_requests WHERE id = $1`, [rid]);
    assert.equal(left.rowCount, 0);
  });

  it("rejecting deletes the request and grants nothing", async () => {
    const { s, m } = await setup();
    const t = await user();
    const rid = await request(t, s);
    assert.equal((await call(server, "POST", `/school/${s}/requests/${rid}/reject`, m)).status, 200);
    assert.equal(await schoolOf(t), null);
  });

  it("approval re-checks that the requester is still a teacher", async () => {
    const { s, m } = await setup();
    const t = await user();
    const rid = await request(t, s);
    await db.pool.query(`UPDATE users SET role = 'parent' WHERE id = $1`, [t]);
    const res = await call(server, "POST", `/school/${s}/requests/${rid}/approve`, m);
    assert.equal(res.status, 409, res.text);
    assert.equal(await schoolOf(t), null);
  });

  it("a manager of school A is a stranger to school B: 404 everywhere", async () => {
    const a = await setup();
    const b = await setup();
    const t = await user();
    const rid = await request(t, b.s);
    for (const [method, path] of [
      ["GET", `/school/${b.s}/requests`],
      ["POST", `/school/${b.s}/requests/${rid}/approve`],
      ["POST", `/school/${b.s}/requests/${rid}/reject`],
      ["GET", `/school/${b.s}/teachers`],
      ["DELETE", `/school/${b.s}/teachers/${b.m}`],
      ["GET", `/school/${b.s}/code`],
      ["POST", `/school/${b.s}/code`],
    ] as const) {
      const res = await call(server, method, path, a.m);
      assert.equal(res.status, 404, `${method} ${path}: ${res.text}`);
    }
    assert.equal(await schoolOf(t), null);
  });

  it("a request of school B cannot be approved through school A's path", async () => {
    const a = await setup();
    const b = await setup();
    const t = await user();
    const rid = await request(t, b.s);
    assert.equal((await call(server, "POST", `/school/${a.s}/requests/${rid}/approve`, a.m)).status, 404);
    assert.equal(await schoolOf(t), null);
  });

  it("a plain member is not a manager", async () => {
    const { s } = await setup();
    const t = await user();
    await join(t, s);
    assert.equal((await call(server, "GET", `/school/${s}/teachers`, t)).status, 404);
  });

  it("a manager row without membership grants nothing", async () => {
    const s = await school();
    const ghost = await user();
    await db.pool.query(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [s, ghost]);
    assert.equal((await call(server, "GET", `/school/${s}/teachers`, ghost)).status, 404);
  });

  it("lists teachers with who manages, and removes one", async () => {
    const { s, m } = await setup();
    const t = await user();
    await join(t, s);
    const list = await call(server, "GET", `/school/${s}/teachers`, m);
    assert.equal(list.status, 200, list.text);
    const byId = Object.fromEntries(list.json.items.map((r: { id: string; isManager: boolean }) => [r.id, r.isManager]));
    assert.deepEqual(byId, { [m]: true, [t]: false });
    assert.equal((await call(server, "DELETE", `/school/${s}/teachers/${t}`, m)).status, 200);
    assert.equal(await schoolOf(t), null);
  });

  it("a manager removes themselves only by leaving", async () => {
    const { s, m } = await setup();
    assert.equal((await call(server, "DELETE", `/school/${s}/teachers/${m}`, m)).status, 400);
  });

  it("names a co-manager from the members, and never an outsider", async () => {
    const { s, m } = await setup();
    const t = await user();
    const outsider = await user();
    await join(t, s);
    assert.equal((await call(server, "POST", `/school/${s}/managers`, m, { userId: outsider })).status, 404);
    assert.equal((await call(server, "POST", `/school/${s}/managers`, m, { userId: t })).status, 200);
    const list = await call(server, "GET", `/school/${s}/teachers`, m);
    assert.equal(list.json.items.find((r: { id: string }) => r.id === t).isManager, true);
  });

  it("the last manager cannot be demoted", async () => {
    const { s, m } = await setup();
    assert.equal((await call(server, "DELETE", `/school/${s}/managers/${m}`, m)).status, 409);
    const t = await user();
    await join(t, s);
    await call(server, "POST", `/school/${s}/managers`, m, { userId: t });
    assert.equal((await call(server, "DELETE", `/school/${s}/managers/${m}`, t)).status, 200);
  });

  it("removing a co-manager from the school also ends their managing", async () => {
    const { s, m } = await setup();
    const t = await user();
    await makeManager(t, s);
    assert.equal((await call(server, "DELETE", `/school/${s}/teachers/${t}`, m)).status, 200);
    const rows = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [t]);
    assert.equal(rows.rowCount, 0);
  });

  it("a rotated code stops working at once", async () => {
    const { s, m } = await setup();
    const before = (await call(server, "GET", `/school/${s}/code`, m)).json.code as string;
    const rotated = await call(server, "POST", `/school/${s}/code`, m);
    assert.equal(rotated.status, 200, rotated.text);
    assert.notEqual(rotated.json.code, before);
    const t = await user();
    assert.equal((await call(server, "POST", "/school/join", t, { code: before })).status, 404);
    assert.equal((await call(server, "POST", "/school/join", t, { code: rotated.json.code })).status, 201);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/schoolManager.db.test.ts`
Expected: FAIL — the manager routes answer 404 for the managers too.

- [ ] **Step 3: Implement the manager routes**

Add to the imports of `routes/school.ts`: `and` from `drizzle-orm`, and `ensureJoinCode`, `rotateJoinCode` from `../lib/schoolMembership.js`. Then add, before `export default router;`:

```ts
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The school in the path, if the caller manages it now; otherwise a 404 SchoolRuleError. */
async function managedSchool(req: AuthenticatedRequest): Promise<string> {
  const schoolId = req.params["schoolId"] as string;
  if (!UUID.test(schoolId) || !(await isManagerOf(req.user!.id, schoolId))) throw new SchoolRuleError(404, "Not found");
  return schoolId;
}

function uuidParam(req: AuthenticatedRequest, name: string): string {
  const v = req.params[name] as string;
  if (!UUID.test(v)) throw new SchoolRuleError(404, "Not found");
  return v;
}

/** GET /school/:schoolId/requests — teachers waiting to join, oldest first. */
router.get("/school/:schoolId/requests", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const items = await db
      .select({
        id: schoolJoinRequests.id,
        teacherId: schoolJoinRequests.teacherId,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        createdAt: schoolJoinRequests.createdAt,
      })
      .from(schoolJoinRequests)
      .innerJoin(users, eq(users.id, schoolJoinRequests.teacherId))
      .where(eq(schoolJoinRequests.schoolId, schoolId))
      .orderBy(schoolJoinRequests.createdAt);
    res.json({ items });
  } catch (err) {
    refuse(res, err, "school requests list failed");
  }
});

/** POST /school/:schoolId/requests/:requestId/approve */
router.post("/school/:schoolId/requests/:requestId/approve", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const requestId = uuidParam(req, "requestId");
    await db.transaction(async tx => {
      const [r] = await tx
        .select({ teacherId: schoolJoinRequests.teacherId, role: users.role, current: users.schoolId })
        .from(schoolJoinRequests)
        .innerJoin(users, eq(users.id, schoolJoinRequests.teacherId))
        .where(and(eq(schoolJoinRequests.id, requestId), eq(schoolJoinRequests.schoolId, schoolId)))
        .limit(1);
      if (!r) throw new SchoolRuleError(404, "Not found");
      if (r.role !== "teacher" || r.current) {
        await tx.delete(schoolJoinRequests).where(eq(schoolJoinRequests.id, requestId));
        throw new SchoolRuleError(409, "This account can no longer join");
      }
      await setTeacherSchool(tx, r.teacherId, schoolId);
    });
    logger.info({ actorId: req.user!.id, schoolId, requestId }, "school join approved");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school join approve failed");
  }
});

/** POST /school/:schoolId/requests/:requestId/reject */
router.post("/school/:schoolId/requests/:requestId/reject", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const requestId = uuidParam(req, "requestId");
    const gone = await db
      .delete(schoolJoinRequests)
      .where(and(eq(schoolJoinRequests.id, requestId), eq(schoolJoinRequests.schoolId, schoolId)))
      .returning({ id: schoolJoinRequests.id });
    if (gone.length === 0) throw new SchoolRuleError(404, "Not found");
    logger.info({ actorId: req.user!.id, schoolId, requestId }, "school join rejected");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school join reject failed");
  }
});

/** GET /school/:schoolId/teachers — the school's teachers, and who manages. */
router.get("/school/:schoolId/teachers", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const [school] = await db.select({ id: schools.id, name: schools.name }).from(schools).where(eq(schools.id, schoolId)).limit(1);
    const rows = await db
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
        staffUser: schoolStaff.userId,
      })
      .from(users)
      .leftJoin(schoolStaff, and(eq(schoolStaff.userId, users.id), eq(schoolStaff.schoolId, schoolId)))
      .where(eq(users.schoolId, schoolId))
      .orderBy(users.firstName, users.lastName);
    res.json({
      school,
      items: rows.map(({ staffUser, ...r }) => ({ ...r, isManager: staffUser !== null })),
    });
  } catch (err) {
    refuse(res, err, "school teachers list failed");
  }
});

/** DELETE /school/:schoolId/teachers/:teacherId — remove a teacher (yourself: leave instead). */
router.delete("/school/:schoolId/teachers/:teacherId", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const teacherId = uuidParam(req, "teacherId");
    if (teacherId === req.user!.id) throw new SchoolRuleError(400, "To leave the school, use leave");
    await db.transaction(async tx => {
      const [t] = await tx.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, teacherId)).limit(1);
      if (t?.schoolId !== schoolId) throw new SchoolRuleError(404, "Not found");
      await setTeacherSchool(tx, teacherId, null);
    });
    logger.info({ actorId: req.user!.id, schoolId, teacherId }, "manager removed teacher from school");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school remove teacher failed");
  }
});

/** POST /school/:schoolId/managers { userId } — name a member a co-manager. */
router.post("/school/:schoolId/managers", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const userId = (req.body as { userId?: unknown } | undefined)?.userId;
    if (typeof userId !== "string" || !UUID.test(userId)) throw new SchoolRuleError(400, "userId is required");
    const [t] = await db.select({ schoolId: users.schoolId, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
    if (t?.schoolId !== schoolId || t.role !== "teacher") throw new SchoolRuleError(404, "Not found");
    await db.insert(schoolStaff).values({ schoolId, userId, role: "manager", grantedBy: req.user!.id }).onConflictDoNothing();
    logger.info({ actorId: req.user!.id, schoolId, userId }, "manager named co-manager");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school add manager failed");
  }
});

/** DELETE /school/:schoolId/managers/:userId — end someone's managing (never the last). */
router.delete("/school/:schoolId/managers/:userId", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const userId = uuidParam(req, "userId");
    await db.transaction(async tx => {
      if (!(await isManagerOf(userId, schoolId, tx))) throw new SchoolRuleError(404, "Not found");
      if ((await managerCount(tx, schoolId)) <= 1) throw new SchoolRuleError(409, "A school needs at least one manager");
      await tx.delete(schoolStaff).where(and(eq(schoolStaff.schoolId, schoolId), eq(schoolStaff.userId, userId)));
    });
    logger.info({ actorId: req.user!.id, schoolId, userId }, "manager removed co-manager");
    res.json({ ok: true });
  } catch (err) {
    refuse(res, err, "school remove manager failed");
  }
});

/** GET /school/:schoolId/code — the code to share (made now if missing). */
router.get("/school/:schoolId/code", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    res.json({ code: await db.transaction(tx => ensureJoinCode(tx, schoolId)) });
  } catch (err) {
    refuse(res, err, "school code read failed");
  }
});

/** POST /school/:schoolId/code — a new code; the old one stops working at once. */
router.post("/school/:schoolId/code", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = await managedSchool(req);
    const code = await db.transaction(tx => rotateJoinCode(tx, schoolId));
    logger.info({ actorId: req.user!.id, schoolId }, "school code rotated");
    res.json({ code });
  } catch (err) {
    refuse(res, err, "school code rotate failed");
  }
});
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/schoolManager.db.test.ts src/routes/__tests__/schoolMembership.db.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/routes/school.ts artifacts/api-server/src/routes/__tests__/schoolManager.db.test.ts
git commit -m "A school's manager approves teachers, removes them, names co-managers and rotates the code"
```

---

### Task 5: The platform admin names a school's manager

**Files:**
- Modify: `artifacts/api-server/src/routes/admin.ts` (`GET /admin/schools`, `PUT /admin/users/:id/school`, two new routes after it)
- Modify: `artifacts/api-server/src/middlewares/auth.ts:143-149` (comment)
- Test: `artifacts/api-server/src/routes/__tests__/adminSchoolManagers.db.test.ts`

**Interfaces:**
- Consumes: `setTeacherSchool`, `ensureJoinCode` (Task 3).
- Produces: `GET /admin/schools` items gain `managers: { id, firstName, lastName }[]`; `PUT /admin/schools/:schoolId/managers/:userId` → `{ ok: true, code }`; `DELETE /admin/schools/:schoolId/managers/:userId` → `{ ok: true }` (may remove the last); `PUT /admin/users/:id/school` now goes through `setTeacherSchool`.

- [ ] **Step 1: Write the failing DB test**

```ts
/**
 * The platform admin naming a school's first manager (spec 2026-12-04-school-manager-design.md §1, §5).
 * What it guards: only a teacher who is in the school can be named; naming makes
 * the school's code; moving a teacher out of the school (the existing assignment
 * route) also ends their managing and their waiting request.
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";

describeDb("an admin naming school managers", () => {
  let db: TestDb;
  let server: TestServer;
  let admin: string;

  const user = async (role = "teacher") =>
    (
      await db.pool.query<{ id: string }>(
        `INSERT INTO users (first_name, last_name, role, email, email_verified)
         VALUES ('T', 'Teacher', $1, $2, true) RETURNING id`,
        [role, `${crypto.randomUUID()}@example.test`],
      )
    ).rows[0]!.id;
  const school = async () =>
    (await db.pool.query<{ id: string }>(`INSERT INTO schools (name) VALUES ('مدرسة') RETURNING id`)).rows[0]!.id;
  const join = (userId: string, schoolId: string) =>
    db.pool.query(`UPDATE users SET school_id = $2 WHERE id = $1`, [userId, schoolId]);

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
    admin = await user("system_admin");
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("names a member teacher, makes the school's code, and lists the manager", async () => {
    const s = await school();
    const t = await user();
    await join(t, s);
    const res = await call(server, "PUT", `/admin/schools/${s}/managers/${t}`, admin);
    assert.equal(res.status, 200, res.text);
    assert.match(res.json.code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
    const list = await call(server, "GET", "/admin/schools", admin);
    const row = list.json.items.find((x: { id: string }) => x.id === s);
    assert.deepEqual(row.managers.map((x: { id: string }) => x.id), [t]);
  });

  it("refuses a teacher who is not in the school, and a non-teacher", async () => {
    const s = await school();
    const outsider = await user();
    assert.equal((await call(server, "PUT", `/admin/schools/${s}/managers/${outsider}`, admin)).status, 400);
    const parent = await user("parent");
    await join(parent, s);
    assert.equal((await call(server, "PUT", `/admin/schools/${s}/managers/${parent}`, admin)).status, 400);
  });

  it("only a system admin may name one", async () => {
    const s = await school();
    const t = await user();
    await join(t, s);
    const schoolAdmin = await user("school_admin");
    assert.equal((await call(server, "PUT", `/admin/schools/${s}/managers/${t}`, schoolAdmin)).status, 403);
    assert.equal((await call(server, "PUT", `/admin/schools/${s}/managers/${t}`, t)).status, 403);
  });

  it("may remove the last manager", async () => {
    const s = await school();
    const t = await user();
    await join(t, s);
    await call(server, "PUT", `/admin/schools/${s}/managers/${t}`, admin);
    assert.equal((await call(server, "DELETE", `/admin/schools/${s}/managers/${t}`, admin)).status, 200);
    const rows = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [t]);
    assert.equal(rows.rowCount, 0);
  });

  it("moving a teacher to another school ends their managing and their waiting request", async () => {
    const a = await school();
    const b = await school();
    const t = await user();
    await join(t, a);
    await call(server, "PUT", `/admin/schools/${a}/managers/${t}`, admin);
    await db.pool.query(`INSERT INTO school_join_requests (school_id, teacher_id) VALUES ($1, $2)`, [b, t]);
    const res = await call(server, "PUT", `/admin/users/${t}/school`, admin, { schoolId: b });
    assert.equal(res.status, 200, res.text);
    const staff = await db.pool.query(`SELECT 1 FROM school_staff WHERE user_id = $1`, [t]);
    assert.equal(staff.rowCount, 0);
    const reqs = await db.pool.query(`SELECT 1 FROM school_join_requests WHERE teacher_id = $1`, [t]);
    assert.equal(reqs.rowCount, 0);
  });
});
```

Save as `artifacts/api-server/src/routes/__tests__/adminSchoolManagers.db.test.ts`.

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/adminSchoolManagers.db.test.ts`
Expected: FAIL — `PUT /admin/schools/…/managers/…` is 404.

- [ ] **Step 3: Implement**

In `routes/admin.ts`:

1. Add `schoolStaff` to the `@workspace/db` import, and `import { ensureJoinCode, setTeacherSchool } from "../lib/schoolMembership.js";`.

2. In `GET /admin/schools`, after `items` is read and before `res.json`, add the managers and send them:

```ts
    const staff = await db
      .select({ schoolId: schoolStaff.schoolId, id: users.id, firstName: users.firstName, lastName: users.lastName })
      .from(schoolStaff)
      .innerJoin(users, eq(users.id, schoolStaff.userId));
    const managersOf = (id: string) => staff.filter(s => s.schoolId === id).map(({ schoolId: _s, ...m }) => m);
    res.json({ items: items.map(sc => ({ ...sc, managers: managersOf(sc.id) })) });
```

(replacing the existing `res.json({ items });`).

3. In `PUT /admin/users/:id/school`, replace `await db.update(users).set({ schoolId }).where(eq(users.id, targetId));` with:

```ts
      await db.transaction(tx => setTeacherSchool(tx, targetId, schoolId));
```

4. After that route, add:

```ts
/**
 * PUT /admin/schools/:schoolId/managers/:userId — name a school's manager
 * (spec 2026-12-04-school-manager-design.md). The teacher must already be in the
 * school (v1: a manager is a member). Naming one makes the school's join code.
 */
router.put(
  "/admin/schools/:schoolId/managers/:userId",
  authMiddleware,
  requireRole(...SCHOOL_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    const schoolId = req.params["schoolId"] as string;
    const userId = req.params["userId"] as string;
    if (!UUID.test(schoolId) || !UUID.test(userId)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    try {
      const [t] = await db.select({ schoolId: users.schoolId, role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
      if (!t || t.role !== "teacher" || t.schoolId !== schoolId) {
        res.status(400).json({ error: "Put the teacher in this school first" });
        return;
      }
      const code = await db.transaction(async tx => {
        await tx.insert(schoolStaff).values({ schoolId, userId, role: "manager", grantedBy: req.user!.id }).onConflictDoNothing();
        return ensureJoinCode(tx, schoolId);
      });
      logger.info({ actorId: req.user!.id, schoolId, userId }, "admin named school manager");
      res.json({ ok: true, code });
    } catch (err) {
      logger.error({ err }, "admin name manager failed");
      res.status(500).json({ error: "Failed to name the manager" });
    }
  },
);

/** DELETE /admin/schools/:schoolId/managers/:userId — the admin may remove even the last one. */
router.delete(
  "/admin/schools/:schoolId/managers/:userId",
  authMiddleware,
  requireRole(...SCHOOL_ADMIN_ROLES),
  async (req: AuthenticatedRequest, res) => {
    const schoolId = req.params["schoolId"] as string;
    const userId = req.params["userId"] as string;
    if (!UUID.test(schoolId) || !UUID.test(userId)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    try {
      await db.delete(schoolStaff).where(and(eq(schoolStaff.schoolId, schoolId), eq(schoolStaff.userId, userId)));
      logger.info({ actorId: req.user!.id, schoolId, userId }, "admin removed school manager");
      res.json({ ok: true });
    } catch (err) {
      logger.error({ err }, "admin remove manager failed");
      res.status(500).json({ error: "Failed to remove the manager" });
    }
  },
);
```

(`and`, `eq`, `UUID`, `logger` are already imported/defined in `admin.ts`; check `and` is in its `drizzle-orm` import and add it if not.)

5. In `middlewares/auth.ts`, above `export const TEACHER_ROLES`, add to the comment block:

```ts
 * `school_admin` is assigned to nobody: the admin routes that accept it read the
 * whole platform, not one school. A headmaster is a `teacher` with a
 * `school_staff` row (docs/superpowers/specs/2026-12-04-school-manager-design.md).
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> pnpm test`
Expected: PASS, including `adminSchoolManagers.db.test.ts`, `adminUsersFilters.db.test.ts` and `mountOrder.test.ts`.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/routes/admin.ts artifacts/api-server/src/middlewares/auth.ts artifacts/api-server/src/routes/__tests__/adminSchoolManagers.db.test.ts
git commit -m "The platform admin names a school's manager; moving a teacher ends their managing"
```

---

### Task 6: The app's school client (code input, API calls, hook)

**Files:**
- Create: `artifacts/mobile/services/schoolCodeInput.ts`
- Test: `artifacts/mobile/services/__tests__/schoolCodeInput.test.ts`
- Create: `artifacts/mobile/services/school.ts`
- Create: `artifacts/mobile/hooks/useMySchool.ts`

**Interfaces:**
- Produces:
  - `cleanSchoolCode(raw: string): string`; `isCompleteSchoolCode(code: string): boolean`; `SCHOOL_CODE_LENGTH = 8`
  - types `MySchool = { school: { id: string; name: string } | null; pending: { schoolName: string; createdAt: string } | null; managesSchoolIds: string[] }`, `JoinRequest`, `SchoolTeacher`
  - `getMySchool()`, `askToJoin(code)`, `withdrawJoin()`, `leaveSchool()`, `listRequests(schoolId)`, `approveRequest(schoolId, id)`, `rejectRequest(schoolId, id)`, `listTeachers(schoolId)`, `removeTeacher(schoolId, teacherId)`, `addManager(schoolId, userId)`, `removeManager(schoolId, userId)`, `getSchoolCode(schoolId)`, `rotateSchoolCode(schoolId)`
  - `useMySchool(): { data: MySchool | null; loading: boolean; error: string; reload: () => Promise<void> }`

- [ ] **Step 1: Write the failing test**

```ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cleanSchoolCode, isCompleteSchoolCode } from '../schoolCodeInput.ts';

describe('cleanSchoolCode', () => {
  it('upper-cases and drops spaces and dashes', () => {
    assert.equal(cleanSchoolCode(' abcd-efgh '), 'ABCDEFGH');
  });
  it('turns Arabic-Indic and Persian digits into the code digits', () => {
    assert.equal(cleanSchoolCode('abcdef٢٣'), 'ABCDEF23');
    assert.equal(cleanSchoolCode('abcdef۲۳'), 'ABCDEF23');
  });
  it('keeps at most eight characters', () => {
    assert.equal(cleanSchoolCode('ABCDEFGHJK'), 'ABCDEFGH');
  });
  it('knows a complete code', () => {
    assert.equal(isCompleteSchoolCode('ABCDEFGH'), true);
    assert.equal(isCompleteSchoolCode('ABCDEFG'), false);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/schoolCodeInput.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `services/schoolCodeInput.ts`**

```ts
/**
 * What a teacher types into «رمز المدرسة». The server is the judge
 * (api-server lib/schoolCode.ts); this only spares a round trip for a code typed
 * on an Arabic keyboard, where the digits arrive as ٠–٩ or ۰–۹.
 */
export const SCHOOL_CODE_LENGTH = 8;

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

export function cleanSchoolCode(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const a = ARABIC_INDIC.indexOf(ch);
    const p = PERSIAN.indexOf(ch);
    if (a >= 0) out += String(a);
    else if (p >= 0) out += String(p);
    else if (ch !== ' ' && ch !== '-' && ch.trim() !== '') out += ch.toUpperCase();
  }
  return out.slice(0, SCHOOL_CODE_LENGTH);
}

export function isCompleteSchoolCode(code: string): boolean {
  return code.length === SCHOOL_CODE_LENGTH;
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: same command as Step 2. Expected: PASS (4 tests).

- [ ] **Step 5: Write `services/school.ts`**

```ts
/** The app's calls to /school (api-server routes/school.ts). */
import { apiJson } from '@/services/apiClient';

export type MySchool = {
  school: { id: string; name: string } | null;
  pending: { schoolName: string; createdAt: string } | null;
  managesSchoolIds: string[];
};
export type JoinRequest = { id: string; teacherId: string; firstName: string; lastName: string; email: string | null; createdAt: string };
export type SchoolTeacher = { id: string; firstName: string; lastName: string; email: string | null; isManager: boolean };

const post = (body?: unknown) => ({ method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

export const getMySchool = () => apiJson<MySchool>('/school/me');
export const askToJoin = (code: string) => apiJson<{ pending: MySchool['pending'] }>('/school/join', post({ code }));
export const withdrawJoin = () => apiJson<{ ok: true }>('/school/join', { method: 'DELETE' });
export const leaveSchool = () => apiJson<{ ok: true }>('/school/leave', post());

export const listRequests = (schoolId: string) => apiJson<{ items: JoinRequest[] }>(`/school/${schoolId}/requests`);
export const approveRequest = (schoolId: string, id: string) => apiJson<{ ok: true }>(`/school/${schoolId}/requests/${id}/approve`, post());
export const rejectRequest = (schoolId: string, id: string) => apiJson<{ ok: true }>(`/school/${schoolId}/requests/${id}/reject`, post());
export const listTeachers = (schoolId: string) =>
  apiJson<{ school: { id: string; name: string }; items: SchoolTeacher[] }>(`/school/${schoolId}/teachers`);
export const removeTeacher = (schoolId: string, teacherId: string) =>
  apiJson<{ ok: true }>(`/school/${schoolId}/teachers/${teacherId}`, { method: 'DELETE' });
export const addManager = (schoolId: string, userId: string) => apiJson<{ ok: true }>(`/school/${schoolId}/managers`, post({ userId }));
export const removeManager = (schoolId: string, userId: string) =>
  apiJson<{ ok: true }>(`/school/${schoolId}/managers/${userId}`, { method: 'DELETE' });
export const getSchoolCode = (schoolId: string) => apiJson<{ code: string }>(`/school/${schoolId}/code`);
export const rotateSchoolCode = (schoolId: string) => apiJson<{ code: string }>(`/school/${schoolId}/code`, post());
```

(If `apiJson`'s options type does not accept `body: undefined`, build the object without the key when `body` is undefined.)

- [ ] **Step 6: Write `hooks/useMySchool.ts`**

```ts
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getMySchool, type MySchool } from '@/services/school';

/** /school/me, reloaded whenever the screen comes back into focus. */
export function useMySchool(enabled = true) {
  const [data, setData] = useState<MySchool | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      setData(await getMySchool());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  return { data, loading, error, reload };
}
```

- [ ] **Step 7: Typecheck and commit**

Run: `pnpm run typecheck` → no errors.

```bash
git add artifacts/mobile/services/schoolCodeInput.ts artifacts/mobile/services/__tests__/schoolCodeInput.test.ts artifacts/mobile/services/school.ts artifacts/mobile/hooks/useMySchool.ts
git commit -m "App: school code input, school API calls, useMySchool"
```

---

### Task 7: «مدرستي» — the teacher joins, waits, leaves

**Files:**
- Create: `artifacts/mobile/app/my-school.tsx`
- Modify: `artifacts/mobile/services/i18n.ts` (two keys in `ar`, two in `en`, next to `academyTitle`)
- Modify: `artifacts/mobile/app/(tabs)/profile.tsx` (rows, after the `academyTitle` row)

**Interfaces:**
- Consumes: Task 6 (`useMySchool`, `askToJoin`, `withdrawJoin`, `leaveSchool`, `cleanSchoolCode`, `isCompleteSchoolCode`).
- Produces: route `/my-school`; i18n keys `mySchoolTitle`, `manageSchoolTitle`.

- [ ] **Step 1: Add the i18n keys**

In `services/i18n.ts`, in the `ar` block next to `academyTitle: 'أكاديمية إقرأ',` add:

```ts
    mySchoolTitle: 'مدرستي',
    manageSchoolTitle: 'إدارة المدرسة',
```

and in the `en` block next to `academyTitle: 'Iqrra Academy',`:

```ts
    mySchoolTitle: 'My school',
    manageSchoolTitle: 'Manage school',
```

- [ ] **Step 2: Write `app/my-school.tsx`**

```tsx
/**
 * «مدرستي» — a teacher joins their school with its code, waits for a manager's
 * approval, and can leave (spec 2026-12-04-school-manager-design.md §2, §4). The
 * disclosure is shown BEFORE the code is entered: it is the teacher's informed
 * consent, not decoration.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMySchool } from '@/hooks/useMySchool';
import { askToJoin, leaveSchool, withdrawJoin } from '@/services/school';
import { cleanSchoolCode, isCompleteSchoolCode } from '@/services/schoolCodeInput';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { BackButton } from '@/components/ui/BackButton';
import { TYPE } from '@/constants/theme';
import { ICON } from '@/constants/icons';

const SEES_AR = 'سيرى مدير المدرسة: عدد ما تنشره من امتحانات وواجبات، والمواد التي وصلت لطلابك، وما ترسله له للمراجعة.';
const NOT_AR = 'لن يرى: أسماء طلابك أو علاماتهم، ولا مسوداتك.';
const SEES_EN = 'Your headmaster will see: how many exams and homework you publish, the materials that reached your students, and what you send for review.';
const NOT_EN = "They won't see: your students' names or marks, or your drafts.";

export default function MySchoolScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isRTL, lang } = useLanguage();
  const ar = lang === 'ar';
  const { data, loading, error: loadError, reload } = useMySchool();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);

  const align = isRTL ? 'right' : 'left';
  const body = { color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align } as const;
  const caption = { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align } as const;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const disclosure = (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
        <Ionicons name="eye-outline" size={ICON.lg} color={colors.primary} />
        <Text style={[body, { flex: 1 }]}>{ar ? SEES_AR : SEES_EN}</Text>
      </View>
      <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 8 }}>
        <Ionicons name="eye-off-outline" size={ICON.lg} color={colors.mutedForeground} />
        <Text style={[body, { flex: 1 }]}>{ar ? NOT_AR : NOT_EN}</Text>
      </View>
    </View>
  );

  const button = (label: string, onPress: () => void, opts: { disabled?: boolean; danger?: boolean } = {}) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={busy || opts.disabled}
      style={[
        styles.button,
        {
          borderRadius: colors.radius,
          backgroundColor: opts.danger ? 'transparent' : colors.primary,
          borderColor: opts.danger ? colors.destructive : colors.primary,
          opacity: busy || opts.disabled ? 0.5 : 1,
        },
      ]}
    >
      <Text style={{ color: opts.danger ? colors.destructive : colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 15 }}>
        {label}
      </Text>
    </Pressable>
  );

  let content: React.ReactNode;
  if (loading && !data) {
    content = <ActivityIndicator color={colors.primary} />;
  } else if (data?.school) {
    content = (
      <>
        <Text style={[body, { fontFamily: 'ReadexPro_600SemiBold', fontSize: 18 }]}>{data.school.name}</Text>
        {disclosure}
        {data.managesSchoolIds.includes(data.school.id) &&
          button(ar ? 'إدارة المدرسة' : 'Manage school', () => router.push('/school/settings' as any))}
        {confirmLeave ? (
          <>
            <Text style={caption}>
              {ar
                ? 'ستبقى المراجعات التي أُرسلت سابقًا لدى المدرسة. هل تريد المغادرة؟'
                : 'Reviews already sent stay with the school. Leave?'}
            </Text>
            {button(ar ? 'نعم، غادر المدرسة' : 'Yes, leave the school', () => void run(leaveSchool).then(() => setConfirmLeave(false)), { danger: true })}
            {button(ar ? 'تراجع' : 'Cancel', () => setConfirmLeave(false))}
          </>
        ) : (
          button(ar ? 'مغادرة المدرسة' : 'Leave school', () => setConfirmLeave(true), { danger: true })
        )}
      </>
    );
  } else if (data?.pending) {
    content = (
      <>
        <Text style={[body, { fontFamily: 'ReadexPro_600SemiBold' }]}>{data.pending.schoolName}</Text>
        <Text style={body}>{ar ? 'بانتظار موافقة المدير.' : 'Waiting for the headmaster to approve.'}</Text>
        {disclosure}
        {button(ar ? 'إلغاء الطلب' : 'Cancel request', () => void run(withdrawJoin), { danger: true })}
      </>
    );
  } else {
    content = (
      <>
        <Text style={body}>
          {ar ? 'اطلب رمز المدرسة من مديرك، ثم أدخله هنا.' : 'Ask your headmaster for the school code, then enter it here.'}
        </Text>
        {disclosure}
        <TextInput
          value={code}
          onChangeText={v => setCode(cleanSchoolCode(v))}
          placeholder={ar ? 'رمز المدرسة' : 'School code'}
          placeholderTextColor={colors.mutedForeground}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={ar ? 'رمز المدرسة' : 'School code'}
          style={[styles.input, { borderColor: colors.border, borderRadius: colors.radius, color: colors.foreground }]}
        />
        {button(ar ? 'انضم إلى مدرستك' : 'Join your school', () => void run(() => askToJoin(code)).then(() => setCode('')), {
          disabled: !isCompleteSchoolCode(code),
        })}
      </>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 48, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}>
        <View style={{ paddingTop: insets.top + 20, paddingHorizontal: 20, gap: 8 }}>
          <BackButton color={colors.foreground} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
          <Text style={[body, { fontFamily: 'ReadexPro_700Bold', fontSize: 22 }]}>{ar ? 'مدرستي' : 'My school'}</Text>
        </View>
        <View style={{ margin: 20, gap: 14 }}>
          {content}
          {!!(error || loadError) && <Text style={[body, { color: colors.destructive }]}>{error || loadError}</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, borderWidth: 1, gap: 10 },
  button: { paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1.5, alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 20, letterSpacing: 4, textAlign: 'center', fontFamily: 'ReadexPro_600SemiBold' },
});
```

(`ICON` is `{ sm: 14, md: 16, lg: 20, xl: 24 }` in `constants/icons.ts`; `colors.primaryForeground` and `colors.destructive` exist in both themes in `constants/colors.ts`.)

- [ ] **Step 3: Add the Profile rows**

In `app/(tabs)/profile.tsx`, add `import { useMySchool } from '@/hooks/useMySchool';`, and inside the component, next to the other hooks:

```tsx
  const isPlainTeacher = user?.role === 'teacher';
  const { data: mySchool } = useMySchool(isPlainTeacher);
  const managesSchool = !!mySchool?.school && mySchool.managesSchoolIds.includes(mySchool.school.id);
```

Then directly after the `academyTitle` row's closing `) : null}`, add:

```tsx
          {isPlainTeacher ? (
            <SettingRow
              icon="business-outline"
              label={t('mySchoolTitle')}
              onPress={() => router.push('/my-school' as any)}
              isRTL={isRTL}
              colors={colors}
            />
          ) : null}
          {managesSchool ? (
            <SettingRow
              icon="people-outline"
              label={t('manageSchoolTitle')}
              onPress={() => router.push('/school/settings' as any)}
              isRTL={isRTL}
              colors={colors}
            />
          ) : null}
```

(`/my-school` and `/school/settings` are not in `NON_TEACHER_ROUTES`, so `routeGating` already keeps them teacher-only.)

- [ ] **Step 4: Typecheck and look at it**

Run: `pnpm run typecheck` → no errors.

Run the API (`pnpm run dev:api` with `AI_LIVE_MODE=false`) and `pnpm run dev:mobile:web`; sign in as a teacher; open Profile → «مدرستي». Check, in Arabic (RTL) and English, light and dark, phone width and desktop width: the disclosure shows before the code box; Arabic digits typed into the box become latin; the button is disabled until 8 characters; a wrong code shows the server's message; a right code shows «بانتظار موافقة المدير» and «إلغاء الطلب» works.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/app/my-school.tsx artifacts/mobile/services/i18n.ts "artifacts/mobile/app/(tabs)/profile.tsx"
git commit -m "App: «مدرستي» — join with the school code, wait, leave"
```

---

### Task 8: «إدارة المدرسة» — the manager's settings screen

**Files:**
- Create: `artifacts/mobile/app/school/settings.tsx`

**Interfaces:**
- Consumes: Task 6 (`useMySchool`, `listRequests`, `approveRequest`, `rejectRequest`, `listTeachers`, `removeTeacher`, `addManager`, `removeManager`, `getSchoolCode`, `rotateSchoolCode`).
- Produces: route `/school/settings`.

- [ ] **Step 1: Write the screen**

```tsx
/**
 * «إدارة المدرسة» — a manager's code, join requests, teachers and co-managers
 * (spec 2026-12-04-school-manager-design.md §3.6). The server decides who may do
 * what (routes/school.ts answers 404 to a non-manager); this screen only shows it.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMySchool } from '@/hooks/useMySchool';
import { useAuth } from '@/context/AuthContext';
import {
  addManager, approveRequest, getSchoolCode, listRequests, listTeachers, rejectRequest,
  removeManager, removeTeacher, rotateSchoolCode, type JoinRequest, type SchoolTeacher,
} from '@/services/school';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { BackButton } from '@/components/ui/BackButton';
import { TYPE } from '@/constants/theme';

const nameOf = (p: { firstName: string; lastName: string; email: string | null }) =>
  `${p.firstName} ${p.lastName}`.trim() || p.email || '';

export default function SchoolSettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isRTL, lang } = useLanguage();
  const ar = lang === 'ar';
  const { data: me, loading: meLoading } = useMySchool();
  const { user } = useAuth();
  const schoolId = me?.school && me.managesSchoolIds.includes(me.school.id) ? me.school.id : null;

  const [code, setCode] = useState('');
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [teachers, setTeachers] = useState<SchoolTeacher[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** Two taps for anything that cannot be undone from this screen. */
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!schoolId) return;
    const [c, r, t] = await Promise.all([getSchoolCode(schoolId), listRequests(schoolId), listTeachers(schoolId)]);
    setCode(c.code);
    setRequests(r.items);
    setTeachers(t.items);
  }, [schoolId]);

  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : String(e))); }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    setConfirm(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const align = isRTL ? 'right' : 'left';
  const row = isRTL ? 'row-reverse' : 'row';
  const body = { color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align } as const;
  const caption = { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align } as const;
  const heading = { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 16, textAlign: align } as const;
  const chip = (label: string, onPress: () => void, color: string) => (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onPress}
      style={[styles.chip, { borderRadius: colors.radius, borderColor: color, opacity: busy ? 0.5 : 1 }]}>
      <Text style={{ color, fontFamily: 'ReadexPro_600SemiBold', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
  const twoTap = (key: string, label: string, sure: string, action: () => Promise<unknown>) =>
    confirm === key ? chip(sure, () => void run(action), colors.destructive) : chip(label, () => setConfirm(key), colors.destructive);

  if (meLoading && !me) {
    return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (!schoolId) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={body}>{ar ? 'هذه الصفحة لمدير المدرسة فقط' : 'This page is for the school manager only'}</Text>
      </View>
    );
  }

  const shareCode = () =>
    void Share.share({
      message: ar
        ? `للانضمام إلى ${me!.school!.name} في تطبيق إقرأ: افتح «مدرستي» من الملف الشخصي وأدخل الرمز ${code}`
        : `To join ${me!.school!.name} on Iqrra: open «My school» in your profile and enter the code ${code}`,
    }).catch(() => undefined);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 48, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}>
        <View style={{ paddingTop: insets.top + 20, paddingHorizontal: 20, paddingBottom: 20, backgroundColor: colors.primary }}>
          <BackButton color={colors.primaryForeground} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start', marginBottom: 8 }} />
          <Text style={{ color: colors.primaryForeground, fontFamily: 'ReadexPro_700Bold', fontSize: 20, textAlign: align }}>
            {me!.school!.name}
          </Text>
        </View>

        <View style={{ margin: 20, gap: 20 }}>
          {!!error && <Text style={[body, { color: colors.destructive }]}>{error}</Text>}

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
            <Text style={heading}>{ar ? 'رمز المدرسة' : 'School code'}</Text>
            <Text selectable style={[styles.code, { color: colors.foreground }]}>{code}</Text>
            <Text style={caption}>
              {ar ? 'شاركه مع معلمي مدرستك. ستوافق أنت على كل طلب انضمام.' : 'Share it with your teachers. You approve every request to join.'}
            </Text>
            <View style={{ flexDirection: row, gap: 8, flexWrap: 'wrap' }}>
              {chip(ar ? 'مشاركة الرمز' : 'Share code', shareCode, colors.primary)}
              {twoTap('rotate', ar ? 'رمز جديد' : 'New code',
                ar ? 'تأكيد: الرمز القديم سيتوقف' : 'Confirm: the old code stops working',
                () => rotateSchoolCode(schoolId))}
            </View>
          </View>

          <View style={{ gap: 10 }}>
            <Text style={heading}>{ar ? 'طلبات الانضمام' : 'Requests to join'}</Text>
            {requests.length === 0 ? <Text style={caption}>{ar ? 'لا توجد طلبات.' : 'No requests.'}</Text> : requests.map(r => (
              <View key={r.id} style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
                <Text numberOfLines={1} style={[body, { flex: 1 }]}>{nameOf(r)}{r.email ? ` · ${r.email}` : ''}</Text>
                {chip(ar ? 'موافقة' : 'Approve', () => void run(() => approveRequest(schoolId, r.id)), colors.primary)}
                {chip(ar ? 'رفض' : 'Decline', () => void run(() => rejectRequest(schoolId, r.id)), colors.destructive)}
              </View>
            ))}
          </View>

          <View style={{ gap: 10 }}>
            <Text style={heading}>{ar ? 'المعلمون' : 'Teachers'}</Text>
            {teachers.map(t => (
              <View key={t.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
                  <Text numberOfLines={1} style={[body, { flex: 1 }]}>{nameOf(t)}</Text>
                  {t.isManager && <Text style={caption}>{ar ? 'مدير' : 'Manager'}</Text>}
                </View>
                {t.id !== user?.id && (
                  <View style={{ flexDirection: row, gap: 8, flexWrap: 'wrap' }}>
                    {t.isManager
                      ? twoTap(`demote:${t.id}`, ar ? 'إلغاء الإدارة' : 'Remove as manager',
                          ar ? 'تأكيد إلغاء الإدارة' : 'Confirm', () => removeManager(schoolId, t.id))
                      : chip(ar ? 'تعيين مديرًا' : 'Make manager', () => void run(() => addManager(schoolId, t.id)), colors.primary)}
                    {twoTap(`remove:${t.id}`, ar ? 'إزالة من المدرسة' : 'Remove from school',
                      ar ? 'تأكيد: لن يرى المدير بعدها أعماله' : 'Confirm: you will no longer see their work',
                      () => removeTeacher(schoolId, t.id))}
                  </View>
                )}
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  card: { padding: 14, borderWidth: 1, gap: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1.5, minHeight: 44, justifyContent: 'center' },
  code: { fontFamily: 'ReadexPro_700Bold', fontSize: 28, letterSpacing: 6, textAlign: 'center' },
});
```

A manager sees no buttons on their own row (`t.id !== user?.id`): they leave from «مدرستي». The server still allows demoting oneself while another manager remains; this screen just does not offer it.

- [ ] **Step 2: Typecheck and look at it**

Run: `pnpm run typecheck` → no errors.

With the API and web app running: make a teacher a manager through Admin (Task 9) or SQL against your **local** database only, open Profile → «إدارة المدرسة». Check RTL/LTR, light/dark, phone/desktop: the code shows and shares; «رمز جديد» needs a second tap and the old code then fails on «مدرستي»; a second teacher's request appears and approve/decline work; «تعيين مديرًا» marks a teacher «مدير»; removing needs a second tap.

- [ ] **Step 3: Commit**

```bash
git add artifacts/mobile/app/school/settings.tsx
git commit -m "App: «إدارة المدرسة» — code, join requests, teachers, co-managers"
```

---

### Task 9: Admin → المدارس — name a manager

**Files:**
- Modify: `artifacts/mobile/app/admin/schools.tsx`

**Interfaces:**
- Consumes: Task 5's `GET /admin/schools` `managers` and `PUT|DELETE /admin/schools/:schoolId/managers/:userId`.

- [ ] **Step 1: Extend the row type and the member rows**

Change `type SchoolRow` to:

```ts
type SchoolRow = { id: string; name: string; teacherCount: number; managers: { id: string; firstName: string; lastName: string }[] };
```

Add next to `assign`:

```ts
  const setManager = (schoolId: string, teacher: TeacherRow, on: boolean) =>
    run(async () => {
      await apiJson(`/admin/schools/${schoolId}/managers/${teacher.id}`, { method: on ? 'PUT' : 'DELETE' });
      await loadSchools();
    });
```

In the members map, before the existing «إزالة» chip, add:

```tsx
                      {sc.managers.some(x => x.id === m.id) ? (
                        <Pressable disabled={busy} onPress={() => void setManager(sc.id, m, false)} style={[styles.chip, { borderRadius: colors.radius, borderColor: colors.destructive }]}>
                          <Text style={chipText(colors.destructive)}>{ar ? 'إلغاء الإدارة' : 'Unmake manager'}</Text>
                        </Pressable>
                      ) : (
                        <Pressable disabled={busy} onPress={() => void setManager(sc.id, m, true)} style={[styles.chip, { borderRadius: colors.radius, borderColor: ACCENT }]}>
                          <Text style={chipText(ACCENT)}>{ar ? 'تعيين مديرًا' : 'Make manager'}</Text>
                        </Pressable>
                      )}
```

and in the school's header row, after the teacher count, show the managers:

```tsx
                {sc.managers.length > 0 && (
                  <Text style={caption}>{(ar ? 'المدير: ' : 'Manager: ') + sc.managers.map(x => `${x.firstName} ${x.lastName}`.trim()).join('، ')}</Text>
                )}
```

Update the caption under the title to:

```tsx
            {ar
              ? 'يرى معلمو المدرسة الواحدة مواعيد امتحانات بعضهم. مدير المدرسة يوافق على انضمام المعلمين برمز المدرسة.'
              : "Teachers in one school see each other's exam dates. The school's manager approves teachers who join with the school code."}
```

- [ ] **Step 2: Typecheck and look at it**

Run: `pnpm run typecheck` → no errors. As a `system_admin` on the local web app, open Admin → المدارس, open a school, «تعيين مديرًا» on a member: the header shows «المدير: …», and that teacher's Profile now has «إدارة المدرسة».

- [ ] **Step 3: Commit**

```bash
git add artifacts/mobile/app/admin/schools.tsx
git commit -m "Admin: name and unname a school's manager"
```

---

### Task 10: Verify, log, open the PR

**Files:**
- Modify: `docs/status-log.md` (new entry at the TOP)
- Modify: `STATUS.md` only if a line in it stops being true (none expected)

- [ ] **Step 1: Run what CI runs**

```bash
pnpm run typecheck
```
```bash
cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> pnpm test
```
```bash
cd artifacts/mobile && pnpm test
```

Expected: all pass. Record the counts.

- [ ] **Step 2: Write the log entry at the top of `docs/status-log.md`**

Title: «School managers, part 1: a school code, join requests, and the manager's settings». Say what was built (tables, endpoints, three screens), what was verified (the three DB suites by name with their counts, the screens checked by hand in which modes), what was **not** (nothing reaches production users until an admin names a manager; no push yet — PR 2; nothing about teachers' work is visible yet — PR 2 and 3), and that `school_admin` remains unassigned.

- [ ] **Step 3: Commit, push, open the PR**

```bash
git add docs/status-log.md
git commit -m "Status log: school managers, part 1"
git push -u origin <branch>
```

Open a PR (not draft: the migration is additive and the change reverts cleanly) titled «School managers, part 1: join a school with its code». Body: what it does; the spec and this plan's paths; «ما الجديد»: none in this PR, because no teacher can join until an admin names a manager, and the feature is announced with reviews in PR 3; the tests run and their results.

---

## Self-review notes

- Spec §1 data model → Task 1; §2 enforcement (404, teacher-only, last manager, membership check now) → Tasks 3–5; §4 joining and disclosure → Task 7; §3.6 settings → Task 8; §5 admin «تعيين مديرًا» → Tasks 5, 9; §6 PR 1 scope → all. Deferred by design: Today card and join push (PR 2), reviews (PR 3), tour and guide (PR 4).
- Names are consistent across tasks: `setTeacherSchool`, `isManagerOf`, `managerCount`, `ensureJoinCode`, `rotateJoinCode`, `SchoolRuleError`, `managesSchoolIds`, `/school/settings`, `/my-school`.
- Checked against the code on `main` at `c1fcb90`: `ICON` keys, `colors.primaryForeground`/`destructive`, `apiJson`, `call()` test helper, `describeDb`/`setupTestDb`/`startServer`, `SHARE_CODE_ALPHABET`, the `GRANT … TO iqraa_app` migration pattern, and the `DEFERRED` list in `rlsCoverage.test.ts`.
- One test assumption to confirm while executing: `schoolMembership.db.test.ts` uses join codes like `ABCDEFG3` that must be valid (8 characters, alphabet only) and unique across that file. They are.
