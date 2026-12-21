# School manager, PR 3: reviews implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to work through this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher in a school can send a saved material, a published exam, a homework, a Library item or a teaching plan to the school's manager with «أرسل للمدير». A manager can also open anything that reached students. Either way a frozen, sanitised copy is taken. The manager comments on it and approves it («معتمد»), the teacher is told, and the teacher can reply and sees a «معتمد» badge on their own list rows.

**Architecture:** Two new tables, `material_reviews` (the frozen copy) and `review_comments`, both RLS-**deferred** with an explicit grant to `iqraa_app`. Review reads and writes use plain `db` after an in-code membership check, as PR 1 does. The only cross-teacher reads are *loading a source row to copy it* and *its current version for the staleness banner*. They live in `lib/reviewSources.ts` on `systemDb`. Content is made safe by pure per-kind sanitisers in `lib/reviewSnapshot.ts`, which also assert that no forbidden key survives and cap the size. Pushes live in `lib/schoolReviewNotify.ts` (`systemDb`, because device tokens are other users' rows). Routes are added to the existing `routes/school.ts`. Mobile adds a service layer, a send sheet, a shared review thread, four screens, a Today-card line and a badge.

**Tech Stack:** Express + drizzle-orm (`artifacts/api-server`, `lib/db`), Expo Router / React Native (`artifacts/mobile`), `node --test`, Playwright (`e2e/`).

**Spec:** `docs/superpowers/specs/2026-12-04-school-manager-design.md`: §1 `material_reviews` and `review_comments`, §2 (privacy, sanitisers, leaving), §3.3–3.5, "Entry", "Notifications", §4 (teacher's side), §6 PR 3 and its e2e. PR 4 (manager tour, guide) is **out of scope**.

## Open decisions (rulings; the controller does not ask)

1. **A comment records its side.** `review_comments` gains `side text not null` (`'teacher' | 'manager'`), which the spec's column list lacks. Deriving it from `author_id` breaks when an account is deleted (`author_id` set null) and shows nothing about a manager who is also the review's teacher. Additive, so it costs nothing.
2. **A manager opening a published item freezes the copy straight away.** The spec says «أضف ملاحظة» or «اعتماد» freezes it. But the read-only view *before* that needs the content, which would be a third cross-user read of full content with its own sanitiser path. Opening takes the copy (origin `manager_opened`, status `pending`), reusing the newest review of that source when its `source_updated_at` still matches. A `manager_opened` review that is still `pending` is **not** in the inbox and **not** in the waiting count: only `teacher_sent` ones are. It joins the lists once it has a comment or an approval.
3. **Which items a manager may open** are the ones `schoolOversight.publishedBy` lists: an exam published or closed, a homework not archived, a saved material while its share link is live, a Library item added to a class. A teaching plan reaches no student, so a manager can read one **only if the teacher sent it**.
4. **What a teacher may send:** any of their own items that is not archived (a draft exam included). Sending is the teacher's own choice, and the spec's «never drafts» is about what a manager sees *automatically*.
5. **Sending again.** If the newest `teacher_sent` review of that source by that teacher has the same `source_updated_at`, return it (`created: false`) and send no push. Otherwise insert a new one and leave the earlier one as history. This stops a double-tap from filling the inbox and ringing twice.
6. **Status moves only forward:** a manager's comment moves `pending` to `commented`; an approval moves anything to `approved`; a teacher's reply never changes it. Approving an approved review changes nothing and sends no push.
7. **A manager cannot approve their own work** (403 «You cannot approve your own work»). The manager may still send it and may comment.
8. **A closed review.** When the review's teacher is no longer a member of the review's school (left, removed, moved, or the account deleted), the review is readable by the school's managers and by that teacher, labelled «معلم سابق». It takes **no comments and no approval** (409 «This review is closed»).
9. **Staleness is live.** `stale` compares the source's current version (`reviewSources.versionOf`) with `source_updated_at`. It is `null` when the teacher has left or the source is gone: no live read of a former member's work, which is the spec's rule.
10. **A source's version** is `updated_at`. For an exam it is the later of the exam's `updated_at` and its newest question's `updated_at`, so editing a question counts. A Library item added to a class has no `updated_at`, so `created_at` is used.
11. **A teaching plan's `notes`** are dropped from the snapshot. They are the owner's free text about their own class, and `lib/materialShare.ts` itself says such notes can name pupils. The other free-text fields are what the teacher chose to put in the plan.
12. **Free-form content is scrubbed, not rejected.** `content` of a saved material and a question's `body`/`expectedAnswer`/`rubric` are scrubbed of forbidden keys at any depth, because rejecting would turn an unrelated key called `audience` in an activity into «can't send». The structured parts the sanitisers build are checked with `assertSafe`, which throws, as a backstop against a future edit.
13. **Pushes.**
    - **To managers:** one per school per `JOIN_REQUEST_PUSH_WINDOW_MINUTES` (10). It uses the same earlier-rows tie-break as `schoolJoinNotify.ts`. It is silent at night (`joinRequestDelivery`), and the sender is never pushed.
    - **To the teacher:** every manager comment and every approval, silent at night, awaited with `pushWithin`.
14. **The «معتمد» badge** shows on the teacher's own saved-material, exam and teaching-plan rows only. «نسخة سابقة» replaces it when the row's own `updatedAt` is later than the approved review's `sourceUpdatedAt`.
15. **Screens.** Manager: `/manage-school/reviews` and `/manage-school/reviews/[id]`. Teacher: `/manager-notes` and `/manager-notes/[id]`. Both detail screens render the one component `components/school/ReviewThread.tsx`. `/manager-notes` is not under `/school` (see PR 2's ruling 1) and is not a manager screen, so any teacher in a school may open it.
16. **Viewers.** The spec says to draw copies "with the existing viewers". Those take tool-specific typed props, and a snapshot is stored as jsonb. `SnapshotView` draws an exam as numbered questions with their keys and every other kind as a structured outline (`outlineOf`). Task 8 step 1 checks whether `LessonPlanView` accepts a saved `lesson` content as-is and, only if it does, uses it for that type.
17. **«ما الجديد»:** one teacher entry, `school-review`, dated the merge day, naming «أرسل للمدير». It has no `toolId`: it is not a tool.

## Global Constraints

- **Migrations are additive** (no `DROP`, `RENAME`, `SET NOT NULL` on an existing column, type change). A new table must be classified in `lib/db/src/__tests__/rlsCoverage.test.ts`. A **DEFERRED** table needs `GRANT SELECT, INSERT, UPDATE, DELETE ON "<t>" TO iqraa_app;--> statement-breakpoint` appended by hand to the generated migration, as `0035_zippy_unus.sql` does.
- **404, never 403,** for a stranger, a review of another school, a teacher of another school or a non-member. The one 403 is ruling 7.
- **API errors are English strings.** Every new one gets an Arabic entry in `artifacts/mobile/services/schoolErrors.ts` `KNOWN_AR`, keyed `'status|message'`. `schoolErrors.test.ts` fails a message that is thrown but not mapped.
- **Never in a snapshot or a review response:** a student's id or name, a mark, an attempt, a completion, a submission, a share code, a join code, a roster or audience list, a teacher's email, a password, a class-group id. Tests assert on the serialised body.
- **`systemDb`** only in `lib/reviewSources.ts` and `lib/schoolReviewNotify.ts`. Both go in `lib/__tests__/systemDbFiles.test.ts` with a reason. Review reads and writes use plain `db` after `isManagerOf` or an owner check.
- **Pushes** are awaited with `pushWithin` **before** `res.json`, never after (CLAUDE.md «Work after `res.json` may never run on Cloud Run»).
- **Routes** stay in `routes/school.ts` under the existing path-scoped guard `router.use("/school", authMiddleware, requireRole(...TEACHER_ROLES))`. `mountOrder.test.ts` does not change.
- **Mobile.**
  - Tested modules live in `services/` with `.ts` import extensions, no `react-native`, and tests under `services/__tests__/`.
  - Colours come from `useColors()`, never `palette`. Icons come from the `ICON` scale. Targets are 44 pt, with `aria-*` state.
  - A modal with an input wraps its body in `KeyboardSafeView`. Text on a card uses `readableOn`.
  - Counted nouns use `arCountPhrase` with Latin digits. RTL first.
  - Every new route needs a `usageAreas.ts` mapping.
  - The product name in copy is **Iqrra**; the Arabic brand is «إقرأ».
- **Editing and git.** No `sed -i` or `perl -pi`; use the Edit tool. `git add` named paths only. Check `git diff --cached --stat` before each commit.
- **Before the PR:** `pnpm run typecheck`; api-server `pnpm build` then `pnpm test`; mobile `pnpm test`; the DB tests with `TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres`.
- **A new generator or list screen is not added.** The send button is added to existing screens only.

## File structure

**Create**

| Path | Responsibility |
| --- | --- |
| `lib/db/src/schema/schoolReviews.ts` | `material_reviews`, `review_comments` and their types |
| `lib/db/migrations/0036_*.sql` (name generated) | The tables, indexes, and the `iqraa_app` grants |
| `artifacts/api-server/src/lib/reviewSnapshot.ts` | Pure sanitisers per source kind, `scrubKeys`, `assertSafe`, `seal` |
| `artifacts/api-server/src/lib/reviewSources.ts` | `loadSource`, `versionOf` (`systemDb`) |
| `artifacts/api-server/src/lib/schoolReviews.ts` | Send, open, list, get, comment, approve (plain `db`) |
| `artifacts/api-server/src/lib/schoolReviewNotify.ts` | Manager and teacher pushes (`systemDb`) |
| `artifacts/api-server/src/modules/notifications/schoolReviewText.ts` | Push copy and `data.screen` values |
| `artifacts/api-server/src/lib/__tests__/reviewSnapshot.test.ts` | Sanitiser tests |
| `artifacts/api-server/src/modules/notifications/__tests__/schoolReviewText.test.ts` | Copy tests |
| `artifacts/api-server/src/routes/__tests__/schoolReviews.db.test.ts` | Send, comment, approve, staleness, privacy, leaving, RLS |
| `artifacts/api-server/src/routes/__tests__/schoolReviewPush.db.test.ts` | The pushes |
| `artifacts/mobile/services/schoolReviewView.ts` | Pure labels, `outlineOf`, `staleLine`, `badgeFor` |
| `artifacts/mobile/services/__tests__/schoolReviewView.test.ts` | Its tests |
| `artifacts/mobile/components/school/SendToManager.tsx` | The «أرسل للمدير» button and sheet |
| `artifacts/mobile/components/school/SnapshotView.tsx` | Draws a snapshot |
| `artifacts/mobile/components/school/ReviewThread.tsx` | The review screen body, shared by both detail screens |
| `artifacts/mobile/components/school/ReviewBadge.tsx` | The «معتمد» / «نسخة سابقة» chip |
| `artifacts/mobile/hooks/useMyReviews.ts` | The teacher's reviews, refetched on focus |
| `artifacts/mobile/app/manage-school/reviews/index.tsx` | The inbox (three tabs) |
| `artifacts/mobile/app/manage-school/reviews/[id].tsx` | A review, manager side |
| `artifacts/mobile/app/manager-notes/index.tsx` | «ملاحظات المدير», teacher side |
| `artifacts/mobile/app/manager-notes/[id].tsx` | A review, teacher side |
| `e2e/tests/school-review.spec.ts` | The spec's e2e |

**Modify**

| Path | Change |
| --- | --- |
| `lib/db/src/schema/index.ts` | `export * from "./schoolReviews";` |
| `lib/db/src/__tests__/rlsCoverage.test.ts` | Add both tables to `DEFERRED` |
| `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts` | Two entries |
| `artifacts/api-server/src/routes/school.ts` | Seven routes, `waiting.pendingReviews` |
| `artifacts/api-server/src/routes/__tests__/schoolManager.db.test.ts` | Any assertion on the exact shape of `waiting` |
| `artifacts/mobile/services/school.ts` | Types and calls |
| `artifacts/mobile/services/schoolFollowUp.ts` | `SchoolWaiting.pendingReviews`, `schoolWaitingLine` |
| `artifacts/mobile/services/schoolErrors.ts` | New messages |
| `artifacts/mobile/services/notificationDeepLink.ts` | Two screens |
| `artifacts/mobile/services/usageAreas.ts` | Two routes |
| `artifacts/mobile/services/whatsNew.ts`, `services/i18n.ts` | The entry and its two strings, ar and en |
| `artifacts/mobile/app/manage-school/index.tsx` | The «بانتظار المراجعة» row |
| `artifacts/mobile/app/manage-school/teacher/[id].tsx` | Published rows open a review; the teacher's reviews |
| `artifacts/mobile/app/my-school.tsx` | «ملاحظات المدير» row |
| `artifacts/mobile/components/ui/GeneratorResultActions.tsx` and three list/detail screens | The send button |
| `docs/status-log.md` | The PR 3 entry at the top |

---

### Task 1: The tables, the migration and the RLS classification

**Files:**
- Create: `lib/db/src/schema/schoolReviews.ts`
- Modify: `lib/db/src/schema/index.ts`, `lib/db/src/__tests__/rlsCoverage.test.ts`
- Create (generated, then edited): `lib/db/migrations/0036_*.sql`

**Interfaces:**
- Produces: `materialReviews`, `reviewComments`, and the types `ReviewSourceKind`, `ReviewOrigin`, `ReviewStatus`, `ReviewSide`, `MaterialReviewRow`, `ReviewCommentRow`, all exported from `@workspace/db`.

- [ ] **Step 1: Write the schema**

Create `lib/db/src/schema/schoolReviews.ts`:

```ts
import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { schools } from "./schools";
import { users } from "./users";

export type ReviewSourceKind = "evaluation" | "homework" | "saved_material" | "class_resource" | "teaching_plan";
export type ReviewOrigin = "teacher_sent" | "manager_opened";
export type ReviewStatus = "pending" | "commented" | "approved";
export type ReviewSide = "teacher" | "manager";

/**
 * The frozen copy a review is about (spec 2026-12-04-school-manager-design.md §1). Taken when
 * a teacher sends an item with «أرسل للمدير» or a manager opens something that reached
 * students; sanitised on write (api-server lib/reviewSnapshot.ts), so nothing here names a
 * student or carries a share or join code. A review belongs to the SCHOOL: when the teacher
 * leaves, it stays (read-only, «معلم سابق»), and `teacher_id` is set null if the account goes.
 * Sending an item again after editing it is a new row; the earlier one stays as history.
 * Deferred from row-level security like school_staff: reads are checked in code
 * (api-server lib/schoolReviews.ts) because a manager reads other teachers' reviews.
 */
export const materialReviews = pgTable(
  "material_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    schoolId: uuid("school_id").notNull().references(() => schools.id, { onDelete: "cascade" }),
    teacherId: uuid("teacher_id").references(() => users.id, { onDelete: "set null" }),
    sourceKind: text("source_kind").$type<ReviewSourceKind>().notNull(),
    sourceId: uuid("source_id").notNull(),
    /** The original's version (updated_at, or created_at) when it was copied; the staleness banner compares against it. */
    sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }).notNull(),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    title: text("title").notNull(),
    gradeId: text("grade_id").notNull().default(""),
    subjectId: text("subject_id").notNull().default(""),
    origin: text("origin").$type<ReviewOrigin>().notNull(),
    teacherNote: text("teacher_note").notNull().default(""),
    status: text("status").$type<ReviewStatus>().notNull().default("pending"),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [
    index("material_reviews_school_status_idx").on(t.schoolId, t.status, t.createdAt),
    index("material_reviews_teacher_idx").on(t.teacherId),
    index("material_reviews_source_idx").on(t.sourceKind, t.sourceId),
  ],
);

/** A note on a review, from the teacher or from a manager of the school. Plain text, length-capped by the route. */
export const reviewComments = pgTable(
  "review_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reviewId: uuid("review_id").notNull().references(() => materialReviews.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    /** Which side wrote it — kept, because `author_id` goes null with the account. */
    side: text("side").$type<ReviewSide>().notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [index("review_comments_review_idx").on(t.reviewId, t.createdAt)],
);

export type MaterialReviewRow = typeof materialReviews.$inferSelect;
export type ReviewCommentRow = typeof reviewComments.$inferSelect;
```

- [ ] **Step 2: Export it and classify the tables**

In `lib/db/src/schema/index.ts` add, after the `schoolStaff` export line:

```ts
export * from "./schoolReviews";
```

In `lib/db/src/__tests__/rlsCoverage.test.ts`, add `"material_reviews"` and `"review_comments"` to `DEFERRED`, in alphabetical position (`"material_reviews"` after `"manual_metrics"`, `"review_comments"` before `"saved_materials"`).

- [ ] **Step 3: Generate the migration, then append the grants**

Run: `pnpm --filter @workspace/db run generate`
Expected: one new file `lib/db/migrations/0036_<name>.sql` and an updated `meta/` snapshot and journal. Open the file. Its only statements must be two `CREATE TABLE`, their foreign keys and three-plus indexes: nothing destructive. Append, as the file's last lines (copy the `--> statement-breakpoint` form from `0035_zippy_unus.sql`):

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON "material_reviews" TO iqraa_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "review_comments" TO iqraa_app;
```

(The last line has no trailing breakpoint, the same as the other statements' last line in that file; check how 0035 ends and match it.)

- [ ] **Step 4: Run the DB tests**

Run: `cd lib/db && TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres RLS_TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres pnpm test`
Expected: PASS, including `rlsCoverage` (both tables on exactly one list) and the migration-applies test. If `rlsCoverage` skips (no `RLS_TEST_DATABASE_URL` recognised), read `rlsCoverage.test.ts` for the variable it wants and set that; do not claim it passed if it skipped.
Run: `pnpm run typecheck` from the repo root. Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add lib/db/src/schema/schoolReviews.ts lib/db/src/schema/index.ts lib/db/src/__tests__/rlsCoverage.test.ts lib/db/migrations
git diff --cached --stat
git commit -m "db: material_reviews and review_comments (school manager PR 3)"
```

---

### Task 2: The sanitisers

**Files:**
- Create: `artifacts/api-server/src/lib/reviewSnapshot.ts`
- Test: `artifacts/api-server/src/lib/__tests__/reviewSnapshot.test.ts`

**Interfaces:**
- Consumes: `redactOwnerNotes(content, formState)` and `copyableFormState(formState)` from `./materialShare.ts`; `ammanDay(at: Date): string` from `./dailyActivity.ts`.
- Produces (all pure):
  - `SNAPSHOT_MAX_BYTES = 1024 * 1024`
  - `class SnapshotError extends Error { code: "forbidden" | "too_large" }`
  - `scrubKeys(value: unknown): unknown`, `assertSafe(value: unknown): void`, `seal(s: Record<string, unknown>): Record<string, unknown>`
  - `evaluationSnapshot(ev: EvaluationInput, questions: QuestionInput[])`, `homeworkSnapshot(h: HomeworkInput)`, `savedMaterialSnapshot(m: SavedMaterialInput)`, `classResourceSnapshot(r: ClassResourceInput)`, `teachingPlanSnapshot(p: TeachingPlanInput)`. Each returns `Record<string, unknown>` already sealed.

- [ ] **Step 1: Write the failing tests**

Create `artifacts/api-server/src/lib/__tests__/reviewSnapshot.test.ts`:

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SNAPSHOT_MAX_BYTES, SnapshotError, assertSafe, classResourceSnapshot, evaluationSnapshot, homeworkSnapshot,
  savedMaterialSnapshot, scrubKeys, seal, teachingPlanSnapshot,
} from "../reviewSnapshot.ts";

const text = (v: unknown) => JSON.stringify(v);
/** Everything a snapshot must never carry, as values AND as keys. */
const LEAKS = ["SHARECODE-1", "JOINCODE-2", "student-uuid-3", "طالبة_سرية", "a@example.test", "class-uuid-4"];

describe("scrubKeys and assertSafe", () => {
  it("removes forbidden keys at any depth and keeps the rest", () => {
    const out = scrubKeys({ a: 1, shareCode: "x", b: [{ studentId: "s", keep: "ok", nested: { email: "e", fine: true } }] });
    assert.deepEqual(out, { a: 1, b: [{ keep: "ok", nested: { fine: true } }] });
  });
  it("assertSafe throws on a forbidden key and passes a clean value", () => {
    assert.throws(() => assertSafe({ ok: { joinCode: "x" } }), (e: unknown) => e instanceof SnapshotError && e.code === "forbidden");
    assert.doesNotThrow(() => assertSafe({ ok: [{ title: "t" }] }));
  });
  it("seal refuses a snapshot over the cap", () => {
    assert.throws(() => seal({ big: "x".repeat(SNAPSHOT_MAX_BYTES + 1) }), (e: unknown) => e instanceof SnapshotError && e.code === "too_large");
  });
});

describe("evaluationSnapshot", () => {
  const ev = { title: "Quiz", titleAr: "اختبار الوحدة", gradeId: "grade-10", subjectId: "mathematics", difficulty: "standard", language: "ar", totalMarks: "20.00", timeLimitMin: 40, targetQuestionCount: 2 };
  const q = (i: number) => ({
    orderIndex: i, type: "multiple_choice", marks: "2.00", competencyKey: "knowing", skill: null, difficulty: "standard", workedSteps: null,
    body: { prompt: `سؤال ${i}`, options: ["أ", "ب"], studentId: "student-uuid-3" },
    expectedAnswer: { value: "أ", shareCode: "SHARECODE-1" }, rubric: null,
  });
  it("keeps the questions and their keys, in order, and drops what carries a student or a code", () => {
    const s = evaluationSnapshot(ev, [q(1), q(0)]);
    const qs = s.questions as { body: { prompt: string }; expectedAnswer: { value: string } }[];
    assert.deepEqual(qs.map(x => x.body.prompt), ["سؤال 0", "سؤال 1"]);
    assert.equal(qs[0]!.expectedAnswer.value, "أ");
    assert.equal(s.title, "اختبار الوحدة");
    for (const leak of LEAKS) assert.ok(!text(s).includes(leak), leak);
  });
  it("never carries the exam's own codes, class or generation parameters even if the input does", () => {
    const dirty = { ...ev, shareCode: "SHARECODE-1", classGroupId: "class-uuid-4", generationParams: { a: 1 } } as typeof ev;
    const s = evaluationSnapshot(dirty, [q(0)]);
    for (const leak of LEAKS) assert.ok(!text(s).includes(leak), leak);
    assert.ok(!("generationParams" in s));
  });
});

describe("homeworkSnapshot", () => {
  it("keeps title, instructions, the due day in Amman and the resources, never a material id or class", () => {
    const s = homeworkSnapshot({
      title: "واجب", instructions: "حل التمارين", dueAt: new Date("2026-12-10T20:59:59.999Z"), requiresSubmission: true,
      resources: [
        { kind: "library", source: "yt", nativeId: "n1", title: "فيديو", mediaKind: "video", url: "https://x.test/v", thumbnailUrl: null },
        { kind: "material", materialId: "class-uuid-4", title: "ورقة", type: "worksheet" },
        { kind: "game", lessonId: "l1", game: "memory", title: "لعبة" },
      ],
    });
    assert.equal(s.dueDate, "2026-12-10");
    assert.equal(s.requiresSubmission, true);
    assert.equal((s.resources as unknown[]).length, 3);
    assert.ok(!text(s).includes("class-uuid-4"));
    assert.ok(!text(s).includes("materialId"));
  });
});

describe("savedMaterialSnapshot", () => {
  it("redacts the owner's quoted notes, keeps picker state only, and drops the share link", () => {
    const s = savedMaterialSnapshot({
      type: "lesson", title: "الجذور", subject: "Mathematics", grade: "10", topic: "الجذور", language: "ar",
      content: { intro: "ملاحظات خاصة عن ريم ثم نص الدرس", shareCode: "SHARECODE-1", audience: { x: 1 } },
      formState: { notes: "ملاحظات خاصة عن ريم", gradeIdx: 0, additionalContext: "طالبة_سرية" },
      shareCode: "SHARECODE-1",
    } as never);
    assert.ok(!text(s).includes("ملاحظات خاصة عن ريم"));
    assert.ok(!text(s).includes("طالبة_سرية"));
    assert.ok(!text(s).includes("SHARECODE-1"));
    assert.deepEqual(s.formState, { gradeIdx: 0 });
    assert.equal(s.type, "lesson");
  });
});

describe("classResourceSnapshot and teachingPlanSnapshot", () => {
  it("a class resource keeps what was added, not the class", () => {
    const s = classResourceSnapshot({ kind: "library", librarySource: "yt", title: "فيديو", mediaKind: "video", url: "https://x.test/v", thumbnailUrl: null, classGroupId: "class-uuid-4" } as never);
    assert.equal(s.title, "فيديو");
    assert.ok(!text(s).includes("class-uuid-4"));
  });
  it("a teaching plan keeps its schedule and drops the owner's notes", () => {
    const s = teachingPlanSnapshot({
      title: "خطة الفصل", schoolName: "مدرسة", grades: "العاشر", subjectId: "mathematics", topics: "", date: "", time: "",
      notes: "ملاحظة عن طالبة_سرية", entries: [{ lessonId: "l1", date: "2026-12-10" }, { lessonId: 5, date: "x" }] as never,
    });
    assert.ok(!text(s).includes("طالبة_سرية"));
    assert.deepEqual(s.entries, [{ lessonId: "l1", date: "2026-12-10" }]);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd artifacts/api-server && node --test src/lib/__tests__/reviewSnapshot.test.ts`
Expected: FAIL with "Cannot find module '../reviewSnapshot.ts'". (If the runner needs a loader flag, copy the invocation from `package.json`'s `test` script.)

- [ ] **Step 3: Write the implementation**

Create `artifacts/api-server/src/lib/reviewSnapshot.ts`:

```ts
/**
 * The frozen copy a school review is about (spec 2026-12-04-school-manager-design.md §2
 * "Snapshots are sanitised on write"). One pure function per source kind. Each BUILDS the
 * snapshot from an allow-list of fields, so a column added to a table later is not copied
 * until someone adds it here; free-form content (a material's `content`, a question's
 * `body`) is scrubbed of forbidden keys at any depth; and `seal` then asserts that no
 * forbidden key survived and that the whole is under the size cap. Pure: the rows are
 * read by lib/reviewSources.ts, the copy is written by lib/schoolReviews.ts.
 */
import { ammanDay } from "./dailyActivity.ts";
import { copyableFormState, redactOwnerNotes } from "./materialShare.ts";

export const SNAPSHOT_MAX_BYTES = 1024 * 1024;

export class SnapshotError extends Error {
  constructor(public readonly code: "forbidden" | "too_large", message: string) {
    super(message);
  }
}

/** Keys that identify a student, a code, or an account — whatever else a content blob contains. */
const FORBIDDEN =
  /^(share_?code|share_?code_?expires_?at|join_?code|login_?code|student_?ids?|students|roster|audience|attempts?|attempt_?ids?|completions?|submissions?|email|password|password_?hash|class_?group_?id|teacher_?id|user_?id)$/i;

export function scrubKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrubKeys);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).filter(([k]) => !FORBIDDEN.test(k)).map(([k, v]) => [k, scrubKeys(v)]));
  }
  return value;
}

export function assertSafe(value: unknown, path = "$"): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertSafe(v, `${path}[${i}]`));
    return;
  }
  if (typeof value === "object" && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN.test(k)) throw new SnapshotError("forbidden", `snapshot carries «${k}» at ${path}`);
      assertSafe(v, `${path}.${k}`);
    }
  }
}

