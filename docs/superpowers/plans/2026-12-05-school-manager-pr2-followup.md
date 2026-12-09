# School manager, PR 2: follow-up implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to work through this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A school's manager sees what each of their teachers has put in front of students, as counts per period, the teacher's classes and a dated list. The manager hears about a new join request by push. They see it again on a Today card that appears only when something is waiting.

**Architecture:** Every read that crosses teachers lives in one module, `artifacts/api-server/src/lib/schoolOversight.ts`. It reads through `systemDb`, because `evaluations` and `class_groups` are protected by row-level security and plain `db` would come back quietly short. Each export takes the caller's id first and answers `null` (the route turns that into 404) unless the caller manages that school *now* and the teacher is a member *now*. Two routes are added to the existing `routes/school.ts` router, and `GET /school/me` gains `waiting`. The join-request push copies `lib/joinRequestNotify.ts`: same 10-minute window, same night delivery, awaited with `pushWithin`. Mobile gets three manager screens under `/manage-school`, which is not `/school` (see Open decision 1), a Today card on phone and desktop, and a desktop sidebar row. **No migration in this PR.**

**Tech Stack:** Express + drizzle-orm in `artifacts/api-server`, Expo Router / React Native in `artifacts/mobile`; `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-04-school-manager-design.md`: §6 PR 2, §1 "Follow-up counts", §2 (privacy, enforcement), §3.1–3.3 and "Entry", "Notifications". PR 3 (reviews, «أرسل للمدير», comments, «معتمد», the published item opening read-only) and PR 4 (tour, guide) are **out of scope**.

## Open decisions (recommended rulings; the controller rules without asking)

1. **Screen paths.** The spec says `/school`, `/school/activity`, `/school/teacher/[id]`. But `/school` is the students' and parents' «المدرسة» tab (`app/(tabs)/school.tsx`), and it is on `NON_TEACHER_ROUTES` in `services/routeGating.ts`. PR 1 hit the same problem and put its settings screen at `/school-settings`.
   - **Ruling:** use `app/manage-school/index.tsx` (`/manage-school`), `app/manage-school/activity.tsx` and `app/manage-school/teacher/[id].tsx`. PR 3 adds `/manage-school/reviews…`.
   - The usage area is `'profile'`, the same as `/school-settings`.
2. **A second `systemDb` allowlist entry.** Spec §2 says `schoolOversight.ts` is "the only new entry". The push has to read the managers' `device_push_tokens`, which is a protected table, under the requesting teacher's identity.
   - **Ruling:** add a second entry, `lib/schoolJoinNotify.ts`, built the same way as `lib/joinRequestNotify.ts`. `schoolOversight.ts` stays reads-only.
   - The spec's sentence was about the oversight reads. Say so in the PR body.
3. **What "materials shared" means.** In `saved_materials`, a material is shared when it has a live share link: `share_code IS NOT NULL`, counted by `shared_at`.
   - A `saved_materials.class_group_id` alone does not count: students cannot see class-attached materials. They see one only through a homework, and that is counted as homework.
   - `class_resources` rows are reported as their own count (`classResources`), because the spec lists them. Note that students do not see a class's resources today (class-resources spec, "Out of scope"). The screens add them into «مواد».
4. **Teaching plans** are counted, because §3.2 lists them. They are never listed or opened: a plan does not reach students, and opening one is PR 3's «أرسل للمدير».
5. **`ai_generations` is not read.** §1 names it as a source, but the §3.2 table has no column for it, and §2 says a manager never sees unsaved generations.
6. **Minutes are a total across all areas**, from `usage_minutes`. A per-area split would show time in chat, which §2 hides. There is no "last seen": `last_beat_at` is never read.
7. **Opening a published item** waits for PR 3, because opening is what freezes a copy (§3.3). In PR 2 the rows in "what reached students" are not tappable.
8. **Profile «إدارة المدرسة»** and «مدرستي»'s manager button now open `/manage-school`. Settings are reached from there.
9. **Bell.** The spec does not ask for one, so the bell is not changed. A manager on the web, who gets no push, sees the Today card and a count badge on the new sidebar row.
10. **«ما الجديد»: no entry in PR 2.**
    - Only managers see anything, and managers are named one by one by the platform admin, who tells them.
    - Spec §4 announces the feature to teachers in PR 3, together with «أرسل للمدير».
    - The PR body says this.
11. **Today card copy** shows join requests only in PR 2 (for example «مدرستي: طلبا انضمام»). The reviews part of §3's example waits for PR 3. `waiting` is an object so PR 3 can add `pendingReviews`.
12. **Digits and grammar.** The spec's example «٢ امتحان · ٣ واجبات» is not grammatical. Follow the app's convention instead (`arCountPhrase`: Latin digits, counted nouns), for example «امتحانان · 3 واجبات · 40 دقيقة».
13. **Periods.**
    - A week starts on Sunday, in Amman.
    - The month starts on day 1.
    - A semester starts on 1 September (September–January) or 1 February (February–August). This is the rule in `semesterOf` in `@workspace/student-report`.
    - Each period runs from its start until now.
    - An exam counts by its **latest** `published_at`, because re-publishing moves it.
14. **Who is listed.** Only members with `role = 'teacher'` are listed, which is the same definition `isManagerOf` uses. PR 1's settings list shows every member; a legacy non-teacher member does not appear in follow-up.

## Global Constraints

- **Reads.** Every cross-teacher read goes in `lib/schoolOversight.ts` and uses `systemDb`. The membership check uses the existing `isManagerOf` on plain `db`, which is correct because `users` and `school_staff` are RLS-deferred.
- **Errors.**
  - A caller who does not manage the school now, or a teacher who is not a member now, gets **404 "Not found"**, never 403.
  - An unknown period gets 400 "period must be week, month or semester".
- **Never in a manager response:** a student's id or name, a mark, an attempt, a draft, a private material, any share or join code, or a teacher's email. A test checks the serialised body.
- **Push.**
  - Only a **new** request pushes: the 201 response, never the 200 for the same pick.
  - It is awaited with `pushWithin` before `res.json`.
  - At most one per school per `JOIN_REQUEST_PUSH_WINDOW_MINUTES` (10).
  - At night it goes out silently through `joinRequestDelivery`.
- **Router.** Guards stay path-scoped. `router.use("/school", …)` already covers the new routes, so `mountOrder.test.ts` does not change.
- **Mobile.** Tested modules sit in `services/` and do not import react-native. Tests go under `services/__tests__/`. No `palette`, only `useColors()`. Icon sizes come from `ICON`. RTL first. Arabic copy is exactly as written here.
- **Editing and git.** No `sed -i` or `perl -pi`; use the Edit tool. `git add` named paths only.
- **Before the PR:**
  - `pnpm run typecheck`
  - `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=… pnpm test`
  - `cd artifacts/mobile && pnpm test`

## File Structure

| File | Responsibility |
| --- | --- |
| `artifacts/api-server/src/lib/schoolPeriod.ts` (create) | Pure: `?period=` and its Amman window |
| `artifacts/api-server/src/lib/schoolOversight.ts` (create) | `schoolActivity`, `teacherOverview`, using `systemDb` |
| `artifacts/api-server/src/lib/schoolMembership.ts` (modify) | Export `managerIds` |
| `artifacts/api-server/src/routes/school.ts` (modify) | Activity and teacher routes, `waiting` on `/school/me`, the push hook |
| `artifacts/api-server/src/modules/notifications/schoolJoinText.ts` (create) | Pure push text and data |
| `artifacts/api-server/src/lib/schoolJoinNotify.ts` (create) | Push to the school's managers |
| `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts` (modify) | Two entries |
| `artifacts/mobile/services/schoolFollowUp.ts` (create) | Pure: summary line, idle check, period labels, Today line |
| `artifacts/mobile/services/school.ts` (modify) | Types and calls |
| `artifacts/mobile/services/schoolErrors.ts` (modify) | The 400 period message |
| `artifacts/mobile/services/notificationDeepLink.ts` (modify) | `school-join-requests` → `/manage-school` |
| `artifacts/mobile/components/school/ManagerPage.tsx` (create) | Band frame, gated states, `Chip`, `ListCard`, `CountsBlock` |
| `artifacts/mobile/app/manage-school/{index,activity}.tsx`, `teacher/[id].tsx` (create) | The three screens |
| `artifacts/mobile/components/today/SchoolWaitingCard.tsx` (create) | The Today card (phone and desktop) |
| `artifacts/mobile/components/ui/WebSidebar.tsx` (modify) | The manager's sidebar row with its badge |
| `artifacts/mobile/services/usageAreas.ts`, tests `usageAreas`, `routeGating`, `statusBar` (modify) | Route plumbing |

---

### Task 1: Follow-up periods (pure)

**Files:**
- Create: `artifacts/api-server/src/lib/schoolPeriod.ts`
- Test: `artifacts/api-server/src/lib/__tests__/schoolPeriod.test.ts`

**Interfaces:**
- Consumes: `addDays`, `ammanDay`, `ammanDayStart` from `lib/dailyActivity.ts`.
- Produces: `PERIODS`, `type Period = "week" | "month" | "semester"`, `interface PeriodWindow { period; fromDay: string; from: Date }`, `parsePeriod(raw: unknown): Period | null`, `periodStartDay(period, now): string`, `periodWindow(period, now?): PeriodWindow`.

- [ ] **Step 1: Write the failing test**

```ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parsePeriod, periodStartDay, periodWindow } from "../schoolPeriod.ts";

describe("follow-up periods", () => {
  it("a week starts on the Sunday before, in Amman", () => {
    // Saturday 5 December 2026, noon in Amman.
    assert.equal(periodStartDay("week", new Date("2026-12-05T09:00:00Z")), "2026-11-29");
    // 22:30 UTC on Saturday is 01:30 on Sunday in Amman: a new week.
    assert.equal(periodStartDay("week", new Date("2026-12-05T22:30:00Z")), "2026-12-06");
  });

  it("a month starts on its first Amman day", () => {
    assert.equal(periodStartDay("month", new Date("2026-12-05T09:00:00Z")), "2026-12-01");
    assert.equal(periodStartDay("month", new Date("2026-11-30T21:30:00Z")), "2026-12-01");
  });

  it("a semester is September–January or February–August", () => {
    assert.equal(periodStartDay("semester", new Date("2026-12-05T09:00:00Z")), "2026-09-01");
    assert.equal(periodStartDay("semester", new Date("2027-01-10T09:00:00Z")), "2026-09-01");
    assert.equal(periodStartDay("semester", new Date("2027-03-02T09:00:00Z")), "2027-02-01");
    assert.equal(periodStartDay("semester", new Date("2027-08-31T12:00:00Z")), "2027-02-01");
    assert.equal(periodStartDay("semester", new Date("2026-08-31T21:30:00Z")), "2026-09-01");
  });

  it("a window starts at that day's Amman midnight", () => {
    const w = periodWindow("month", new Date("2026-12-05T09:00:00Z"));
    assert.equal(w.fromDay, "2026-12-01");
    assert.equal(w.from.toISOString(), "2026-11-30T21:00:00.000Z");
  });

  it("reads ?period=: absent is the week, anything unknown is refused", () => {
    assert.equal(parsePeriod(undefined), "week");
    assert.equal(parsePeriod("semester"), "semester");
    assert.equal(parsePeriod("year"), null);
    assert.equal(parsePeriod(["week"]), null);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/lib/__tests__/schoolPeriod.test.ts`

Expected: FAIL. The module `../schoolPeriod.ts` cannot be found.

- [ ] **Step 3: Implement**

```ts
/**
 * The follow-up periods a manager picks (spec 2026-12-04-school-manager-design.md §3.2):
 * this week, this month, this semester — each from its first Amman day until now.
 * A week starts on Sunday, the Jordanian school week; a semester follows `semesterOf`
 * in @workspace/student-report (September–January, February–August). Pure.
 */
import { addDays, ammanDay, ammanDayStart } from "./dailyActivity.ts";

export const PERIODS = ["week", "month", "semester"] as const;
export type Period = (typeof PERIODS)[number];

export interface PeriodWindow {
  period: Period;
  /** First Amman day of the period (YYYY-MM-DD), for `usage_minutes.day`. */
  fromDay: string;
  /** The instant that day starts, for timestamps. */
  from: Date;
}

export function parsePeriod(raw: unknown): Period | null {
  if (raw === undefined) return "week";
  return typeof raw === "string" && (PERIODS as readonly string[]).includes(raw) ? (raw as Period) : null;
}

export function periodStartDay(period: Period, now: Date): string {
  const today = ammanDay(now);
  if (period === "week") return addDays(today, -new Date(`${today}T00:00:00Z`).getUTCDay());
  if (period === "month") return `${today.slice(0, 8)}01`;
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  if (month >= 9) return `${year}-09-01`;
  if (month === 1) return `${year - 1}-09-01`;
  return `${year}-02-01`;
}

export function periodWindow(period: Period, now: Date = new Date()): PeriodWindow {
  const fromDay = periodStartDay(period, now);
  return { period, fromDay, from: ammanDayStart(fromDay) };
}
```

