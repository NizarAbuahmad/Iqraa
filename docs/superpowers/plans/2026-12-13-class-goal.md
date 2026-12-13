# «هدف الصف» (class goal) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher sets one weekly on-time-homework target per class; the teacher sees the week's numbers on the class screen and the class's students see one progress line on their homework list.

**Architecture:** One nullable column (`class_groups.homework_goal_percent`) stores the target. Every week's numbers are computed on read from `homework` and `homework_completions` by a pure module (`modules/homework/classGoal.ts`: week arithmetic, tally, view shaping) plus one query module that takes its connection as an argument (`lib/classGoalCounts.ts`). A teacher router uses `db`; a student router (the only new `systemDb` reader) uses `systemDb` and returns percentages only.

**Tech Stack:** Express + Drizzle + Postgres (api-server, `node --test`); Expo / React Native (mobile, `node --test` for the pure services).

**Spec:** `docs/superpowers/specs/2026-12-13-class-goal-design.md`

## Global Constraints

- A week is **Sunday 00:00 to Saturday 23:59:59.999 Asia/Amman** (fixed UTC+3), named by its Sunday as `YYYY-MM-DD`. Never `new Date('YYYY-MM-DD')`, never `toISOString()` of a local-time `Date` for a calendar day.
- On time is `homework_completions.done_at <= homework.due_at`. Reached is the integer test `done * 100 >= target * possible` with `possible > 0`, never the rounded percent.
- Counted students are the class's live (`students.archived_at` null) members with a `self` link (`hasSelfLink` from `lib/homeworkSubmission.ts`), the same predicate as `classSizes()`.
- Allowed targets: `50, 60, 70, 80, 90, 100`, or `null` (no goal). Anything else is a 400.
- `CLASS_GOAL_MIN_STUDENTS = 5`: below it the student route returns nothing for that class.
- The student payload carries **no counts and no names and no student ids**; a route test pins its exact key set.
- No new table, no celebration, no parents' route, no history. Nothing here touches marks, mastery, streaks or rankings.
- The only new `systemDb` reader is `routes/studentClassGoals.ts`; it is added to `ALLOWED` in `lib/__tests__/systemDbFiles.test.ts` with its reason.
- Guards are path-scoped: the teacher routes carry `authMiddleware, requireRole(...TEACHER_ROLES)` on the route (they live under `/classes`, which `roster.ts` already guards); the student router uses `router.use("/student/class-goals", authMiddleware, requireRole("student"))`. No bare `router.use(mw)`.
- Latin product name is **Iqrra**; Arabic is **«إقرأ»**. No `sed -i` / `perl -pi` on source: use the Edit tool.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01Vikuha35ij4whub1VwqXZv`. `git add` named paths only; check `git diff --cached --stat` first.
- Run the API's DB tests only after `pnpm build` in `artifacts/api-server` (they boot the built bundle) and with `TEST_DATABASE_URL` pointing at a **throwaway** Postgres.
- Mobile tests run with `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test <files>` from `artifacts/mobile`.
- Typecheck is the root `pnpm run typecheck`; a bare per-package `tsc` prints phantom errors.

## File Structure

| File | Responsibility |
| --- | --- |
| `lib/db/src/schema/students.ts` (modify) | the `homeworkGoalPercent` column |
| `lib/db/migrations/00xx_*.sql` (generated) | the `ADD COLUMN` |
| `artifacts/api-server/src/modules/homework/classGoal.ts` (new) | pure: weeks, tally, body parsing, teacher/student views |
| `artifacts/api-server/src/modules/homework/__tests__/classGoal.test.ts` (new) | unit tests of the above |
| `artifacts/api-server/src/lib/classGoalCounts.ts` (new) | the weekly count query, connection passed in |
| `artifacts/api-server/src/routes/classGoal.ts` (new) | `GET`/`PUT /classes/:id/homework-goal` |
| `artifacts/api-server/src/routes/studentClassGoals.ts` (new) | `GET /student/class-goals` (`systemDb`) |
| `artifacts/api-server/src/routes/index.ts` (modify) | mounts both |
| `artifacts/api-server/src/routes/__tests__/classGoal.db.test.ts` (new) | route + data tests against Postgres |
| `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` (modify) | the new paths are guarded |
| `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts` (modify) | pin the student route file |
| `artifacts/mobile/services/classGoal.ts` (new) | pure: target list, normalizers, display state |
| `artifacts/mobile/services/__tests__/classGoal.test.ts` (new) | its tests |
| `artifacts/mobile/services/classGoalApi.ts` (new) | fetchers (imports `apiClient`, so no test) |
| `artifacts/mobile/components/classes/ClassGoalCard.tsx` (new) | teacher card |
| `artifacts/mobile/components/ClassGoalBar.tsx` (new) | student line |
| `artifacts/mobile/components/classes/HomeworkTab.tsx` (modify) | mounts the card |
| `artifacts/mobile/app/(tabs)/school.tsx` (modify) | loads and mounts the bar for a student |
| `artifacts/mobile/services/locales/ar.ts`, `en.ts` (modify) | copy |
| `artifacts/mobile/services/whatsNew.ts` (modify) | the «ما الجديد» entry |
| `docs/status-log.md` (modify) | the write-up, at the top |

Work in a worktree or on a branch cut from `origin/main` **after PR #1710 (this spec and plan) is merged or on top of its branch**; the implementation PR is separate from #1710.

---

### Task 1: The column and its migration

**Files:**
- Modify: `lib/db/src/schema/students.ts` (the `classGroups` table, after `archivedAt`; the `pg-core` import on line 22)
- Create (generated): `lib/db/migrations/00xx_<name>.sql` and its `meta/` snapshot

**Interfaces:**
- Produces: `classGroups.homeworkGoalPercent: PgColumn<integer | null>`, hence `ClassGroup["homeworkGoalPercent"]: number | null`.

- [ ] **Step 1: Add the column**

Add `integer` to the `drizzle-orm/pg-core` import on line 22, then in `classGroups`, directly under `archivedAt`:

```ts
    /**
     * «هدف الصف»: the class's weekly on-time-homework target, one of 50/60/70/80/90/100, or null for
     * no goal. Only the target is stored; each week's numbers are computed from homework and
     * homework_completions (docs/superpowers/specs/2026-12-13-class-goal-design.md).
     */
    homeworkGoalPercent: integer("homework_goal_percent"),