export function seal(snapshot: Record<string, unknown>): Record<string, unknown> {
  assertSafe(snapshot);
  if (Buffer.byteLength(JSON.stringify(snapshot), "utf8") > SNAPSHOT_MAX_BYTES) {
    throw new SnapshotError("too_large", "snapshot is too large");
  }
  return snapshot;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);

export interface EvaluationInput {
  title: string; titleAr: string; gradeId: string; subjectId: string; difficulty: string; language: string;
  totalMarks: string; timeLimitMin: number | null; targetQuestionCount: number;
}
export interface QuestionInput {
  orderIndex: number; type: string; body: unknown; expectedAnswer: unknown; rubric: unknown; marks: string;
  competencyKey: string; skill: string | null; difficulty: string; workedSteps: string[] | null;
}

export function evaluationSnapshot(ev: EvaluationInput, questions: QuestionInput[]): Record<string, unknown> {
  return seal({
    kind: "evaluation",
    title: ev.titleAr.trim() || ev.title,
    gradeId: ev.gradeId,
    subjectId: ev.subjectId,
    difficulty: ev.difficulty,
    language: ev.language,
    totalMarks: ev.totalMarks,
    timeLimitMin: ev.timeLimitMin,
    questions: [...questions]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map(q => ({
        type: q.type,
        marks: q.marks,
        competencyKey: q.competencyKey,
        skill: q.skill,
        difficulty: q.difficulty,
        body: scrubKeys(q.body),
        expectedAnswer: scrubKeys(q.expectedAnswer),
        rubric: scrubKeys(q.rubric),
        workedSteps: q.workedSteps,
      })),
  });
}

export interface HomeworkInput {
  title: string; instructions: string; dueAt: Date; requiresSubmission: boolean; resources: unknown[];
}

function homeworkResource(r: unknown): Record<string, unknown> | null {
  if (typeof r !== "object" || r === null) return null;
  const o = r as Record<string, unknown>;
  // `materialId` is deliberately not kept: a manager reads the copy, never the teacher's file.
  if (o.kind === "library") return { kind: "library", source: str(o.source), title: str(o.title), mediaKind: str(o.mediaKind), url: strOrNull(o.url), thumbnailUrl: strOrNull(o.thumbnailUrl) };
  if (o.kind === "material") return { kind: "material", title: str(o.title), type: str(o.type) };
  if (o.kind === "game") return { kind: "game", title: str(o.title), game: str(o.game), lessonId: str(o.lessonId) };
  return null;
}

export function homeworkSnapshot(h: HomeworkInput): Record<string, unknown> {
  return seal({
    kind: "homework",
    title: h.title,
    instructions: h.instructions,
    dueDate: ammanDay(h.dueAt),
    requiresSubmission: h.requiresSubmission,
    resources: h.resources.map(homeworkResource).filter((r): r is Record<string, unknown> => r !== null),
  });
}

export interface SavedMaterialInput {
  type: string; title: string; subject: string; grade: string; topic: string; language: string; content: unknown; formState: unknown;
}

export function savedMaterialSnapshot(m: SavedMaterialInput): Record<string, unknown> {
  return seal({
    kind: "saved_material",
    type: m.type,
    title: m.title,
    subject: m.subject,
    grade: m.grade,
    topic: m.topic,
    language: m.language,
    content: scrubKeys(redactOwnerNotes(m.content, m.formState)),
    formState: copyableFormState(m.formState),
  });
}

export interface ClassResourceInput {
  kind: string; librarySource: string | null; title: string; mediaKind: string; url: string | null; thumbnailUrl: string | null;
}

export function classResourceSnapshot(r: ClassResourceInput): Record<string, unknown> {
  return seal({
    kind: "class_resource",
    resourceKind: r.kind,
    librarySource: r.librarySource,
    title: r.title,
    mediaKind: r.mediaKind,
    url: r.url,
    thumbnailUrl: r.thumbnailUrl,
  });
}

export interface TeachingPlanInput {
  title: string; schoolName: string; grades: string; subjectId: string; topics: string; date: string; time: string;
  notes: string; entries: unknown;
}