- [ ] **Step 4: Run it to verify it passes**

Run the same command as Step 2. Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/lib/schoolPeriod.ts artifacts/api-server/src/lib/__tests__/schoolPeriod.test.ts
git commit -m "School follow-up: week, month and semester windows in Amman"
```

---

### Task 2: `schoolOversight`, the school's activity, and the `systemDb` entry

**Files:**
- Create: `artifacts/api-server/src/lib/schoolOversight.ts`
- Modify: `artifacts/api-server/src/routes/school.ts` (imports; a route after `GET /school/:schoolId/teachers`)
- Modify: `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts` (`ALLOWED`)
- Test: `artifacts/api-server/src/routes/__tests__/schoolOversight.db.test.ts`

**Interfaces:**
- Consumes: `isManagerOf` (PR 1); `PeriodWindow`, `parsePeriod`, `periodWindow` (Task 1).
- Produces:
  - `interface ActivityCounts { examsPublished; homeworkPosted; materialsShared; classResources; teachingPlans; minutes }` (all `number`)
  - `interface TeacherActivity { id; firstName; lastName; isManager: boolean; gradeIds: string[]; subjectIds: string[]; counts: ActivityCounts }`
  - `schoolActivity(callerId, schoolId, win): Promise<{ period; fromDay; teachers: TeacherActivity[] } | null>`
  - internal `countsFor(ids, win)`, `liveClassesOf(ids)`, `teachersOf(schoolId)` (reused in Task 3)
  - HTTP `GET /school/:schoolId/activity?period=week|month|semester` → `{ period, fromDay, teachers }`, with teachers sorted by first name and then last name

**The tables read:**
- `users`: `school_id`, `role = 'teacher'`, `first_name`, `last_name`
- `school_staff`: whether the teacher is a manager
- `evaluations`: `teacher_id`, `status IN ('published','closed')`, `published_at >= from`
- `homework`: `teacher_id`, `archived_at IS NULL`, `created_at >= from`
- `saved_materials`: `user_id`, `share_code IS NOT NULL`, `shared_at >= from`
- `class_resources`: `teacher_id`, `created_at >= from`
- `teaching_plans`: `teacher_id`, `archived_at IS NULL`, `created_at >= from`
- `usage_minutes`: `user_id`, `day >= fromDay`, `sum(minutes)`
- `class_groups`: `teacher_id`, `archived_at IS NULL`, `grade_id`, `subject_id`, `subject_ids`

Nothing reads `students`, `class_memberships`, `attempts`, `attempt_results`, `homework_completions`, `homework_submissions`, `ai_generations`, or any `share_code` or `join_code` column.

- [ ] **Step 1: Write the failing DB test**

`artifacts/api-server/src/routes/__tests__/schoolOversight.db.test.ts`:

```ts
/**
 * A school's manager following up their teachers (spec 2026-12-04-school-manager-design.md
 * §2, §3). What it guards: counts are of what reached students only (never a draft or a
 * private material); a manager of one school is a stranger to every other (404); a
 * teacher who left and a manager who was removed stop at once; no response carries a
 * student, a mark, an email or any share or join code; and the reads give the same
 * answer with row-level security enforced (they cross users, so they need systemDb).
 */
import { after, before, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { ammanDay } from "../../lib/dailyActivity.ts";

const SECRETS = {
  student: "طالبة_سرية_ريم",
  mark: "17.25",
  draft: "مسودة_لم_تنشر",
  privateMaterial: "مادة_خاصة_بالمعلم",
  examCode: "EXSECRET",
  materialCode: "MTSECRET",
  classCode: "CLSECRET",
  schoolCode: "SCHLCODE",
};

describeDb("a manager follows up their school's teachers", () => {
  let db: TestDb;
  let server: TestServer;
  let sA = "", sB = "", mA = "", tA = "", mB = "", tB = "";
  let studentA = "";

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

  /** One of each thing that reached students, one old exam, and what must never show: a student with a mark, a draft, a private material, codes. */
  const world = async (teacher: string, tag: string) => {
    const klass = (await q(
      `INSERT INTO class_groups (teacher_id, name, name_ar, grade_id, subject_id, subject_ids, join_code)
       VALUES ($1, 'Class', 'العاشر أ', 'grade-10', 'mathematics', '["mathematics","chemistry"]', $2) RETURNING id`,
      [teacher, `${SECRETS.classCode}${tag}`]))[0].id as string;
    const student = (await q(`INSERT INTO students (teacher_id, display_name) VALUES ($1, $2) RETURNING id`, [teacher, `${SECRETS.student}${tag}`]))[0].id as string;
    await q(`INSERT INTO class_memberships (class_group_id, student_id) VALUES ($1, $2)`, [klass, student]);
    await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status, published_at)
             VALUES ($1, 'اختبار العام الماضي', 'grade-10', 'mathematics', 'b', 'closed', now() - interval '400 days')`, [teacher]);
    const exam = (await q(
      `INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status, published_at, share_code, class_group_id)
       VALUES ($1, 'اختبار الوحدة', 'grade-10', 'mathematics', 'b', 'published', now(), $2, $3) RETURNING id`,
      [teacher, `${SECRETS.examCode}${tag}`, klass]))[0].id as string;
    await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status) VALUES ($1, $2, 'grade-10', 'mathematics', 'b', 'draft')`,
      [teacher, SECRETS.draft]);
    const attempt = (await q(`INSERT INTO attempts (evaluation_id, student_id) VALUES ($1, $2) RETURNING id`, [exam, student]))[0].id as string;
    await q(`INSERT INTO attempt_results (attempt_id, earned_marks, total_marks, percent) VALUES ($1, $2, 20, 86.25)`, [attempt, SECRETS.mark]);
    await q(`INSERT INTO homework (teacher_id, class_group_id, title, due_at) VALUES ($1, $2, 'واجب الصفحة 10', now() + interval '2 days')`, [teacher, klass]);
    await q(`INSERT INTO saved_materials (user_id, type, title, share_code, shared_at) VALUES ($1, 'worksheet', 'ورقة عمل مشاركة', $2, now())`,
      [teacher, `${SECRETS.materialCode}${tag}`]);
    await q(`INSERT INTO saved_materials (user_id, type, title) VALUES ($1, 'worksheet', $2)`, [teacher, SECRETS.privateMaterial]);
    await q(`INSERT INTO class_resources (class_group_id, teacher_id, kind, title, media_kind) VALUES ($1, $2, 'library', 'فيديو الدرس', 'video')`, [klass, teacher]);
    await q(`INSERT INTO teaching_plans (teacher_id, title) VALUES ($1, 'خطة الفصل')`, [teacher]);
    await q(`INSERT INTO usage_minutes (user_id, day, area, platform, minutes) VALUES ($1, $2, 'chat', 'web', 25), ($1, $2, 'gen-quiz', 'web', 15)`,
      [teacher, ammanDay(new Date())]);
    return { klass, student };
  };

  const assertPrivate = (text: string) => {
    for (const secret of [...Object.values(SECRETS), "@example.test", studentA]) {
      assert.ok(!text.includes(secret), `the response carries «${secret}»`);
    }
    assert.doesNotMatch(text, /shareCode|joinCode|email|studentId/);
  };
  const activity = (as: string, s: string, period = "week") => call(server, "GET", `/school/${s}/activity?period=${period}`, as);

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
    sA = await school(`${SECRETS.schoolCode}A`);
    sB = await school(`${SECRETS.schoolCode}B`);
    mA = await user("Amal"); await manager(mA, sA);
    tA = await user("Basma"); await member(tA, sA);
    studentA = (await world(tA, "A")).student;
    mB = await user("Carim"); await manager(mB, sB);
    tB = await user("Dana"); await member(tB, sB);
    await world(tB, "B");
  });
  after(async () => {
    await server?.stop();
    await db?.drop();
  });

  it("counts what reached students this week, per teacher, sorted by name", async () => {
    const res = await activity(mA, sA);
    assert.equal(res.status, 200, res.text);
    assert.equal(res.json.period, "week");
    assert.deepEqual(res.json.teachers.map((t: { firstName: string }) => t.firstName), ["Amal", "Basma"]);
    const [amal, basma] = res.json.teachers;
    assert.equal(amal.isManager, true);
    assert.deepEqual(amal.counts, { examsPublished: 0, homeworkPosted: 0, materialsShared: 0, classResources: 0, teachingPlans: 0, minutes: 0 });
    // Two exams besides the draft — the old one is outside the week; the draft and the private material never count.
    assert.deepEqual(basma.counts, { examsPublished: 1, homeworkPosted: 1, materialsShared: 1, classResources: 1, teachingPlans: 1, minutes: 40 });
    assert.deepEqual(basma.gradeIds, ["grade-10"]);
    assert.deepEqual([...basma.subjectIds].sort(), ["chemistry", "mathematics"]);
  });

  it("carries no student, mark, draft, email or code, in any period", async () => {
    for (const period of ["week", "month", "semester"]) {
      const res = await activity(mA, sA, period);
      assert.equal(res.status, 200, res.text);
      assertPrivate(res.text);
    }
  });

  it("is a stranger to another school, and to a teacher who only teaches there", async () => {
    assert.equal((await activity(mA, sB)).status, 404);
    assert.equal((await activity(tA, sA)).status, 404, "a teacher who does not manage sees nothing");
    assert.equal((await activity(mA, crypto.randomUUID())).status, 404);
    assert.equal((await call(server, "GET", "/school/not-a-uuid/activity", mA)).status, 404);
    const b = await activity(mB, sB);
    assert.deepEqual(b.json.teachers.map((t: { id: string }) => t.id).sort(), [mB, tB].sort());
  });

  it("drops a teacher who left, and a manager who was removed, at once", async () => {
    const gone = await user("Ehab");
    await member(gone, sA);
    assert.ok((await activity(mA, sA)).json.teachers.some((t: { id: string }) => t.id === gone));
    await member(gone, null);
    assert.ok(!(await activity(mA, sA)).json.teachers.some((t: { id: string }) => t.id === gone));

    const co = await user("Fadi");
    await manager(co, sA);
    assert.equal((await activity(co, sA)).status, 200);
    await q(`DELETE FROM school_staff WHERE user_id = $1`, [co]);
    assert.equal((await activity(co, sA)).status, 404);
  });

  it("refuses an unknown period", async () => {
    const res = await activity(mA, sA, "year");
    assert.equal(res.status, 400, res.text);
    assert.equal(res.json.error, "period must be week, month or semester");
  });

  it("answers the same with row-level security enforced", async () => {
    const enforcing = await startServer({ databaseUrl: db.url, env: { RLS_ENFORCE: "on" } });
    try {
      const strict = await activity(mA, sA, "semester").then(r => r, e => { throw e; });
      void strict;
      const onRls = await call(enforcing, "GET", `/school/${sA}/activity?period=semester`, mA);
      const plain = await activity(mA, sA, "semester");
      assert.equal(onRls.status, 200, `${onRls.text}\n${enforcing.logs().slice(-1500)}`);
      assert.deepEqual(onRls.json, plain.json);
      assert.equal(onRls.json.teachers.find((t: { id: string }) => t.id === tA).counts.examsPublished, 1, "not quietly empty");
    } finally {
      await enforcing.stop();
    }
  });
});
```

(Delete the two `strict` lines when you paste; they are left over from drafting. The test compares `onRls` and `plain`.)

- [ ] **Step 2: Run it to verify it fails**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/schoolOversight.db.test.ts`

Expected: FAIL. `/school/:id/activity` is answered 404 for every caller, so the first test gets 404 instead of 200.

- [ ] **Step 3: Write `lib/schoolOversight.ts`**