```

- [ ] **Step 2: Generate the migration**

Run (from a checkout with no repo-root `.env` pointing at production; `generate` needs no database):
`pnpm --filter @workspace/db run generate`
Expected: one new `lib/db/migrations/00xx_*.sql` whose entire body is
`ALTER TABLE "class_groups" ADD COLUMN "homework_goal_percent" integer;`, plus a new `meta/00xx_snapshot.json` and an updated `meta/_journal.json`. Open the SQL and confirm it contains **only** that statement (no `DROP`, `RENAME`, `SET NOT NULL`); if it holds anything else, stop and find out why.

- [ ] **Step 3: Typecheck**

Run: `pnpm run typecheck`
Expected: clean.

- [ ] **Step 4: Commit**

```bash
git add lib/db/src/schema/students.ts lib/db/migrations
git diff --cached --stat
git commit -m "feat(db): class_groups.homework_goal_percent for the weekly class goal"
```

---

### Task 2: The pure module (weeks, tally, views)

**Files:**
- Create: `artifacts/api-server/src/modules/homework/classGoal.ts`
- Test: `artifacts/api-server/src/modules/homework/__tests__/classGoal.test.ts`

**Interfaces:**
- Consumes: `addDays(date: string, days: number): string` from `./rules.ts`.
- Produces (exact names, used by Tasks 3 and 4):
  - `CLASS_GOAL_TARGETS: readonly [50, 60, 70, 80, 90, 100]`, `type ClassGoalTarget`, `CLASS_GOAL_MIN_STUDENTS = 5`
  - `weekStartOf(now: Date): string`, `weekBounds(weekStart: string): { from: Date; to: Date }`, `previousWeek(weekStart: string): string`
  - `interface WeekCounts { weekStart: string; done: number; possible: number }`
  - `interface WeekTally extends WeekCounts { percent: number | null; reached: boolean }`
  - `tally(counts: WeekCounts, target: number | null): WeekTally`
  - `parseGoalBody(body: unknown): { ok: true; percent: ClassGoalTarget | null } | { ok: false; error: string }`
  - `teacherView(target: number | null, thisWeek: WeekCounts, lastWeek: WeekCounts): { target: number | null; thisWeek: WeekTally; lastWeek: WeekTally }`
  - `studentView(target: number, thisWeek: WeekCounts, lastWeek: WeekCounts, trackable: number): StudentGoalView | null`, where `StudentGoalView = { target: number; thisWeek: { weekStart: string; percent: number | null; reached: boolean }; lastWeek: { weekStart: string; percent: number | null } }`

This module must import nothing from `@workspace/db` (it is unit-tested under bare `node --test`).

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  CLASS_GOAL_MIN_STUDENTS,
  parseGoalBody,
  previousWeek,
  studentView,
  tally,
  teacherView,
  weekBounds,
  weekStartOf,
} from "../classGoal.ts";

describe("weekStartOf (Amman Sunday)", () => {
  it("is the Sunday of the Amman calendar week", () => {
    // 2026-12-13 is a Sunday.
    assert.equal(weekStartOf(new Date("2026-12-13T12:00:00.000Z")), "2026-12-13");
    assert.equal(weekStartOf(new Date("2026-12-17T08:00:00.000Z")), "2026-12-13");
  });
  it("switches at Amman midnight, not UTC midnight", () => {
    // Saturday 23:59:59.999 in Amman is still the previous week...
    assert.equal(weekStartOf(new Date("2026-12-12T20:59:59.999Z")), "2026-12-06");
    // ...and one millisecond later it is Sunday in Amman, though UTC still says Saturday.
    assert.equal(weekStartOf(new Date("2026-12-12T21:00:00.000Z")), "2026-12-13");
  });
});

describe("weekBounds", () => {
  it("runs from Amman Sunday 00:00 to Saturday 23:59:59.999, inclusive of a Saturday due moment", () => {
    const { from, to } = weekBounds("2026-12-13");
    assert.equal(from.toISOString(), "2026-12-12T21:00:00.000Z");
    assert.equal(to.toISOString(), "2026-12-19T20:59:59.999Z");
    // A homework due Saturday 2026-12-19 is stored as 23:59:59.999 Amman = the last millisecond of the week.
    assert.equal(new Date("2026-12-19T20:59:59.999Z").getTime(), to.getTime());
  });
});

describe("previousWeek", () => {
  it("steps back seven days", () => assert.equal(previousWeek("2026-12-13"), "2026-12-06"));
});

describe("tally", () => {
  const w = (done: number, possible: number) => ({ weekStart: "2026-12-13", done, possible });
  it("reaches exactly on the line and not a hair under it", () => {
    assert.equal(tally(w(4, 5), 80).reached, true);
    assert.equal(tally(w(4, 5), 80).percent, 80);
    // 799 of 1000 floors to 79 and is below 80: it must not read as reached.
    assert.equal(tally(w(799, 1000), 80).percent, 79);
    assert.equal(tally(w(799, 1000), 80).reached, false);
  });
  it("has no percent and is not reached when nothing is possible", () => {
    const t = tally(w(0, 0), 80);
    assert.equal(t.percent, null);
    assert.equal(t.reached, false);
  });
  it("is never reached without a target", () => {
    assert.equal(tally(w(5, 5), null).reached, false);
    assert.equal(tally(w(5, 5), null).percent, 100);
  });
  it("floors the percent", () => assert.equal(tally(w(2, 3), 50).percent, 66));
  it("keeps the counts it was given", () => {
    const t = tally(w(36, 48), 80);
    assert.deepEqual([t.done, t.possible, t.weekStart], [36, 48, "2026-12-13"]);
  });
});

describe("parseGoalBody", () => {
  it("accepts the six targets and null", () => {
    for (const p of [50, 60, 70, 80, 90, 100]) assert.deepEqual(parseGoalBody({ percent: p }), { ok: true, percent: p });
    assert.deepEqual(parseGoalBody({ percent: null }), { ok: true, percent: null });
  });
  it("refuses everything else", () => {
    for (const body of [{}, null, undefined, { percent: 75 }, { percent: "80" }, { percent: 0 }, { percent: 101 }, { percent: 80.5 }]) {
      assert.equal(parseGoalBody(body).ok, false, JSON.stringify(body));
    }
  });
});

describe("views", () => {
  const a = { weekStart: "2026-12-13", done: 36, possible: 48 };
  const b = { weekStart: "2026-12-06", done: 30, possible: 48 };
  it("the teacher view carries counts and both weeks", () => {
    const v = teacherView(80, a, b);
    assert.equal(v.target, 80);
    assert.equal(v.thisWeek.done, 36);
    assert.equal(v.lastWeek.percent, 62);
  });
  it("the teacher view of a class with no goal still reports the weeks", () => {
    const v = teacherView(null, a, b);
    assert.equal(v.target, null);
    assert.equal(v.thisWeek.reached, false);
  });
  it("the student view hides a class below the floor", () => {
    assert.equal(studentView(80, a, b, CLASS_GOAL_MIN_STUDENTS - 1), null);
    assert.notEqual(studentView(80, a, b, CLASS_GOAL_MIN_STUDENTS), null);
  });
  it("the student view has exactly these keys and no counts", () => {
    const v = studentView(80, a, b, 30)!;
    assert.deepEqual(Object.keys(v).sort(), ["lastWeek", "target", "thisWeek"]);
    assert.deepEqual(Object.keys(v.thisWeek).sort(), ["percent", "reached", "weekStart"]);
    assert.deepEqual(Object.keys(v.lastWeek).sort(), ["percent", "weekStart"]);
    assert.equal(v.thisWeek.percent, 75);
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/homework/__tests__/classGoal.test.ts`
Expected: FAIL, `Cannot find module '../classGoal.ts'`.

- [ ] **Step 3: Write the module**

```ts
/**
 * «هدف الصف»: a class's standing weekly goal for homework handed in on time
 * (docs/superpowers/specs/2026-12-13-class-goal-design.md).
 *
 * Pure on purpose — no database, no clock — so `node --test` can pin the week
 * arithmetic and the reached test. The query is `lib/classGoalCounts.ts`.
 *
 * A week is Sunday 00:00 to Saturday 23:59:59.999 in Asia/Amman (a fixed UTC+3,
 * like `rules.ts`), named by its Sunday as `YYYY-MM-DD`. A homework is due in a
 * week when its `due_at` falls inside `weekBounds` — a due moment is always
 * 23:59:59.999 Amman, so a Saturday homework is the last millisecond of its week.
 */
import { addDays } from "./rules.ts";

const AMMAN_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const CLASS_GOAL_TARGETS = [50, 60, 70, 80, 90, 100] as const;
export type ClassGoalTarget = (typeof CLASS_GOAL_TARGETS)[number];

/** Below this many trackable students a student sees no bar: with so few, one child's tick is visible. */
export const CLASS_GOAL_MIN_STUDENTS = 5;

/** The Sunday (`YYYY-MM-DD`) of the Amman calendar week `now` falls in. */
export function weekStartOf(now: Date): string {
  const amman = new Date(now.getTime() + AMMAN_OFFSET_MS);
  const sunday = new Date(Date.UTC(amman.getUTCFullYear(), amman.getUTCMonth(), amman.getUTCDate() - amman.getUTCDay()));
  return sunday.toISOString().slice(0, 10);
}

/** The instants a week covers, both inclusive: Sunday 00:00 Amman to Saturday 23:59:59.999 Amman. */
export function weekBounds(weekStart: string): { from: Date; to: Date } {
  const from = new Date(Date.parse(`${weekStart}T00:00:00.000Z`) - AMMAN_OFFSET_MS);
  return { from, to: new Date(from.getTime() + 7 * DAY_MS - 1) };
}

export function previousWeek(weekStart: string): string {
  return addDays(weekStart, -7);
}

export interface WeekCounts {
  weekStart: string;
  /** Ticks made on time (`done_at <= due_at`) by counted students on that week's homework. */
  done: number;
  /** Homework due in the week × counted students. */
  possible: number;
}

export interface WeekTally extends WeekCounts {
  /** `floor(done × 100 / possible)`, or null when nothing was possible. For display only. */
  percent: number | null;
  reached: boolean;
}

/** `reached` is the exact integer test, never the rounded percent: 79.9% must not read as «٨٠٪». */
export function tally(counts: WeekCounts, target: number | null): WeekTally {
  const { done, possible } = counts;
  return {
    ...counts,
    percent: possible > 0 ? Math.floor((done * 100) / possible) : null,
    reached: target !== null && possible > 0 && done * 100 >= target * possible,
  };
}

export type ParsedGoalBody = { ok: true; percent: ClassGoalTarget | null } | { ok: false; error: string };

export function parseGoalBody(body: unknown): ParsedGoalBody {
  const v = (body as { percent?: unknown } | null | undefined)?.percent;
  if (v === null) return { ok: true, percent: null };
  if (typeof v === "number" && (CLASS_GOAL_TARGETS as readonly number[]).includes(v)) {
    return { ok: true, percent: v as ClassGoalTarget };
  }
  return { ok: false, error: "percent must be 50, 60, 70, 80, 90, 100 or null" };
}

export interface TeacherGoalView {
  target: number | null;
  thisWeek: WeekTally;
  lastWeek: WeekTally;
}

export function teacherView(target: number | null, thisWeek: WeekCounts, lastWeek: WeekCounts): TeacherGoalView {
  return { target, thisWeek: tally(thisWeek, target), lastWeek: tally(lastWeek, target) };
}

export interface StudentGoalView {
  target: number;
  thisWeek: { weekStart: string; percent: number | null; reached: boolean };
  lastWeek: { weekStart: string; percent: number | null };
}

/** What a student may see: percentages only — no `done`, no `possible`, no ids. `null` below the floor. */
export function studentView(
  target: number,
  thisWeek: WeekCounts,
  lastWeek: WeekCounts,
  trackable: number,
): StudentGoalView | null {
  if (trackable < CLASS_GOAL_MIN_STUDENTS) return null;
  const a = tally(thisWeek, target);
  const b = tally(lastWeek, target);
  return {
    target,
    thisWeek: { weekStart: a.weekStart, percent: a.percent, reached: a.reached },
    lastWeek: { weekStart: b.weekStart, percent: b.percent },
  };
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/homework/__tests__/classGoal.test.ts`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/modules/homework/classGoal.ts artifacts/api-server/src/modules/homework/__tests__/classGoal.test.ts
git diff --cached --stat
git commit -m "feat(api): the class goal's week arithmetic, tally and views (pure)"
```

---

### Task 3: The count query and the teacher routes

**Files:**
- Create: `artifacts/api-server/src/lib/classGoalCounts.ts`
- Create: `artifacts/api-server/src/routes/classGoal.ts`
- Modify: `artifacts/api-server/src/routes/index.ts` (import and `router.use(classGoalRouter)` beside `mathPracticeRouter`, line ~34 and ~160)
- Modify: `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` (a new `it` after the math-practice one, ~line 868)
- Test: `artifacts/api-server/src/routes/__tests__/classGoal.db.test.ts`

**Interfaces:**
- Consumes (Task 2): `weekStartOf`, `weekBounds`, `previousWeek`, `parseGoalBody`, `teacherView`, `type WeekCounts`.
- Consumes (existing): `findLiveClass(classId, teacherId)` from `../lib/classOwnership.js`; `hasSelfLink(col)` from `../lib/homeworkSubmission.ts`; `db`, `classGroups`, `classMemberships`, `homework`, `homeworkCompletions`, `students` from `@workspace/db`.
- Produces (used by Task 4): `type Executor = typeof db`; `interface ClassWeek extends WeekCounts { trackable: number }`; `weekCounts(exec: Executor, classId: string, weekStart: string): Promise<ClassWeek>`.
- HTTP: `GET /classes/:id/homework-goal` → `TeacherGoalView`; `PUT /classes/:id/homework-goal` with `{ percent }` → the same body. 401 no token, 403 non-teacher, 404 not your live class, 400 bad percent.

- [ ] **Step 1: Add the failing mountOrder test**

In `mountOrder.test.ts`, after the `"guards Math Corner practice…"` test:

```ts
  it("guards the class goal routes", async () => {
    const id = "00000000-0000-0000-0000-000000000000";
    for (const [method, p] of [
      ["GET", `/classes/${id}/homework-goal`],
      ["PUT", `/classes/${id}/homework-goal`],
    ] as const) {
      const res = await fetch(`${base}${p}`, { method });
      assert.equal(res.status, 401, `${method} ${p} must require a token`);
    }
    // The new routers must not have installed a guard for everything after them.
    const unowned = await fetch(`${base}/no-such-class-goal-path/${id}`);
    assert.equal(unowned.status, 404);
  });