export function teachingPlanSnapshot(p: TeachingPlanInput): Record<string, unknown> {
  const entries = Array.isArray(p.entries)
    ? p.entries.filter((e): e is { lessonId: string; date: string } =>
        typeof e === "object" && e !== null && typeof (e as { lessonId?: unknown }).lessonId === "string" && typeof (e as { date?: unknown }).date === "string")
        .map(e => ({ lessonId: e.lessonId, date: e.date }))
    : [];
  // `notes` is the owner's free text about their own class (it can name a pupil) — ruling 11, not copied.
  return seal({
    kind: "teaching_plan",
    title: p.title,
    schoolName: p.schoolName,
    grades: p.grades,
    subjectId: p.subjectId,
    topics: p.topics,
    date: p.date,
    time: p.time,
    entries,
  });
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `cd artifacts/api-server && node --test src/lib/__tests__/reviewSnapshot.test.ts`
Expected: PASS, all tests.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/lib/reviewSnapshot.ts artifacts/api-server/src/lib/__tests__/reviewSnapshot.test.ts
git commit -m "api: review snapshot sanitisers, one per source kind"
```

---

### Task 3: Loading sources, sending, and the teacher's side of the API

**Files:**
- Create: `artifacts/api-server/src/lib/reviewSources.ts`, `artifacts/api-server/src/lib/schoolReviews.ts`
- Modify: `artifacts/api-server/src/routes/school.ts`, `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts`
- Test: `artifacts/api-server/src/routes/__tests__/schoolReviews.db.test.ts`

**Interfaces:**
- Consumes: Task 2's sanitisers; `isManagerOf(userId, schoolId)` and `SchoolRuleError(status, message)` from `./schoolMembership.ts`.
- Produces (from `reviewSources.ts`):
  - `SOURCE_KINDS`, `isSourceKind(v: unknown): v is ReviewSourceKind`
  - `type LoadAs = { as: "owner"; userId: string } | { as: "manager"; teacherId: string }`
  - `interface LoadedSource { teacherId: string; title: string; gradeId: string; subjectId: string; version: Date; snapshot: () => Record<string, unknown> }`
  - `loadSource(kind, id, as): Promise<LoadedSource | null>` and `versionOf(kind, id): Promise<Date | null>`
- Produces (from `schoolReviews.ts`):
  - `COMMENT_MAX = 2000`, `NOTE_MAX = 1000`
  - `interface ReviewSummary { id; sourceKind; sourceId; title; gradeId; subjectId; origin; status; teacherNote; teacherId: string | null; teacherName: string; formerTeacher: boolean; createdAt: string; sourceUpdatedAt: string; approvedAt: string | null; commentCount: number }`
  - `interface ReviewComment { id; side; authorName: string; body: string; createdAt: string }`
  - `interface ReviewDetail extends ReviewSummary { snapshot: Record<string, unknown>; comments: ReviewComment[]; stale: boolean | null; viewer: "manager" | "teacher"; canComment: boolean; canApprove: boolean }`
  - `sendForReview(userId, input: { kind: unknown; sourceId: unknown; note: unknown }): Promise<{ review: ReviewSummary; created: boolean }>`
  - `listMine(userId): Promise<ReviewSummary[]>`
  - `getReview(userId, reviewId): Promise<ReviewDetail | null>`
  - `addComment(userId, reviewId, body: unknown): Promise<{ comment: ReviewComment; review: ReviewSummary; side: "teacher" | "manager" } | null>`

- [ ] **Step 1: Write `reviewSources.ts`**

Create `artifacts/api-server/src/lib/reviewSources.ts`:

```ts
/**
 * Reads the ORIGINAL a review is about — a teacher's own row, which row-level security
 * hides from every other user, so this file is on the systemDb allowlist
 * (lib/__tests__/systemDbFiles.test.ts). Two reads only: `loadSource` (to take a frozen
 * copy) and `versionOf` (the staleness banner). Everything else about a review reads plain
 * `db` in lib/schoolReviews.ts.
 *
 * `as: "owner"` is a teacher sending their own item: the row must be theirs and not
 * archived. `as: "manager"` is a manager opening something: the row must be the named
 * teacher's AND have reached students, by the same rules lib/schoolOversight.ts lists
 * (an exam published or closed, a homework not archived, a material while its share link is
 * live, a Library item added to a class). A teaching plan reaches no student, so a manager
 * can never open one this way.
 */
import { systemDb as db, classGroups, classResources, evaluationQuestions, evaluations, homework, savedMaterials, teachingPlans } from "@workspace/db";
import type { ReviewSourceKind } from "@workspace/db";
import { and, asc, eq, inArray, isNotNull, isNull, max } from "drizzle-orm";
import {
  classResourceSnapshot, evaluationSnapshot, homeworkSnapshot, savedMaterialSnapshot, teachingPlanSnapshot,
} from "./reviewSnapshot.ts";

export const SOURCE_KINDS = ["evaluation", "homework", "saved_material", "class_resource", "teaching_plan"] as const;
export function isSourceKind(v: unknown): v is ReviewSourceKind {
  return typeof v === "string" && (SOURCE_KINDS as readonly string[]).includes(v);
}

export type LoadAs = { as: "owner"; userId: string } | { as: "manager"; teacherId: string };

export interface LoadedSource {
  teacherId: string;
  title: string;
  gradeId: string;
  subjectId: string;
  version: Date;
  snapshot: () => Record<string, unknown>;
}

/** Who must own the row, and whether it must also have reached students. `null` = no check (versionOf). */
type Filter = { owner: string; reached: boolean } | null;
const filterOf = (as: LoadAs): Filter => (as.as === "owner" ? { owner: as.userId, reached: false } : { owner: as.teacherId, reached: true });
const later = (a: Date, b: Date | null | undefined) => (b && b.getTime() > a.getTime() ? b : a);

async function read(kind: ReviewSourceKind, id: string, f: Filter): Promise<LoadedSource | null> {
  switch (kind) {
    case "evaluation": {
      const [ev] = await db.select().from(evaluations).where(and(
        eq(evaluations.id, id),
        f ? eq(evaluations.teacherId, f.owner) : undefined,
        f && !f.reached ? isNull(evaluations.archivedAt) : undefined,
        f?.reached ? inArray(evaluations.status, ["published", "closed"]) : undefined,
      )).limit(1);
      if (!ev) return null;
      const [{ newest } = { newest: null }] = await db.select({ newest: max(evaluationQuestions.updatedAt) }).from(evaluationQuestions).where(eq(evaluationQuestions.evaluationId, id));
      return {
        teacherId: ev.teacherId, title: ev.titleAr.trim() || ev.title, gradeId: ev.gradeId, subjectId: ev.subjectId,
        version: later(ev.updatedAt, newest),
        snapshot: () => ({}), // replaced by loadSource, which reads the questions; versionOf never builds a copy
      };
    }
    case "homework": {
      const [row] = await db.select({ h: homework, gradeId: classGroups.gradeId, subjectId: classGroups.subjectId })
        .from(homework).innerJoin(classGroups, eq(classGroups.id, homework.classGroupId))
        .where(and(eq(homework.id, id), f ? eq(homework.teacherId, f.owner) : undefined, f ? isNull(homework.archivedAt) : undefined)).limit(1);
      if (!row) return null;
      return {
        teacherId: row.h.teacherId, title: row.h.title, gradeId: row.gradeId, subjectId: row.subjectId, version: row.h.updatedAt,
        snapshot: () => homeworkSnapshot({ title: row.h.title, instructions: row.h.instructions, dueAt: row.h.dueAt, requiresSubmission: row.h.requiresSubmission, resources: row.h.resources }),
      };
    }
    case "saved_material": {
      const [m] = await db.select().from(savedMaterials).where(and(
        eq(savedMaterials.id, id),
        f ? eq(savedMaterials.userId, f.owner) : undefined,
        f?.reached ? and(isNotNull(savedMaterials.shareCode), isNotNull(savedMaterials.sharedAt)) : undefined,
      )).limit(1);
      if (!m) return null;
      return { teacherId: m.userId, title: m.title, gradeId: m.grade, subjectId: m.subject, version: m.updatedAt, snapshot: () => savedMaterialSnapshot(m) };
    }
    case "class_resource": {
      const [row] = await db.select({ r: classResources, gradeId: classGroups.gradeId, subjectId: classGroups.subjectId })
        .from(classResources).innerJoin(classGroups, eq(classGroups.id, classResources.classGroupId))
        .where(and(eq(classResources.id, id), f ? eq(classResources.teacherId, f.owner) : undefined)).limit(1);
      if (!row) return null;
      return { teacherId: row.r.teacherId, title: row.r.title, gradeId: row.gradeId, subjectId: row.subjectId, version: row.r.createdAt, snapshot: () => classResourceSnapshot(row.r) };
    }
    case "teaching_plan": {
      if (f?.reached) return null; // reaches no student: a manager reads one only if the teacher sent it
      const [p] = await db.select().from(teachingPlans).where(and(eq(teachingPlans.id, id), f ? eq(teachingPlans.teacherId, f.owner) : undefined, f ? isNull(teachingPlans.archivedAt) : undefined)).limit(1);
      if (!p) return null;
      return { teacherId: p.teacherId, title: p.title, gradeId: p.grades, subjectId: p.subjectId, version: p.updatedAt, snapshot: () => teachingPlanSnapshot(p) };
    }
  }
}

export async function loadSource(kind: ReviewSourceKind, id: string, as: LoadAs): Promise<LoadedSource | null> {
  const src = await read(kind, id, filterOf(as));
  if (!src || kind !== "evaluation") return src;
  // An exam's copy needs its questions; read them only when a copy is really being taken.
  const [ev] = await db.select().from(evaluations).where(eq(evaluations.id, id)).limit(1);
  const questions = await db.select().from(evaluationQuestions)
    .where(and(eq(evaluationQuestions.evaluationId, id), isNull(evaluationQuestions.deletedAt))).orderBy(asc(evaluationQuestions.orderIndex));
  return { ...src, snapshot: () => evaluationSnapshot(ev!, questions) };
}

/** The original's current version, or null when it is gone. No ownership check: the caller has already decided the teacher is a member. */
export async function versionOf(kind: ReviewSourceKind, id: string): Promise<Date | null> {
  return (await read(kind, id, null))?.version ?? null;
}
```

The exam's `snapshot` in `read()` is a stub on purpose: building an exam copy needs its questions, and `versionOf` never builds one. `loadSource` replaces the stub after reading them.

- [ ] **Step 2: Write `schoolReviews.ts`**

Create `artifacts/api-server/src/lib/schoolReviews.ts`:

```ts
/**
 * School reviews: a teacher sends an item to the school's manager, or a manager opens
 * something that reached students, and a frozen, sanitised copy is taken
 * (spec 2026-12-04-school-manager-design.md §1–§4). Plain `db`: material_reviews and
 * review_comments are RLS-deferred, so access is decided HERE — a manager of the review's
 * school (isManagerOf, now), or the review's own teacher, and nobody else (404). The only
 * reads of someone else's original are in lib/reviewSources.ts.
 */
import { db, materialReviews, reviewComments, users } from "@workspace/db";
import type { MaterialReviewRow, ReviewOrigin, ReviewSide, ReviewSourceKind, ReviewStatus } from "@workspace/db";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { SchoolRuleError, isManagerOf } from "./schoolMembership.ts";
import { SnapshotError } from "./reviewSnapshot.ts";
import { isSourceKind, loadSource, versionOf } from "./reviewSources.ts";

export const COMMENT_MAX = 2000;
export const NOTE_MAX = 1000;
const LIST_LIMIT = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ReviewSummary {
  id: string;
  sourceKind: ReviewSourceKind;
  sourceId: string;
  title: string;
  gradeId: string;
  subjectId: string;
  origin: ReviewOrigin;
  status: ReviewStatus;
  teacherNote: string;
  teacherId: string | null;
  teacherName: string;
  /** The teacher is no longer a member of the review's school (left, removed, moved, or the account is gone). */
  formerTeacher: boolean;
  createdAt: string;
  sourceUpdatedAt: string;
  approvedAt: string | null;
  commentCount: number;
}
export interface ReviewComment { id: string; side: ReviewSide; authorName: string; body: string; createdAt: string }
export interface ReviewDetail extends ReviewSummary {
  snapshot: Record<string, unknown>;
  comments: ReviewComment[];
  /** The original changed after this copy was taken; null when it cannot be told (teacher gone, original gone). */
  stale: boolean | null;
  viewer: "manager" | "teacher";
  canComment: boolean;
  canApprove: boolean;
}

const fullName = (first: string | null, last: string | null) => `${first ?? ""} ${last ?? ""}`.trim();

type SummaryRow = { r: MaterialReviewRow; first: string | null; last: string | null; memberOf: string | null; comments: number };
const summaryOf = (x: SummaryRow): ReviewSummary => ({
  id: x.r.id, sourceKind: x.r.sourceKind, sourceId: x.r.sourceId, title: x.r.title, gradeId: x.r.gradeId, subjectId: x.r.subjectId,
  origin: x.r.origin, status: x.r.status, teacherNote: x.r.teacherNote, teacherId: x.r.teacherId,
  teacherName: fullName(x.first, x.last), formerTeacher: x.r.teacherId === null || x.memberOf !== x.r.schoolId,
  createdAt: x.r.createdAt.toISOString(), sourceUpdatedAt: x.r.sourceUpdatedAt.toISOString(),
  approvedAt: x.r.approvedAt?.toISOString() ?? null, commentCount: x.comments,
});

async function summaries(where: SQL | undefined): Promise<SummaryRow[]> {
  return db
    .select({
      r: materialReviews, first: users.firstName, last: users.lastName, memberOf: users.schoolId,
      comments: sql<number>`(select count(*)::int from review_comments c where c.review_id = ${materialReviews.id})`,
    })
    .from(materialReviews).leftJoin(users, eq(users.id, materialReviews.teacherId))
    .where(where).orderBy(desc(materialReviews.createdAt)).limit(LIST_LIMIT);
}

const one = async (id: string) => (await summaries(eq(materialReviews.id, id)))[0] ?? null;

function parseSource(kind: unknown, sourceId: unknown): { kind: ReviewSourceKind; sourceId: string } {
  if (!isSourceKind(kind) || typeof sourceId !== "string" || !UUID.test(sourceId)) throw new SchoolRuleError(400, "kind and sourceId are required");
  return { kind, sourceId };
}

async function build(src: { snapshot: () => Record<string, unknown> }): Promise<Record<string, unknown>> {
  try {
    return src.snapshot();
  } catch (err) {
    if (err instanceof SnapshotError && err.code === "too_large") throw new SchoolRuleError(422, "This item is too large to send");
    throw err;
  }
}

/** A teacher sends one of their own items to their school's manager. A same-version resend returns the existing review (ruling 5). */
export async function sendForReview(userId: string, input: { kind: unknown; sourceId: unknown; note: unknown }): Promise<{ review: ReviewSummary; created: boolean }> {
  const { kind, sourceId } = parseSource(input.kind, input.sourceId);
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > NOTE_MAX) throw new SchoolRuleError(400, "Write a comment of up to 2000 characters");
  const [me] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, userId)).limit(1);
  if (!me?.schoolId) throw new SchoolRuleError(409, "You are not in a school");
  const src = await loadSource(kind, sourceId, { as: "owner", userId });
  if (!src) throw new SchoolRuleError(404, "Not found");

  const [latest] = await db.select().from(materialReviews).where(and(
    eq(materialReviews.schoolId, me.schoolId), eq(materialReviews.teacherId, userId),
    eq(materialReviews.sourceKind, kind), eq(materialReviews.sourceId, sourceId), eq(materialReviews.origin, "teacher_sent"),
  )).orderBy(desc(materialReviews.createdAt)).limit(1);
  if (latest && latest.sourceUpdatedAt.getTime() === src.version.getTime()) {
    return { review: summaryOf((await one(latest.id))!), created: false };
  }
  const snapshot = await build(src);
  const [row] = await db.insert(materialReviews).values({
    schoolId: me.schoolId, teacherId: userId, sourceKind: kind, sourceId, sourceUpdatedAt: src.version, snapshot,
    title: src.title, gradeId: src.gradeId, subjectId: src.subjectId, origin: "teacher_sent", teacherNote: note,
  }).returning({ id: materialReviews.id });
  return { review: summaryOf((await one(row!.id))!), created: true };
}

export async function listMine(userId: string): Promise<ReviewSummary[]> {
  return (await summaries(eq(materialReviews.teacherId, userId))).map(summaryOf);
}

/** A review, if the caller is a manager of its school now or its own teacher; otherwise null (the route's 404). */
async function reviewFor(userId: string, reviewId: string): Promise<{ row: MaterialReviewRow; viewer: "manager" | "teacher" } | null> {
  if (!UUID.test(reviewId)) return null;
  const [row] = await db.select().from(materialReviews).where(eq(materialReviews.id, reviewId)).limit(1);
  if (!row) return null;
  if (await isManagerOf(userId, row.schoolId)) return { row, viewer: "manager" };
  if (row.teacherId === userId) return { row, viewer: "teacher" };
  return null;
}

/** Is the review's teacher still a member of the review's school? Closed reviews take no comment or approval (ruling 8). */
async function isOpen(row: MaterialReviewRow): Promise<boolean> {
  if (!row.teacherId) return false;
  const [t] = await db.select({ schoolId: users.schoolId }).from(users).where(eq(users.id, row.teacherId)).limit(1);
  return t?.schoolId === row.schoolId;
}

export async function getReview(userId: string, reviewId: string): Promise<ReviewDetail | null> {
  const ref = await reviewFor(userId, reviewId);
  if (!ref) return null;
  const { row, viewer } = ref;
  const summary = summaryOf((await one(row.id))!);
  const open = await isOpen(row);
  const comments = await db
    .select({ c: reviewComments, first: users.firstName, last: users.lastName })
    .from(reviewComments).leftJoin(users, eq(users.id, reviewComments.authorId))
    .where(eq(reviewComments.reviewId, row.id)).orderBy(asc(reviewComments.createdAt));
  let stale: boolean | null = null;
  if (open) {
    const current = await versionOf(row.sourceKind, row.sourceId);
    stale = current ? current.getTime() !== row.sourceUpdatedAt.getTime() : null;
  }
  return {
    ...summary,
    snapshot: row.snapshot,
    comments: comments.map(x => ({ id: x.c.id, side: x.c.side, authorName: fullName(x.first, x.last), body: x.c.body, createdAt: x.c.createdAt.toISOString() })),
    stale, viewer,
    canComment: open,
    canApprove: viewer === "manager" && open && row.teacherId !== userId && row.status !== "approved",
  };
}

export async function addComment(userId: string, reviewId: string, body: unknown): Promise<{ comment: ReviewComment; review: ReviewSummary; side: ReviewSide } | null> {
  const text = typeof body === "string" ? body.trim() : "";
  if (text.length === 0 || text.length > COMMENT_MAX) throw new SchoolRuleError(400, "Write a comment of up to 2000 characters");
  const ref = await reviewFor(userId, reviewId);
  if (!ref) return null;
  if (!(await isOpen(ref.row))) throw new SchoolRuleError(409, "This review is closed");
  const side: ReviewSide = ref.viewer;
  const [c] = await db.insert(reviewComments).values({ reviewId, authorId: userId, side, body: text }).returning();
  if (side === "manager" && ref.row.status === "pending") {
    await db.update(materialReviews).set({ status: "commented" }).where(and(eq(materialReviews.id, reviewId), eq(materialReviews.status, "pending")));
  }
  const [me] = await db.select({ first: users.firstName, last: users.lastName }).from(users).where(eq(users.id, userId)).limit(1);
  return {
    comment: { id: c!.id, side, authorName: fullName(me?.first ?? null, me?.last ?? null), body: c!.body, createdAt: c!.createdAt.toISOString() },
    review: summaryOf((await one(reviewId))!),
    side,
  };
}
```

- [ ] **Step 3: Allowlist `reviewSources.ts`**

In `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts`, after the `lib/schoolJoinNotify.ts` entry add:

```ts
  "lib/reviewSources.ts": "a school review copies a teacher's own exam, homework, material, resource or plan, and checks if it changed — the originals are other users' rows, which row-level security hides; callers decide membership first",