```ts
/**
 * Every read a school manager makes of another teacher's work (spec
 * 2026-12-04-school-manager-design.md §2 "Enforcement"). Each export takes the caller's
 * id first and answers null — the route's 404 — unless the caller manages that school
 * NOW (and, per teacher, the teacher is a member NOW). Nothing is cached: a teacher who
 * leaves or a manager who is removed stops at once.
 *
 * What it returns: counts and dates; titles of what reached students; the teacher's
 * classes without their students. Never a student, a mark, a draft, a share or join
 * code, or an email (§2's table) — routes/__tests__/schoolOversight.db.test.ts asserts
 * on the serialised body. "Reached students": an exam published or closed (never a
 * draft); a homework not archived; a saved material while its share link is live; a
 * Library item added to a class. Teaching plans are counted (§3.2), never listed.
 * Minutes are one total, never per area, and there is no "last seen".
 */
// systemDb: a manager reads OTHER teachers' rows — evaluations and class_groups are
// protected by row-level security, so `db` would come back quietly empty. The membership
// check (isManagerOf, plain db: users and school_staff are RLS-deferred) runs first.
import {
  systemDb as db,
  classGroups, classResources, evaluations, homework, savedMaterials, schoolStaff, teachingPlans, usageMinutes, users,
} from "@workspace/db";
import { and, asc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { isManagerOf } from "./schoolMembership.ts";
import type { PeriodWindow } from "./schoolPeriod.ts";

export interface ActivityCounts {
  examsPublished: number;
  homeworkPosted: number;
  materialsShared: number;
  classResources: number;
  teachingPlans: number;
  minutes: number;
}

export interface TeacherActivity {
  id: string;
  firstName: string;
  lastName: string;
  isManager: boolean;
  gradeIds: string[];
  subjectIds: string[];
  counts: ActivityCounts;
}

const zero = (): ActivityCounts => ({ examsPublished: 0, homeworkPosted: 0, materialsShared: 0, classResources: 0, teachingPlans: 0, minutes: 0 });
const count = () => sql<number>`count(*)::int`;
const PUBLISHED = ["published", "closed"] as const;

/** The school's teachers now (role teacher, users.school_id), by name, with who manages. */
export async function teachersOf(schoolId: string) {
  const rows = await db
    .select({ id: users.id, firstName: users.firstName, lastName: users.lastName, staff: schoolStaff.userId })
    .from(users)
    .leftJoin(schoolStaff, and(eq(schoolStaff.userId, users.id), eq(schoolStaff.schoolId, schoolId)))
    .where(and(eq(users.schoolId, schoolId), eq(users.role, "teacher")))
    .orderBy(asc(users.firstName), asc(users.lastName));
  return rows.map(({ staff, ...t }) => ({ ...t, isManager: staff !== null }));
}

/** Live classes of these teachers: name, grade, subjects — never students or the class code. */
export async function liveClassesOf(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db
    .select({
      id: classGroups.id, teacherId: classGroups.teacherId, name: classGroups.name, nameAr: classGroups.nameAr,
      gradeId: classGroups.gradeId, subjectId: classGroups.subjectId, subjectIds: classGroups.subjectIds,
    })
    .from(classGroups)
    .where(and(inArray(classGroups.teacherId, ids), isNull(classGroups.archivedAt)))
    .orderBy(asc(classGroups.createdAt));
  return rows.map(({ subjectId, subjectIds, ...k }) => {
    const list = (subjectIds ?? []).filter(s => typeof s === "string" && s.trim() !== "");
    return { ...k, subjectIds: list.length > 0 ? [...new Set(list)] : subjectId ? [subjectId] : [] };
  });
}

/** What each teacher put in front of students since the window's start. */
export async function countsFor(ids: string[], win: PeriodWindow): Promise<Map<string, ActivityCounts>> {
  const out = new Map(ids.map(id => [id, zero()]));
  if (ids.length === 0) return out;
  const [exams, hw, shared, resources, plans, minutes] = await Promise.all([
    db.select({ teacherId: evaluations.teacherId, n: count() }).from(evaluations)
      .where(and(inArray(evaluations.teacherId, ids), inArray(evaluations.status, [...PUBLISHED]), gte(evaluations.publishedAt, win.from)))
      .groupBy(evaluations.teacherId),
    db.select({ teacherId: homework.teacherId, n: count() }).from(homework)
      .where(and(inArray(homework.teacherId, ids), isNull(homework.archivedAt), gte(homework.createdAt, win.from)))
      .groupBy(homework.teacherId),
    db.select({ teacherId: savedMaterials.userId, n: count() }).from(savedMaterials)
      .where(and(inArray(savedMaterials.userId, ids), isNotNull(savedMaterials.shareCode), gte(savedMaterials.sharedAt, win.from)))
      .groupBy(savedMaterials.userId),
    db.select({ teacherId: classResources.teacherId, n: count() }).from(classResources)
      .where(and(inArray(classResources.teacherId, ids), gte(classResources.createdAt, win.from)))
      .groupBy(classResources.teacherId),
    db.select({ teacherId: teachingPlans.teacherId, n: count() }).from(teachingPlans)
      .where(and(inArray(teachingPlans.teacherId, ids), isNull(teachingPlans.archivedAt), gte(teachingPlans.createdAt, win.from)))
      .groupBy(teachingPlans.teacherId),
    db.select({ teacherId: usageMinutes.userId, n: sql<number>`coalesce(sum(${usageMinutes.minutes}), 0)::int` }).from(usageMinutes)
      .where(and(inArray(usageMinutes.userId, ids), gte(usageMinutes.day, win.fromDay)))
      .groupBy(usageMinutes.userId),
  ]);
  const put = (rows: { teacherId: string; n: number }[], key: keyof ActivityCounts) => {
    for (const r of rows) {
      const c = out.get(r.teacherId);
      if (c) c[key] = Number(r.n) || 0;
    }
  };
  put(exams, "examsPublished");
  put(hw, "homeworkPosted");
  put(shared, "materialsShared");
  put(resources, "classResources");
  put(plans, "teachingPlans");
  put(minutes, "minutes");
  return out;
}

/** /school/:id/activity — null unless the caller manages the school now. */
export async function schoolActivity(callerId: string, schoolId: string, win: PeriodWindow) {
  if (!(await isManagerOf(callerId, schoolId))) return null;
  const teachers = await teachersOf(schoolId);
  const ids = teachers.map(t => t.id);
  const [counts, classes] = await Promise.all([countsFor(ids, win), liveClassesOf(ids)]);
  return {
    period: win.period,
    fromDay: win.fromDay,
    teachers: teachers.map((t): TeacherActivity => {
      const mine = classes.filter(k => k.teacherId === t.id);
      return {
        ...t,
        gradeIds: [...new Set(mine.map(k => k.gradeId).filter(Boolean))],
        subjectIds: [...new Set(mine.flatMap(k => k.subjectIds))],
        counts: counts.get(t.id) ?? zero(),
      };
    }),
  };
}
```

If `inArray(evaluations.status, [...PUBLISHED])` does not typecheck against `$type<EvaluationStatus>`, write `inArray(evaluations.status, ["published", "closed"])`.

- [ ] **Step 4: Add the route**

In `routes/school.ts`, add these imports:

```ts
import { parsePeriod, periodWindow, type PeriodWindow } from "../lib/schoolPeriod.js";
import { schoolActivity } from "../lib/schoolOversight.js";
```

Directly after the `GET /school/:schoolId/teachers` handler, add:

```ts
function windowOf(req: AuthenticatedRequest): PeriodWindow {
  const period = parsePeriod(req.query["period"]);
  if (!period) throw new SchoolRuleError(400, "period must be week, month or semester");
  return periodWindow(period);
}

/** GET /school/:schoolId/activity?period= — per teacher, what reached students: counts only (lib/schoolOversight.ts). */
router.get("/school/:schoolId/activity", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    const activity = await schoolActivity(req.user!.id, schoolId, windowOf(req));
    if (!activity) throw new SchoolRuleError(404, "Not found");
    res.json(activity);
  } catch (err) {
    refuse(res, err, "school activity failed");
  }
});
```

- [ ] **Step 5: Pin the `systemDb` file**

In `systemDbFiles.test.ts`, add this to `ALLOWED`, after `"lib/joinRequestNotify.ts"`:

```ts
  "lib/schoolOversight.ts": "a school manager reads the counts, classes and published work of the teachers of the school they manage now — other teachers' rows (evaluations, class_groups are protected); every export checks membership first",
```

- [ ] **Step 6: Run the tests to verify they pass**

Run:

```bash
cd artifacts/api-server && pnpm build \
  && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/schoolOversight.db.test.ts \
  && node --experimental-strip-types --test src/lib/__tests__/systemDbFiles.test.ts
```

Expected: PASS (6 + 3 tests).

- [ ] **Step 7: Commit**

```bash
git add artifacts/api-server/src/lib/schoolOversight.ts artifacts/api-server/src/routes/school.ts artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts artifacts/api-server/src/routes/__tests__/schoolOversight.db.test.ts
git commit -m "School follow-up: per-teacher counts of what reached students, for the school's managers only"
```

---

### Task 3: One teacher, their classes, and what reached their students

**Files:**
- Modify: `artifacts/api-server/src/lib/schoolOversight.ts`
- Modify: `artifacts/api-server/src/routes/school.ts`
- Test: `artifacts/api-server/src/routes/__tests__/schoolOversight.db.test.ts` (add tests inside the `describeDb` block)

**Interfaces:**
- Consumes: `teachersOf`, `liveClassesOf`, `countsFor` (Task 2).
- Produces:
  - `type PublishedKind = "exam" | "homework" | "material" | "resource"`
  - `interface PublishedItem { kind; id; title; at: string; gradeId: string | null; subjectId: string | null; className: string | null }`
  - `PUBLISHED_LIMIT = 50`
  - `teacherOverview(callerId, schoolId, teacherId, win)` → `{ teacher: {id, firstName, lastName}, period, fromDay, counts, classes: {id, name, nameAr, gradeId, subjectIds}[], published: PublishedItem[] } | null`
  - HTTP `GET /school/:schoolId/teachers/:teacherId?period=`

**Queries:** `evaluations` (published or closed, `published_at` not null), `homework` joined to `class_groups` (not archived), `saved_materials` (`share_code` not null), and `class_resources` joined to `class_groups`. Each is newest first and limited to 50; the results are merged, sorted by `at` and cut to 50. All time, not the period: the list is "what reached students".

- [ ] **Step 1: Add the failing tests**

```ts
  const overview = (as: string, s: string, t: string) => call(server, "GET", `/school/${s}/teachers/${t}?period=week`, as);

  it("shows one teacher: counts, classes without students, and what reached students — no draft", async () => {
    const res = await overview(mA, sA, tA);
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.json.teacher, { id: tA, firstName: "Basma", lastName: "T" });
    assert.equal(res.json.counts.examsPublished, 1);
    assert.equal(res.json.classes.length, 1);
    assert.deepEqual(Object.keys(res.json.classes[0]).sort(), ["gradeId", "id", "name", "nameAr", "subjectIds"]);
    const kinds = res.json.published.map((p: { kind: string }) => p.kind).sort();
    assert.deepEqual(kinds, ["exam", "exam", "homework", "material", "resource"]);
    assert.equal(res.json.published.at(-1).title, "اختبار العام الماضي", "newest first; the old exam is listed though not counted");
    const titles = res.json.published.map((p: { title: string }) => p.title);
    assert.ok(titles.includes("اختبار الوحدة") && titles.includes("ورقة عمل مشاركة"));
    assertPrivate(res.text);
  });

  it("answers 404 for a teacher of another school, by either path, and for one who left", async () => {
    assert.equal((await overview(mA, sA, tB)).status, 404);
    assert.equal((await overview(mA, sB, tB)).status, 404);
    assert.equal((await overview(tA, sA, tA)).status, 404, "a teacher cannot read themselves through the manager route");
    const leaver = await user("Ghada");
    await member(leaver, sA);
    assert.equal((await overview(mA, sA, leaver)).status, 200);
    await member(leaver, null);
    assert.equal((await overview(mA, sA, leaver)).status, 404);
  });

  it("gives the same teacher with row-level security enforced", async () => {
    const enforcing = await startServer({ databaseUrl: db.url, env: { RLS_ENFORCE: "on" } });
    try {
      const onRls = await call(enforcing, "GET", `/school/${sA}/teachers/${tA}?period=semester`, mA);
      const plain = await call(server, "GET", `/school/${sA}/teachers/${tA}?period=semester`, mA);
      assert.equal(onRls.status, 200, onRls.text);
      assert.deepEqual(onRls.json, plain.json);
      assert.equal(onRls.json.published.length, 5);
    } finally {
      await enforcing.stop();
    }
  });
```

- [ ] **Step 2: Run them to verify they fail**

Run the Task 2 command. Expected: the three new tests FAIL with 404 where 200 is expected.

- [ ] **Step 3: Implement**

Append to `lib/schoolOversight.ts`, and add `desc` to the drizzle import:

```ts
export type PublishedKind = "exam" | "homework" | "material" | "resource";
export interface PublishedItem {
  kind: PublishedKind;
  id: string;
  title: string;
  at: string;
  gradeId: string | null;
  subjectId: string | null;
  className: string | null;
}
export const PUBLISHED_LIMIT = 50;

const label = (k: { name: string; nameAr: string }) => k.nameAr.trim() || k.name;

/** What reached this teacher's students, newest first. Titles and dates only — never the content, codes or who answered. */
async function publishedBy(teacherId: string): Promise<PublishedItem[]> {
  const klass = { className: classGroups.name, classNameAr: classGroups.nameAr, gradeId: classGroups.gradeId, subjectId: classGroups.subjectId };
  const [exams, hw, shared, resources] = await Promise.all([
    db.select({ id: evaluations.id, title: evaluations.title, titleAr: evaluations.titleAr, gradeId: evaluations.gradeId, subjectId: evaluations.subjectId, at: evaluations.publishedAt })
      .from(evaluations)
      .where(and(eq(evaluations.teacherId, teacherId), inArray(evaluations.status, ["published", "closed"]), isNotNull(evaluations.publishedAt)))
      .orderBy(desc(evaluations.publishedAt)).limit(PUBLISHED_LIMIT),
    db.select({ id: homework.id, title: homework.title, at: homework.createdAt, ...klass })
      .from(homework).innerJoin(classGroups, eq(classGroups.id, homework.classGroupId))
      .where(and(eq(homework.teacherId, teacherId), isNull(homework.archivedAt)))
      .orderBy(desc(homework.createdAt)).limit(PUBLISHED_LIMIT),
    db.select({ id: savedMaterials.id, title: savedMaterials.title, at: savedMaterials.sharedAt })
      .from(savedMaterials)
      .where(and(eq(savedMaterials.userId, teacherId), isNotNull(savedMaterials.shareCode), isNotNull(savedMaterials.sharedAt)))
      .orderBy(desc(savedMaterials.sharedAt)).limit(PUBLISHED_LIMIT),
    db.select({ id: classResources.id, title: classResources.title, at: classResources.createdAt, ...klass })
      .from(classResources).innerJoin(classGroups, eq(classGroups.id, classResources.classGroupId))
      .where(eq(classResources.teacherId, teacherId))
      .orderBy(desc(classResources.createdAt)).limit(PUBLISHED_LIMIT),
  ]);
  const fromClass = (r: { className: string; classNameAr: string; gradeId: string; subjectId: string }) => ({
    gradeId: r.gradeId || null, subjectId: r.subjectId || null, className: label({ name: r.className, nameAr: r.classNameAr }),
  });
  const items: PublishedItem[] = [
    ...exams.map(e => ({ kind: "exam" as const, id: e.id, title: e.titleAr.trim() || e.title, at: e.at!.toISOString(), gradeId: e.gradeId || null, subjectId: e.subjectId || null, className: null })),
    ...hw.map(h => ({ kind: "homework" as const, id: h.id, title: h.title, at: h.at.toISOString(), ...fromClass(h) })),
    ...shared.map(m => ({ kind: "material" as const, id: m.id, title: m.title, at: m.at!.toISOString(), gradeId: null, subjectId: null, className: null })),
    ...resources.map(r => ({ kind: "resource" as const, id: r.id, title: r.title, at: r.at.toISOString(), ...fromClass(r) })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, PUBLISHED_LIMIT);
}

/** /school/:id/teachers/:teacherId — null unless the caller manages the school now and the teacher is in it now. */
export async function teacherOverview(callerId: string, schoolId: string, teacherId: string, win: PeriodWindow) {
  if (!(await isManagerOf(callerId, schoolId))) return null;
  const [teacher] = await db
    .select({ id: users.id, firstName: users.firstName, lastName: users.lastName })
    .from(users)
    .where(and(eq(users.id, teacherId), eq(users.schoolId, schoolId), eq(users.role, "teacher")))
    .limit(1);
  if (!teacher) return null;
  const [counts, classes, published] = await Promise.all([countsFor([teacher.id], win), liveClassesOf([teacher.id]), publishedBy(teacher.id)]);
  return {
    teacher,
    period: win.period,
    fromDay: win.fromDay,
    counts: counts.get(teacher.id) ?? zero(),
    classes: classes.map(({ teacherId: _t, ...k }) => k),
    published,
  };
}
```

In `routes/school.ts`, import `teacherOverview` alongside `schoolActivity`, and add after the activity route:

```ts
/** GET /school/:schoolId/teachers/:teacherId?period= — one teacher: counts, classes (no students), what reached students. */
router.get("/school/:schoolId/teachers/:teacherId", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    const teacherId = uuidParam(req, "teacherId");
    const overview = await teacherOverview(req.user!.id, schoolId, teacherId, windowOf(req));
    if (!overview) throw new SchoolRuleError(404, "Not found");
    res.json(overview);
  } catch (err) {
    refuse(res, err, "school teacher overview failed");
  }
});
```

- [ ] **Step 4: Run the tests to verify they pass**

Run the Task 2 command. Expected: PASS (9 tests).

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/lib/schoolOversight.ts artifacts/api-server/src/routes/school.ts artifacts/api-server/src/routes/__tests__/schoolOversight.db.test.ts
git commit -m "School follow-up: one teacher's classes and what reached their students"
```

---

### Task 4: `GET /school/me` tells a manager what is waiting

**Files:**
- Modify: `artifacts/api-server/src/routes/school.ts` (the `/school/me` handler)
- Test: `artifacts/api-server/src/routes/__tests__/schoolOversight.db.test.ts`

**Interfaces:**
- Produces: `/school/me` additionally answers `waiting: { joinRequests: number } | null`. It is `null` unless the caller manages their own school now. PR 3 adds `pendingReviews` to the same object.

- [ ] **Step 1: Add the failing test**

```ts
  it("/school/me tells a manager what is waiting, and nobody else", async () => {
    const asker = await user("Hiba");
    await q(`INSERT INTO school_join_requests (school_id, teacher_id) VALUES ($1, $2)`, [sA, asker]);
    const mine = await call(server, "GET", "/school/me", mA);
    assert.equal(mine.status, 200, mine.text);
    assert.deepEqual(mine.json.waiting, { joinRequests: 1 });
    assert.equal((await call(server, "GET", "/school/me", tA)).json.waiting, null);
    assert.equal((await call(server, "GET", "/school/me", asker)).json.waiting, null);
    await q(`DELETE FROM school_join_requests WHERE teacher_id = $1`, [asker]);
    assert.deepEqual((await call(server, "GET", "/school/me", mA)).json.waiting, { joinRequests: 0 });
  });
```

- [ ] **Step 2: Run it to verify it fails**

Run the Task 2 command. Expected: FAIL, because `waiting` is undefined.

- [ ] **Step 3: Implement**

In the `/school/me` handler, replace the `res.json(…)` line with the following, and add `sql` to the drizzle import:

```ts
    // What waits for a manager — join requests now; reviews come with PR 3. Null for everyone else.
    const managesNow = school ? await isManagerOf(uid, school.id) : false;
    const [w] = managesNow
      ? await db.select({ n: sql<number>`count(*)::int` }).from(schoolJoinRequests).where(eq(schoolJoinRequests.schoolId, school!.id))
      : [];
    res.json({
      school: school ?? null,
      pending: await pendingOf(uid),
      managesSchoolIds: staff.map(s => s.schoolId),
      waiting: managesNow ? { joinRequests: w?.n ?? 0 } : null,
    });
```

- [ ] **Step 4: Run it, and run PR 1's suites**

```bash
cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test \
  src/routes/__tests__/schoolOversight.db.test.ts src/routes/__tests__/schoolMembership.db.test.ts src/routes/__tests__/schoolManager.db.test.ts
```

Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/routes/school.ts artifacts/api-server/src/routes/__tests__/schoolOversight.db.test.ts
git commit -m "School: /school/me counts the join requests waiting for a manager"
```

---

### Task 5: A new join request pushes the school's managers

**Files:**
- Create: `artifacts/api-server/src/modules/notifications/schoolJoinText.ts`
- Test: `artifacts/api-server/src/modules/notifications/__tests__/schoolJoinText.test.ts`
- Modify: `artifacts/api-server/src/lib/schoolMembership.ts` (export `managerIds`)
- Create: `artifacts/api-server/src/lib/schoolJoinNotify.ts`
- Modify: `artifacts/api-server/src/routes/school.ts` (`POST /school/join`)
- Modify: `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts`
- Test: `artifacts/api-server/src/routes/__tests__/schoolJoinPush.db.test.ts`

**Interfaces:**
- Consumes: `JOIN_REQUEST_PUSH_WINDOW_MINUTES`, `joinRequestPushes`, `joinRequestDelivery` (`modules/notifications/joinRequestText.ts`); `sendExpoPush`, `deadTokensFrom`; `pushWithin`; `quietHoursEnabled`.
- Produces:
  - `SCHOOL_JOIN_SCREEN = "school-join-requests"`
  - `schoolJoinText({ teacherName, schoolName }): PushText`
  - `schoolJoinData(schoolId)` → `{ screen, schoolId }`
  - `managerIds(schoolId, q?): Promise<string[]>`
  - `notifyManagersOfJoinRequest({ schoolId, teacherId, now? }): Promise<void>`, which never throws

- [ ] **Step 1: Write the failing pure test**

```ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SCHOOL_JOIN_SCREEN, schoolJoinData, schoolJoinText } from "../schoolJoinText.ts";

describe("the manager's «طلب انضمام» push", () => {
  it("names the teacher and the school", () => {
    assert.deepEqual(schoolJoinText({ teacherName: "سلمى أحمد", schoolName: "مدرسة النور" }), {
      title: "طلب انضمام إلى المدرسة",
      body: "طلب من «سلمى أحمد» للانضمام إلى مدرسة النور — بانتظار موافقتك.",
    });
  });
  it("still reads without a name", () => {
    assert.equal(schoolJoinText({ teacherName: " ", schoolName: "مدرسة النور" }).body, "طلب انضمام جديد إلى مدرسة النور — بانتظار موافقتك.");
  });
  it("clips long names", () => {
    const t = schoolJoinText({ teacherName: "س".repeat(200), schoolName: "ص".repeat(200) });
    assert.ok([...t.body].length < 120);
  });
  it("opens the manager's school screen", () => {
    assert.deepEqual(schoolJoinData("s-1"), { screen: SCHOOL_JOIN_SCREEN, schoolId: "s-1" });
    assert.equal(SCHOOL_JOIN_SCREEN, "school-join-requests");
  });
});
```

Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/notifications/__tests__/schoolJoinText.test.ts`

Expected: FAIL, because the module does not exist.

- [ ] **Step 2: Implement `schoolJoinText.ts`**

```ts
/**
 * What a school manager's «طلب انضمام» push says, and where it lands
 * (lib/schoolJoinNotify.ts sends it). Arabic only, like every push here. The teacher
 * is named — a manager approves an adult colleague by name (the request row shows
 * the same) — and the sentence needs no verb agreeing with them.
 */
import { TITLE_MAX, clip, type PushText } from "./familyPushText.ts";

/** `data.screen` — the app maps it to /manage-school (services/notificationDeepLink.ts). */
export const SCHOOL_JOIN_SCREEN = "school-join-requests";

export function schoolJoinText(i: { teacherName: string; schoolName: string }): PushText {
  const name = clip(i.teacherName.trim(), 40);
  const school = clip(i.schoolName.trim(), 40);
  return {
    title: clip("طلب انضمام إلى المدرسة", TITLE_MAX),
    body: name ? `طلب من «${name}» للانضمام إلى ${school} — بانتظار موافقتك.` : `طلب انضمام جديد إلى ${school} — بانتظار موافقتك.`,
  };
}

export function schoolJoinData(schoolId: string): { screen: string; schoolId: string } {
  return { screen: SCHOOL_JOIN_SCREEN, schoolId };
}
```

Run the Step 1 command. Expected: PASS (4 tests).

- [ ] **Step 3: Write the failing DB test**

`artifacts/api-server/src/routes/__tests__/schoolJoinPush.db.test.ts`:

```ts
/**
 * A teacher asking to join with the school code pushes that school's managers — the
 * manager's Today card shows what waits (spec 2026-12-04-school-manager-design.md §3
 * "Notifications"). One push per NEW request, one per school per 10 minutes, every
 * device of every current manager, nobody else; a failing push never fails the request.
 */