```

- [ ] **Step 2: Write the failing DB test**

`classGoal.db.test.ts` (the world is built from raw SQL, like `homework.db.test.ts`; the seeds below are local to the file):

```ts
/**
 * What this guards: the weekly class goal counts the right ticks for the right children. The ways it goes
 * wrong are about WHO is counted and WHICH tick is on time: a child with no account, a child who left the
 * class, an archived homework, a tick after the due moment, another teacher's class. Real rows, real database.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "pg";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { accessToken } from "../../test-support/tokens.ts";
import { seedFamilyWorld, type FamilyWorld } from "../../test-support/seedFamilies.ts";
import { weekBounds, weekStartOf } from "../../modules/homework/classGoal.ts";

async function call(server: TestServer, method: string, path: string, userId?: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (userId) headers["Authorization"] = `Bearer ${accessToken(userId)}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${server.base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, json: (text ? JSON.parse(text) : null) as any };
}

const THIS_WEEK = weekStartOf(new Date());
/** An instant inside LAST week: one hour before this week starts (Saturday 23:00 Amman). */
const LAST_WEEK_DUE = new Date(weekBounds(THIS_WEEK).from.getTime() - 3600_000);
/** A due moment inside this week: the Wednesday's end of day in Amman. */
const dueThisWeek = () => new Date(weekBounds(THIS_WEEK).from.getTime() + 3 * 86_400_000 + (24 * 3600_000 - 1));

async function one<T>(pool: Pool, sql: string, params: unknown[]): Promise<T> {
  return (await pool.query(sql, params)).rows[0] as T;
}

async function newClass(pool: Pool, teacherId: string, name: string): Promise<string> {
  return (await one<{ id: string }>(pool, `INSERT INTO class_groups (teacher_id, name, subject_id, subject_ids) VALUES ($1, $2, 'mathematics', '["mathematics"]'::jsonb) RETURNING id`, [teacherId, name])).id;
}

/** A roster row in the class; with `account` it also gets a student user linked `self`. Returns the ids. */
async function addStudent(pool: Pool, teacherId: string, classId: string, name: string, account: boolean) {
  const s = await one<{ id: string }>(pool, `INSERT INTO students (teacher_id, display_name) VALUES ($1, $2) RETURNING id`, [teacherId, name]);
  await pool.query(`INSERT INTO class_memberships (class_group_id, student_id) VALUES ($1, $2)`, [classId, s.id]);
  let userId: string | null = null;
  if (account) {
    const u = await one<{ id: string }>(pool, `INSERT INTO users (first_name, last_name, role) VALUES ($1, 'S', 'student') RETURNING id`, [name]);
    await pool.query(`INSERT INTO roster_links (student_id, user_id, relation) VALUES ($1, $2, 'self')`, [s.id, u.id]);
    userId = u.id;
  }
  return { studentId: s.id, userId };
}

async function addHomework(pool: Pool, teacherId: string, classId: string, title: string, dueAt: Date, archived = false): Promise<string> {
  return (await one<{ id: string }>(pool, `INSERT INTO homework (teacher_id, class_group_id, title, due_at, archived_at) VALUES ($1, $2, $3, $4, CASE WHEN $5::boolean THEN now() END) RETURNING id`, [teacherId, classId, title, dueAt, archived])).id;
}

const tick = (pool: Pool, homeworkId: string, studentId: string, doneAt: Date) =>
  pool.query(`INSERT INTO homework_completions (homework_id, student_id, done_at) VALUES ($1, $2, $3)`, [homeworkId, studentId, doneAt]);