```

- [ ] **Step 4: Add the teacher's routes to `routes/school.ts`**

Add to the imports: `import { addComment, getReview, listMine, sendForReview } from "../lib/schoolReviews.js";`

Add, after the `/school/me` route and before `/school/join` (literal paths first; `/school/reviews/mine` before `/school/reviews/:id`):

```ts
/** POST /school/reviews { kind, sourceId, note? } — send one of my own items to my school's manager. */
router.post("/school/reviews", async (req: AuthenticatedRequest, res) => {
  try {
    const b = (req.body ?? {}) as Record<string, unknown>;
    const out = await sendForReview(req.user!.id, { kind: b["kind"], sourceId: b["sourceId"], note: b["note"] });
    res.status(out.created ? 201 : 200).json(out);
  } catch (err) {
    refuse(res, err, "send for review failed");
  }
});

/** GET /school/reviews/mine — the reviews of what I sent or a manager opened of mine. */
router.get("/school/reviews/mine", async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ items: await listMine(req.user!.id) });
  } catch (err) {
    refuse(res, err, "my reviews failed");
  }
});

/** GET /school/reviews/:id — a review: its copy and comments. A manager of its school or its teacher; anyone else 404. */
router.get("/school/reviews/:id", async (req: AuthenticatedRequest, res) => {
  try {
    const detail = await getReview(req.user!.id, uuidParam(req, "id"));
    if (!detail) throw new SchoolRuleError(404, "Not found");
    res.json(detail);
  } catch (err) {
    refuse(res, err, "get review failed");
  }
});