import { after, before, beforeEach, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import { describeDb } from "../../test-support/gate.ts";
import { setupTestDb, type TestDb } from "../../test-support/testDb.ts";
import { startServer, type TestServer } from "../../test-support/startServer.ts";
import { call } from "../../test-support/http.ts";
import { startPushStub, type PushStub } from "../../test-support/pushStub.ts";

const CODE = "JKMNPQRS";
const OTHER_CODE = "TUVWXYZ2";
const M1_PHONE = "ExponentPushToken[m1-phone]";
const M1_TABLET = "ExponentPushToken[m1-tablet]";
const M2_PHONE = "ExponentPushToken[m2-phone]";
const PLAIN_PHONE = "ExponentPushToken[plain-phone]";
const OTHER_PHONE = "ExponentPushToken[other-manager-phone]";

describeDb("a school's managers hear of a new request to join", () => {
  let db: TestDb;
  let server: TestServer;
  let stub: PushStub;
  let s = "", m2 = "";

  const q = async (text: string, params: unknown[] = []) => (await db.pool.query(text, params)).rows;
  const user = async (first: string) =>
    (await q(`INSERT INTO users (first_name, last_name, role, email, email_verified) VALUES ($1, 'T', 'teacher', $2, true) RETURNING id`,
      [first, `${crypto.randomUUID()}@example.test`]))[0].id as string;
  const school = async (code: string) => (await q(`INSERT INTO schools (name, join_code) VALUES ('مدرسة النور', $1) RETURNING id`, [code]))[0].id as string;
  const member = (u: string, sid: string) => q(`UPDATE users SET school_id = $2 WHERE id = $1`, [u, sid]);
  const manager = async (u: string, sid: string) => {
    await member(u, sid);
    await q(`INSERT INTO school_staff (school_id, user_id, role) VALUES ($1, $2, 'manager')`, [sid, u]);
  };
  const device = (u: string, token: string) => q(`INSERT INTO device_push_tokens (user_id, expo_push_token, platform) VALUES ($1, $2, 'android')`, [u, token]);
  /** One push per school per window: move every waiting request out of it, as if the window had passed. */
  const age = () => q(`UPDATE school_join_requests SET created_at = now() - interval '1 hour'`);
  const pushedTo = () => stub.messages().map(m => m.to).sort();
  const ask = async (first: string, code = CODE) => call(server, "POST", "/school/join", await user(first), { code });

  before(async () => {
    db = await setupTestDb();
    s = await school(CODE);
    const sB = await school(OTHER_CODE);
    const m1 = await user("Huda");
    m2 = await user("Omar");
    await manager(m1, s);
    await manager(m2, s);
    const plain = await user("Plain");
    await member(plain, s);
    const other = await user("Other");
    await manager(other, sB);
    await device(m1, M1_PHONE);
    await device(m1, M1_TABLET);
    await device(m2, M2_PHONE);
    await device(plain, PLAIN_PHONE);
    await device(other, OTHER_PHONE);
    stub = await startPushStub();
    server = await startServer({ databaseUrl: db.url, env: { EXPO_PUSH_URL: stub.url } });
  });
  after(async () => {
    await server?.stop();
    await stub?.close();
    await db?.drop();
  });
  beforeEach(() => stub.clear());

  it("goes to every device of every manager of that school, and nobody else", async () => {
    const res = await ask("Salma");
    assert.equal(res.status, 201, `${res.text}\n${server.logs().slice(-1500)}`);
    assert.deepEqual(pushedTo(), [M1_PHONE, M1_TABLET, M2_PHONE].sort());
    for (const m of stub.messages()) {
      assert.equal(m.title, "طلب انضمام إلى المدرسة");
      assert.match(m.body, /«Salma T»/);
      assert.equal(m.channelId, "requests");
      assert.deepEqual(m.data, { screen: "school-join-requests", schoolId: s });
    }
  });

  it("is not sent again for the same request", async () => {
    await age();
    const t = await user("Again");
    assert.equal((await call(server, "POST", "/school/join", t, { code: CODE })).status, 201);
    stub.clear();
    assert.equal((await call(server, "POST", "/school/join", t, { code: CODE })).status, 200);
    assert.deepEqual(await stub.settle(200), []);
  });

  it("rings once for a burst: a second request within the window is counted, not pushed", async () => {
    await age();
    assert.equal((await ask("First")).status, 201);
    assert.equal((await ask("Second")).status, 201);
    await stub.settle(200);
    assert.equal(stub.messages().length, 3, "one push, to each of the managers' three devices");
    assert.match(stub.messages()[0].body, /«First T»/);
  });

  it("answers 201 even when the push service fails", async () => {
    await age();
    stub.failNext(500);
    const res = await ask("Failing");
    assert.equal(res.status, 201, res.text);
  });

  it("no longer rings a manager who left", async () => {
    await age();
    assert.equal((await call(server, "POST", "/school/leave", m2)).status, 200);
    assert.equal((await ask("Late")).status, 201);
    assert.deepEqual(pushedTo(), [M1_PHONE, M1_TABLET].sort());
  });
});
```

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test src/routes/__tests__/schoolJoinPush.db.test.ts`

Expected: FAIL. The first test sees no message.

- [ ] **Step 4: Export `managerIds`**

In `lib/schoolMembership.ts`, after `managerCount`, add:

```ts
/** Every manager of the school now (the same definition as isManagerOf). */
export async function managerIds(schoolId: string, q: Q = db): Promise<string[]> {
  const rows = await q.select({ id: schoolStaff.userId }).from(schoolStaff).innerJoin(users, managersOf(schoolId));
  return rows.map(r => r.id);
}
```

- [ ] **Step 5: Write `lib/schoolJoinNotify.ts`**

```ts
/**
 * Pushes a school's managers when a teacher asks to join with the school code
 * (routes/school.ts POST /school/join). Before this a request waited until a manager
 * happened to open «إدارة المدرسة».
 *
 * The caller pushes only for a NEW request (201): the same teacher entering the same
 * code again is not news. This decides the rest, as lib/joinRequestNotify.ts does for a
 * class: one push per school per JOIN_REQUEST_PUSH_WINDOW_MINUTES (a staff WhatsApp
 * group joining at once is one ring; the Today card counts the rest), silent at night
 * (joinRequestDelivery). Never throws; the caller awaits it with pushWithin before
 * answering (CLAUDE.md «Work after `res.json` may never run on Cloud Run»).
 */
// systemDb: the caller is the teacher asking to join, and the managers' device tokens are
// theirs — device_push_tokens is protected by row-level security, so `db` reads none of them.
import { systemDb as db, devicePushTokens, schoolJoinRequests, schools, users } from "@workspace/db";
import { and, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { deadTokensFrom, sendExpoPush } from "./pushNotifications.ts";
import { logger } from "./logger.ts";
import { managerIds } from "./schoolMembership.ts";
import { JOIN_REQUEST_PUSH_WINDOW_MINUTES, joinRequestDelivery, joinRequestPushes } from "../modules/notifications/joinRequestText.ts";
import { schoolJoinData, schoolJoinText } from "../modules/notifications/schoolJoinText.ts";
import { quietHoursEnabled } from "../modules/notifications/quietHours.ts";

export async function notifyManagersOfJoinRequest(input: { schoolId: string; teacherId: string; now?: Date }): Promise<void> {
  try {
    const [{ n: others } = { n: 0 }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schoolJoinRequests)
      .where(
        and(
          eq(schoolJoinRequests.schoolId, input.schoolId),
          ne(schoolJoinRequests.teacherId, input.teacherId),
          gt(schoolJoinRequests.createdAt, sql`now() - make_interval(mins => ${JOIN_REQUEST_PUSH_WINDOW_MINUTES})`),
        ),
      );
    if (!joinRequestPushes(others)) return;

    const managers = await managerIds(input.schoolId);
    if (managers.length === 0) return;
    const [school] = await db.select({ name: schools.name }).from(schools).where(eq(schools.id, input.schoolId)).limit(1);
    const [teacher] = await db.select({ firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, input.teacherId)).limit(1);
    if (!school || !teacher) return;
    const tokens = await db
      .select({ expoPushToken: devicePushTokens.expoPushToken })
      .from(devicePushTokens)
      .where(inArray(devicePushTokens.userId, managers));
    if (tokens.length === 0) return;

    const text = schoolJoinText({ teacherName: `${teacher.firstName} ${teacher.lastName}`, schoolName: school.name });
    const delivery = joinRequestDelivery(input.now ?? new Date(), quietHoursEnabled());
    const results = await sendExpoPush(tokens.map(t => ({ to: t.expoPushToken, ...text, data: schoolJoinData(input.schoolId), ...delivery })));
    const dead = deadTokensFrom(results);
    if (dead.length > 0) await db.delete(devicePushTokens).where(inArray(devicePushTokens.expoPushToken, dead));
  } catch (err) {
    logger.error({ err, schoolId: input.schoolId }, "school join request push failed");
  }
}
```

- [ ] **Step 6: Hook it where a NEW request is inserted**

In `routes/school.ts`, add the imports:

```ts
import { pushWithin } from "../lib/pushWithin.js";
import { notifyManagersOfJoinRequest } from "../lib/schoolJoinNotify.js";
```

In `POST /school/join`, make the transaction return the school as well. Each `return "same" as const;` becomes `return { outcome: "same" as const, schoolId: school.id };` and `return "created" as const;` becomes `return { outcome: "created" as const, schoolId: school.id };`. Then replace the lines after the transaction with:

```ts
    const { outcome, schoolId } = result;
    logger.info({ actorId: uid, outcome }, "school join requested");
    // Only a NEW request is news; awaited before answering (Cloud Run throttles after res.json).
    if (outcome === "created") {
      await pushWithin("school join request", () => notifyManagersOfJoinRequest({ schoolId, teacherId: uid }));
    }
    res.status(outcome === "created" ? 201 : 200).json({ pending: await pendingOf(uid) });
```

Rename `const outcome = await db.transaction(…)` to `const result = await db.transaction(…)`.

- [ ] **Step 7: Pin the file**

In `systemDbFiles.test.ts`, add after the `lib/schoolOversight.ts` entry:

```ts
  "lib/schoolJoinNotify.ts": "the teacher asking to join a school pushes that school's managers — the managers' device tokens are theirs, which the teacher cannot see",
```

- [ ] **Step 8: Run the tests to verify they pass**

```bash
cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=<throwaway> node --experimental-strip-types --test \
  src/routes/__tests__/schoolJoinPush.db.test.ts src/routes/__tests__/schoolMembership.db.test.ts \
  && node --experimental-strip-types --test src/lib/__tests__/systemDbFiles.test.ts src/modules/notifications/__tests__/schoolJoinText.test.ts
```

Expected: all PASS.

- [ ] **Step 9: Commit**

```bash
git add artifacts/api-server/src/modules/notifications/schoolJoinText.ts artifacts/api-server/src/modules/notifications/__tests__/schoolJoinText.test.ts artifacts/api-server/src/lib/schoolMembership.ts artifacts/api-server/src/lib/schoolJoinNotify.ts artifacts/api-server/src/routes/school.ts artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts artifacts/api-server/src/routes/__tests__/schoolJoinPush.db.test.ts
git commit -m "School: a new join request pushes the school's managers, once per ten minutes, quiet at night"
```

---

### Task 6: The app's follow-up client (pure helpers, calls, deep link)

**Files:**
- Create: `artifacts/mobile/services/schoolFollowUp.ts`
- Test: `artifacts/mobile/services/__tests__/schoolFollowUp.test.ts`
- Modify: `artifacts/mobile/services/school.ts`
- Modify: `artifacts/mobile/services/schoolErrors.ts`
- Modify: `artifacts/mobile/services/notificationDeepLink.ts` and its test

**Interfaces:**
- Produces:
  - `SCHOOL_PERIODS`, `SchoolPeriod`, `ActivityCounts`, `SchoolWaiting`
  - `periodLabel(p, lang)`, `isIdle(c)`, `activityLine(c, lang)`, `schoolWaitingLine(w, lang): string | null`
  - in `services/school.ts`: types `TeacherActivity`, `SchoolActivity`, `PublishedItem`, `TeacherOverview`; `MySchool.waiting`; `MY_SCHOOL_QUERY_KEY`; `getSchoolActivity(schoolId, period)`; `getTeacherOverview(schoolId, teacherId, period)`

- [ ] **Step 1: Write the failing test**

```ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { activityLine, isIdle, periodLabel, schoolWaitingLine, type ActivityCounts } from '../schoolFollowUp.ts';

const c = (p: Partial<ActivityCounts>): ActivityCounts => ({
  examsPublished: 0, homeworkPosted: 0, materialsShared: 0, classResources: 0, teachingPlans: 0, minutes: 0, ...p,
});

describe('a teacher\'s activity, as a manager reads it', () => {
  it('names what was done, with counted nouns, skipping what was not', () => {
    assert.equal(activityLine(c({ examsPublished: 2, homeworkPosted: 3, minutes: 40 }), 'ar'), 'امتحانان · 3 واجبات · 40 دقيقة');
    assert.equal(activityLine(c({ examsPublished: 1, classResources: 1, minutes: 11 }), 'ar'), 'امتحان واحد · مادة واحدة · 11 دقيقة');
    assert.equal(activityLine(c({ teachingPlans: 2 }), 'ar'), 'خطتان');
    assert.equal(activityLine(c({ examsPublished: 2, homeworkPosted: 1, minutes: 40 }), 'en'), '2 exams · 1 homework · 40 min');
  });
  it('materials are the shared ones and the class resources together', () => {
    assert.equal(activityLine(c({ materialsShared: 2, classResources: 1 }), 'ar'), '3 مواد');
  });
  it('an idle teacher reads one grey line, never a zero count', () => {
    assert.equal(isIdle(c({})), true);
    assert.equal(isIdle(c({ minutes: 1 })), false);
    assert.equal(activityLine(c({}), 'ar'), 'لا نشاط في هذه الفترة');
    assert.equal(activityLine(c({}), 'en'), 'No activity in this period');
  });
  it('labels the periods', () => {
    assert.deepEqual(['week', 'month', 'semester'].map(p => periodLabel(p as never, 'ar')), ['هذا الأسبوع', 'هذا الشهر', 'هذا الفصل']);
  });
});

describe('the Today card line', () => {
  it('is nothing when nothing waits', () => {
    assert.equal(schoolWaitingLine(null, 'ar'), null);
    assert.equal(schoolWaitingLine(undefined, 'ar'), null);
    assert.equal(schoolWaitingLine({ joinRequests: 0 }, 'ar'), null);
  });
  it('counts the join requests', () => {
    assert.equal(schoolWaitingLine({ joinRequests: 1 }, 'ar'), 'مدرستي: طلب انضمام');
    assert.equal(schoolWaitingLine({ joinRequests: 2 }, 'ar'), 'مدرستي: طلبا انضمام');
    assert.equal(schoolWaitingLine({ joinRequests: 3 }, 'ar'), 'مدرستي: 3 طلبات انضمام');
    assert.equal(schoolWaitingLine({ joinRequests: 1 }, 'en'), 'My school: 1 request to join');
    assert.equal(schoolWaitingLine({ joinRequests: 4 }, 'en'), 'My school: 4 requests to join');
  });
});
```

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/schoolFollowUp.test.ts`

Expected: FAIL, because the module is not found.

- [ ] **Step 2: Implement `services/schoolFollowUp.ts`**

```ts
/**
 * How the manager's screens word a teacher's activity and what waits for them
 * (spec 2026-12-04-school-manager-design.md §3). Counts only: never a rank, never
 * red or green — an idle teacher reads «لا نشاط في هذه الفترة», in grey. Pure — no
 * react-native — so `node --test` loads it.
 */
import { arCountPhrase } from './arCount.ts';

export const SCHOOL_PERIODS = ['week', 'month', 'semester'] as const;
export type SchoolPeriod = (typeof SCHOOL_PERIODS)[number];

export interface ActivityCounts {
  examsPublished: number;
  homeworkPosted: number;
  materialsShared: number;
  classResources: number;
  teachingPlans: number;
  minutes: number;
}

/** What waits for a manager (GET /school/me `waiting`). PR 3 adds reviews. */
export interface SchoolWaiting {
  joinRequests: number;
}

export function periodLabel(p: SchoolPeriod, lang: 'ar' | 'en'): string {
  const ar = { week: 'هذا الأسبوع', month: 'هذا الشهر', semester: 'هذا الفصل' } as const;
  const en = { week: 'This week', month: 'This month', semester: 'This semester' } as const;
  return (lang === 'ar' ? ar : en)[p];
}

export function isIdle(c: ActivityCounts): boolean {
  return Object.values(c).every(n => !n);
}

/** «واحد/واحدة» for one, then the four-case agreement (arCountPhrase). */
const ar = (n: number, one: string, sing: string, dual: string, plural: string) => (n === 1 ? one : arCountPhrase(n, sing, dual, plural));

export function activityLine(c: ActivityCounts, lang: 'ar' | 'en'): string {
  const materials = c.materialsShared + c.classResources;
  const parts =
    lang === 'ar'
      ? [
          c.examsPublished && ar(c.examsPublished, 'امتحان واحد', 'امتحانًا', 'امتحانان', 'امتحانات'),
          c.homeworkPosted && ar(c.homeworkPosted, 'واجب واحد', 'واجبًا', 'واجبان', 'واجبات'),
          materials && ar(materials, 'مادة واحدة', 'مادة', 'مادتان', 'مواد'),
          c.teachingPlans && ar(c.teachingPlans, 'خطة واحدة', 'خطة', 'خطتان', 'خطط'),
          c.minutes && ar(c.minutes, 'دقيقة واحدة', 'دقيقة', 'دقيقتان', 'دقائق'),
        ]
      : [
          c.examsPublished && `${c.examsPublished} ${c.examsPublished === 1 ? 'exam' : 'exams'}`,
          c.homeworkPosted && `${c.homeworkPosted} homework`,
          materials && `${materials} ${materials === 1 ? 'material' : 'materials'}`,
          c.teachingPlans && `${c.teachingPlans} ${c.teachingPlans === 1 ? 'plan' : 'plans'}`,
          c.minutes && `${c.minutes} min`,
        ];
  const said = parts.filter((p): p is string => typeof p === 'string' && p !== '');
  if (said.length === 0) return lang === 'ar' ? 'لا نشاط في هذه الفترة' : 'No activity in this period';
  return said.join(' · ');
}

/** Today's «مدرستي» line, or null when nothing waits (the card then hides). */
export function schoolWaitingLine(w: SchoolWaiting | null | undefined, lang: 'ar' | 'en'): string | null {
  const n = w?.joinRequests ?? 0;
  if (n <= 0) return null;
  return lang === 'ar'
    ? `مدرستي: ${arCountPhrase(n, 'طلب انضمام', 'طلبا انضمام', 'طلبات انضمام')}`
    : `My school: ${n} ${n === 1 ? 'request' : 'requests'} to join`;
}
```

Run the Step 1 command. Expected: PASS (6 tests).

- [ ] **Step 3: Extend `services/school.ts`**

Add the import `import type { ActivityCounts, SchoolPeriod, SchoolWaiting } from '@/services/schoolFollowUp';`. Add `waiting?: SchoolWaiting | null;` to `MySchool`. Then append:

```ts
/** The sidebar row reads /school/me through react-query (it is not inside a screen). */
export const MY_SCHOOL_QUERY_KEY = ['school', 'me'] as const;

export type TeacherActivity = {
  id: string; firstName: string; lastName: string; isManager: boolean;
  gradeIds: string[]; subjectIds: string[]; counts: ActivityCounts;
};
export type SchoolActivity = { period: SchoolPeriod; fromDay: string; teachers: TeacherActivity[] };
export type PublishedItem = {
  kind: 'exam' | 'homework' | 'material' | 'resource';
  id: string; title: string; at: string;
  gradeId: string | null; subjectId: string | null; className: string | null;
};
export type TeacherOverview = {
  teacher: { id: string; firstName: string; lastName: string };
  period: SchoolPeriod; fromDay: string; counts: ActivityCounts;
  classes: { id: string; name: string; nameAr: string; gradeId: string; subjectIds: string[] }[];
  published: PublishedItem[];
};

export const getSchoolActivity = (schoolId: string, period: SchoolPeriod) =>
  apiJson<SchoolActivity>(`/school/${schoolId}/activity?period=${period}`);
export const getTeacherOverview = (schoolId: string, teacherId: string, period: SchoolPeriod) =>
  apiJson<TeacherOverview>(`/school/${schoolId}/teachers/${teacherId}?period=${period}`);
```

- [ ] **Step 4: The 400 message and the deep link**

In `schoolErrors.ts` `KNOWN_AR`, add:

```ts
  '400|period must be week, month or semester': 'تعذّر قراءة الفترة المختارة.',
```

In `notificationDeepLink.ts` `SCREEN_ROUTES`, add:

```ts
  // A teacher asked to join the school this account manages (api-server lib/schoolJoinNotify.ts).
  'school-join-requests': '/manage-school',
```

In `services/__tests__/notificationDeepLink.test.ts`, inside `describe('routeFromNotificationData'…)`, add:

```ts
  it('opens the manager\'s school screen for a school join-request push', () => {
    assert.equal(routeFromNotificationData({ screen: 'school-join-requests', schoolId: 'x' }), '/manage-school');
  });
```

- [ ] **Step 5: Run the tests and typecheck**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/schoolFollowUp.test.ts services/__tests__/schoolErrors.test.ts services/__tests__/notificationDeepLink.test.ts && cd ../.. && pnpm run typecheck`

Expected: PASS, and no type errors.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/schoolFollowUp.ts artifacts/mobile/services/__tests__/schoolFollowUp.test.ts artifacts/mobile/services/school.ts artifacts/mobile/services/schoolErrors.ts artifacts/mobile/services/notificationDeepLink.ts artifacts/mobile/services/__tests__/notificationDeepLink.test.ts
git commit -m "App: school follow-up wording, calls, and the join-request push's landing"
```

---

### Task 7: `/manage-school`, the manager's overview

**Files:**
- Create: `artifacts/mobile/components/school/ManagerPage.tsx`
- Create: `artifacts/mobile/app/manage-school/index.tsx`
- Modify: `artifacts/mobile/services/usageAreas.ts` (`TOP`) and `services/__tests__/usageAreas.test.ts`
- Modify: `services/__tests__/routeGating.test.ts`
- Modify: `services/__tests__/statusBar.test.ts`
- Modify: `app/(tabs)/profile.tsx`, `app/my-school.tsx` (point the manager row and button at `/manage-school`)

**Interfaces:**
- Consumes: Task 6; PR 1's `useMySchool`, `listRequests`, `approveRequest`, `rejectRequest`, `schoolErrorMessage`.
- Produces: route `/manage-school`. Components `ManagerPage({ title?, children: (school) => node })`, `Chip`, `ListCard`, `CountsBlock`, `useManagerText()`.

- [ ] **Step 1: Write the failing plumbing tests**

1. In `usageAreas.test.ts`, in the cases list after `['/school-settings', 'profile'],`, add:

```ts
      ['/manage-school', 'profile'],
      ['/manage-school/teacher/abc', 'profile'],
```

2. In `routeGating.test.ts`, in "keeps a teacher's own school screens…", add `assert.equal(isNonTeacherRoute('/manage-school'), false);`.

3. In `statusBar.test.ts`, add `['components', 'school', 'ManagerPage.tsx'],` to the list.

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/usageAreas.test.ts services/__tests__/statusBar.test.ts`

Expected: FAIL. `/manage-school` maps to `other`, and `ManagerPage.tsx` is missing.

- [ ] **Step 2: Map the area**

In `usageAreas.ts` `TOP`, after `'school-settings': 'profile',`, add:

```ts
  // The manager's follow-up screens (app/manage-school) — account side, like school-settings.
  'manage-school': 'profile',
```

- [ ] **Step 3: Write `components/school/ManagerPage.tsx`**

```tsx
/**
 * The frame of a manager's screen (/manage-school…, spec 2026-12-04-school-manager-design.md §3):
 * the school's band and the states before there is a school to show — loading, a read
 * that failed (never "not a manager" when we could not tell), and not a manager. The
 * server is the judge (routes/school.ts answers 404); this only draws. Also the small
 * pieces the three screens share.
 */
import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMySchool } from '@/hooks/useMySchool';
import { useLightStatusBar } from '@/hooks/useLightStatusBar';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { activityLine, isIdle, type ActivityCounts } from '@/services/schoolFollowUp';
import { Band } from '@/components/ui/Band';
import { BackButton } from '@/components/ui/BackButton';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { SPACE, TYPE } from '@/constants/theme';

/** Text on the brand band: `hero` stays deep in both schemes. */
const ON_BAND = '#FFFFFF';

export function useManagerText() {
  const colors = useColors();
  const { isRTL, lang } = useLanguage();
  const align = isRTL ? 'right' : 'left';
  return {
    ar: lang === 'ar', lang: (lang === 'ar' ? 'ar' : 'en') as 'ar' | 'en', isRTL, row: (isRTL ? 'row-reverse' : 'row') as 'row' | 'row-reverse',
    body: { color: colors.foreground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align } as const,
    caption: { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align } as const,
    heading: { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg, textAlign: align } as const,
  };
}

export function Chip({ label, onPress, color, disabled }: { label: string; onPress: () => void; color: string; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={[styles.chip, { borderRadius: colors.radius, borderColor: color, opacity: disabled ? 0.5 : 1 }]}>
      <Text style={{ color, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label }}>{label}</Text>
    </Pressable>
  );
}

/** A list as one card, rows parted by hairlines. */
export function ListCard({ rows }: { rows: React.ReactNode[] }) {
  const colors = useColors();
  return (
    <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.border, borderRadius: colors.radius }]}>
      {rows.map((r, i) => (
        <View key={i} style={[styles.listRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>{r}</View>
      ))}
    </View>
  );
}

/** A teacher's counts as label/number rows; idle is one grey line. No colours, no ranks. */
export function CountsBlock({ counts }: { counts: ActivityCounts }) {
  const { ar, lang, row, body, caption } = useManagerText();
  if (isIdle(counts)) return <Text style={caption}>{activityLine(counts, lang)}</Text>;
  const lines: [string, number][] = [
    [ar ? 'امتحانات نُشرت' : 'Exams published', counts.examsPublished],
    [ar ? 'واجبات أُرسلت' : 'Homework sent', counts.homeworkPosted],
    [ar ? 'مواد شاركها' : 'Materials shared', counts.materialsShared + counts.classResources],
    [ar ? 'خطط تدريس' : 'Teaching plans', counts.teachingPlans],
    [ar ? 'دقائق في التطبيق' : 'Minutes in the app', counts.minutes],
  ];
  return (
    <View style={{ gap: SPACE.xs }}>
      {lines.map(([label, n]) => (
        <View key={label} style={{ flexDirection: row, justifyContent: 'space-between' }}>
          <Text style={caption}>{label}</Text>
          <Text style={body}>{n}</Text>
        </View>
      ))}
    </View>
  );
}

export function ManagerPage({ title, children }: { title?: string; children: (school: { id: string; name: string }) => React.ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { ar, lang, isRTL, body } = useManagerText();
  const { data: me, loading, error, reload } = useMySchool();
  const school = me?.school && me.managesSchoolIds.includes(me.school.id) ? me.school : null;
  // The band is drawn only once there is a school to show; the plain states have a light top.
  useLightStatusBar(!!school);

  if (loading && !me) {
    return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (!me && error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, gap: SPACE.md }]}>
        <Text style={[body, { color: colors.destructive, textAlign: 'center' }]}>{schoolErrorMessage(error, lang)}</Text>
        <Chip label={ar ? 'إعادة المحاولة' : 'Try again'} onPress={() => void reload()} color={colors.primary} />
      </View>
    );
  }
  if (!school) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={body}>{ar ? 'هذه الصفحة لمدير المدرسة فقط' : 'This page is for the school manager only'}</Text>
      </View>
    );
  }
  const align = isRTL ? 'right' : 'left';
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: SPACE.hero }}>
        <Band color={colors.hero} motif="leaf" style={{ paddingTop: insets.top + SPACE.xl, paddingHorizontal: SPACE.xl, paddingBottom: SPACE.xl }}>
          <View style={styles.column}>
            <BackButton color={ON_BAND} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start', marginBottom: SPACE.sm }} />
            <Text style={{ color: ON_BAND, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: align }}>{title ?? school.name}</Text>
            {title ? <Text style={{ color: 'rgba(255,255,255,0.78)', fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: align }}>{school.name}</Text> : null}
          </View>
        </Band>
        <View style={[styles.column, { padding: SPACE.xl, gap: SPACE.xl }]}>{children(school)}</View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACE.page },
  column: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  list: { borderWidth: 1 },
  listRow: { paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md },
  chip: { paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm, borderWidth: 1.5, minHeight: 44, justifyContent: 'center' },
});
```

- [ ] **Step 4: Write `app/manage-school/index.tsx`**

```tsx
/**
 * «إدارة المدرسة» — the manager's overview (spec 2026-12-04-school-manager-design.md §3.1):
 * join requests with approve/reject (hidden when none), and a row per teacher with this
 * week's one-line summary, sorted by name. «بانتظار المراجعة» arrives with PR 3.
 */
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { approveRequest, getSchoolActivity, listRequests, rejectRequest, type JoinRequest, type SchoolActivity } from '@/services/school';
import { activityLine, isIdle } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { PressableScale } from '@/components/ui/PressableScale';
import { Chip, ListCard, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { ICON } from '@/constants/icons';
import { SPACE } from '@/constants/theme';

export default function ManageSchoolScreen() {
  return <ManagerPage>{school => <Overview schoolId={school.id} />}</ManagerPage>;
}

function Overview({ schoolId }: { schoolId: string }) {
  const colors = useColors();
  const { ar, lang, isRTL, row, body, caption, heading } = useManagerText();
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [activity, setActivity] = useState<SchoolActivity | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [r, a] = await Promise.all([listRequests(schoolId), getSchoolActivity(schoolId, 'week')]);
    setRequests(r.items);
    setActivity(a);
  }, [schoolId]);
  useFocusEffect(useCallback(() => { void load().catch(e => setError(schoolErrorMessage(e, lang))); }, [load, lang]));

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try { await fn(); await load(); } catch (e) { setError(schoolErrorMessage(e, lang)); } finally { setBusy(false); }
  };
  const nameOf = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();
  const chevron = <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />;

  return (
    <>
      {!!error && <Text style={[body, { color: colors.destructive }]}>{error}</Text>}
      {requests.length > 0 && (
        <View style={{ gap: SPACE.md }}>
          <Text style={heading}>{ar ? 'طلبات الانضمام' : 'Requests to join'}</Text>
          <ListCard rows={requests.map(r => (
            <View key={r.id} style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, flexWrap: 'wrap' }}>
              <Text numberOfLines={1} style={[body, { flex: 1, minWidth: 140 }]}>{nameOf(r) || r.email}</Text>
              <Chip label={ar ? 'موافقة' : 'Approve'} disabled={busy} color={colors.primary} onPress={() => void act(() => approveRequest(schoolId, r.id))} />
              <Chip label={ar ? 'رفض' : 'Decline'} disabled={busy} color={colors.destructive} onPress={() => void act(() => rejectRequest(schoolId, r.id))} />
            </View>
          ))} />
        </View>
      )}
      <View style={{ gap: SPACE.md }}>
        <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={heading}>{ar ? 'المعلمون · هذا الأسبوع' : 'Teachers · this week'}</Text>
          <Chip label={ar ? 'المتابعة' : 'Follow-up'} color={colors.primary} onPress={() => router.push('/manage-school/activity' as never)} />
        </View>
        {activity && (
          <ListCard rows={activity.teachers.map(t => (
            <PressableScale key={t.id} accessibilityLabel={nameOf(t)}
              onPress={() => router.push({ pathname: '/manage-school/teacher/[id]', params: { id: t.id } } as never)}
              style={{ flexDirection: row, alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}>
              <View style={{ flex: 1, gap: SPACE.xxs }}>
                <Text numberOfLines={1} style={body}>{nameOf(t)}{t.isManager ? (ar ? ' · مدير' : ' · Manager') : ''}</Text>
                <Text style={isIdle(t.counts) ? caption : [caption, { color: colors.foreground }]}>{activityLine(t.counts, lang)}</Text>
              </View>
              {chevron}
            </PressableScale>
          ))} />
        )}
      </View>
      <Chip label={ar ? 'الرمز والمديرون والمعلمون' : 'Code, managers and teachers'} color={colors.primary}
        onPress={() => router.push('/school-settings' as never)} />
    </>
  );
}
```

- [ ] **Step 5: Repoint the entries**

1. In `app/(tabs)/profile.tsx`, the `managesSchool` row's `onPress` becomes `() => router.push('/manage-school' as any)`.
2. In `app/my-school.tsx` (line 109), the manager button becomes `router.push('/manage-school' as any)`.

- [ ] **Step 6: Run the tests, typecheck, and look at it**

Run the Step 1 command plus `services/__tests__/routeGating.test.ts`, then `pnpm run typecheck`. Expected: PASS.

Then run `pnpm run dev:api` and `pnpm run dev:mobile:web`. Make a manager in Admin → المدارس and a teacher who asks to join, and open «إدارة المدرسة». Check:
- the band, approve and decline, and the teacher rows (idle in grey)
- RTL and LTR
- phone width and desktop width
- light and dark

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/components/school/ManagerPage.tsx artifacts/mobile/app/manage-school/index.tsx artifacts/mobile/services/usageAreas.ts artifacts/mobile/services/__tests__/usageAreas.test.ts artifacts/mobile/services/__tests__/routeGating.test.ts artifacts/mobile/services/__tests__/statusBar.test.ts "artifacts/mobile/app/(tabs)/profile.tsx" artifacts/mobile/app/my-school.tsx
git commit -m "App: /manage-school — join requests and each teacher's week, for the school's managers"
```

---

### Task 8: `/manage-school/activity`, follow-up by period

**Files:**
- Create: `artifacts/mobile/app/manage-school/activity.tsx`

**Interfaces:**
- Consumes: `getSchoolActivity`, `SCHOOL_PERIODS`, `periodLabel`, `CountsBlock`, `SegmentedControl` (`components/generator/SegmentedControl.tsx`), `gradeLabel`/`subjectLabel` (`services/classSubjects.ts`).

- [ ] **Step 1: Write the screen**

```tsx
/**
 * «المتابعة» — what each teacher put in front of students this week, month or semester
 * (spec 2026-12-04-school-manager-design.md §3.2). Sorted by name, as the server sends it.
 * No ranks, no red or green; an idle teacher reads one grey line.
 */
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { getSchoolActivity, type SchoolActivity } from '@/services/school';
import { SCHOOL_PERIODS, periodLabel } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { gradeLabel, subjectLabel } from '@/services/classSubjects';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { Surface } from '@/components/ui/Surface';
import { CountsBlock, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { SPACE } from '@/constants/theme';

export default function SchoolActivityScreen() {
  const { ar } = useManagerText();
  return <ManagerPage title={ar ? 'المتابعة' : 'Follow-up'}>{school => <Activity schoolId={school.id} />}</ManagerPage>;
}

function Activity({ schoolId }: { schoolId: string }) {
  const colors = useColors();
  const { ar, lang, body, caption } = useManagerText();
  const [periodIdx, setPeriodIdx] = useState(0);
  const [data, setData] = useState<SchoolActivity | null>(null);
  const [error, setError] = useState('');
  const period = SCHOOL_PERIODS[periodIdx]!;

  useFocusEffect(useCallback(() => {
    let live = true;
    getSchoolActivity(schoolId, period).then(d => { if (live) { setData(d); setError(''); } }, e => live && setError(schoolErrorMessage(e, lang)));
    return () => { live = false; };
  }, [schoolId, period, lang]));

  return (
    <>
      <SegmentedControl label={ar ? 'الفترة' : 'Period'} options={SCHOOL_PERIODS.map(p => periodLabel(p, lang))}
        index={periodIdx} onChange={setPeriodIdx} accent={colors.primary} />
      {!!error && <Text style={[body, { color: colors.destructive }]}>{error}</Text>}
      {data?.teachers.map(t => {
        const scope = [...t.subjectIds.map(s => subjectLabel(s, lang)), ...t.gradeIds.map(g => gradeLabel(g, lang))].filter(Boolean).join(' · ');
        return (
          <Surface key={t.id} style={{ padding: SPACE.lg, gap: SPACE.sm }}>
            <Text style={[body, { fontFamily: 'ReadexPro_600SemiBold' }]}>{`${t.firstName} ${t.lastName}`.trim()}</Text>
            {!!scope && <Text style={caption}>{scope}</Text>}
            <CountsBlock counts={t.counts} />
          </Surface>
        );
      })}
    </>
  );
}
```

- [ ] **Step 2: Typecheck and look at it**

Run `pnpm run typecheck`. Expected: no errors.

In the browser:
- switch between the three periods
- a teacher with nothing shows the grey line
- check RTL, phone and desktop, light and dark

- [ ] **Step 3: Commit**

```bash
git add artifacts/mobile/app/manage-school/activity.tsx
git commit -m "App: school follow-up by week, month and semester"
```

---

### Task 9: `/manage-school/teacher/[id]`, one teacher

**Files:**
- Create: `artifacts/mobile/app/manage-school/teacher/[id].tsx`

**Interfaces:**
- Consumes: `getTeacherOverview`, `CountsBlock`, `ListCard`, `SegmentedControl`, `gradeLabel`, `subjectLabel`, `dateLocale` (`services/dateLabels.ts`).

- [ ] **Step 1: Write the screen**

```tsx
/**
 * One teacher, as their school's manager sees them (spec 2026-12-04-school-manager-design.md
 * §3.3): counts, classes (no students), and the live list of what reached students. The
 * rows do not open yet — opening freezes a copy for a review, which is PR 3.
 */
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { getTeacherOverview, type PublishedItem, type TeacherOverview } from '@/services/school';
import { SCHOOL_PERIODS, periodLabel } from '@/services/schoolFollowUp';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { gradeLabel, subjectLabel } from '@/services/classSubjects';
import { dateLocale } from '@/services/dateLabels';
import { SegmentedControl } from '@/components/generator/SegmentedControl';
import { CountsBlock, ListCard, ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { SPACE } from '@/constants/theme';

const KIND_AR: Record<PublishedItem['kind'], string> = { exam: 'امتحان', homework: 'واجب', material: 'مادة مشاركة', resource: 'مورد للصف' };
const KIND_EN: Record<PublishedItem['kind'], string> = { exam: 'Exam', homework: 'Homework', material: 'Shared material', resource: 'Class resource' };

export default function SchoolTeacherScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ManagerPage>{school => <Teacher schoolId={school.id} teacherId={String(id)} />}</ManagerPage>;
}

function Teacher({ schoolId, teacherId }: { schoolId: string; teacherId: string }) {
  const colors = useColors();
  const { ar, lang, row, body, caption, heading } = useManagerText();
  const [periodIdx, setPeriodIdx] = useState(0);
  const [data, setData] = useState<TeacherOverview | null>(null);
  const [error, setError] = useState('');
  const period = SCHOOL_PERIODS[periodIdx]!;

  useFocusEffect(useCallback(() => {
    let live = true;
    getTeacherOverview(schoolId, teacherId, period).then(d => { if (live) { setData(d); setError(''); } }, e => live && setError(schoolErrorMessage(e, lang)));
    return () => { live = false; };
  }, [schoolId, teacherId, period, lang]));

  const day = (iso: string) => new Date(iso).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'long', timeZone: 'Asia/Amman' });

  if (error) return <Text style={[body, { color: colors.destructive }]}>{error}</Text>;
  if (!data) return null;
  return (
    <>
      <Text style={heading}>{`${data.teacher.firstName} ${data.teacher.lastName}`.trim()}</Text>
      <SegmentedControl label={ar ? 'الفترة' : 'Period'} options={SCHOOL_PERIODS.map(p => periodLabel(p, lang))}
        index={periodIdx} onChange={setPeriodIdx} accent={colors.primary} />
      <CountsBlock counts={data.counts} />
      <View style={{ gap: SPACE.md }}>
        <Text style={heading}>{ar ? 'الصفوف' : 'Classes'}</Text>
        {data.classes.length === 0 ? <Text style={caption}>{ar ? 'لا صفوف بعد.' : 'No classes yet.'}</Text> : (
          <ListCard rows={data.classes.map(k => (
            <View key={k.id} style={{ gap: SPACE.xxs }}>
              <Text style={body}>{(ar && k.nameAr.trim()) || k.name}</Text>
              <Text style={caption}>{[gradeLabel(k.gradeId, lang), ...k.subjectIds.map(s => subjectLabel(s, lang))].filter(Boolean).join(' · ')}</Text>
            </View>
          ))} />
        )}
      </View>
      <View style={{ gap: SPACE.md }}>
        <Text style={heading}>{ar ? 'ما وصل إلى الطلاب' : 'What reached students'}</Text>
        {data.published.length === 0 ? <Text style={caption}>{ar ? 'لا شيء بعد.' : 'Nothing yet.'}</Text> : (
          <ListCard rows={data.published.map(p => (
            <View key={`${p.kind}:${p.id}`} style={{ flexDirection: row, gap: SPACE.sm, alignItems: 'center' }}>
              <View style={{ flex: 1, gap: SPACE.xxs }}>
                <Text numberOfLines={2} style={body}>{p.title}</Text>
                <Text style={caption}>{[(ar ? KIND_AR : KIND_EN)[p.kind], p.className, p.subjectId ? subjectLabel(p.subjectId, lang) : ''].filter(Boolean).join(' · ')}</Text>
              </View>
              <Text style={caption}>{day(p.at)}</Text>
            </View>
          ))} />
        )}
      </View>
    </>
  );
}
```

If `dateLocale` turns out to import react-native, that does not matter here: this is a screen, not a tested module.

- [ ] **Step 2: Typecheck and look at it**

Run `pnpm run typecheck`. Then in the browser:
- open a teacher from the overview
- classes show no students
- the list is newest first, with no draft
- a teacher removed in another tab: reloading shows «لم يُعثر على المطلوب.»
- check RTL, phone and desktop, light and dark

- [ ] **Step 3: Commit**

```bash
git add "artifacts/mobile/app/manage-school/teacher/[id].tsx"
git commit -m "App: one teacher's classes and what reached their students, for the manager"
```

---

### Task 10: The manager's Today card and desktop sidebar row

**Files:**
- Create: `artifacts/mobile/components/today/SchoolWaitingCard.tsx`
- Modify: `artifacts/mobile/components/today/PhoneToday.tsx` (directly above `<AcademyNextCard … />`)
- Modify: `artifacts/mobile/app/(tabs)/index.tsx` (`LessonWorkspace`: the first child of the main-column `ScrollView`, above `{/* Lesson + readiness */}`)
- Modify: `artifacts/mobile/components/ui/WebSidebar.tsx`

**Interfaces:**
- Consumes: `useMySchool` (`waiting`), `schoolWaitingLine`, `getMySchool`, `MY_SCHOOL_QUERY_KEY`.
- Produces: `SchoolWaitingCard({ entranceIndex?: number })`.

The card is self-contained and fetches its own data, like `AcademyNextCard`. It does not touch `useTodayLesson`, which is lesson logic, so phone and desktop share the one component.

- [ ] **Step 1: Write `SchoolWaitingCard.tsx`**

```tsx
/**
 * Today's «مدرستي» card for a school's manager — only while something waits for them
 * (spec 2026-12-04-school-manager-design.md §3 "Entry"). In PR 2 that is join requests;
 * PR 3 adds reviews to the same line (services/schoolFollowUp.ts). A teacher who does
 * not manage, or a manager with nothing waiting, sees nothing. Shared by the phone's
 * Today (PhoneToday) and the desktop workspace; it reads /school/me itself.
 */
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useMySchool } from '@/hooks/useMySchool';
import { schoolWaitingLine } from '@/services/schoolFollowUp';
import { Surface } from '@/components/ui/Surface';
import { Entrance } from '@/components/ui/Entrance';
import { IconTile } from '@/components/ui/IconTile';
import { PressableScale } from '@/components/ui/PressableScale';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';