describeDb("the weekly class goal over HTTP, against a real database", () => {
  let db: TestDb;
  let server: TestServer;
  let w: FamilyWorld;

  before(async () => {
    db = await setupTestDb();
    w = await seedFamilyWorld(db.pool);
    server = await startServer({ databaseUrl: db.url });
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  const get = (userId: string | undefined, classId: string) => call(server, "GET", `/classes/${classId}/homework-goal`, userId);
  const put = (userId: string | undefined, classId: string, body: unknown) => call(server, "PUT", `/classes/${classId}/homework-goal`, userId, body);

  describe("who may call", () => {
    it("refuses no token, a student and a parent", async () => {
      for (const userId of [undefined, w.users.studentA, w.users.parentA]) {
        const expected = userId ? 403 : 401;
        assert.equal((await get(userId, w.classes.c1)).status, expected);
        assert.equal((await put(userId, w.classes.c1, { percent: 80 })).status, expected);
      }
    });
    it("answers 404 for another teacher's class, a missing one and an archived one, and 400 for a bad percent on a real one", async () => {
      assert.equal((await get(w.users.t2, w.classes.c1)).status, 404);
      assert.equal((await get(w.users.t1, "7c1f3a52-0d4e-4b8a-9c36-2e5f8a1b7d90")).status, 404);
      assert.equal((await get(w.users.t1, w.classes.c4)).status, 404, "c4 is archived");
      assert.equal((await put(w.users.t2, w.classes.c1, { percent: 80 })).status, 404);
      for (const percent of [75, "80", 101, undefined]) {
        assert.equal((await put(w.users.t1, w.classes.c1, { percent })).status, 400, String(percent));
      }
    });
  });

  describe("setting and clearing", () => {
    it("stores the target, returns the view and clears it with null", async () => {
      const c = await newClass(db.pool, w.users.t1, "goal-set");
      assert.equal((await get(w.users.t1, c)).json.target, null);
      const set = await put(w.users.t1, c, { percent: 80 });
      assert.equal(set.status, 200);
      assert.equal(set.json.target, 80);
      assert.equal((await get(w.users.t1, c)).json.target, 80);
      assert.equal((await put(w.users.t1, c, { percent: null })).json.target, null);
    });
  });

  describe("what counts", () => {
    it("counts on-time ticks of students with an account, and nothing else", async () => {
      const t = w.users.t1;
      const c = await newClass(db.pool, t, "goal-count");
      const a = await addStudent(db.pool, t, c, "a", true);
      const b = await addStudent(db.pool, t, c, "b", true);
      await addStudent(db.pool, t, c, "no-account", false); // cannot tick: never counted as missing
      const left = await addStudent(db.pool, t, c, "left", true);
      await db.pool.query(`DELETE FROM class_memberships WHERE class_group_id = $1 AND student_id = $2`, [c, left.studentId]);
      const due = dueThisWeek();
      const hw1 = await addHomework(db.pool, t, c, "hw1", due);
      const hw2 = await addHomework(db.pool, t, c, "hw2", due);
      await addHomework(db.pool, t, c, "archived", due, true); // not counted at all
      await addHomework(db.pool, t, c, "last-week", LAST_WEEK_DUE); // belongs to last week
      const early = new Date(due.getTime() - 3600_000);
      const late = new Date(due.getTime() + 3600_000);
      await tick(db.pool, hw1, a.studentId, early); // on time
      await tick(db.pool, hw1, b.studentId, late); // late: not counted
      await tick(db.pool, hw2, a.studentId, due); // exactly at the due moment: on time
      await tick(db.pool, hw1, left.studentId, early); // left the class: not counted
      await put(t, c, { percent: 50 });

      const r = (await get(t, c)).json;
      assert.equal(r.thisWeek.possible, 2 * 2, "2 homework × 2 students with an account in the class");
      assert.equal(r.thisWeek.done, 2);
      assert.equal(r.thisWeek.percent, 50);
      assert.equal(r.thisWeek.reached, true, "2 × 100 >= 50 × 4");
      assert.equal(r.lastWeek.possible, 2, "the one homework due last week × 2 students");
      assert.equal(r.lastWeek.done, 0);
    });

    it("reports no percent for a week with no homework", async () => {
      const c = await newClass(db.pool, w.users.t1, "goal-empty");
      await addStudent(db.pool, w.users.t1, c, "a", true);
      await put(w.users.t1, c, { percent: 80 });
      const r = (await get(w.users.t1, c)).json;
      assert.equal(r.thisWeek.possible, 0);
      assert.equal(r.thisWeek.percent, null);
      assert.equal(r.thisWeek.reached, false);
    });
  });
});
```

- [ ] **Step 3: Build and run both to see them fail**

Run:
```bash
cd artifacts/api-server && pnpm build
TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/classGoal.db.test.ts src/routes/__tests__/mountOrder.test.ts
```
Expected: the new tests FAIL (404 for every route; mountOrder's `/classes/…/homework-goal` is not yet a 401).

- [ ] **Step 4: Write the count query**

`artifacts/api-server/src/lib/classGoalCounts.ts`:

```ts
/**
 * The one query behind «هدف الصف»: for a class and a week, how many on-time ticks were possible and made.
 * The connection is an argument: the teacher's route passes `db`, the student's (routes/studentClassGoals.ts,
 * which is pinned in the list of files that use the owner connection) passes that owner connection, because a
 * student's identity cannot read the other students' completions and under row-level security the count would
 * quietly come back short. (Do not write that connection's name in a comment here: the pin test greps for it.)
 *
 * Counted students are the class's live members with a `self` link (`hasSelfLink`, the same predicate as
 * `classSizes`); a child with no account cannot tick, so is never counted as missing. A completion counts when
 * `done_at <= due_at`.
 */
import { classMemberships, db, homework, homeworkCompletions, students } from "@workspace/db";
import { and, count, countDistinct, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { hasSelfLink } from "./homeworkSubmission.ts";
import { weekBounds, type WeekCounts } from "../modules/homework/classGoal.ts";

export type Executor = typeof db;

export interface ClassWeek extends WeekCounts {
  /** The counted students, kept for the privacy floor; never sent to a student. */
  trackable: number;
}

export async function weekCounts(exec: Executor, classId: string, weekStart: string): Promise<ClassWeek> {
  const { from, to } = weekBounds(weekStart);
  const [due, [size]] = await Promise.all([
    exec
      .select({ id: homework.id })
      .from(homework)
      .where(and(eq(homework.classGroupId, classId), isNull(homework.archivedAt), gte(homework.dueAt, from), lte(homework.dueAt, to))),
    exec
      .select({ n: countDistinct(students.id) })
      .from(classMemberships)
      .innerJoin(students, eq(students.id, classMemberships.studentId))
      .where(and(eq(classMemberships.classGroupId, classId), isNull(students.archivedAt), hasSelfLink(students.id))),
  ]);
  const trackable = Number(size?.n ?? 0);
  const ids = due.map(h => h.id);
  if (ids.length === 0 || trackable === 0) return { weekStart, done: 0, possible: 0, trackable };

  const [row] = await exec
    .select({ n: count() })
    .from(homeworkCompletions)
    .innerJoin(homework, eq(homework.id, homeworkCompletions.homeworkId))
    .innerJoin(
      classMemberships,
      and(eq(classMemberships.classGroupId, homework.classGroupId), eq(classMemberships.studentId, homeworkCompletions.studentId)),
    )
    .innerJoin(students, eq(students.id, homeworkCompletions.studentId))
    .where(
      and(
        inArray(homeworkCompletions.homeworkId, ids),
        isNull(students.archivedAt),
        hasSelfLink(students.id),
        lte(homeworkCompletions.doneAt, homework.dueAt),
      ),
    );
  return { weekStart, done: Number(row?.n ?? 0), possible: ids.length * trackable, trackable };
}
```

- [ ] **Step 5: Write the teacher routes**

`artifacts/api-server/src/routes/classGoal.ts`:

```ts
/**
 * «هدف الصف», the teacher's side: set or clear the class's weekly target and read this week and last week.
 * The student's side is routes/studentClassGoals.ts. Only the target is stored (`class_groups.homework_goal_percent`);
 * every week is computed (lib/classGoalCounts.ts, modules/homework/classGoal.ts).
 *
 * The guards are on the routes: these paths live under `/classes`, which the roster router already guards, and an
 * extra router-level `use("/classes")` here would be the unscoped middleware CLAUDE.md warns about.
 */
import { Router } from "express";
import { db, classGroups } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { authMiddleware, requireRole, TEACHER_ROLES, type AuthenticatedRequest } from "../middlewares/auth.js";
import { findLiveClass } from "../lib/classOwnership.js";
import { weekCounts } from "../lib/classGoalCounts.ts";
import { logger } from "../lib/logger";
import { parseGoalBody, previousWeek, teacherView, weekStartOf } from "../modules/homework/classGoal.ts";

const router = Router();
const NO_CLASS = { error: "Class not found" } as const;

async function viewOf(classId: string, target: number | null) {
  const thisWeek = weekStartOf(new Date());
  const [a, b] = await Promise.all([weekCounts(db, classId, thisWeek), weekCounts(db, classId, previousWeek(thisWeek))]);
  return teacherView(target, a, b);
}

router.get("/classes/:id/homework-goal", authMiddleware, requireRole(...TEACHER_ROLES), async (req: AuthenticatedRequest, res) => {
  try {
    const klass = await findLiveClass(String(req.params["id"]), req.user!.id);
    if (!klass) {
      res.status(404).json(NO_CLASS);
      return;
    }
    res.json(await viewOf(klass.id, klass.homeworkGoalPercent));
  } catch (err) {
    logger.error({ err }, "class goal read failed");
    res.status(500).json({ error: "Failed to load the class goal" });
  }
});

router.put("/classes/:id/homework-goal", authMiddleware, requireRole(...TEACHER_ROLES), async (req: AuthenticatedRequest, res) => {
  try {
    const klass = await findLiveClass(String(req.params["id"]), req.user!.id);
    if (!klass) {
      res.status(404).json(NO_CLASS);
      return;
    }
    const parsed = parseGoalBody(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error, code: "invalid" });
      return;
    }
    await db
      .update(classGroups)
      .set({ homeworkGoalPercent: parsed.percent })
      .where(and(eq(classGroups.id, klass.id), eq(classGroups.teacherId, req.user!.id)));
    res.json(await viewOf(klass.id, parsed.percent));
  } catch (err) {
    logger.error({ err }, "class goal save failed");
    res.status(500).json({ error: "Failed to save the class goal" });
  }
});

export default router;
```

- [ ] **Step 6: Mount it**

In `routes/index.ts` add `import classGoalRouter from "./classGoal";` beside the other router imports (near `mathPracticeRouter`, line ~34), and `router.use(classGoalRouter);` directly after `router.use(mathPracticeRouter);` (line ~160), with a one-line comment: `// «هدف الصف», teacher side — path-scoped inside the router (guards on the routes).`

- [ ] **Step 7: Build and run to see them pass**

Run:
```bash
cd artifacts/api-server && pnpm build
TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/classGoal.db.test.ts src/routes/__tests__/mountOrder.test.ts
```
Expected: the classGoal tests and the new `mountOrder` test pass. If the `possible`/`done` numbers differ, fix the query, never the expectation, unless the spec's rule is what is wrong, which must be raised, not edited around.

- [ ] **Step 8: Commit**

```bash
git add artifacts/api-server/src/lib/classGoalCounts.ts artifacts/api-server/src/routes/classGoal.ts artifacts/api-server/src/routes/index.ts artifacts/api-server/src/routes/__tests__/classGoal.db.test.ts artifacts/api-server/src/routes/__tests__/mountOrder.test.ts
git diff --cached --stat
git commit -m "feat(api): the teacher's class goal routes and the weekly count"
```

---

### Task 4: The student route (the `systemDb` reader)

**Files:**
- Create: `artifacts/api-server/src/routes/studentClassGoals.ts`
- Modify: `artifacts/api-server/src/routes/index.ts` (import + mount after `classGoalRouter`)
- Modify: `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts` (one entry in `ALLOWED`, alphabetical position not required; keep the `routes/` entries together)
- Test: `artifacts/api-server/src/routes/__tests__/classGoal.db.test.ts` (new `describe`)

**Interfaces:**
- Consumes: `weekCounts`, `Executor` (Task 3); `studentView`, `weekStartOf`, `previousWeek`, `type StudentGoalView` (Task 2); `selfLinkedStudentIds(userId)` from `../lib/familyAccess.ts`; `studentAccountsEnabled()` from `../lib/features.js`; `systemDb`.
- Produces: `GET /student/class-goals` → `{ goals: Array<{ classGroupId: string; name: string; nameAr: string } & StudentGoalView> }`. 401 no token, 403 non-student, 403 `student_accounts_disabled` when the flag is off, `{ goals: [] }` when there is nothing to show.

- [ ] **Step 1: Write the failing tests**

Append to `classGoal.db.test.ts`, inside the outer `describeDb`, a new block (it reuses the helpers above):

```ts
  describe("the student's view", () => {
    const list = (userId: string | undefined) => call(server, "GET", "/student/class-goals", userId);

    async function classWithStudents(n: number, name: string) {
      const t = w.users.t1;
      const c = await newClass(db.pool, t, name);
      const kids = [];
      for (let i = 0; i < n; i++) kids.push(await addStudent(db.pool, t, c, `${name}-${i}`, true));
      const hw = await addHomework(db.pool, t, c, `${name}-hw`, dueThisWeek());
      return { t, c, kids, hw };
    }

    it("is refused without a token and to a teacher", async () => {
      assert.equal((await list(undefined)).status, 401);
      assert.equal((await list(w.users.t1)).status, 403);
    });

    it("shows a class with a goal and at least five students, as percentages only", async () => {
      const { t, c, kids, hw } = await classWithStudents(5, "goal-five");
      await put(t, c, { percent: 80 });
      await tick(db.pool, hw, kids[0]!.studentId, new Date(dueThisWeek().getTime() - 3600_000));
      await tick(db.pool, hw, kids[1]!.studentId, new Date(dueThisWeek().getTime() - 3600_000));
      const r = await list(kids[0]!.userId!);
      assert.equal(r.status, 200);
      const goal = r.json.goals.find((g: any) => g.classGroupId === c);
      assert.ok(goal, "the class is listed");
      assert.equal(goal.target, 80);
      assert.equal(goal.thisWeek.percent, 40);
      assert.equal(goal.thisWeek.reached, false);
      // No counts, no names, no ids of any student — only these keys.
      assert.deepEqual(Object.keys(goal).sort(), ["classGroupId", "lastWeek", "name", "nameAr", "target", "thisWeek"]);
      assert.deepEqual(Object.keys(goal.thisWeek).sort(), ["percent", "reached", "weekStart"]);
      assert.deepEqual(Object.keys(goal.lastWeek).sort(), ["percent", "weekStart"]);
      const text = JSON.stringify(r.json);
      for (const k of kids) assert.ok(!text.includes(k.studentId), "no roster id in the payload");
    });

    it("shows nothing for a class with four students, and nothing for a class with no goal", async () => {
      const small = await classWithStudents(4, "goal-four");
      await put(small.t, small.c, { percent: 80 });
      assert.equal((await list(small.kids[0]!.userId!)).json.goals.find((g: any) => g.classGroupId === small.c), undefined);
      const none = await classWithStudents(5, "goal-none");
      assert.equal((await list(none.kids[0]!.userId!)).json.goals.find((g: any) => g.classGroupId === none.c), undefined);
    });

    it("shows a student only the classes their own roster rows are in, and not an archived class", async () => {
      const a = await classWithStudents(5, "goal-own-a");
      const b = await classWithStudents(5, "goal-own-b");
      await put(a.t, a.c, { percent: 70 });
      await put(b.t, b.c, { percent: 70 });
      const ids = (await list(a.kids[0]!.userId!)).json.goals.map((g: any) => g.classGroupId);
      assert.deepEqual(ids, [a.c]);
      await db.pool.query(`UPDATE class_groups SET archived_at = now() WHERE id = $1`, [a.c]);
      assert.deepEqual((await list(a.kids[0]!.userId!)).json.goals, []);
    });
  });
```

And add the `systemDbFiles` expectation (the existing test asserts the exact sorted list, so it fails until the entry exists; confirm by running it first).

- [ ] **Step 2: Run to see them fail**

Run:
```bash
cd artifacts/api-server && pnpm build
TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/classGoal.db.test.ts
node --experimental-strip-types --test src/lib/__tests__/systemDbFiles.test.ts
```
Expected: the student tests FAIL (404); `systemDbFiles` still passes (nothing uses `systemDb` yet).

- [ ] **Step 3: Write the student route**

`artifacts/api-server/src/routes/studentClassGoals.ts`:

```ts
/**
 * «هدف الصف», the student's side: for each live class the account's own roster rows sit in that has a goal and at
 * least `CLASS_GOAL_MIN_STUDENTS` counted students, the target and this and last week's PERCENT. No counts, no
 * names, no roster ids — a class this small or this visible must not point at a child.
 *
 * `systemDb` on purpose, and the file is pinned in systemDbFiles.test.ts: the percentage is made of the OTHER
 * students' completions, which a student's own identity cannot read (row-level security would not error, it would
 * return fewer rows and the bar would quietly read low). The class ids it queries come only from the account's own
 * `self` links, resolved first; only the aggregate leaves this file.
 */
import { Router } from "express";
import { systemDb, classGroups, classMemberships } from "@workspace/db";
import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { authMiddleware, requireRole, type AuthenticatedRequest } from "../middlewares/auth.js";
import { studentAccountsEnabled } from "../lib/features.js";
import { selfLinkedStudentIds } from "../lib/familyAccess.ts";
import { weekCounts } from "../lib/classGoalCounts.ts";
import { logger } from "../lib/logger";
import { previousWeek, studentView, weekStartOf } from "../modules/homework/classGoal.ts";

const router = Router();

router.use("/student/class-goals", authMiddleware, requireRole("student"));

router.get("/student/class-goals", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({ code: "student_accounts_disabled", error: "Parent and student accounts are not available yet." });
      return;
    }
    const own = await selfLinkedStudentIds(req.user!.id);
    if (own.length === 0) {
      res.json({ goals: [] });
      return;
    }
    const classes = await systemDb
      .selectDistinct({ id: classGroups.id, name: classGroups.name, nameAr: classGroups.nameAr, target: classGroups.homeworkGoalPercent })
      .from(classMemberships)
      .innerJoin(classGroups, eq(classGroups.id, classMemberships.classGroupId))
      .where(and(inArray(classMemberships.studentId, own), isNull(classGroups.archivedAt), isNotNull(classGroups.homeworkGoalPercent)))
      .orderBy(asc(classGroups.name));

    const thisWeek = weekStartOf(new Date());
    const goals = [];
    for (const c of classes) {
      const [a, b] = await Promise.all([weekCounts(systemDb, c.id, thisWeek), weekCounts(systemDb, c.id, previousWeek(thisWeek))]);
      const view = studentView(c.target!, a, b, a.trackable);
      if (view) goals.push({ classGroupId: c.id, name: c.name, nameAr: c.nameAr, ...view });
    }
    res.json({ goals });
  } catch (err) {
    logger.error({ err }, "student class goals failed");
    res.status(500).json({ error: "Failed to load your class goal" });
  }
});

export default router;
```

- [ ] **Step 4: Mount it and pin it**

In `routes/index.ts`: `import studentClassGoalsRouter from "./studentClassGoals";` and `router.use(studentClassGoalsRouter);` right after `router.use(classGoalRouter);`, with the comment `// «هدف الصف», student side — path-scoped inside the router; the one systemDb reader of this feature.`

In `systemDbFiles.test.ts` add to `ALLOWED`:

```ts
  "routes/studentClassGoals.ts": "a student's class-goal percentage is made of the OTHER students' homework completions, which a student's identity cannot read (row-level security would return fewer rows, not an error); the class ids come only from the account's own self links, and only percentages leave the file",
```

- [ ] **Step 5: Build and run to see them pass**

Run:
```bash
cd artifacts/api-server && pnpm build
TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/classGoal.db.test.ts src/routes/__tests__/mountOrder.test.ts
node --experimental-strip-types --test src/lib/__tests__/systemDbFiles.test.ts
```
Expected: all pass. First add `["GET", "/student/class-goals"],` to the list inside the `"guards the class goal routes"` test in `mountOrder.test.ts` (Task 3 left it out because the route did not exist yet), and see it pass with the rest.

- [ ] **Step 6: Commit**

```bash
git add artifacts/api-server/src/routes/studentClassGoals.ts artifacts/api-server/src/routes/index.ts artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts artifacts/api-server/src/routes/__tests__/classGoal.db.test.ts artifacts/api-server/src/routes/__tests__/mountOrder.test.ts
git diff --cached --stat
git commit -m "feat(api): the student's class goal route, percentages only"
```

---

### Task 5: The mobile service (pure) and fetchers

**Files:**
- Create: `artifacts/mobile/services/classGoal.ts`
- Create: `artifacts/mobile/services/classGoalApi.ts`
- Test: `artifacts/mobile/services/__tests__/classGoal.test.ts`

**Interfaces:**
- Produces (used by Task 6):
  - `GOAL_TARGETS: readonly number[]` = `[50, 60, 70, 80, 90, 100]`, `DEFAULT_GOAL = 80`, `goalIndex(target: number | null): number` (index in `GOAL_TARGETS`, `-1` for null/unknown)
  - `interface GoalWeek { weekStart: string; done: number; possible: number; percent: number | null; reached: boolean }`
  - `interface TeacherGoal { target: number | null; thisWeek: GoalWeek | null; lastWeek: GoalWeek | null }`, `normalizeTeacherGoal(raw: unknown): TeacherGoal`
  - `interface StudentGoal { classGroupId: string; name: string; nameAr: string; target: number; percent: number | null; reached: boolean; lastPercent: number | null }`, `normalizeStudentGoals(raw: unknown): StudentGoal[]`
  - `type GoalState = 'none' | 'noHomework' | 'progress' | 'reached'`, `goalState(target: number | null, week: { percent: number | null; reached: boolean } | null): GoalState`
  - `classGoalApi.ts`: `getClassGoal(classId): Promise<TeacherGoal>`, `setClassGoal(classId, percent: number | null): Promise<TeacherGoal>`, `getMyClassGoals(): Promise<StudentGoal[]>`

`services/classGoal.ts` imports nothing from `react-native` or `expo-*`, and uses explicit `.ts` extensions in any relative import.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GOAL_TARGETS, DEFAULT_GOAL, goalIndex, goalState, normalizeStudentGoals, normalizeTeacherGoal } from '../classGoal.ts';