/** POST /school/reviews/:id/comments { body } — the teacher or a manager of the school writes on it. */
router.post("/school/reviews/:id/comments", async (req: AuthenticatedRequest, res) => {
  try {
    const out = await addComment(req.user!.id, uuidParam(req, "id"), (req.body as { body?: unknown } | undefined)?.body);
    if (!out) throw new SchoolRuleError(404, "Not found");
    res.status(201).json({ comment: out.comment, review: out.review });
  } catch (err) {
    refuse(res, err, "review comment failed");
  }
});
```

(`uuidParam` is declared further down in the file as a function declaration; it is hoisted, so using it above is fine. If lint objects, move the declaration up.)

- [ ] **Step 5: Write the failing route tests**

Create `artifacts/api-server/src/routes/__tests__/schoolReviews.db.test.ts`. Copy the harness from `schoolOversight.db.test.ts` (imports, `describeDb`, `setupTestDb`, `startServer`, `call`, and the `q`, `user`, `school`, `member`, `manager` helpers) and add:

```ts
describeDb("a teacher sends work to the school's manager", () => {
  // harness as in schoolOversight.db.test.ts: db, server, q, user, school, member, manager
  let sA = "", sB = "", mA = "", tA = "", tB = "", outsider = "";
  let plan = "", planOther = "", exam = "", draftExam = "";

  const send = (as: string, body: Record<string, unknown>) => call(server, "POST", "/school/reviews", as, body);

  before(async () => {
    db = await setupTestDb();
    server = await startServer({ databaseUrl: db.url });
    sA = await school("RVWSCHA1"); sB = await school("RVWSCHB1");
    mA = await user("Amal"); await manager(mA, sA);
    tA = await user("Basma"); await member(tA, sA);
    tB = await user("Dana"); await member(tB, sB);
    outsider = await user("Eman"); // a teacher in no school
    plan = (await q(`INSERT INTO teaching_plans (teacher_id, title, notes) VALUES ($1, 'خطة', 'ملاحظة_خاصة_عن_طالبة') RETURNING id`, [tA]))[0].id;
    planOther = (await q(`INSERT INTO teaching_plans (teacher_id, title) VALUES ($1, 'خطة معلمة أخرى') RETURNING id`, [tB]))[0].id;
    exam = (await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status, published_at, share_code)
                     VALUES ($1, 'اختبار', 'grade-10', 'mathematics', 'b', 'published', now(), 'EXAMSECRET') RETURNING id`, [tA]))[0].id;
    draftExam = (await q(`INSERT INTO evaluations (teacher_id, title_ar, grade_id, subject_id, book_id, status) VALUES ($1, 'مسودة', 'grade-10', 'mathematics', 'b', 'draft') RETURNING id`, [tA]))[0].id;
    await q(`INSERT INTO evaluation_questions (evaluation_id, order_index, type, body, expected_answer, objective_id, competency_key)
             VALUES ($1, 0, 'multiple_choice', '{"prompt":"ما ناتج 2+2؟","options":["3","4"]}', '{"value":"4"}', 'o1', 'knowing')`, [exam]);
  });
  after(async () => { await server?.stop(); await db?.drop(); });

  it("a teacher in a school sends a plan; the copy has no notes and the response no codes", async () => {
    const res = await send(tA, { kind: "teaching_plan", sourceId: plan, note: "أرجو المراجعة" });
    assert.equal(res.status, 201, res.text);
    assert.equal(res.json.created, true);
    assert.equal(res.json.review.status, "pending");
    assert.equal(res.json.review.origin, "teacher_sent");
    const detail = await call(server, "GET", `/school/reviews/${res.json.review.id}`, tA);
    assert.equal(detail.status, 200);
    assert.ok(!detail.text.includes("ملاحظة_خاصة_عن_طالبة"));
    assert.doesNotMatch(detail.text, /shareCode|joinCode|email|studentId|EXAMSECRET/);
  });

  it("sending the same unchanged item again returns the same review", async () => {
    const a = await send(tA, { kind: "teaching_plan", sourceId: plan });
    assert.equal(a.status, 200);
    assert.equal(a.json.created, false);
    const mine = await call(server, "GET", "/school/reviews/mine", tA);
    assert.equal(mine.json.items.filter((r: { sourceId: string }) => r.sourceId === plan).length, 1);
  });

  it("editing it and sending again makes a new review and keeps the old one", async () => {
    await q(`UPDATE teaching_plans SET title = 'خطة معدلة', updated_at = now() + interval '1 minute' WHERE id = $1`, [plan]);
    const b = await send(tA, { kind: "teaching_plan", sourceId: plan });
    assert.equal(b.status, 201);
    const mine = await call(server, "GET", "/school/reviews/mine", tA);
    assert.equal(mine.json.items.filter((r: { sourceId: string }) => r.sourceId === plan).length, 2);
  });

  it("an exam copy carries its questions and keys, never its share code", async () => {
    const res = await send(tA, { kind: "evaluation", sourceId: exam });
    assert.equal(res.status, 201, res.text);
    const detail = await call(server, "GET", `/school/reviews/${res.json.review.id}`, tA);
    assert.match(detail.text, /ما ناتج/);
    assert.ok(!detail.text.includes("EXAMSECRET"));
  });

  it("refuses: not in a school (409), someone else's item (404), a bad kind (400), an unknown id (404)", async () => {
    assert.equal((await send(outsider, { kind: "teaching_plan", sourceId: plan })).status, 409);
    assert.equal((await send(tA, { kind: "teaching_plan", sourceId: planOther })).status, 404);
    assert.equal((await send(tA, { kind: "nonsense", sourceId: plan })).status, 400);
    assert.equal((await send(tA, { kind: "teaching_plan", sourceId: crypto.randomUUID() })).status, 404);
  });

  it("a teacher may send a draft exam (their own choice, ruling 4)", async () => {
    assert.equal((await send(tA, { kind: "evaluation", sourceId: draftExam })).status, 201);
  });

  it("only the review's teacher or a manager of its school can read it", async () => {
    const id = (await call(server, "GET", "/school/reviews/mine", tA)).json.items[0].id;
    assert.equal((await call(server, "GET", `/school/reviews/${id}`, mA)).status, 200);
    assert.equal((await call(server, "GET", `/school/reviews/${id}`, tB)).status, 404);
    assert.equal((await call(server, "GET", `/school/reviews/${id}`, outsider)).status, 404);
    assert.equal((await call(server, "GET", "/school/reviews/not-a-uuid", tA)).status, 404);
  });

  it("a note needs 1 to 2000 characters and both sides may write one", async () => {
    const id = (await call(server, "GET", "/school/reviews/mine", tA)).json.items[0].id;
    assert.equal((await call(server, "POST", `/school/reviews/${id}/comments`, tA, { body: "  " })).status, 400);
    assert.equal((await call(server, "POST", `/school/reviews/${id}/comments`, tA, { body: "x".repeat(2001) })).status, 400);
    const ok = await call(server, "POST", `/school/reviews/${id}/comments`, tA, { body: "شكرًا" });
    assert.equal(ok.status, 201);
    assert.equal(ok.json.comment.side, "teacher");
    assert.equal(ok.json.review.status, "pending"); // a teacher's reply never moves the status
    assert.equal((await call(server, "POST", `/school/reviews/${id}/comments`, tB, { body: "x" })).status, 404);
  });
});
```

Use `crypto.randomUUID()` from `node:crypto` (the harness already imports `crypto`).

- [ ] **Step 6: Run to see it fail, then pass**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres node --test src/routes/__tests__/schoolReviews.db.test.ts`
Expected before the routes exist: FAIL (404s). After steps 1–4: PASS. Fix anything real; do not weaken an assertion.
Run: `cd artifacts/api-server && pnpm exec tsc --noEmit -p .` and `node --test src/lib/__tests__/systemDbFiles.test.ts`. Expected: clean, PASS.

- [ ] **Step 7: Commit**

```bash
git add artifacts/api-server/src/lib/reviewSources.ts artifacts/api-server/src/lib/schoolReviews.ts artifacts/api-server/src/routes/school.ts artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts artifacts/api-server/src/routes/__tests__/schoolReviews.db.test.ts
git diff --cached --stat
git commit -m "api: send an item to the school manager; read and comment on a review"
```

---

### Task 4: The manager's side: inbox, opening published work, approving, staleness, leaving

**Files:**
- Modify: `artifacts/api-server/src/lib/schoolReviews.ts`, `artifacts/api-server/src/routes/school.ts`
- Test: `artifacts/api-server/src/routes/__tests__/schoolReviews.db.test.ts` (second `describeDb` block)

**Interfaces:**
- Consumes: everything Task 3 produced.
- Produces (from `schoolReviews.ts`):
  - `REVIEW_STATUSES`, `parseReviewStatus(v: unknown): ReviewStatus | null`
  - `listForSchool(schoolId, status: ReviewStatus): Promise<ReviewSummary[]>`. The pending tab is `status = pending AND origin = teacher_sent`.
  - `openForReview(managerId, schoolId, teacherId, input: { kind: unknown; sourceId: unknown }): Promise<{ review: ReviewSummary; created: boolean }>`
  - `approve(managerId, reviewId): Promise<{ review: ReviewSummary; changed: boolean } | null>`
  - `pendingCount(schoolId): Promise<number>`

- [ ] **Step 1: Write the failing tests**

Append to `schoolReviews.db.test.ts` a second `describeDb("a manager reviews, comments and approves", …)`. Same harness, plus: schools A and B each with a manager, a teacher `tA` in A with a published exam (with a share code and a question), a draft exam, a homework (with a completion by a student with a mark), a shared material and a private material, a class resource; a teacher `tB` in B. Tests (each is `it`):

```ts
const inbox = (as: string, s: string, status = "pending") => call(server, "GET", `/school/${s}/reviews?status=${status}`, as);
const open = (as: string, s: string, t: string, body: Record<string, unknown>) => call(server, "POST", `/school/${s}/teachers/${t}/reviews`, as, body);

it("the inbox lists what teachers sent, newest first, and only to a manager of that school", async () => {
  // tA sends the plan; mA lists it as pending; mB (school B) gets 404; a plain teacher gets 404; an unknown status is 400.
});
it("a manager opens something that reached students and gets a copy; a draft, a private material and another school's teacher are 404", async () => {
  // open(mA, sA, tA, {kind:"evaluation", sourceId: publishedExam}) → 201, origin manager_opened, status pending
  // draft exam → 404; private material → 404; teaching_plan (never reached students) → 404
  // open(mA, sA, tB, {...}) → 404 ; open(mB, sB, tA, ...) → 404
});
it("opening the same unchanged item again reuses the review; after an edit it takes a new copy", async () => {});
it("a manager-opened review that nobody has acted on is not in the inbox or the waiting count", async () => {});
it("a manager's note moves pending to commented; a teacher's reply does not", async () => {});
it("approving sets approved, by and at; approving twice changes nothing; the teacher cannot approve; a manager cannot approve their own work (403)", async () => {});
it("the copy never carries a student, a mark, a share code or an email, in any manager response", async () => {
  // Read the inbox, a homework copy, an exam copy, a material copy as the manager; assert the SERIALISED bodies
  // contain none of: the student's name, the mark, 'EXAMSECRET', 'MATSECRET', a@example.test, any 'shareCode'/'joinCode'/'studentId'.
});
it("staleness: edit the original after the copy and the review says so; an approved one still reads approved; re-sending is a new review and the old one stays", async () => {
  // GET detail → stale false; UPDATE the source's updated_at; GET detail → stale true; status unchanged.
});
it("when the teacher leaves, live reads stop but the review stays readable to the school, read-only", async () => {
  // member(tA, null) → detail by mA: 200, formerTeacher true, stale null, canComment false, canApprove false
  // POST comments by mA → 409 "This review is closed"; POST approve by mA → 409 same
  // open(mA, sA, tA, …) → 404 (no longer a member)
  // tA (now in no school) still reads their own review (200) and cannot comment (409)
});
it("a manager who loses the permission loses the inbox and every review at once", async () => {
  // DELETE FROM school_staff → inbox 404, detail 404
});
it("the same answers with row-level security enforced", async () => {
  // Re-run the inbox and a detail read against a server started with RLS_ENFORCE=true, as schoolOversight.db.test.ts does.
});
```

Write each body out in full when implementing (the shape of every call is given above); seed with the same SQL idioms as `world()` in `schoolOversight.db.test.ts`.

- [ ] **Step 2: Run to see them fail**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres node --test src/routes/__tests__/schoolReviews.db.test.ts`
Expected: FAIL (the manager routes do not exist).

- [ ] **Step 3: Add the manager functions to `schoolReviews.ts`**

Append:

```ts
export const REVIEW_STATUSES = ["pending", "commented", "approved"] as const;
export function parseReviewStatus(v: unknown): ReviewStatus | null {
  return typeof v === "string" && (REVIEW_STATUSES as readonly string[]).includes(v) ? (v as ReviewStatus) : null;
}

/** What waits for a manager: teacher-sent, untouched. A manager-opened copy nobody acted on is not waiting (ruling 2). */
const waiting = (schoolId: string) => and(eq(materialReviews.schoolId, schoolId), eq(materialReviews.status, "pending"), eq(materialReviews.origin, "teacher_sent"));

export async function listForSchool(schoolId: string, status: ReviewStatus): Promise<ReviewSummary[]> {
  const where = status === "pending" ? waiting(schoolId) : and(eq(materialReviews.schoolId, schoolId), eq(materialReviews.status, status));
  return (await summaries(where)).map(summaryOf);
}

export async function pendingCount(schoolId: string): Promise<number> {
  const [{ n } = { n: 0 }] = await db.select({ n: sql<number>`count(*)::int` }).from(materialReviews).where(waiting(schoolId));
  return n;
}

/** A manager opens something that reached students: take the copy, or reuse the newest one if the original has not changed. */
export async function openForReview(managerId: string, schoolId: string, teacherId: string, input: { kind: unknown; sourceId: unknown }): Promise<{ review: ReviewSummary; created: boolean }> {
  if (!(await isManagerOf(managerId, schoolId))) throw new SchoolRuleError(404, "Not found");
  const { kind, sourceId } = parseSource(input.kind, input.sourceId);
  // The teacher must be a teacher-member of this school NOW, or this is a stranger's work.
  const [t] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, teacherId), eq(users.schoolId, schoolId), eq(users.role, "teacher"))).limit(1);
  if (!t) throw new SchoolRuleError(404, "Not found");
  const src = await loadSource(kind, sourceId, { as: "manager", teacherId });
  if (!src) throw new SchoolRuleError(404, "Not found");
  const [newest] = await db.select().from(materialReviews).where(and(
    eq(materialReviews.schoolId, schoolId), eq(materialReviews.sourceKind, kind), eq(materialReviews.sourceId, sourceId),
  )).orderBy(desc(materialReviews.createdAt)).limit(1);
  if (newest && newest.sourceUpdatedAt.getTime() === src.version.getTime()) {
    return { review: summaryOf((await one(newest.id))!), created: false };
  }
  const snapshot = await build(src);
  const [row] = await db.insert(materialReviews).values({
    schoolId, teacherId, sourceKind: kind, sourceId, sourceUpdatedAt: src.version, snapshot,
    title: src.title, gradeId: src.gradeId, subjectId: src.subjectId, origin: "manager_opened",
  }).returning({ id: materialReviews.id });
  return { review: summaryOf((await one(row!.id))!), created: true };
}

/** A manager approves a review. `changed` is false when it already was (no push then). */
export async function approve(managerId: string, reviewId: string): Promise<{ review: ReviewSummary; changed: boolean } | null> {
  const ref = await reviewFor(managerId, reviewId);
  if (!ref || ref.viewer !== "manager") return null;
  if (ref.row.teacherId === managerId) throw new SchoolRuleError(403, "You cannot approve your own work");
  if (!(await isOpen(ref.row))) throw new SchoolRuleError(409, "This review is closed");
  if (ref.row.status === "approved") return { review: summaryOf((await one(reviewId))!), changed: false };
  await db.update(materialReviews).set({ status: "approved", approvedBy: managerId, approvedAt: new Date() }).where(eq(materialReviews.id, reviewId));
  return { review: summaryOf((await one(reviewId))!), changed: true };
}
```

- [ ] **Step 4: Add the routes**

In `routes/school.ts` extend the import to `{ addComment, approve, getReview, listForSchool, listMine, openForReview, parseReviewStatus, sendForReview }` and add (with the other `/school/:schoolId/…` routes):

```ts
/** GET /school/:schoolId/reviews?status= — the inbox: pending (teacher-sent, untouched), commented, approved. */
router.get("/school/:schoolId/reviews", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    // A stranger gets 404 whatever they send: manager check before the status is parsed.
    if (!(await isManagerOf(req.user!.id, schoolId))) throw new SchoolRuleError(404, "Not found");
    const status = parseReviewStatus(req.query["status"] ?? "pending");
    if (!status) throw new SchoolRuleError(400, "status must be pending, commented or approved");
    res.json({ status, items: await listForSchool(schoolId, status) });
  } catch (err) {
    refuse(res, err, "school reviews failed");
  }
});

/** POST /school/:schoolId/teachers/:teacherId/reviews { kind, sourceId } — open something that reached students; takes (or reuses) the copy. */
router.post("/school/:schoolId/teachers/:teacherId/reviews", async (req: AuthenticatedRequest, res) => {
  try {
    const schoolId = uuidParam(req, "schoolId");
    const teacherId = uuidParam(req, "teacherId");
    const b = (req.body ?? {}) as Record<string, unknown>;
    const out = await openForReview(req.user!.id, schoolId, teacherId, { kind: b["kind"], sourceId: b["sourceId"] });
    res.status(out.created ? 201 : 200).json(out);
  } catch (err) {
    refuse(res, err, "open for review failed");
  }
});

/** POST /school/reviews/:id/approve — «معتمد». A manager of the review's school, not for their own work. */
router.post("/school/reviews/:id/approve", async (req: AuthenticatedRequest, res) => {
  try {
    const out = await approve(req.user!.id, uuidParam(req, "id"));
    if (!out) throw new SchoolRuleError(404, "Not found");
    res.json({ review: out.review });
  } catch (err) {
    refuse(res, err, "approve review failed");
  }
});
```

- [ ] **Step 5: Run to verify**

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres node --test src/routes/__tests__/schoolReviews.db.test.ts src/routes/__tests__/schoolOversight.db.test.ts src/routes/__tests__/schoolManager.db.test.ts`
Expected: PASS, including the RLS-enforced test. Then `pnpm exec tsc --noEmit -p .`: clean.

- [ ] **Step 6: Commit**

```bash
git add artifacts/api-server/src/lib/schoolReviews.ts artifacts/api-server/src/routes/school.ts artifacts/api-server/src/routes/__tests__/schoolReviews.db.test.ts
git diff --cached --stat
git commit -m "api: the manager's inbox, opening published work, approval, staleness and leaving"
```

---

### Task 5: Notifications and the waiting count

**Files:**
- Create: `artifacts/api-server/src/modules/notifications/schoolReviewText.ts`, `artifacts/api-server/src/lib/schoolReviewNotify.ts`
- Modify: `artifacts/api-server/src/routes/school.ts`, `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts`, `artifacts/mobile/services/notificationDeepLink.ts`
- Test: `artifacts/api-server/src/modules/notifications/__tests__/schoolReviewText.test.ts`, `artifacts/api-server/src/routes/__tests__/schoolReviewPush.db.test.ts`

**Interfaces:**
- Consumes: `PushText`, `TITLE_MAX`, `clip` from `./familyPushText.ts`; `JOIN_REQUEST_PUSH_WINDOW_MINUTES`, `joinRequestDelivery`, `joinRequestPushes` from `./joinRequestText.ts`; `pushWithin` from `lib/pushWithin.js`.
- Produces:
  - `SCHOOL_REVIEW_SCREEN = "school-reviews"`, `SCHOOL_FEEDBACK_SCREEN = "manager-notes"`
  - `reviewSentText({ teacherName, title }): PushText`, `reviewFeedbackText({ kind: "comment" | "approved"; title }): PushText`, `reviewPushData(screen, reviewId, schoolId): { screen; reviewId; schoolId }`
  - `notifyManagersOfReview({ reviewId, now? }): Promise<void>`, `notifyTeacherOfFeedback({ reviewId, kind, now? }): Promise<void>` (both never throw)

- [ ] **Step 1: Write the failing copy test**

Create `artifacts/api-server/src/modules/notifications/__tests__/schoolReviewText.test.ts`:

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SCHOOL_FEEDBACK_SCREEN, SCHOOL_REVIEW_SCREEN, reviewFeedbackText, reviewPushData, reviewSentText } from "../schoolReviewText.ts";
import { TITLE_MAX } from "../familyPushText.ts";

describe("school review push copy", () => {
  it("names the teacher and the material, neutral in gender", () => {
    const t = reviewSentText({ teacherName: "ريم أحمد", title: "خطة الفصل" });
    assert.match(t.body, /خطة الفصل/);
    assert.match(t.body, /ريم أحمد/);
    assert.ok(t.title.length <= TITLE_MAX);
  });
  it("copes with an empty teacher name and a very long title", () => {
    const t = reviewSentText({ teacherName: "  ", title: "ع".repeat(500) });
    assert.ok(t.body.length < 200);
    assert.doesNotMatch(t.body, /«»/);
  });
  it("feedback says which: a note, or approval", () => {
    assert.match(reviewFeedbackText({ kind: "comment", title: "ورقة" }).body, /ملاحظة/);
    assert.match(reviewFeedbackText({ kind: "approved", title: "ورقة" }).body, /اعتُمدت/);
  });
  it("carries the screen and ids the app routes on", () => {
    assert.deepEqual(reviewPushData(SCHOOL_REVIEW_SCREEN, "r1", "s1"), { screen: "school-reviews", reviewId: "r1", schoolId: "s1" });
    assert.equal(SCHOOL_FEEDBACK_SCREEN, "manager-notes");
  });
});
```

- [ ] **Step 2: Run to see it fail, then write the copy module**

Run: `cd artifacts/api-server && node --test src/modules/notifications/__tests__/schoolReviewText.test.ts` — FAIL (module not found).

Create `artifacts/api-server/src/modules/notifications/schoolReviewText.ts`:

```ts
/**
 * What the school-review pushes say, and where they land (lib/schoolReviewNotify.ts sends
 * them). Arabic only, like every push here. The sentences carry no verb that agrees with a
 * person's gender: «وصلت للمراجعة …» and «اعتُمدت …».
 */
import { TITLE_MAX, clip, type PushText } from "./familyPushText.ts";

/** `data.screen` for a manager: the app opens /manage-school/reviews (services/notificationDeepLink.ts). */
export const SCHOOL_REVIEW_SCREEN = "school-reviews";
/** `data.screen` for a teacher: the app opens /manager-notes. */
export const SCHOOL_FEEDBACK_SCREEN = "manager-notes";

export function reviewSentText(i: { teacherName: string; title: string }): PushText {
  const name = clip(i.teacherName.trim(), 30);
  const title = clip(i.title.trim(), 60);
  return {
    title: clip("مادة بانتظار مراجعتك", TITLE_MAX),
    body: name ? `وصلت للمراجعة: «${title}» من «${name}».` : `وصلت للمراجعة: «${title}».`,
  };
}

export function reviewFeedbackText(i: { kind: "comment" | "approved"; title: string }): PushText {
  const title = clip(i.title.trim(), 60);
  return i.kind === "approved"
    ? { title: clip("اعتماد من مدير المدرسة", TITLE_MAX), body: `اعتُمدت «${title}» من مدير المدرسة.` }
    : { title: clip("ملاحظة من مدير المدرسة", TITLE_MAX), body: `ملاحظة جديدة على «${title}».` };
}

export function reviewPushData(screen: string, reviewId: string, schoolId: string): { screen: string; reviewId: string; schoolId: string } {
  return { screen, reviewId, schoolId };
}
```

Run the test again: PASS.

- [ ] **Step 3: Write `schoolReviewNotify.ts`**

Create `artifacts/api-server/src/lib/schoolReviewNotify.ts`, modelled on `lib/schoolJoinNotify.ts` (read it first and keep its structure, comments about the window, and the dead-token cleanup):

```ts
/**
 * Pushes for school reviews (routes/school.ts awaits each with pushWithin before answering).
 *  - notifyManagersOfReview: a teacher sent something. One push per school per
 *    JOIN_REQUEST_PUSH_WINDOW_MINUTES (the same earlier-rows tie-break as lib/schoolJoinNotify.ts,
 *    so a burst rings once), silent at night, never to the sender.
 *  - notifyTeacherOfFeedback: a manager commented or approved. Every time, silent at night.
 * Never throws.
 */
// systemDb: device_push_tokens are other users' rows, protected by row-level security — `db` would read none.
import { systemDb as db, devicePushTokens, materialReviews, users } from "@workspace/db";
import { and, eq, gt, inArray, lt, ne, or, sql } from "drizzle-orm";
import { deadTokensFrom, sendExpoPush } from "./pushNotifications.ts";
import { logger } from "./logger.ts";
import { managerIds } from "./schoolMembership.ts";
import { JOIN_REQUEST_PUSH_WINDOW_MINUTES, joinRequestDelivery, joinRequestPushes } from "../modules/notifications/joinRequestText.ts";
import { SCHOOL_FEEDBACK_SCREEN, SCHOOL_REVIEW_SCREEN, reviewFeedbackText, reviewPushData, reviewSentText } from "../modules/notifications/schoolReviewText.ts";
import { quietHoursEnabled } from "../modules/notifications/quietHours.ts";

async function pushTo(userIds: string[], text: { title: string; body: string }, data: object, now: Date | undefined): Promise<void> {
  if (userIds.length === 0) return;
  const tokens = await db.select({ expoPushToken: devicePushTokens.expoPushToken }).from(devicePushTokens).where(inArray(devicePushTokens.userId, userIds));
  if (tokens.length === 0) return;
  const delivery = joinRequestDelivery(now ?? new Date(), quietHoursEnabled());
  const results = await sendExpoPush(tokens.map(t => ({ to: t.expoPushToken, ...text, data, ...delivery })));
  const dead = deadTokensFrom(results);
  if (dead.length > 0) await db.delete(devicePushTokens).where(inArray(devicePushTokens.expoPushToken, dead));
}

export async function notifyManagersOfReview(input: { reviewId: string; now?: Date }): Promise<void> {
  try {
    const [mine] = await db.select().from(materialReviews).where(eq(materialReviews.id, input.reviewId)).limit(1);
    if (!mine || mine.origin !== "teacher_sent") return;
    // Only reviews made BEFORE this one count (created_at, then id as the tiebreak): in a burst each
    // sees the others and counting both ways would silence every one of them. Same hole as
    // lib/schoolJoinNotify.ts, parked there: the window is measured on rows that exist.
    const [{ n: others } = { n: 0 }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(materialReviews)
      .where(and(
        eq(materialReviews.schoolId, mine.schoolId),
        eq(materialReviews.origin, "teacher_sent"),
        ne(materialReviews.id, mine.id),
        or(lt(materialReviews.createdAt, mine.createdAt), and(eq(materialReviews.createdAt, mine.createdAt), lt(materialReviews.id, mine.id))),
        gt(materialReviews.createdAt, sql`now() - make_interval(mins => ${JOIN_REQUEST_PUSH_WINDOW_MINUTES})`),
      ));
    if (!joinRequestPushes(others)) return;
    const managers = (await managerIds(mine.schoolId, db as unknown as Parameters<typeof managerIds>[1])).filter(id => id !== mine.teacherId);
    const [teacher] = mine.teacherId ? await db.select({ f: users.firstName, l: users.lastName }).from(users).where(eq(users.id, mine.teacherId)).limit(1) : [];
    await pushTo(managers, reviewSentText({ teacherName: teacher ? `${teacher.f} ${teacher.l}` : "", title: mine.title }), reviewPushData(SCHOOL_REVIEW_SCREEN, mine.id, mine.schoolId), input.now);
  } catch (err) {
    logger.error({ err, reviewId: input.reviewId }, "school review push to managers failed");
  }
}

export async function notifyTeacherOfFeedback(input: { reviewId: string; kind: "comment" | "approved"; now?: Date }): Promise<void> {
  try {
    const [r] = await db.select().from(materialReviews).where(eq(materialReviews.id, input.reviewId)).limit(1);
    if (!r?.teacherId) return;
    await pushTo([r.teacherId], reviewFeedbackText({ kind: input.kind, title: r.title }), reviewPushData(SCHOOL_FEEDBACK_SCREEN, r.id, r.schoolId), input.now);
  } catch (err) {
    logger.error({ err, reviewId: input.reviewId }, "school review push to teacher failed");
  }
}
```

If `deadTokensFrom`, `sendExpoPush` or `managerIds` have different signatures than `schoolJoinNotify.ts` uses, **copy that file's usage exactly**; it is the working reference.

- [ ] **Step 4: Wire the pushes into the routes, and add `pendingReviews`**

In `routes/school.ts`:

- Import `pushWithin` is already there. Import `notifyManagersOfReview, notifyTeacherOfFeedback` from `../lib/schoolReviewNotify.js` and `pendingCount` from `../lib/schoolReviews.js`.
- `POST /school/reviews`: after `sendForReview`, before `res.status(...)`:

```ts
    if (out.created) await pushWithin("school review push", () => notifyManagersOfReview({ reviewId: out.review.id }));
```

- `POST /school/reviews/:id/comments`: before the response, only when a manager wrote it:

```ts
    if (out.side === "manager") await pushWithin("school review feedback push", () => notifyTeacherOfFeedback({ reviewId: out.review.id, kind: "comment" }));
```

- `POST /school/reviews/:id/approve`: `if (out.changed) await pushWithin("school review feedback push", () => notifyTeacherOfFeedback({ reviewId: out.review.id, kind: "approved" }));`
- `GET /school/me`: change the `waiting` value to `{ joinRequests: w?.n ?? 0, pendingReviews: managesNow ? await pendingCount(school!.id) : 0 }` (keep it `null` for a non-manager). Update the comment above it (it says reviews come with PR 3).

In `artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts` add:

```ts
  "lib/schoolReviewNotify.ts": "a teacher sending work to the school's manager pushes the managers, and a manager's note pushes the teacher — the recipients' device tokens are theirs, which the sender cannot see",
```

In `artifacts/mobile/services/notificationDeepLink.ts` add beside `'school-join-requests'`:

```ts
  // A teacher sent work to the school's manager (api-server lib/schoolReviewNotify.ts).
  'school-reviews': '/manage-school/reviews',
  // The school's manager wrote on, or approved, a teacher's work.
  'manager-notes': '/manager-notes',
```

and add the two cases to `notificationDeepLink.test.ts` (find its existing school-join case and copy it).

- [ ] **Step 5: Test the pushes and the count**

Create `artifacts/api-server/src/routes/__tests__/schoolReviewPush.db.test.ts` following `schoolJoinPush.db.test.ts` exactly (read it; reuse how it captures what was sent). Cases:
- a teacher sends: the manager's token gets one push with `data.screen === "school-reviews"` and the teacher's own token (if it is a manager) none;
- a second send inside the window by another teacher: no second push;
- a re-send of an unchanged item: no push (`created: false`);
- a manager comments: the teacher gets `data.screen === "manager-notes"`; a teacher reply: nobody;
- approve: the teacher gets one; approve again: none;
- `GET /school/me` as the manager: `waiting.pendingReviews` is the number of teacher-sent pending reviews, and a manager-opened pending one is not counted.

Update any existing assertion on the exact shape of `waiting` (`grep -rn "joinRequests" artifacts/api-server/src --include=*.test.ts`).

Run: `cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres node --test src/routes/__tests__/schoolReviewPush.db.test.ts src/routes/__tests__/schoolJoinPush.db.test.ts src/lib/__tests__/systemDbFiles.test.ts`
Expected: PASS. Then `cd ../mobile && node --test services/__tests__/notificationDeepLink.test.ts`: PASS.

- [ ] **Step 6: Commit**

```bash
git add artifacts/api-server/src/modules/notifications/schoolReviewText.ts artifacts/api-server/src/modules/notifications/__tests__/schoolReviewText.test.ts artifacts/api-server/src/lib/schoolReviewNotify.ts artifacts/api-server/src/routes/school.ts artifacts/api-server/src/lib/__tests__/systemDbFiles.test.ts artifacts/api-server/src/routes/__tests__/schoolReviewPush.db.test.ts artifacts/mobile/services/notificationDeepLink.ts artifacts/mobile/services/__tests__/notificationDeepLink.test.ts
git diff --cached --stat
git commit -m "api: pushes for school reviews, and pendingReviews in /school/me"
```

---

### Task 6: The mobile service layer and pure helpers

**Files:**
- Modify: `artifacts/mobile/services/school.ts`, `services/schoolFollowUp.ts`, `services/schoolErrors.ts`
- Create: `artifacts/mobile/services/schoolReviewView.ts`
- Test: `artifacts/mobile/services/__tests__/schoolReviewView.test.ts`, plus additions to `schoolFollowUp.test.ts` and `schoolErrors.test.ts`

**Interfaces:**
- Produces (from `services/school.ts`): `ReviewKind`, `ReviewStatus`, `ReviewSummary`, `ReviewComment`, `ReviewDetail`, and `sendForReviewApi(kind, sourceId, note?)`, `getMyReviews()`, `getReview(id)`, `commentOnReview(id, body)`, `approveReview(id)`, `listSchoolReviews(schoolId, status)`, `openPublished(schoolId, teacherId, kind, sourceId)`.
- Produces (from `services/schoolReviewView.ts`, pure):
  - `reviewKindLabel(kind: ReviewKind, lang): string`
  - `reviewStatusLabel(status: ReviewStatus, lang): string`
  - `reviewKindOfPublished(kind: PublishedItem['kind']): ReviewKind`
  - `staleLine(d: { stale: boolean | null; status: ReviewStatus }, lang): string | null`
  - `outlineOf(value: unknown, max?: number): { depth: number; text: string }[]`
  - `badgeFor(reviews: ReviewSummary[], kind: ReviewKind, sourceId: string, itemUpdatedAt?: string | null): 'approved' | 'previous' | null`
  - `SEND_NOTICE_AR = 'ستبقى نسخة لدى المدرسة'`

- [ ] **Step 1: Write the failing tests**

Create `artifacts/mobile/services/__tests__/schoolReviewView.test.ts`:

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { badgeFor, outlineOf, reviewKindLabel, reviewKindOfPublished, reviewStatusLabel, staleLine, SEND_NOTICE_AR } from '../schoolReviewView.ts';

const rev = (o: Partial<{ sourceKind: string; sourceId: string; status: string; sourceUpdatedAt: string; createdAt: string }>) =>
  ({ sourceKind: 'saved_material', sourceId: 'm1', status: 'approved', sourceUpdatedAt: '2026-12-01T10:00:00.000Z', createdAt: '2026-12-01T11:00:00.000Z', ...o }) as never;

describe('labels', () => {
  it('names every kind and status in Arabic and English', () => {
    for (const k of ['evaluation', 'homework', 'saved_material', 'class_resource', 'teaching_plan'] as const) {
      assert.ok(reviewKindLabel(k, 'ar').length > 0);
      assert.ok(reviewKindLabel(k, 'en').length > 0);
    }
    assert.equal(reviewStatusLabel('approved', 'ar'), 'معتمد');
    assert.equal(reviewStatusLabel('pending', 'ar'), 'بانتظار المراجعة');
    assert.equal(reviewStatusLabel('commented', 'ar'), 'عليها ملاحظات');
  });
  it('maps a published item to the kind a review takes', () => {
    assert.equal(reviewKindOfPublished('exam'), 'evaluation');
    assert.equal(reviewKindOfPublished('material'), 'saved_material');
    assert.equal(reviewKindOfPublished('resource'), 'class_resource');
    assert.equal(reviewKindOfPublished('homework'), 'homework');
  });
  it('keeps the confirmation the spec words', () => assert.equal(SEND_NOTICE_AR, 'ستبقى نسخة لدى المدرسة'));
});

describe('staleLine', () => {
  it('says nothing when it is current or cannot be told', () => {
    assert.equal(staleLine({ stale: false, status: 'approved' }, 'ar'), null);
    assert.equal(staleLine({ stale: null, status: 'pending' }, 'ar'), null);
  });
  it('an approved copy that changed reads as an earlier version; any other as edited since', () => {
    assert.equal(staleLine({ stale: true, status: 'approved' }, 'ar'), 'اعتُمدت نسخة سابقة');
    assert.equal(staleLine({ stale: true, status: 'pending' }, 'ar'), 'عدّل المعلم هذه المادة بعد هذه النسخة');
  });
});

describe('badgeFor', () => {
  it('shows «approved» for the newest approved review of that item', () => {
    assert.equal(badgeFor([rev({})], 'saved_material', 'm1', '2026-12-01T10:00:00.000Z'), 'approved');
  });
  it('shows «previous» when the item changed since the approved copy', () => {
    assert.equal(badgeFor([rev({})], 'saved_material', 'm1', '2026-12-03T10:00:00.000Z'), 'previous');
  });
  it('shows nothing for another item, a pending review, or an unapproved newer one', () => {
    assert.equal(badgeFor([rev({})], 'saved_material', 'other'), null);
    assert.equal(badgeFor([rev({ status: 'pending' })], 'saved_material', 'm1'), null);
    assert.equal(badgeFor([rev({}), rev({ status: 'pending', createdAt: '2026-12-02T00:00:00.000Z' })], 'saved_material', 'm1', '2026-12-01T10:00:00.000Z'), 'approved');
  });
});

describe('outlineOf', () => {
  it('flattens strings and numbers with depth, skipping ids and empty values', () => {
    const lines = outlineOf({ title: 'درس', id: 'abc', sections: [{ heading: 'مقدمة', items: ['أ', 'ب'], empty: '' }], marks: 2 });
    assert.deepEqual(lines.map(l => l.text), ['درس', 'مقدمة', 'أ', 'ب', '2']);
    assert.ok(lines.find(l => l.text === 'أ')!.depth > lines.find(l => l.text === 'درس')!.depth);
  });
  it('stops at the cap', () => assert.equal(outlineOf(Array.from({ length: 1000 }, (_, i) => `s${i}`), 50).length, 50));
  it('copes with null and primitives', () => {
    assert.deepEqual(outlineOf(null), []);
    assert.deepEqual(outlineOf('نص').map(l => l.text), ['نص']);
  });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `cd artifacts/mobile && node --test services/__tests__/schoolReviewView.test.ts` — FAIL (module not found).

- [ ] **Step 3: Write `schoolReviewView.ts`**

Create `artifacts/mobile/services/schoolReviewView.ts`:

```ts
/**
 * Pure helpers for the school-review screens: labels, the stale banner, the «معتمد» badge
 * and a structured outline of a frozen copy. No react-native, so `node --test` loads it.
 * The types live in services/school.ts next to the calls; they are imported as types only.
 */
import type { PublishedItem, ReviewKind, ReviewStatus, ReviewSummary } from './school.ts';

type Lang = 'ar' | 'en';

export const SEND_NOTICE_AR = 'ستبقى نسخة لدى المدرسة';
export const SEND_NOTICE_EN = 'The school will keep a copy';

const KIND: Record<ReviewKind, { ar: string; en: string }> = {
  evaluation: { ar: 'امتحان', en: 'Exam' },
  homework: { ar: 'واجب', en: 'Homework' },
  saved_material: { ar: 'مادة', en: 'Material' },
  class_resource: { ar: 'مورد صف', en: 'Class resource' },
  teaching_plan: { ar: 'خطة تدريس', en: 'Teaching plan' },
};
export const reviewKindLabel = (k: ReviewKind, lang: Lang): string => KIND[k][lang];

const STATUS: Record<ReviewStatus, { ar: string; en: string }> = {
  pending: { ar: 'بانتظار المراجعة', en: 'Waiting for review' },
  commented: { ar: 'عليها ملاحظات', en: 'Has notes' },
  approved: { ar: 'معتمد', en: 'Approved' },
};
export const reviewStatusLabel = (s: ReviewStatus, lang: Lang): string => STATUS[s][lang];

/** The follow-up list says «exam / material / resource»; a review takes the source table's kind. */
export function reviewKindOfPublished(kind: PublishedItem['kind']): ReviewKind {
  return { exam: 'evaluation', homework: 'homework', material: 'saved_material', resource: 'class_resource' }[kind] as ReviewKind;
}

/** The banner on a review whose original changed after the copy (spec §3.5). Null when it is current or cannot be told. */
export function staleLine(d: { stale: boolean | null; status: ReviewStatus }, lang: Lang): string | null {
  if (!d.stale) return null;
  if (d.status === 'approved') return lang === 'ar' ? 'اعتُمدت نسخة سابقة' : 'An earlier version was approved';
  return lang === 'ar' ? 'عدّل المعلم هذه المادة بعد هذه النسخة' : 'The teacher edited this after this copy';
}

/**
 * The badge on a teacher's own list row (spec §4): «approved» when the newest approved review of
 * that item is current, «previous» when the item has changed since that copy. Pending or
 * commented reviews never show a badge.
 */
export function badgeFor(reviews: ReviewSummary[], kind: ReviewKind, sourceId: string, itemUpdatedAt?: string | null): 'approved' | 'previous' | null {
  const approved = reviews
    .filter(r => r.sourceKind === kind && r.sourceId === sourceId && r.status === 'approved')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!approved) return null;
  if (itemUpdatedAt && Date.parse(itemUpdatedAt) > Date.parse(approved.sourceUpdatedAt)) return 'previous';
  return 'approved';
}

const SKIP_KEYS = new Set(['id', 'kind', 'lessonId', 'orderIndex', 'url', 'thumbnailUrl']);

/** A frozen copy as indented lines of text: values only, no keys, so it reads in any language. */
export function outlineOf(value: unknown, max = 400): { depth: number; text: string }[] {
  const out: { depth: number; text: string }[] = [];
  const walk = (v: unknown, depth: number): void => {
    if (out.length >= max) return;
    if (typeof v === 'string') {
      if (v.trim()) out.push({ depth, text: v.trim() });
    } else if (typeof v === 'number') {
      out.push({ depth, text: String(v) });
    } else if (Array.isArray(v)) {
      for (const x of v) walk(x, depth + (typeof x === 'object' && x !== null ? 0 : 1));
    } else if (typeof v === 'object' && v !== null) {
      for (const [k, x] of Object.entries(v)) if (!SKIP_KEYS.has(k)) walk(x, depth + (typeof x === 'string' || typeof x === 'number' ? 0 : 1));
    }
  };
  walk(value, 0);
  return out.slice(0, max);
}
```

The `outlineOf` test asserts `أ` is deeper than `درس`; the walk gives a string array's items `depth + 1` and a top-level string value `depth`. If the test's depth assertion fails, adjust the walk, not the test.

- [ ] **Step 4: Types, calls, the waiting line, error copy**

In `artifacts/mobile/services/school.ts` append (use the same `post` helper and `apiJson` already used in the file):

```ts
export type ReviewKind = 'evaluation' | 'homework' | 'saved_material' | 'class_resource' | 'teaching_plan';
export type ReviewStatus = 'pending' | 'commented' | 'approved';
export type ReviewSummary = {
  id: string; sourceKind: ReviewKind; sourceId: string; title: string; gradeId: string; subjectId: string;
  origin: 'teacher_sent' | 'manager_opened'; status: ReviewStatus; teacherNote: string;
  teacherId: string | null; teacherName: string; formerTeacher: boolean;
  createdAt: string; sourceUpdatedAt: string; approvedAt: string | null; commentCount: number;
};
export type ReviewComment = { id: string; side: 'teacher' | 'manager'; authorName: string; body: string; createdAt: string };
export type ReviewDetail = ReviewSummary & {
  snapshot: Record<string, unknown>; comments: ReviewComment[]; stale: boolean | null;
  viewer: 'manager' | 'teacher'; canComment: boolean; canApprove: boolean;
};

export const sendForReviewApi = (kind: ReviewKind, sourceId: string, note?: string) =>
  apiJson<{ review: ReviewSummary; created: boolean }>('/school/reviews', post({ kind, sourceId, note: note ?? '' }));
export const getMyReviews = () => apiJson<{ items: ReviewSummary[] }>('/school/reviews/mine');
export const getReview = (id: string) => apiJson<ReviewDetail>(`/school/reviews/${id}`);
export const commentOnReview = (id: string, body: string) =>
  apiJson<{ review: ReviewSummary; comment: ReviewComment }>(`/school/reviews/${id}/comments`, post({ body }));
export const approveReview = (id: string) => apiJson<{ review: ReviewSummary }>(`/school/reviews/${id}/approve`, post());
export const listSchoolReviews = (schoolId: string, status: ReviewStatus) =>
  apiJson<{ status: ReviewStatus; items: ReviewSummary[] }>(`/school/${schoolId}/reviews?status=${status}`);
export const openPublished = (schoolId: string, teacherId: string, kind: ReviewKind, sourceId: string) =>
  apiJson<{ review: ReviewSummary; created: boolean }>(`/school/${schoolId}/teachers/${teacherId}/reviews`, post({ kind, sourceId }));
```

Also add `pendingReviews: number` to the `waiting` type in `MySchool` if it is typed there (`grep -n "waiting" artifacts/mobile/services/school.ts`).

In `services/schoolFollowUp.ts`: `SchoolWaiting` becomes `{ joinRequests: number; pendingReviews: number }` and `schoolWaitingLine` composes the two parts, joined with « · »:

```ts
export function schoolWaitingLine(w: SchoolWaiting | null | undefined, lang: 'ar' | 'en'): string | null {
  const reviews = w?.pendingReviews ?? 0;
  const requests = w?.joinRequests ?? 0;
  if (reviews <= 0 && requests <= 0) return null;
  const parts = lang === 'ar'
    ? [reviews > 0 ? `${reviews} بانتظار المراجعة` : '', requests > 0 ? arCountPhrase(requests, 'طلب انضمام', 'طلبا انضمام', 'طلبات انضمام') : '']
    : [reviews > 0 ? `${reviews} to review` : '', requests > 0 ? `${requests} ${requests === 1 ? 'request' : 'requests'} to join` : ''];
  return `${lang === 'ar' ? 'مدرستي' : 'My school'}: ${parts.filter(Boolean).join(' · ')}`;
}
```

Update `schoolFollowUp.test.ts`: the existing join-only expectations must still hold (`«مدرستي: طلبا انضمام»` for 2), and add cases for reviews only, both, and neither.

In `services/schoolErrors.ts` add to `KNOWN_AR` (and nowhere else; the test lists the keys):

```ts
  '400|kind and sourceId are required': 'تعذّر تحديد المادة المطلوب إرسالها.',
  '400|Write a comment of up to 2000 characters': 'اكتب ملاحظة من حرف إلى 2000 حرف.',
  '400|status must be pending, commented or approved': 'تعذّر قراءة التبويب المختار.',
  '422|This item is too large to send': 'هذه المادة كبيرة جدًا للإرسال.',
  '409|This review is closed': 'أُغلقت هذه المراجعة: لم يعد المعلم في المدرسة.',
  '403|You cannot approve your own work': 'لا يمكنك اعتماد عملك بنفسك.',
```

(`'409|You are not in a school'` and `'404|Not found'` already exist.) Add the matching line to `schoolErrors.test.ts` if it enumerates messages.

- [ ] **Step 5: Run the mobile tests**

Run: `cd artifacts/mobile && node --test services/__tests__/schoolReviewView.test.ts services/__tests__/schoolFollowUp.test.ts services/__tests__/schoolErrors.test.ts`
Expected: PASS. Then `pnpm run typecheck` (repo root): clean.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/school.ts artifacts/mobile/services/schoolFollowUp.ts artifacts/mobile/services/schoolErrors.ts artifacts/mobile/services/schoolReviewView.ts artifacts/mobile/services/__tests__
git diff --cached --stat
git commit -m "app: school review service layer, labels, outline and badge helpers"
```

---

### Task 7: «أرسل للمدير» on the teacher's side

**Files:**
- Create: `artifacts/mobile/components/school/SendToManager.tsx`
- Modify: `artifacts/mobile/components/ui/GeneratorResultActions.tsx`, and the three screens found in step 2
- Test: extend `artifacts/mobile/services/__tests__/schoolReviewView.test.ts` only if a pure helper is added; the screens are checked in the browser (step 5).

**Interfaces:**
- Consumes: `sendForReviewApi`, `useMySchool(enabled)` (`data?.school` is set when the teacher is a member), `schoolErrorMessage`, `SEND_NOTICE_AR/EN`, `reviewKindLabel`.
- Produces: `<SendToManager kind={ReviewKind} sourceId={string} title={string} onSent?={(created: boolean) => void} />` — renders nothing unless the teacher is in a school.

- [ ] **Step 1: Read the patterns**

Read `components/ui/ReportProblemSheet.tsx` (a bottom sheet with a text input and `KeyboardSafeView`) and the modal in `app/my-school.tsx`. `SendToManager` copies the sheet's structure: a `Modal`, a `KeyboardSafeView` inside it, a multiline `TextInput` (a note, max 1000), a confirm line, two buttons.

- [ ] **Step 2: Find the three places**

Run these to find the anchors, and record in the commit message which file each landed in:

```bash
cd artifacts/mobile
grep -rn "shareCode\|status === 'published'\|publishEvaluation" app/evaluations --include=*.tsx -l
ls app/teaching-plans app/workspace
grep -rn "ExportMenu\|onShare\|ShareLink" app/workspace --include=*.tsx -l
```

The button goes in: (a) `GeneratorResultActions` next to «حفظ» (shown only when `savedId` is set, kind `saved_material`, title from a new optional prop `title`); (b) the saved material's detail screen under `app/workspace/`; (c) a published exam's detail screen under `app/evaluations/`; (d) a teaching plan's detail or edit screen under `app/teaching-plans/`. Each passes the real row id, never a title.

- [ ] **Step 3: Write the component**

Create `artifacts/mobile/components/school/SendToManager.tsx`:

```tsx
/**
 * «أرسل للمدير» (spec 2026-12-04-school-manager-design.md §4): a teacher in a school sends one of
 * their own items to the school's manager with an optional note. Shown only to a teacher who is a
 * member of a school. The sheet says what happens («ستبقى نسخة لدى المدرسة»); sending the same
 * unchanged item again just says it is already with the manager.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useMySchool } from '@/hooks/useMySchool';
import { KeyboardSafeView } from '@/components/ui/KeyboardSafeView';
import { sendForReviewApi, type ReviewKind } from '@/services/school';
import { schoolErrorMessage } from '@/services/schoolErrors';
import { SEND_NOTICE_AR, SEND_NOTICE_EN } from '@/services/schoolReviewView';
import { readableOn } from '@/services/readableColor';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';

export function SendToManager({ kind, sourceId, title, onSent }: { kind: ReviewKind; sourceId: string; title: string; onSent?: (created: boolean) => void }) {
  const colors = useColors();
  const { isRTL, lang } = useLanguage();
  const ar = lang === 'ar';
  const { user } = useAuth();
  const { data } = useMySchool(user?.role === 'teacher');
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<null | boolean>(null);
  if (!data?.school) return null;

  const close = () => { if (!busy) { setOpen(false); setNote(''); setError(''); setDone(null); } };
  const send = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const out = await sendForReviewApi(kind, sourceId, note.trim());
      setDone(out.created);
      onSent?.(out.created);
    } catch (e) {
      setError(schoolErrorMessage(e, ar ? 'ar' : 'en'));
    } finally {
      setBusy(false);
    }
  };
  const align = isRTL ? 'right' : 'left';
  const label = ar ? 'أرسل للمدير' : 'Send to the manager';

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)}
        style={[styles.trigger, { borderColor: colors.border, borderRadius: colors.radius, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Ionicons name="paper-plane-outline" size={ICON.md} color={colors.primary} />
        <Text style={[styles.triggerText, { color: colors.foreground }]}>{label}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <KeyboardSafeView style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: colors.card, borderRadius: colors.radius }]}>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.foreground, textAlign: align }]}>{label}</Text>
            <Text numberOfLines={2} style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{title}</Text>
            {done === null ? (
              <>
                <TextInput
                  value={note} onChangeText={setNote} multiline maxLength={1000}
                  placeholder={ar ? 'ملاحظة للمدير (اختياري)' : 'A note for the manager (optional)'}
                  placeholderTextColor={colors.mutedForeground}
                  accessibilityLabel={ar ? 'ملاحظة للمدير' : 'Note for the manager'}
                  style={[styles.input, { color: colors.foreground, borderColor: colors.border, borderRadius: colors.radius, textAlign: align }]}
                />
                <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{ar ? SEND_NOTICE_AR : SEND_NOTICE_EN}</Text>
                {!!error && <Text style={[styles.body, { color: colors.destructive, textAlign: align }]}>{error}</Text>}
                <View style={[styles.actions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Pressable accessibilityRole="button" aria-disabled={busy} disabled={busy} onPress={() => void send()}
                    style={[styles.primary, { backgroundColor: colors.primary, borderRadius: colors.radius, opacity: busy ? 0.6 : 1 }]}>
                    {busy ? <ActivityIndicator color={readableOn(colors.primary, colors.primary)} /> : (
                      <Text style={[styles.primaryText, { color: readableOn(colors.primary, colors.primary) }]}>{ar ? 'إرسال' : 'Send'}</Text>
                    )}
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={close} style={styles.secondary}>
                    <Text style={[styles.secondaryText, { color: colors.foreground }]}>{ar ? 'إلغاء' : 'Cancel'}</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.foreground, textAlign: align }]}>
                  {done ? (ar ? 'أُرسلت إلى المدير.' : 'Sent to the manager.') : (ar ? 'هذه النسخة عند المدير بالفعل.' : 'The manager already has this version.')}
                </Text>
                <Pressable accessibilityRole="button" onPress={close} style={[styles.primary, { backgroundColor: colors.primary, borderRadius: colors.radius }]}>
                  <Text style={[styles.primaryText, { color: readableOn(colors.primary, colors.primary) }]}>{ar ? 'تم' : 'Done'}</Text>
                </Pressable>
              </>
            )}
          </View>
        </KeyboardSafeView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { alignItems: 'center', gap: SPACE.xs, minHeight: 44, paddingHorizontal: SPACE.md, borderWidth: 1 },
  triggerText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: SPACE.lg },
  sheet: { padding: SPACE.lg, gap: SPACE.md, maxWidth: 520, width: '100%', alignSelf: 'center' },
  heading: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg },
  body: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.body },
  input: { minHeight: 96, borderWidth: 1, padding: SPACE.md, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlignVertical: 'top' },
  actions: { gap: SPACE.sm, alignItems: 'center' },
  primary: { minHeight: 44, minWidth: 96, paddingHorizontal: SPACE.lg, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.label },
  secondary: { minHeight: 44, paddingHorizontal: SPACE.md, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.label },
});
```

Verify each import path and token name against a sibling file (`KeyboardSafeView`'s real path, `ICON.md`, `SPACE.xs`, `TYPE.label`); the names above are the ones PR 2's screens use. If `paper-plane-outline` is not in the Ionicons set the app imports, use `send-outline`.

- [ ] **Step 4: Wire it into the four places**

- `GeneratorResultActions.tsx`: add an optional prop `title?: string`; render `{savedId && title ? <SendToManager kind="saved_material" sourceId={savedId} title={title} /> : null}` next to the Save/Export row, in the same flex container, so it wraps with the other buttons. Pass `title` from the five generator screens that already pass `topic`/a title (`grep -n "GeneratorResultActions" app/ai-tools/*.tsx`; use the screen's own export title helper, e.g. `lessonPlanExportTitle(...)` in `lesson-plan.tsx`).
- The other three screens: render `<SendToManager kind="saved_material" | "evaluation" | "teaching_plan" sourceId={item.id} title={item.title} />` in the screen's action row. For an exam, only when `status` is `published` or `closed` (a draft may be sent per the server's ruling 4, but the spec lists «published exams», so the button follows the spec).

- [ ] **Step 5: Verify**

Run: `pnpm run typecheck` (root) and `cd artifacts/mobile && node --test services/__tests__/generatorScreens.test.ts services/__tests__/iconSystem.test.ts services/__tests__/ariaState.test.ts services/__tests__/cornerTheme.test.ts`. Expected: PASS (the pinned invariants include 44-pt targets, `aria-*`, icon scale, no `palette`).
Then check in the browser (`pnpm run dev:mobile:web`, API with `AI_LIVE_MODE=false`): register a throwaway teacher, join a school as in PR 1, save a lesson plan, tap «أرسل للمدير», send. Check phone and desktop widths, light and dark, Arabic. Say what you saw and what you did not check.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/components/school/SendToManager.tsx artifacts/mobile/components/ui/GeneratorResultActions.tsx artifacts/mobile/app
git diff --cached --stat
git commit -m "app: «أرسل للمدير» on generated results, saved materials, published exams and teaching plans"
```

(`git add artifacts/mobile/app` is broad; replace it with the exact files you touched.)

---

### Task 8: The manager's inbox and the review screen

**Files:**
- Create: `artifacts/mobile/components/school/SnapshotView.tsx`, `artifacts/mobile/components/school/ReviewThread.tsx`, `artifacts/mobile/app/manage-school/reviews/index.tsx`, `artifacts/mobile/app/manage-school/reviews/[id].tsx`
- Modify: `artifacts/mobile/app/manage-school/index.tsx`, `artifacts/mobile/services/usageAreas.ts`

**Interfaces:**
- Consumes: `listSchoolReviews`, `getReview`, `commentOnReview`, `approveReview`, `ReviewDetail`; `reviewStatusLabel`, `reviewKindLabel`, `staleLine`, `outlineOf`; `ManagerPage`, `Chip`, `ListCard`, `useManagerText`; `SegmentedControl`.
- Produces: `<ReviewThread reviewId={string} />` (loads, draws, comments, and approves for either viewer); `<SnapshotView snapshot={Record<string, unknown>} kind={ReviewKind} />`.

- [ ] **Step 1: Check the viewer shortcut**

Read `components/ui/LessonPlanView.tsx`'s props. If it renders a saved `lesson` material's `content` as it stands (the same object `saved_materials.content` holds), `SnapshotView` uses it for `kind === 'saved_material' && snapshot.type === 'lesson'`. If it needs props a snapshot does not carry, do not force it: use the outline for every kind except evaluations (ruling 16). Note which in the commit message.

- [ ] **Step 2: `SnapshotView`**

Create `components/school/SnapshotView.tsx`:

```tsx
/**
 * A frozen copy, drawn read-only. An exam is numbered questions with their keys; every other
 * kind is the structured outline of its content (services/schoolReviewView.ts `outlineOf`).
 */
import React from 'react';
import { Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useManagerText } from '@/components/school/ManagerPage';
import { outlineOf } from '@/services/schoolReviewView';
import type { ReviewKind } from '@/services/school';
import { SPACE } from '@/constants/theme';

function Outline({ value }: { value: unknown }) {
  const { body } = useManagerText();
  return (
    <View style={{ gap: SPACE.xs }}>
      {outlineOf(value).map((l, i) => (
        <Text key={i} selectable style={[body, { paddingStart: Math.min(l.depth, 6) * SPACE.md }]}>{l.text}</Text>
      ))}
    </View>
  );
}

export function SnapshotView({ snapshot, kind }: { snapshot: Record<string, unknown>; kind: ReviewKind }) {
  const colors = useColors();
  const { ar, body, caption, heading } = useManagerText();
  if (kind === 'evaluation' && Array.isArray(snapshot.questions)) {
    const qs = snapshot.questions as { body: unknown; expectedAnswer: unknown; marks?: string }[];
    return (
      <View style={{ gap: SPACE.lg }}>
        {qs.map((q, i) => (
          <View key={i} style={{ gap: SPACE.sm, padding: SPACE.md, borderWidth: 1, borderColor: colors.border, borderRadius: colors.radius, backgroundColor: colors.card }}>
            <Text style={heading}>{ar ? `السؤال ${i + 1}` : `Question ${i + 1}`}{q.marks ? `  (${q.marks})` : ''}</Text>
            <Outline value={q.body} />
            <Text style={[caption, { marginTop: SPACE.xs }]}>{ar ? 'الإجابة' : 'Answer'}</Text>
            <Outline value={q.expectedAnswer} />
          </View>
        ))}
      </View>
    );
  }
  const { kind: _kind, ...rest } = snapshot;
  return <Outline value={rest} />;
}
```

- [ ] **Step 3: `ReviewThread`**

Create `components/school/ReviewThread.tsx`. It loads `getReview(reviewId)` on focus, and draws: the title and a status chip; a «معلم سابق» label when `formerTeacher`; the teacher's note when present; the stale banner (`staleLine`); `SnapshotView`; the comments (author, side label, time); a comment box (multiline, `maxLength` 2000, `KeyboardSafeView` is the screen's, not this component's) shown when `canComment`; and «اعتماد» when `canApprove`. After a comment or approval it reloads. All states handled: loading spinner, a load error with «إعادة المحاولة», a 404 («لم يُعثر على المطلوب») via `schoolErrorMessage`, an in-flight guard (`useRef`) against a double tap, and an error line under the controls.

Write it with the same building blocks as `app/manage-school/index.tsx` (`useManagerText`, `Chip`, `ListCard`, `useFocusEffect`, `PressableScale`). Points that must be exactly right:

```tsx
export function ReviewThread({ reviewId }: { reviewId: string }) {
  // state: detail | null, loadError, error, busy, draft
  // load(): getReview(reviewId) -> setDetail; catch -> setLoadError(schoolErrorMessage(e, lang))
  // send(): trim; ignore empty; commentOnReview(reviewId, draft) -> setDraft(''); await load()
  // approve(): approveReview(reviewId) -> await load()
}
```

- Both actions share one `inFlight` ref and `busy` flag, as `Overview.act` does in `app/manage-school/index.tsx`.
- A manager's note box label is «أضف ملاحظة»; a teacher's is «ردّ». The button is «إرسال».
- When `detail.canComment` is false and `detail.formerTeacher`: show the caption «معلم سابق: لا يمكن إضافة ملاحظات».
- `accessibilityRole="header"` on the title; the status chip text is `reviewStatusLabel(status, lang)`; the approve button has `accessibilityLabel`.
- After the approve succeeds, `queryClient.invalidateQueries({ queryKey: MY_SCHOOL_QUERY_KEY })` so the Today card count drops (PR 2's `useMySchool` refetches on focus, but the web sidebar badge reads the query).

- [ ] **Step 4: The two screens**

`app/manage-school/reviews/[id].tsx`:

```tsx
import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ManagerPage, useManagerText } from '@/components/school/ManagerPage';
import { ReviewThread } from '@/components/school/ReviewThread';

export default function ManagerReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { ar } = useManagerText();
  return <ManagerPage title={ar ? 'مراجعة' : 'Review'}>{() => <ReviewThread reviewId={String(id)} />}</ManagerPage>;
}
```

`app/manage-school/reviews/index.tsx`: a `SegmentedControl` with the three tabs in this order — «بانتظار المراجعة», «عليها ملاحظات», «معتمد» (`reviewStatusLabel`), loading `listSchoolReviews(schoolId, status)` on focus and on tab change (guard against a stale response: ignore a result whose tab is no longer the selected one, as `teacher/[id].tsx` does with `fresh`). Rows in a `ListCard`: title, then `kind · teacherName · date` as a caption, `«معلم سابق»` appended when `formerTeacher`, a note-count when `commentCount > 0`; tap → `router.push('/manage-school/reviews/<id>')`. Empty state per tab (e.g. «لا شيء بانتظار المراجعة.»). Load error with «إعادة المحاولة».

- [ ] **Step 5: The overview row and the usage area**

In `app/manage-school/index.tsx`, add at the top of the overview (above «طلبات الانضمام»), always visible so the inbox is findable when empty: a pressable row «بانتظار المراجعة» with the count from `useMySchool().data?.waiting?.pendingReviews` (or load `listSchoolReviews(schoolId, 'pending')` in the same `Promise.all` as the requests; prefer the latter so the number matches the list), a chevron, `→ router.push('/manage-school/reviews')`. Update the file's header comment, which says «بانتظار المراجعة» arrives with PR 3.

In `services/usageAreas.ts`, map the two new route names the way `'manage-school'` is mapped: `'manage-school/reviews': 'profile'` follows whatever key shape that file uses for nested routes (read how `'manage-school'` and `teacher/[id]` are keyed and copy it; `usageAreas.test.ts` fails an unmapped route).

- [ ] **Step 6: Verify and commit**

Run: `pnpm run typecheck` (root); `cd artifacts/mobile && node --test services/__tests__/usageAreas.test.ts services/__tests__/cornerTheme.test.ts services/__tests__/iconSystem.test.ts services/__tests__/ariaState.test.ts services/__tests__/designScale.test.ts`. Expected: PASS.
Browser: as the manager, open the inbox with a seeded review, switch tabs, open it, write a note (status moves to «عليها ملاحظات»), approve. Phone and desktop, light and dark, Arabic. Report what was and was not checked.

```bash
git add artifacts/mobile/components/school/SnapshotView.tsx artifacts/mobile/components/school/ReviewThread.tsx artifacts/mobile/app/manage-school/reviews artifacts/mobile/app/manage-school/index.tsx artifacts/mobile/services/usageAreas.ts
git diff --cached --stat
git commit -m "app: the manager's review inbox and review screen"
```

---

### Task 9: Open published work, the teacher's reviews on their page, the Today card

**Files:**
- Modify: `artifacts/mobile/app/manage-school/teacher/[id].tsx`, `artifacts/mobile/components/today/SchoolWaitingCard.tsx` (only its header comment), `artifacts/mobile/components/ui/WebSidebar.tsx`
- Test: `services/__tests__/schoolFollowUp.test.ts` (already extended in Task 6)

**Interfaces:**
- Consumes: `openPublished`, `reviewKindOfPublished`, `listSchoolReviews`, `ReviewSummary`.

- [ ] **Step 1: Published rows open a review**

In `teacher/[id].tsx`, each row in «ما وصل إلى الطلاب» becomes a `PressableScale` (minimum 44 pt, `accessibilityRole="button"`, label «اضغط لعرض النسخة»). On press: guard with a ref, `openPublished(schoolId, teacherId, reviewKindOfPublished(p.kind), p.id)`, then `router.push('/manage-school/reviews/<review.id>')`. On failure show `schoolErrorMessage` above the list (a 404 here means the item stopped reaching students since the list loaded: say so with the mapped «لم يُعثر على المطلوب»). Add a chevron like the other rows. Update the file's header comment, which says rows are not tappable until PR 3.

- [ ] **Step 2: This teacher's reviews on their page**

Below «ما وصل إلى الطلاب», add «المراجعات»: the reviews whose `teacherId` is this teacher, from `listSchoolReviews(schoolId, 'pending' | 'commented' | 'approved')` filtered client-side (three small calls in the page's `load`, or one if you add a `teacherId` filter, which this plan does not): title, kind, status label, tap → the review. A teacher with none shows «لا مراجعات بعد.». Keep it below the live list and above nothing else; it is history, not a ranking, so no counts, no colours beyond the status chip's text.

- [ ] **Step 3: The sidebar badge**

`WebSidebar.tsx` shows PR 2's count of join requests on the school row. Make it `joinRequests + pendingReviews` (read the existing code for how it sums or reads `waiting`; the unit label in the accessibility text becomes «بانتظار الإجراء»/«waiting»). Keep the `99+` cap and the refresh-after-approve behaviour PR 2 fixed.

- [ ] **Step 4: Verify and commit**

Run: `pnpm run typecheck`; `cd artifacts/mobile && node --test services/__tests__/schoolFollowUp.test.ts services/__tests__/ariaState.test.ts services/__tests__/iconSystem.test.ts`. Browser: as the manager, open a teacher's published exam, see the copy, add a note; reload the teacher's page and see it under «المراجعات».

```bash
git add artifacts/mobile/app/manage-school/teacher artifacts/mobile/components/ui/WebSidebar.tsx artifacts/mobile/components/today/SchoolWaitingCard.tsx
git diff --cached --stat
git commit -m "app: a manager opens what reached students, sees a teacher's reviews, and the sidebar counts reviews"
```

---

### Task 10: The teacher's «ملاحظات المدير» and the «معتمد» badge

**Files:**
- Create: `artifacts/mobile/hooks/useMyReviews.ts`, `artifacts/mobile/components/school/ReviewBadge.tsx`, `artifacts/mobile/app/manager-notes/index.tsx`, `artifacts/mobile/app/manager-notes/[id].tsx`
- Modify: `artifacts/mobile/app/my-school.tsx`, `artifacts/mobile/services/usageAreas.ts`, and the three list screens found in step 4

**Interfaces:**
- Consumes: `getMyReviews`, `ReviewSummary`, `badgeFor`, `reviewStatusLabel`, `reviewKindLabel`, `ReviewThread`.
- Produces: `useMyReviews(enabled: boolean): { reviews: ReviewSummary[]; loading: boolean; reload: () => Promise<void> }` and `<ReviewBadge kind={ReviewKind} sourceId={string} itemUpdatedAt?={string | null} reviews={ReviewSummary[]} />`.

- [ ] **Step 1: The hook**

Create `hooks/useMyReviews.ts` as a copy of `hooks/useMySchool.ts`'s structure (read it: `alive` ref, quiet refetch on focus, keeps old data while refetching) with `getMyReviews()` in place of `getMySchool()`. It returns `{ reviews: data?.items ?? [], loading, reload }`. `enabled` is false for a teacher who is not in a school, so a teacher outside a school never calls the endpoint.

- [ ] **Step 2: The teacher's screens**

`app/manager-notes/index.tsx` («ملاحظات المدير»): a plain page (use the same band/back structure as `app/my-school.tsx`, not `ManagerPage`, which is for managers), with the teacher's reviews newest first: title, kind, status label, comment count, «معلم سابق» is not shown here (the teacher knows). Tap → `/manager-notes/<id>`. Empty: «لم ترسل شيئًا إلى المدير بعد.». `app/manager-notes/[id].tsx` renders `<ReviewThread reviewId=… />` in the same page frame. Both need `useLightStatusBar` if they draw a `Band` under the status bar (`statusBar.test.ts` fails otherwise).

- [ ] **Step 3: The «مدرستي» row**

In `app/my-school.tsx`, when the teacher is a member of a school, add a row «ملاحظات المدير» (chevron, 44 pt) → `/manager-notes`, with a small count of reviews that have status `commented` or `approved` since the teacher last looked **only if** a device-local «seen» value is already a pattern in the app (`grep -rn "AsyncStorage" artifacts/mobile/services | head`); if there is no ready pattern, show no count. Do not add a server-side read marker (it would need a migration; record that in the status log's known limits).

- [ ] **Step 4: The badge on list rows**

Create `components/school/ReviewBadge.tsx`: renders nothing unless `badgeFor(reviews, kind, sourceId, itemUpdatedAt)` is non-null; `'approved'` → a small chip «معتمد» with a filled `checkmark-circle` icon (`ICON.sm`) in `colors.primary` text via `readableOn(colors.primary, colors.card)`; `'previous'` → «نسخة سابقة» in `colors.mutedForeground`. Not amber (`palette.live` means *now*).

Find the three list screens and add the badge to each row, passing the row's own `updatedAt`:

```bash
cd artifacts/mobile
grep -rn "saved_materials\|SavedMaterial\|workspace/items" app/workspace app/(tabs) --include=*.tsx -l | head
grep -rn "evaluations" app/evaluations --include=*.tsx -l | head
ls app/teaching-plans
```

Each of those screens calls `useMyReviews(!!mySchool?.school)` once at the top (not per row) and passes `reviews` down. If a list row type has no `updatedAt`, use the API field that carries it (`grep -n "updatedAt" services/workspace.ts services/teachingPlans.ts`); if one of the three lists does not expose a version at all, show only `'approved'` there (omit `itemUpdatedAt`) and say so in the commit message.

- [ ] **Step 5: Verify and commit**

Run: `pnpm run typecheck`; `cd artifacts/mobile && node --test services/__tests__/usageAreas.test.ts services/__tests__/iconSystem.test.ts services/__tests__/statusBar.test.ts services/__tests__/ariaState.test.ts services/__tests__/designScale.test.ts`. Map the two new routes in `usageAreas.ts` (`manager-notes` → `'profile'`).
Browser: as the teacher, after the manager approved something, see «معتمد» on the row and the thread under «ملاحظات المدير»; reply to a note; edit the item and see «نسخة سابقة».

```bash
git add artifacts/mobile/hooks/useMyReviews.ts artifacts/mobile/components/school/ReviewBadge.tsx artifacts/mobile/app/manager-notes artifacts/mobile/app/my-school.tsx artifacts/mobile/services/usageAreas.ts
git diff --cached --stat
git commit -m "app: the teacher's «ملاحظات المدير» and the «معتمد» badge on their own lists"
```

(Add the three list screens you edited by exact path.)

---

### Task 11: «ما الجديد»

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `artifacts/mobile/services/i18n.ts`
- Test: `artifacts/mobile/services/__tests__/whatsNew.test.ts` (existing; it checks keys, date and route)

- [ ] **Step 1: Add the entry**

At the **top** of `WHATS_NEW` in `services/whatsNew.ts` add (the date is the day this merges; leave `2026-12-05` only if that is the merge day, otherwise edit it; a later day stays hidden until it comes):

```ts
  {
    id: 'school-review',
    date: '2026-12-05',
    roles: ['teacher'],
    titleKey: 'whatsNewSchoolReviewTitle',
    bodyKey: 'whatsNewSchoolReviewBody',
    route: '/my-school',
  },
```

`/my-school` is a screen every teacher may open (the test checks it). No `toolId`: it is not a tool (ruling 17).

- [ ] **Step 2: Add the strings, Arabic and English**

In `services/i18n.ts`, next to `whatsNewSkillsTitle` in **both** the Arabic block (~line 3474) and the English block (~line 7421):

```ts
    whatsNewSchoolReviewTitle: 'أرسل عملك إلى مدير المدرسة',
    whatsNewSchoolReviewBody: 'إن كنت في مدرسة على إقرأ، فاضغط «أرسل للمدير» على أي مادة أو امتحان أو خطة، ليراجعها المدير ويكتب ملاحظاته ويعتمدها. تبقى نسخة لدى المدرسة، وتجد ملاحظاته في «مدرستي».',
```
```ts
    whatsNewSchoolReviewTitle: 'Send your work to the school manager',
    whatsNewSchoolReviewBody: 'If you are in a school on Iqrra, tap «Send to the manager» on any material, exam or plan so the manager can review it, leave notes and approve it. The school keeps a copy, and the notes are under My school.',
```

Brand check: the Arabic uses «إقرأ» and the English uses **Iqrra** (CLAUDE.md). `ci.yml`'s brand step fails «اقرأ» as the product name.

- [ ] **Step 3: Run and commit**

Run: `cd artifacts/mobile && node --test services/__tests__/whatsNew.test.ts services/__tests__/i18n*.test.ts`. Expected: PASS (every key exists in both languages).

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/i18n.ts
git commit -m "app: «ما الجديد» for sending work to the school manager"
```

---

### Task 12: The end-to-end journey

**Files:**
- Create: `e2e/tests/school-review.spec.ts`
- Modify: `e2e/helpers/db.ts` (add helpers only if a needed one is missing)

The spec's e2e: *a teacher joins with the code, a manager approves, the teacher sends a lesson plan, the manager approves it, the teacher sees «معتمد»*.

- [ ] **Step 1: Read the two existing journeys**

Read `e2e/tests/share-link.spec.ts` and `e2e/helpers/journey.ts` and `e2e/helpers/db.ts` end to end. Reuse `signUpAndVerify`, `pinLocale`, `resetRateLimits`, `insertSavedMaterial`. Setup that needs the platform admin or a school (create the school with a join code, make the first teacher its manager, set both users' `school_id`) is done **directly in Postgres** from the helper, as `insertSavedMaterial` does; the journey itself is driven through the UI.

- [ ] **Step 2: Write the journey**

Steps, each a `test.step`, asserting "did it arrive" and never copy or scores (as the other specs do):

1. Two teachers sign up and verify (`signUpAndVerify`), in two browser contexts. A helper inserts a `schools` row with a `join_code`, sets the first teacher's `school_id` and inserts their `school_staff` row (manager).
2. The second teacher opens `/my-school`, enters the code, sees the waiting state.
3. The manager opens `/manage-school`, sees the request, approves it.
4. The second teacher reloads `/my-school` and sees the school name.
5. A helper inserts a saved lesson plan for the second teacher (`saved_materials`, type `lesson`, with a title containing a unique marker). The teacher opens it (`/workspace/…`), taps «أرسل للمدير» («Send to the manager» in the pinned English locale), sends.
6. The manager opens `/manage-school/reviews`, sees the title, opens it, taps the approve button.
7. The teacher opens their saved materials list and sees the approved badge on that row.

Pin the English locale as the others do, so selectors are the English strings from the components (`Send to the manager`, `Approve`, `Approved`). Give the step that signs up the same generous timeout the other specs use (`test.setTimeout(300_000)`).

- [ ] **Step 3: Run it**

Follow the CLAUDE.md «Browser smoke test» recipe: a **throwaway** database, `migrate`, `seed:assessment`, build the API and the web bundle with `EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true`, then `cd e2e && E2E_DATABASE_URL=<throwaway> pnpm test -- school-review.spec.ts`. Expected: PASS. If a step flakes on a slow machine, fix the wait (the exam-builder step's reload is the precedent), not by lengthening everything. Also run `tour.spec.ts` and `teacher-to-student.spec.ts` once: they must still pass (the tour and the home screen changed in PR 2, and this PR touches the profile screen).

- [ ] **Step 4: Commit**

```bash
git add e2e/tests/school-review.spec.ts e2e/helpers/db.ts
git diff --cached --stat
git commit -m "e2e: a teacher joins a school, sends a plan, the manager approves, the teacher sees it approved"
```

---

### Task 13: The status-log entry and the full verification

**Files:**
- Modify: `docs/status-log.md` (the new entry goes at the **top**), `STATUS.md` only if a line in it stopped being true

- [ ] **Step 1: Run everything CI runs**

```bash
pnpm run typecheck
cd artifacts/api-server && pnpm build && TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres pnpm test
cd ../mobile && pnpm test
cd ../../lib/db && TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres RLS_TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres pnpm test
cd ../curriculum && pnpm test && pnpm run verify
cd ../../artifacts/math-verifier && python -X utf8 test_equations.py
```

Report the counts honestly: tests passed, skipped and failed, for each. A skip is not a pass; say which suite skipped and why.

- [ ] **Step 2: Write the entry**

At the top of `docs/status-log.md`, above «School managers, part 2», add «School managers, part 3: reviews — 2026-12-05» (use the real date). Follow the part 2 entry's headings: what was built, what was verified and how, what was not verified, known limits. Known limits to record, each only if still true after the work:

- A re-send by two simultaneous requests can create two reviews (no lock on send).
- The 10-minute review push window is measured on rows that exist, as the join push is.
- `review_comments.side` is an addition to the spec's columns.
- Opening a published item freezes the copy at once (the spec froze it on the first note or approval).
- Viewers are an outline, not the per-tool viewers (state what Task 8 step 1 found).
- No server-side «seen» marker for the teacher's «ملاحظات المدير»; no count there unless a device-local pattern existed.
- A review whose teacher account was deleted keeps its snapshot with `teacher_id` null.
- Not checked on Android or in English/LTR, if not.
- Carry-over from PR 1/2 still open: the join-push window bypass, the email exposure to managers, the multi-subject homework label, archived exams counting, the undated published list, the sidebar highlight, the missing indexes.

- [ ] **Step 3: Review, then the PR**

Dispatch the final whole-branch review on the most capable model (the SDD skill's last step), fix what it finds in one pass, then:

```bash
git add docs/status-log.md
git commit -m "Status log: school managers, part 3"
```

The PR description follows the repo template. It states: the migration (additive, two tables, deferred, with grants), that deploy runs migrate before the new API revision takes traffic, the two new `systemDb` entries and why, that «ما الجديد» has an entry, and the rulings that deviate from the spec (1, 2). It is **not** a draft only if nothing in it is irreversible: it adds tables and no destructive SQL, so a normal PR, but say so.

---

## Self-review

**Spec coverage** (§ → task):

| Spec | Task |
| --- | --- |
| §1 `material_reviews`, `review_comments` | 1 |
| §1 sending again → new review; manager reuse when version matches | 3 (ruling 5), 4 |
| §2 sanitisers per kind with a test each | 2 |
| §2 404 for another school, a left teacher, a draft, another school's review | 3, 4 |
| §2 no student, mark, attempt, code in any response | 2, 3, 4 (serialised-body assertions) |
| §2 `rlsCoverage`, `systemDbFiles` | 1, 3, 5 |
| §2 leaving: live reads stop, reviews stay read-only, «معلم سابق» | 4 (ruling 8), 8 |
| §3.3 open a published item, «أضف ملاحظة»/«اعتماد» | 4, 8, 9 |
| §3.4 `/school/reviews` tabs | 8 (under `/manage-school/reviews`, PR 2 ruling 1) |
| §3.5 the review screen, stale banner, «اعتُمدت نسخة سابقة» | 4, 6, 8 |
| Entry: Today card line, sidebar | 5, 6, 9 |
| Notifications: manager push (10-minute window, night), teacher push on comment/approval | 5 |
| §4 «أرسل للمدير» in four places, optional note, «ستبقى نسخة لدى المدرسة» | 6, 7 |
| §4 «ملاحظات المدير» list with reply; «معتمد» badge, «نسخة سابقة» | 10 |
| §4 «ما الجديد» | 11 |
| §6 e2e | 12 |
| §6 `tourTargets` | not needed: the tour is PR 4 |

**Placeholder scan.** Task 4 step 1 lists the test bodies as one-line intents with their calls and assertions named rather than fully written out; the implementer writes each from the harness and `world()` seeding idioms it is told to copy. That is the plan's one place where test code is not literal, chosen because those tests share seeding that is verbatim in `schoolOversight.db.test.ts`. Tasks 7–10 name anchors by grep because the list/detail screens were not read while planning; each says what to find and what to pass.

**Type consistency.** `ReviewSummary`/`ReviewDetail` fields match between `schoolReviews.ts` (Task 3), `services/school.ts` (Task 6) and the screens. `listSchoolReviews` returns `{ status, items }` matching the route in Task 4. `sendForReview` returns `{ review, created }` and the route answers 201/200 on `created`, which `sendForReviewApi` reads. `waiting` is `{ joinRequests, pendingReviews }` in the route (Task 5), the type and the line (Task 6) and the sidebar (Task 9). `loadSource`'s `snapshot` is a thunk (Task 3), used as `build(src)` in Task 3 and 4. Push `data.screen` values match between `schoolReviewText.ts`, `schoolReviewNotify.ts` and `notificationDeepLink.ts`.

**Known soft spots for the reviewer to look at:** `reviewSources.ts`'s `read()` for exams returns a placeholder `snapshot` that `loadSource` replaces; and `GET /school/reviews/:id` shares a prefix with `/school/:schoolId/…` routes (no real collision, since third segments differ, and `uuidParam` 404s a literal).