export function SchoolWaitingCard({ entranceIndex }: { entranceIndex?: number }) {
  const colors = useColors();
  const { isRTL, lang } = useLanguage();
  const { user } = useAuth();
  const { data } = useMySchool(user?.role === 'teacher');
  const line = schoolWaitingLine(data?.waiting, lang === 'ar' ? 'ar' : 'en');
  if (!line) return null;
  const card = (
    <Surface style={styles.card}>
      <PressableScale onPress={() => router.push('/manage-school' as never)} accessibilityLabel={line}
        style={[styles.row, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <IconTile icon="people-outline" color={colors.primary} size={44} />
        <Text numberOfLines={2} style={[styles.title, { color: colors.foreground, textAlign: isRTL ? 'right' : 'left' }]}>{line}</Text>
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.md} color={colors.mutedForeground} />
      </PressableScale>
    </Surface>
  );
  return entranceIndex === undefined ? card : <Entrance index={entranceIndex}>{card}</Entrance>;
}

const styles = StyleSheet.create({
  card: { padding: SPACE.md },
  row: { alignItems: 'center', gap: SPACE.md, minHeight: 44 },
  title: { flex: 1, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body },
});
```

- [ ] **Step 2: Place it**

1. In `PhoneToday.tsx`, import it. Directly above `{/* «أكاديمية إقرأ»… */}`, add:

```tsx
          {/* «مدرستي»: what waits for a school's manager; nothing for anyone else. */}
          <SchoolWaitingCard entranceIndex={section++} />
```

2. In `app/(tabs)/index.tsx` `LessonWorkspace`, import it, and add `<SchoolWaitingCard />` as the first child of the main-column `ScrollView`.

- [ ] **Step 3: The sidebar row**

In `WebSidebar.tsx`, add the imports:
- `useQuery` from `@tanstack/react-query`
- `useAuth` from `@/context/AuthContext`
- `getMySchool`, `MY_SCHOOL_QUERY_KEY` from `@/services/school`
- `ICON` from `@/constants/icons`

Then add:

```tsx
/**
 * «إدارة المدرسة» for a school's manager (spec §3 "Entry": a desktop sidebar row). The
 * count is what waits — a manager on the web gets no push. Not a tab: no `nav-` tour
 * target, and react-query rather than useMySchool, because the rail is not a screen.
 */
function ManageSchoolLink({ active }: { active: boolean }) {
  const colors = useColors();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: MY_SCHOOL_QUERY_KEY, queryFn: getMySchool, enabled: user?.role === 'teacher', staleTime: 60_000 });
  if (!data?.school || !data.managesSchoolIds.includes(data.school.id)) return null;
  const waiting = data.waiting?.joinRequests ?? 0;
  return (
    <Pressable onPress={() => router.push('/manage-school' as never)} accessibilityRole="link"
      style={[styles.row, { backgroundColor: active ? colors.selected : 'transparent', borderRadius: colors.radius }]}>
      <Ionicons name="people-outline" size={ICON.lg} color={active ? colors.primary : colors.mutedForeground} />
      <Text style={[styles.label, { color: active ? colors.primary : colors.foreground, fontFamily: 'ReadexPro_500Medium' }]}>{t('manageSchoolTitle')}</Text>
      {waiting > 0 ? (
        <View style={[styles.badge, { backgroundColor: colors.destructive }]}><Text style={styles.badgeText}>{waiting}</Text></View>
      ) : null}
    </Pressable>
  );
}
```

Render it directly after the `entries…map(…)` block:

```tsx
      <ManageSchoolLink active={pathname.startsWith('/manage-school') || pathname === '/school-settings'} />