describe('targets', () => {
  it('lists the six targets in order and defaults to 80', () => {
    assert.deepEqual([...GOAL_TARGETS], [50, 60, 70, 80, 90, 100]);
    assert.equal(DEFAULT_GOAL, 80);
  });
  it('finds a target\'s index, -1 for none or unknown', () => {
    assert.equal(goalIndex(80), 3);
    assert.equal(goalIndex(null), -1);
    assert.equal(goalIndex(75), -1);
  });
});

describe('normalizeTeacherGoal', () => {
  const week = { weekStart: '2026-12-13', done: 36, possible: 48, percent: 75, reached: false };
  it('reads a well-formed body', () => {
    const g = normalizeTeacherGoal({ target: 80, thisWeek: week, lastWeek: { ...week, weekStart: '2026-12-06' } });
    assert.equal(g.target, 80);
    assert.equal(g.thisWeek?.done, 36);
    assert.equal(g.lastWeek?.weekStart, '2026-12-06');
  });
  it('treats an older server\'s empty or broken body as no goal', () => {
    for (const raw of [undefined, null, 'x', {}, { target: 75 }, { target: 80, thisWeek: 'x' }]) {
      const g = normalizeTeacherGoal(raw);
      assert.equal(g.target === null || g.target === 80, true);
      if (g.target !== 80) assert.equal(g.thisWeek, null);
    }
  });
});