```

- [ ] **Step 3b: Run the mobile suite and typecheck**

Run `cd artifacts/mobile && pnpm test` (it prints nothing for minutes) and `pnpm run typecheck`.

Expected: all PASS. Pay attention to `iconSystem.test.ts`, because the new `<Ionicons size>` values use `ICON`.

- [ ] **Step 4: Look at it**

In the browser:
- As a manager with one waiting request: the card on the phone's Today (and on the desktop workspace) reads «مدرستي: طلب انضمام». Tapping it opens `/manage-school`. The desktop sidebar row shows the badge.
- After approving, the card is gone when you return to Today.
- A teacher who does not manage sees neither the card nor the row.
- Check light and dark, and RTL.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/today/SchoolWaitingCard.tsx artifacts/mobile/components/today/PhoneToday.tsx "artifacts/mobile/app/(tabs)/index.tsx" artifacts/mobile/components/ui/WebSidebar.tsx
git commit -m "App: the manager's «مدرستي» Today card and sidebar row, only when something waits"
```

---

### Task 11: Verify, log, open the PR

**Files:**
- Modify: `docs/status-log.md` (new entry at the TOP)
- Modify: `STATUS.md` only if one of its lines stops being true (none expected)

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

Expected: all pass. Record the counts, including the three new DB suites by name (`schoolOversight.db`, `schoolJoinPush.db`, and PR 1's two suites, still green).

- [ ] **Step 2: Write the log entry at the top of `docs/status-log.md`**

Title: «School managers, part 2: follow-up, the Today card and the join-request push».

The entry says:

- **What was built:**
  - `lib/schoolOversight.ts` and its two routes
  - `waiting` on `/school/me`
  - the push, with its window and night rule
  - the three `/manage-school` screens
  - the Today card and the sidebar row
- **Where the screens live:** they are not under `/school`, and the entry says why (the routeGating trap).
- **The two `systemDb` entries**, and why each one is there.
- **What was verified:**
  - the suites with their counts
  - the RLS-enforced parity tests
  - the serialised-body privacy test
  - which screens were checked by hand, in which modes
- **What was not built:**
  - no reviews, «أرسل للمدير» or opening an item (PR 3)
  - no tour or guide (PR 4)
  - no bell row
  - no «ما الجديد»
- **The open decisions**, as ruled.

- [ ] **Step 3: Commit, push, open the PR**

```bash
git add docs/status-log.md
git commit -m "Status log: school managers, part 2"
git push -u origin <branch>
```

Open a PR titled «School managers, part 2: follow up the school's teachers». Open it as a normal PR, not a draft: there is no migration, and the change reverts cleanly. The body covers:

- what it does
- the paths of the spec and of this plan
- the **«ما الجديد»** ruling: none in this PR. Only managers see anything, every manager is named by the platform admin, and the feature is announced to teachers with reviews in PR 3 (spec §4).
- the second `systemDb` entry (`lib/schoolJoinNotify.ts`), which goes past the spec's "only new entry", and why
- the `/manage-school` paths in place of the spec's `/school/…`
- the tests that were run, with their results

---

## Self-review notes

- **Spec coverage:**
  - §6 PR 2: `schoolOversight` (counts → Task 2; classes and published list → Task 3); the three screens → Tasks 7–9; the Today card → Task 10; the join-request push → Task 5.
  - §2 enforcement: 404 not 403, membership checked now, `systemDb`, assertions on the serialised body, RLS parity → Tasks 2–3.
  - §3 "Entry": Profile row repointed → Task 7; desktop sidebar row → Task 10.
  - Deferred on purpose: «بانتظار المراجعة», opening an item, reviews and notifications to teachers (PR 3); tour and guide (PR 4).
- **Names used across tasks:** `schoolActivity`, `teacherOverview`, `countsFor`, `liveClassesOf`, `teachersOf`, `managerIds`, `notifyManagersOfJoinRequest`, `SCHOOL_JOIN_SCREEN = "school-join-requests"`, `waiting.joinRequests`, `activityLine`, `schoolWaitingLine`, `ManagerPage`, `/manage-school`.
- **Checked against the code on this branch:**
  - PR 1's `routes/school.ts` (the `refuse`, `uuidParam` and `managedSchool` helpers, the `POST /school/join` outcomes, the 201 vs 200 split) and `schoolMembership.ts` (`managersOf`, `Q`)
  - `joinRequestNotify.ts` and `joinRequestText.ts` (`JOIN_REQUEST_PUSH_WINDOW_MINUTES`, `joinRequestPushes`, `joinRequestDelivery`), `pushWithin`, the `pushStub` and `startServer` env (`PUSH_QUIET_HOURS` off, `EXPO_PUSH_URL`), and `RLS_ENFORCE: "on"` as used in `homeworkSubmission.db.test.ts`
  - `rlsCoverage.test.ts`: `evaluations`, `class_groups` and `device_push_tokens` are PROTECTED; `homework`, `saved_materials`, `class_resources`, `teaching_plans`, `usage_minutes`, `users`, `school_staff` and `school_join_requests` are DEFERRED
  - the column names in `lib/db/src/schema` (evaluations, homework, savedMaterials, classResources, teachingPlans, usage, students)
  - `usageAreas.test.ts`'s "every top-level screen" check, `routeGating` `/school`, the `statusBar.test.ts` list, `SegmentedControl` props, and `gradeLabel`/`subjectLabel`
- **Assumptions to confirm while executing:**
  - `inArray` on the typed `status` column compiles. A fallback is given in Task 2.
  - `IconTile` accepts `size={44}` without `glyph` (`AcademyNextCard` does the same).
  - `attempts` takes an insert with only `evaluation_id` and `student_id`; every other column has a default.
  - Postgres sorts the Latin fixture names `Amal` < `Basma`, which is why the fixtures use Latin names.