describe('normalizeStudentGoals', () => {
  const ok = { classGroupId: 'c1', name: 'Class', nameAr: 'الصف', target: 80, thisWeek: { weekStart: '2026-12-13', percent: 63, reached: false }, lastWeek: { weekStart: '2026-12-06', percent: 72 } };
  it('flattens a well-formed goal', () => {
    assert.deepEqual(normalizeStudentGoals({ goals: [ok] }), [{ classGroupId: 'c1', name: 'Class', nameAr: 'الصف', target: 80, percent: 63, reached: false, lastPercent: 72 }]);
  });
  it('drops anything malformed and survives a missing list', () => {
    assert.deepEqual(normalizeStudentGoals(undefined), []);
    assert.deepEqual(normalizeStudentGoals({ goals: 'x' }), []);
    assert.deepEqual(normalizeStudentGoals({ goals: [{ ...ok, target: 75 }, { ...ok, classGroupId: 5 }, null] }), []);
  });
});

describe('goalState', () => {
  it('is none without a target', () => assert.equal(goalState(null, { percent: 90, reached: true }), 'none'));
  it('is noHomework when the week has no percent', () => {
    assert.equal(goalState(80, { percent: null, reached: false }), 'noHomework');
    assert.equal(goalState(80, null), 'noHomework');
  });
  it('is reached or progress otherwise', () => {
    assert.equal(goalState(80, { percent: 80, reached: true }), 'reached');
    assert.equal(goalState(80, { percent: 63, reached: false }), 'progress');
  });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/classGoal.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Write the service**

```ts
/**
 * «هدف الصف» on the device: the target list, the normalisers for the two API bodies, and the one display state
 * the teacher's card and the student's line share (docs/superpowers/specs/2026-12-13-class-goal-design.md).
 * Pure — no react-native, no expo — so `node --test` loads it. The fetchers are `classGoalApi.ts`.
 *
 * Bodies from an older server, or a broken one, normalise to "no goal" and an empty list: a screen that cannot
 * read the goal draws nothing, never an error over the homework list.
 */
export const GOAL_TARGETS: readonly number[] = [50, 60, 70, 80, 90, 100];
export const DEFAULT_GOAL = 80;

export function goalIndex(target: number | null): number {
  return target === null ? -1 : GOAL_TARGETS.indexOf(target);
}

export interface GoalWeek {
  weekStart: string;
  done: number;
  possible: number;
  percent: number | null;
  reached: boolean;
}

export interface TeacherGoal {
  target: number | null;
  thisWeek: GoalWeek | null;
  lastWeek: GoalWeek | null;
}

const NO_GOAL: TeacherGoal = { target: null, thisWeek: null, lastWeek: null };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function week(raw: unknown): GoalWeek | null {
  if (!isObj(raw)) return null;
  const { weekStart, done, possible, percent, reached } = raw;
  if (typeof weekStart !== 'string' || typeof done !== 'number' || typeof possible !== 'number') return null;
  if (percent !== null && typeof percent !== 'number') return null;
  if (typeof reached !== 'boolean') return null;
  return { weekStart, done, possible, percent, reached };
}

export function normalizeTeacherGoal(raw: unknown): TeacherGoal {
  if (!isObj(raw)) return NO_GOAL;
  const target = typeof raw.target === 'number' && GOAL_TARGETS.includes(raw.target) ? raw.target : null;
  if (target === null) return NO_GOAL;
  return { target, thisWeek: week(raw.thisWeek), lastWeek: week(raw.lastWeek) };
}

export interface StudentGoal {
  classGroupId: string;
  name: string;
  nameAr: string;
  target: number;
  percent: number | null;
  reached: boolean;
  lastPercent: number | null;
}

export function normalizeStudentGoals(raw: unknown): StudentGoal[] {
  if (!isObj(raw) || !Array.isArray(raw.goals)) return [];
  const out: StudentGoal[] = [];
  for (const g of raw.goals) {
    if (!isObj(g)) continue;
    const { classGroupId, name, nameAr, target, thisWeek, lastWeek } = g;
    if (typeof classGroupId !== 'string' || typeof name !== 'string' || typeof nameAr !== 'string') continue;
    if (typeof target !== 'number' || !GOAL_TARGETS.includes(target)) continue;
    if (!isObj(thisWeek) || typeof thisWeek.reached !== 'boolean') continue;
    const percent = typeof thisWeek.percent === 'number' ? thisWeek.percent : null;
    const lastPercent = isObj(lastWeek) && typeof lastWeek.percent === 'number' ? lastWeek.percent : null;
    out.push({ classGroupId, name, nameAr, target, percent, reached: thisWeek.reached, lastPercent });
  }
  return out;
}

export type GoalState = 'none' | 'noHomework' | 'progress' | 'reached';

export function goalState(target: number | null, w: { percent: number | null; reached: boolean } | null): GoalState {
  if (target === null) return 'none';
  if (!w || w.percent === null) return 'noHomework';
  return w.reached ? 'reached' : 'progress';
}
```

- [ ] **Step 4: Run to see it pass**

Run the same command as Step 2. Expected: all pass.

- [ ] **Step 5: Write the fetchers (no test: `apiClient` pulls in react-native)**

`artifacts/mobile/services/classGoalApi.ts`:

```ts
/**
 * Fetchers for «هدف الصف»: the teacher's read and write (`/classes/:id/homework-goal`) and the student's
 * list (`/student/class-goals`). Split from `classGoal.ts` because `apiClient` pulls in react-native and
 * expo-secure-store at module scope, which `node --test` cannot load.
 */
import { apiJson } from './apiClient.ts';
import { normalizeStudentGoals, normalizeTeacherGoal, type StudentGoal, type TeacherGoal } from './classGoal.ts';

export async function getClassGoal(classId: string): Promise<TeacherGoal> {
  return normalizeTeacherGoal(await apiJson<unknown>(`/classes/${encodeURIComponent(classId)}/homework-goal`));
}

/** `null` turns the goal off. Resolves the server's fresh view so the card re-reads nothing. */
export async function setClassGoal(classId: string, percent: number | null): Promise<TeacherGoal> {
  const body = await apiJson<unknown>(`/classes/${encodeURIComponent(classId)}/homework-goal`, {
    method: 'PUT',
    body: JSON.stringify({ percent }),
    headers: { 'Content-Type': 'application/json' },
  });
  return normalizeTeacherGoal(body);
}

export async function getMyClassGoals(): Promise<StudentGoal[]> {
  return normalizeStudentGoals(await apiJson<unknown>('/student/class-goals'));
}
```

Before relying on `method`/`body`/`headers` in `ApiOptions`, open `services/apiClient.ts` (`ApiOptions`, ~line 250) and match how another PUT with a JSON body is written (for example `setClassResource` or `putMathPractice`); copy that shape exactly.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/classGoal.ts artifacts/mobile/services/classGoalApi.ts artifacts/mobile/services/__tests__/classGoal.test.ts
git diff --cached --stat
git commit -m "feat(mobile): class goal service, normalisers and fetchers"
```

---

### Task 6: Copy, the teacher's card and the student's line

**Files:**
- Modify: `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`
- Create: `artifacts/mobile/components/classes/ClassGoalCard.tsx`
- Create: `artifacts/mobile/components/ClassGoalBar.tsx`
- Modify: `artifacts/mobile/components/classes/HomeworkTab.tsx` (import + mount just inside the `ScrollView`, before `{listError ? (`, line ~379)
- Modify: `artifacts/mobile/app/(tabs)/school.tsx` (imports, one state + loader + focus call, one mount before `{hwEmpty ? (`, line ~354)

**Interfaces:**
- Consumes (Task 5): `GOAL_TARGETS`, `DEFAULT_GOAL`, `goalIndex`, `goalState`, `TeacherGoal`, `StudentGoal`, `getClassGoal`, `setClassGoal`, `getMyClassGoals`.
- Existing UI parts: `useSurface()` (`components/ui/Surface`), `Stepper` (`components/generator/Stepper`, props `{ label, options, index, onChange, accent }`), `Button` (`components/ui/Button`, `variant`, `label`, `onPress`), `useColors()`, `useLanguage()` (`t`, `isRTL`, `lang`), `readableOn` (`services/readableColor`), `useReduceMotion` is not needed (no motion here).

- [ ] **Step 1: Add the copy to both locale files**

Place in each file next to the homework keys (after `hwDoneCount`). Keep the two files' key sets identical (the `i18n` test compares them).

`ar.ts`:
```ts
  // «هدف الصف»: a weekly target for homework handed in on time. Counts what students tick themselves.
  classGoalTitle: 'هدف الصف',
  classGoalIntro: 'نسبة الواجبات التي يسلّمها الصف في موعدها كل أسبوع، من الأحد إلى السبت. تُحسب مما يسجّله الطلاب بأنفسهم، وليست عملًا مصحَّحًا.',
  classGoalSet: 'ضع هدفًا للصف',
  classGoalOff: 'إيقاف الهدف',
  classGoalTarget: (n: number) => `${n}٪`,
  classGoalTargetLabel: 'الهدف',
  classGoalThisWeek: (done: number, possible: number) => `هذا الأسبوع: ${done} من ${possible}`,
  classGoalLastWeek: (p: number | null) => (p === null ? 'الأسبوع الماضي: لا واجبات' : `الأسبوع الماضي: ${p}٪`),
  classGoalNoHomework: 'لا واجبات تستحق هذا الأسبوع',
  classGoalReached: 'وصل الصف إلى الهدف',
  classGoalLoadFailed: 'تعذّر تحميل هدف الصف.',
  classGoalSaveFailed: 'تعذّر حفظ هدف الصف.',
  classGoalBar: (target: number, now: number | null) => (now === null ? `هدف الصف ${target}٪ · لا واجبات هذا الأسبوع` : `هدف الصف ${target}٪ · الآن ${now}٪`),
  whatsNewClassGoalTitle: 'هدف الصف',
  whatsNewClassGoalBody: 'يستطيع المعلم الآن أن يضع لصفه هدفًا أسبوعيًا للواجبات المسلَّمة في موعدها (من تبويب «الواجبات» في الصف). يرى الطلاب شريطًا واحدًا بنسبة الصف وهدفه في قائمة واجباتهم، بلا أسماء ولا ترتيب. هذا لا يغيّر العلامات.',
```

`en.ts`:
```ts
  // «هدف الصف»: a weekly target for homework handed in on time. Counts what students tick themselves.
  classGoalTitle: 'Class goal',
  classGoalIntro: 'The share of homework the class hands in on time each week, Sunday to Saturday. It counts what students tick themselves, not checked work.',
  classGoalSet: 'Set a class goal',
  classGoalOff: 'Turn the goal off',
  classGoalTarget: (n: number) => `${n}%`,
  classGoalTargetLabel: 'Target',
  classGoalThisWeek: (done: number, possible: number) => `This week: ${done} of ${possible}`,
  classGoalLastWeek: (p: number | null) => (p === null ? 'Last week: no homework' : `Last week: ${p}%`),
  classGoalNoHomework: 'No homework due this week',
  classGoalReached: 'The class reached its goal',
  classGoalLoadFailed: 'Could not load the class goal.',
  classGoalSaveFailed: 'Could not save the class goal.',
  classGoalBar: (target: number, now: number | null) => (now === null ? `Class goal ${target}% · no homework this week` : `Class goal ${target}% · now ${now}%`),
  whatsNewClassGoalTitle: 'Class goal',
  whatsNewClassGoalBody: 'A teacher can now set a weekly goal for homework handed in on time (from the Homework tab of a class). Students see one bar with the class\'s percentage and its goal on their homework list, with no names and no ranking. It does not change marks.',
```

Run `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/i18n*.test.ts` and fix any key-parity or terminology failure it names.

- [ ] **Step 2: Write the teacher's card**

`components/classes/ClassGoalCard.tsx` (self-contained: it loads and saves itself; a failed read or write shows one line and never blocks the homework list):

```tsx
/**
 * «هدف الصف» for the teacher — the top of the class's «الواجبات» tab: the weekly target (a stepper over six
 * values, or «ضع هدفًا للصف» when there is none), this week's bar with «٣٦ من ٤٨» and the target marked on it,
 * and last week's number. Owns its state; the tab only mounts it. The numbers are the server's: nothing here
 * recomputes a percentage. A failed read draws one line, never an error over the homework list.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { Button } from '@/components/ui/Button';
import { Stepper } from '@/components/generator/Stepper';
import { SPACE, TYPE } from '@/constants/theme';
import { readableOn } from '@/services/readableColor';
import { DEFAULT_GOAL, GOAL_TARGETS, goalIndex, goalState, type TeacherGoal } from '@/services/classGoal';
import { getClassGoal, setClassGoal } from '@/services/classGoalApi';

export function ClassGoalCard({ classId }: { classId: string }) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? ('right' as const) : ('left' as const);
  const [goal, setGoal] = useState<TeacherGoal | null>(null);
  const [error, setError] = useState('');
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const g = await getClassGoal(classId);
      if (mine === seq.current) {
        setGoal(g);
        setError('');
      }
    } catch {
      if (mine === seq.current) setError(t('classGoalLoadFailed'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId]);

  useEffect(() => {
    void load();
    return () => {
      seq.current++;
    };
  }, [load]);

  const save = async (percent: number | null) => {
    const mine = ++seq.current;
    try {
      const g = await setClassGoal(classId, percent);
      if (mine === seq.current) {
        setGoal(g);
        setError('');
      }
    } catch {
      if (mine === seq.current) setError(t('classGoalSaveFailed'));
    }
  };

  if (!goal && !error) return null;
  const fill = readableOn(colors.primary, colors.card, 3);

  return (
    <View style={[surface, styles.card]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: align }]}>{t('classGoalTitle')}</Text>
      {error ? <Text style={[styles.body, { color: colors.destructive, textAlign: align }]}>{error}</Text> : null}
      {goal && goal.target === null ? (
        <>
          <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{t('classGoalIntro')}</Text>
          <Button label={t('classGoalSet')} variant="secondary" onPress={() => void save(DEFAULT_GOAL)} />
        </>
      ) : null}
      {goal && goal.target !== null ? (
        <>
          <Stepper
            label={t('classGoalTargetLabel')}
            options={GOAL_TARGETS.map(n => t('classGoalTarget', n))}
            index={goalIndex(goal.target)}
            onChange={i => void save(GOAL_TARGETS[i] ?? DEFAULT_GOAL)}
            accent={colors.primary}
          />
          {(() => {
            const w = goal.thisWeek;
            const state = goalState(goal.target, w);
            if (state === 'noHomework' || !w) return <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{t('classGoalNoHomework')}</Text>;
            const pct = Math.max(0, Math.min(100, w.percent ?? 0));
            return (
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={`${t('classGoalThisWeek', w.done, w.possible)}. ${t('classGoalTarget', goal.target)}`}
                accessibilityValue={{ min: 0, max: 100, now: pct }}
                style={{ gap: SPACE.xs }}
              >
                <View style={[styles.track, { backgroundColor: colors.border }]}>
                  <View style={[styles.fill, { width: `${pct}%`, backgroundColor: fill }]} />
                  <View style={[styles.mark, { left: `${goal.target}%`, backgroundColor: colors.foreground }]} />
                </View>
                <Text style={[styles.body, { color: colors.foreground, textAlign: align }]}>
                  {t('classGoalThisWeek', w.done, w.possible)}
                  {state === 'reached' ? ` · ${t('classGoalReached')}` : ''}
                </Text>
              </View>
            );
          })()}
          <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{t('classGoalLastWeek', goal.lastWeek?.percent ?? null)}</Text>
          <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('classGoalIntro')}</Text>
          <Button label={t('classGoalOff')} variant="ghost" onPress={() => void save(null)} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.md, gap: SPACE.sm },
  title: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body },
  body: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption - 1 },
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 5 },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 2 },
});
```

Notes for the implementer: (a) the track is an inner `View` with `overflow: 'hidden'`, not the card itself, so the card's shadow is not clipped; (b) in RTL the bar should fill from the right: set `flexDirection`/`start` using `isRTL` (`left` ↔ `right` for `fill` and `mark`), checked in the browser step of Task 7; (c) the `Button` variant names (`secondary`, `ghost`) and `TYPE.caption` must be the ones in `components/ui/Button.tsx` and `constants/theme.ts` — open both and adjust to the real names rather than guessing; (d) `designScale.test.ts` counts hand-written `shadowColor` and `cornerTheme.test.ts` rejects `palette` imports in wired corners: this file uses neither.

- [ ] **Step 3: Mount the card in the homework tab**

In `HomeworkTab.tsx` add `import { ClassGoalCard } from '@/components/classes/ClassGoalCard';` with the other component imports, and as the first child of the `ScrollView` (immediately before `{listError ? (`):

```tsx
        <ClassGoalCard classId={classId} />
```

- [ ] **Step 4: Write the student's line**

`components/ClassGoalBar.tsx`:

```tsx
/**
 * «هدف الصف» for a student — one line above the homework list per class that has a goal:
 * «هدف الصف ٨٠٪ · الآن ٦٣٪», with the target marked on a thin bar. Percentages only: the server sends no
 * counts and no names, so there is nothing here that could point at a child. Draws nothing for an empty list.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { SPACE, TYPE } from '@/constants/theme';
import { readableOn } from '@/services/readableColor';
import type { StudentGoal } from '@/services/classGoal';

export function ClassGoalBar({ goals }: { goals: StudentGoal[] }) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL, lang } = useLanguage();
  if (goals.length === 0) return null;
  const align = isRTL ? ('right' as const) : ('left' as const);
  const fill = readableOn(colors.primary, colors.card, 3);

  return (
    <View style={{ gap: SPACE.sm }}>
      {goals.map(g => {
        const line = t('classGoalBar', g.target, g.percent);
        const pct = Math.max(0, Math.min(100, g.percent ?? 0));
        return (
          <View
            key={g.classGroupId}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={`${lang === 'ar' ? g.nameAr || g.name : g.name || g.nameAr}: ${line}`}
            accessibilityValue={{ min: 0, max: 100, now: pct }}
            style={[surface, styles.card]}
          >
            <Text style={[styles.line, { color: colors.foreground, textAlign: align }]}>{line}</Text>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View style={[styles.fill, { width: `${pct}%`, backgroundColor: fill }]} />
              <View style={[styles.mark, { left: `${g.target}%`, backgroundColor: colors.foreground }]} />
            </View>
            {g.reached ? <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('classGoalReached')}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.md, gap: SPACE.xs },
  line: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption - 1 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: 4 },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 2 },
});
```

Same RTL note as the card: mirror `left` to `right` when `isRTL`.

- [ ] **Step 5: Mount it for a student in the school tab**

In `app/(tabs)/school.tsx`: import `ClassGoalBar`, `getMyClassGoals` and `type StudentGoal`; add `const [goals, setGoals] = useState<StudentGoal[]>([]);`; add a loader beside `loadHomework`:

```tsx
  // «هدف الصف»: a student's line above the homework list. A failure draws nothing — the list never waits on it.
  const goalSeq = useRef(0);
  const loadGoals = useCallback(async () => {
    if (!user || isParent) return;
    const seq = ++goalSeq.current;
    try {
      const next = await getMyClassGoals();
      if (seq === goalSeq.current) setGoals(next);
    } catch {
      if (seq === goalSeq.current) setGoals([]);
    }
  }, [isParent, user?.id]);
```

call `void loadGoals();` in the `useFocusEffect` beside `loadHomework()` (add it to the dependency array), and render, immediately before `{hwEmpty ? (`:

```tsx
          {isParent ? null : <ClassGoalBar goals={goals} />}
```

- [ ] **Step 6: Typecheck and run the mobile tests that guard these files**

Run: `pnpm run typecheck`, then from `artifacts/mobile`:
`node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/classGoal.test.ts services/__tests__/i18n*.test.ts services/__tests__/designScale.test.ts services/__tests__/cornerTheme.test.ts services/__tests__/iconSystem.test.ts`
Expected: typecheck clean; tests pass. Fix a failing design test by changing the component (use tokens), never by editing the test.

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/components/classes/ClassGoalCard.tsx artifacts/mobile/components/ClassGoalBar.tsx artifacts/mobile/components/classes/HomeworkTab.tsx "artifacts/mobile/app/(tabs)/school.tsx"
git diff --cached --stat
git commit -m "feat(mobile): the class goal card for teachers and the goal line for students"
```

---

### Task 7: «ما الجديد», the log, the browser check and the PR

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts` (new top entry)
- Modify: `docs/status-log.md` (new entry at the top)
- Modify: `STATUS.md` only if a line there stops being true (it will not for this change; say so in the PR if you leave it)

- [ ] **Step 1: Add the «ما الجديد» entry**

At the top of `WHATS_NEW` (newest first), dated the day the PR merges (re-date it if it lands later; a future date stays hidden until it comes):

```ts
  {
    id: 'class-goal',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-13',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewClassGoalTitle',
    bodyKey: 'whatsNewClassGoalBody',
    route: '/(tabs)/school',
  },
```

`route` must be a screen both roles may open; `whatsNew.test.ts` checks that. If `/(tabs)/school` is not accepted for the teacher, use the route that test accepts for both (open `services/__tests__/whatsNew.test.ts` and `services/tour.ts` to see the allowed routes) and note the choice in the PR. Run `services/__tests__/whatsNew.test.ts`.

- [ ] **Step 2: Write the status-log entry**

At the top of `docs/status-log.md`, directly under the header block, a section «هدف الصف»: a standing weekly homework goal — 2026-12-13 covering: **what** (the column, the three routes, the card and the line), **how** (computed, week rule, on-time rule, `systemDb` reader and why), **verified** (list exactly which suites, the real-Postgres route tests, the browser check below, and the numbers), **not verified** (a real device, the production OTA, a class of exactly 5 on production data), **left out** (the spec's «Left out, on purpose» list) and **known limits** (last week is computed live and can still move; one homework × five students swings hard; the percent is self-ticked, not checked work).

- [ ] **Step 3: The browser check (the real run, not a code read)**

Against a throwaway Postgres (migrate with `DATABASE_URL=<throwaway> pnpm --filter @workspace/db run migrate -- --from-env`, from a checkout with no repo-root `.env`), the built API, and `pnpm run dev:mobile:web` from the repo root:
1. Register a teacher, make a class with 5 roster students each with a student account (or seed them as in `classGoal.db.test.ts`), post a homework due this week, tick some as the students.
2. As the teacher on the class's «الواجبات» tab: the card shows «ضع هدفًا للصف»; set it; the stepper moves the target; the bar and «N من M» match the database; «إيقاف الهدف» clears it. Check Arabic (RTL: the bar fills from the right and the target mark is on the matching side) and English, phone and desktop width, light and dark.
3. As a student: the line above the homework list reads «هدف الصف ٨٠٪ · الآن ٦٣٪»; with a 4-student class nothing shows.
4. Browser console: no errors from these screens beyond what already shows on a clean `main`.
Record what you saw. If anything is wrong, fix it with a test first.

- [ ] **Step 4: The full local suites and the typecheck**

Run, and read the totals:
```bash
pnpm run typecheck
cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> pnpm test
cd ../mobile && pnpm test
```
Expected: no failures. CI on the PR head is the authoritative full-suite check; say in the PR body which of these ran locally and which did not.

- [ ] **Step 5: Commit, push and open the PR as a draft**

```bash
git add artifacts/mobile/services/whatsNew.ts docs/status-log.md
git diff --cached --stat
git commit -m "docs+feat: «ما الجديد» entry and status-log write-up for the class goal"
git push -u origin <branch>
```
Open the PR as a **draft** with `gh api repos/NizarAbuahmad/Iqraa/pulls -f title=… -f head=<branch> -f base=main -F draft=true -F body=@<file>`; the body names what was verified and what was not, states that the migration is additive (no `destructive-migration: ok` needed), says the student route is the one new `systemDb` reader, and ends with the attribution lines. Subscribe to its activity. Mark it ready and merge only when the user asks.

---

## Self-review

**Spec coverage.**
- *What counts* (week, due-in-week, trackable, on-time, percent, reached, so-far, last week): Task 2 (pure), Task 3 (query + tests for account / left class / archived / late / exact due moment / last week).
- *Data* (one nullable column, allowed values): Task 1, `parseGoalBody` (Task 2), 400s in Task 3.
- *API* (three routes, guards, 401/403/404/400): Tasks 3 and 4; mountOrder test in Task 3.
- *One module, two connections, `systemDb` pinned*: `Executor` in Task 3, route and pin in Task 4.
- *Privacy* (floor of 5, percent only, no parents, `possible = 0` wording): `studentView` (Task 2) and its key-set tests, the Task 4 tests, `classGoalNoHomework` copy (Task 6).
- *App* (service, teacher card, student line, tokens, a11y, copy, «ما الجديد»): Tasks 5, 6, 7.
- *Testing* list in the spec: Task 2 (boundaries incl. Amman vs UTC), Task 3/4 (DB), `systemDbFiles`, mobile service tests, the browser check and full suites in Task 7.
- *Left out* items have no task, on purpose.

**Placeholders.** None: every code step carries code. Three places tell the implementer to open a named file and match a real name rather than guess (`ApiOptions` shape for the PUT in Task 5, `Button` variants and `TYPE` tokens in Task 6, the route `whatsNew.test.ts` accepts in Task 7); each says exactly where to look because the signature was not worth hard-coding from memory.

**Type consistency.** `WeekCounts`/`WeekTally`/`StudentGoalView`/`teacherView`/`studentView`/`tally`/`weekBounds`/`weekStartOf`/`previousWeek`/`parseGoalBody` are defined in Task 2 and used under those names in Tasks 3 and 4. `weekCounts(exec, classId, weekStart): Promise<ClassWeek>` and `Executor` are defined in Task 3 and used in Task 4. The student route's payload keys (`classGroupId, name, nameAr, target, thisWeek, lastWeek`) match what `normalizeStudentGoals` reads in Task 5 and what the Task 4 test pins. `TeacherGoal`'s week shape (`weekStart, done, possible, percent, reached`) matches `WeekTally`.
