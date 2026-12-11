# «مسارك» — Student Path Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Grade 5–10 student sees a «مسارك» card on «المدرسة» and a path screen of a unit's lessons, each marked done, next, awaiting, locked or open, with practice scores as a separate marker.

**Architecture:** The path is assembled in the app from signals that exist: `/student/progress` (through the unchanged `lockState`) and curriculum order. One server addition: a read of the student's own best Math Corner score per lesson. All state logic is one pure module, `services/studentPath.ts`, tested first; the hook, card and screen only draw it.

**Tech Stack:** Expo / React Native (also web), expo-router, Express + Drizzle (one route), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-10-student-path-design.md` (read it first; its «amended» paragraph on subjects replaces what the first draft said).

## Global Constraints

- Worktree `/home/user/wt-student-path`, branch `claude/student-path`. `git add` named paths only, never `-A` or `.`; check `git diff --cached --stat` for files you did not touch. Never push to `main`; if `main` moves, merge it into the branch.
- Every commit message ends with these two lines, after a blank line:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01VikuhdKAgVj4494FSW2bPq`
- No `sed -i` / `perl -pi` on source; use the Edit tool (read the file first). Never read, cat or print a `.env`.
- A node is **done** only when its lesson is in `passedLessonIds`. A practice score never changes a state and never unlocks anything («Practice never feeds mastery»).
- No new table, no migration, no change to the existing `PUT /student/math-practice`.
- Latin product name «Iqrra» in copy; Arabic brand «إقرأ». Copy follows `i18nTerminology.test.ts`: «الطلبة» never «طلاب»; «رمز الربط» never «رمز الصف»; EN "link code"; tanwīn «ًا» not «اً».
- Computed in Latin digits; converted only at display time (the locale functions print the numbers they are given, as `firstRunProgress` does).
- Amber (`palette.live`) means *now*: only the `next` node wears it.
- Shapes from tokens: `RADIUS`, `SPACE`, `TYPE`, `ICON` (14/16/20/24), `useSurface()` (a card that takes it has no `borderWidth` of its own), `PressableScale`, `Entrance`, `useReduceMotion()`. Touch targets ≥ 44 pt. State is announced with `aria-selected` / `aria-pressed` / `aria-disabled`, never `accessibilityState`, and never by colour alone.
- New strings go in `services/locales/ar.ts` and `services/locales/en.ts`, not `i18n.ts`.
- Extensionless relative imports do not work under bare `node --test`: files in `services/` import with explicit `.ts`.
- The mobile suite prints nothing until it finishes (10+ minutes); that is not a hang.

## File Structure

| File | Responsibility |
| --- | --- |
| `artifacts/api-server/src/modules/mathPractice/practice.ts` (modify) | `bestPerLesson`: pure, best ratio per lesson across a student's rows |
| `artifacts/api-server/src/routes/mathPractice.ts` (modify) | `GET /student/math-practice` |
| `artifacts/mobile/services/studentPath.ts` (new, pure) | states, counts, unit/subject choice, grade rules, `cleanPractice` |
| `artifacts/mobile/services/studentPractice.ts` (new) | `getMyPractice()`, never throws |
| `artifacts/mobile/hooks/useStudentPath.ts` (new) | loads both reads, builds subjects/units/nodes |
| `artifacts/mobile/components/school/PathNodeRow.tsx` (new) | one node or list row |
| `artifacts/mobile/components/school/PathCard.tsx` (new) | the card on «المدرسة» |
| `artifacts/mobile/app/student-path.tsx` (new) | the path screen |
| `artifacts/mobile/app/(tabs)/school.tsx` (modify) | mounts `PathCard` |
| `artifacts/mobile/services/routeGating.ts` (modify) | `/student-path` allowed for non-teachers |
| `artifacts/mobile/services/locales/ar.ts`, `en.ts` (modify) | strings |
| `artifacts/mobile/services/whatsNew.ts` (modify) | «ما الجديد» entry |
| `docs/status-log.md` (modify) | the PR's write-up, at the TOP |

---

### Task 1: API — `GET /student/math-practice`

**Files:**
- Modify: `artifacts/api-server/src/modules/mathPractice/practice.ts` (append)
- Modify: `artifacts/api-server/src/modules/mathPractice/__tests__/practice.test.ts` (import line 3, append a `describe`)
- Modify: `artifacts/api-server/src/routes/mathPractice.ts` (import line 18, new route before `GET /classes/:id/math-practice`)
- Modify: `artifacts/api-server/src/routes/__tests__/mathPractice.db.test.ts` (append one `it` inside the existing `describeDb`)

**Interfaces:**
- Produces: `PracticeRow = { lessonId: string; correct: number; total: number }`; `bestPerLesson(rows: readonly PracticeRow[]): PracticeRow[]`; HTTP `GET /student/math-practice` → `200 { results: PracticeRow[] }` (student role only; 403 otherwise and while `STUDENT_ACCOUNTS` is off).

- [ ] **Step 1: Write the failing unit test.** In `practice.test.ts` change line 3 to
  `import { bestPerLesson, isMathsLesson, parsePractice, PRACTICE_TOTAL_MAX } from "../practice.ts";`
  and append at the end of the file:

```ts
describe("bestPerLesson", () => {
  it("keeps one row per lesson: the best ratio, the first on a tie", () => {
    const rows = [
      { lessonId: "b", correct: 5, total: 10 },
      { lessonId: "a", correct: 3, total: 10 },
      { lessonId: "a", correct: 8, total: 10 },
      { lessonId: "b", correct: 1, total: 2 },
      { lessonId: "a", correct: 4, total: 5 },
    ];
    assert.deepEqual(bestPerLesson(rows), [
      { lessonId: "a", correct: 8, total: 10 },
      { lessonId: "b", correct: 5, total: 10 },
    ]);
  });

  it("compares ratios, not raw counts (2 of 2 beats 9 of 10)", () => {
    assert.deepEqual(
      bestPerLesson([{ lessonId: "a", correct: 9, total: 10 }, { lessonId: "a", correct: 2, total: 2 }]),
      [{ lessonId: "a", correct: 2, total: 2 }],
    );
  });

  it("is empty for no rows and does not mutate its input", () => {
    assert.deepEqual(bestPerLesson([]), []);
    const rows = [{ lessonId: "a", correct: 1, total: 2 }];
    bestPerLesson(rows);
    assert.deepEqual(rows, [{ lessonId: "a", correct: 1, total: 2 }]);
  });
});
```

- [ ] **Step 2: Run it, see it fail.**
  Run: `cd artifacts/api-server && node --experimental-strip-types --test src/modules/mathPractice/__tests__/practice.test.ts`
  Expected: FAIL (`bestPerLesson` is not exported).

- [ ] **Step 3: Implement.** Append to `practice.ts`:

```ts
export interface PracticeRow { lessonId: string; correct: number; total: number }

/**
 * One row per lesson: the best ratio across a student's linked roster rows, the
 * first on a tie. The same comparison the write uses in SQL (cross-multiplied,
 * so 2 of 2 beats 9 of 10). Sorted by lesson id so the response is stable.
 */
export function bestPerLesson(rows: readonly PracticeRow[]): PracticeRow[] {
  const best = new Map<string, PracticeRow>();
  for (const r of rows) {
    const cur = best.get(r.lessonId);
    if (!cur || r.correct * cur.total > cur.correct * r.total) {
      best.set(r.lessonId, { lessonId: r.lessonId, correct: r.correct, total: r.total });
    }
  }
  return [...best.values()].sort((a, b) => (a.lessonId < b.lessonId ? -1 : a.lessonId > b.lessonId ? 1 : 0));
}
```

- [ ] **Step 4: Run it, see it pass.** Same command. Expected: PASS.

- [ ] **Step 5: Write the failing route test.** Inside the existing `describeDb(...)` block of `mathPractice.db.test.ts`, after its last `it`, add (the block's `call`, `save`, `db`, `on`, `off`, `w`, `MATHS`, `MATHS_2` already exist):

```ts
  it("GET /student/math-practice returns the account's own best score per lesson and nobody else's", async () => {
    await db.pool.query(`TRUNCATE math_practice_results`);
    await save(w.users.studentA, { lessonId: MATHS, correct: 7, total: 10 });
    await save(w.users.studentA, { lessonId: MATHS, correct: 4, total: 10 });
    await save(w.users.studentB, { lessonId: MATHS_2, correct: 10, total: 10 });

    const a = await call(on, "GET", "/student/math-practice", w.users.studentA);
    assert.equal(a.status, 200, on.logs().slice(-1500));
    assert.deepEqual(a.json, { results: [{ lessonId: MATHS, correct: 7, total: 10 }] });

    const b = await call(on, "GET", "/student/math-practice", w.users.studentB);
    assert.deepEqual(b.json, { results: [{ lessonId: MATHS_2, correct: 10, total: 10 }] });
  });

  it("GET /student/math-practice is empty for an account with no roster row, and closed to other roles and while student accounts are off", async () => {
    const none = await call(on, "GET", "/student/math-practice", w.users.studentUnlinked);
    assert.equal(none.status, 200);
    assert.deepEqual(none.json, { results: [] });
    for (const userId of [w.users.t1, w.users.parentA]) {
      assert.equal((await call(on, "GET", "/student/math-practice", userId)).status, 403);
    }
    assert.equal((await call(off, "GET", "/student/math-practice", w.users.studentA)).status, 403);
    assert.equal((await call(on, "GET", "/student/math-practice")).status, 401);
  });
```

- [ ] **Step 6: Implement the route.** In `routes/mathPractice.ts` change line 18 to
  `import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";`,
  change line 24 to
  `import { bestPerLesson, parsePractice } from "../modules/mathPractice/practice.ts";`,
  and insert this above the `router.get("/classes/:id/math-practice", …)` block:

```ts
// A student reads their own best score per lesson (the Student Path draws it as a
// marker beside a lesson; it never counts as mastery). Own rows only: the ids come
// from the account's self-linked roster rows, never from the request.
router.get("/student/math-practice", async (req: AuthenticatedRequest, res) => {
  try {
    if (!studentAccountsEnabled()) {
      res.status(403).json({ code: "student_accounts_disabled", error: "Parent and student accounts are not available yet." });
      return;
    }
    const rows = await selfLinkedStudentIds(req.user!.id);
    if (rows.length === 0) {
      res.json({ results: [] });
      return;
    }
    const found = await db
      .select({ lessonId: mathPracticeResults.lessonId, correct: mathPracticeResults.correct, total: mathPracticeResults.total })
      .from(mathPracticeResults)
      .where(inArray(mathPracticeResults.studentId, rows));
    res.json({ results: bestPerLesson(found) });
  } catch (err) {
    logger.error({ err }, "math practice read failed");
    res.status(500).json({ error: "Failed to load your practice" });
  }
});
```

  The existing `router.use("/student/math-practice", authMiddleware, requireRole("student"))` already guards it (path-scoped), so add no middleware.

- [ ] **Step 7: Verify.**
  Run: `cd artifacts/api-server && pnpm run typecheck && pnpm build && node --experimental-strip-types --test src/modules/mathPractice/__tests__/practice.test.ts src/routes/__tests__/mathPractice.db.test.ts src/routes/__tests__/mountOrder.test.ts`
  Expected: typecheck clean; unit tests PASS. The `.db.test.ts` is **skipped** without a Postgres (`DATABASE_URL`, see `LOCAL_SETUP.md`): if a throwaway Postgres is available, run it for real and see both new tests pass; if not, say in the PR that CI is the first place they run. `mountOrder` must still pass (the route is path-scoped).

- [ ] **Step 8: Commit.**

```bash
git add artifacts/api-server/src/modules/mathPractice/practice.ts artifacts/api-server/src/modules/mathPractice/__tests__/practice.test.ts artifacts/api-server/src/routes/mathPractice.ts artifacts/api-server/src/routes/__tests__/mathPractice.db.test.ts
git diff --cached --stat
git commit -m "API: a student reads their own best Math Corner score per lesson

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhdKAgVj4494FSW2bPq"
```

---

### Task 2: The path logic — `services/studentPath.ts`

**Files:**
- Create: `artifacts/mobile/services/studentPath.ts`
- Create: `artifacts/mobile/services/__tests__/studentPath.test.ts`

**Interfaces:**
- Consumes: `lockState`, `MasteryProgress`, `NO_PROGRESS` from `./lessonLock.ts`.
- Produces:
  - `type PathState = 'done' | 'awaiting' | 'next' | 'locked' | 'open'`
  - `interface PracticeScore { lessonId: string; correct: number; total: number }`
  - `interface PathNode { lessonId: string; state: PathState; practice: PracticeScore | null }`
  - `interface PathCounts { done: number; total: number }`
  - `interface PathUnit { id: string; subjectId: string; lessonIds: readonly string[] }`
  - `blockingLessonId(lessonIds, progress): string | null` (the first quiz lesson not passed; the gate's own rule, not `lockState().blockedBy`)
  - `pathNodes(lessonIds, progress, practice): PathNode[]`
  - `pathCounts(lessonIds, progress): PathCounts`
  - `leadNode(nodes): PathNode | null` (the first `next` or `awaiting`)
  - `pickUnitId(units, progress): string | null`
  - `pathStyle(gradeId): 'nodes' | 'list' | null`, `pathGradeId(gradeIds): string | null`, `showsPathCard(user): boolean`
  - `orderSubjectIds(candidates, preferred?): string[]`
  - `cleanPractice(raw: unknown): PracticeScore[]`

- [ ] **Step 1: Write the failing test.** Create `studentPath.test.ts`:

```ts
/**
 * «مسارك»: what a student's path says about each lesson. The rules that matter:
 * only a passed quiz makes a lesson done, practice never changes a state, a lesson
 * with no quiz is plain "open" and never blocks, and a gate that is off or a read
 * that failed draws no progress at all (it fails open, like the lock).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { NO_PROGRESS, type MasteryProgress } from '../lessonLock.ts';
import {
  blockingLessonId,
  cleanPractice,
  leadNode,
  orderSubjectIds,
  pathCounts,
  pathGradeId,
  pathNodes,
  pathStyle,
  pickUnitId,
  showsPathCard,
} from '../studentPath.ts';

const LESSONS = ['l1', 'l2', 'l3', 'l4'];

function progress(over: Partial<MasteryProgress> = {}): MasteryProgress {
  return { enabled: true, passedLessonIds: [], awaitingLessonIds: [], quizLessonIds: [], retakeEvaluationIds: [], ...over };
}
const states = (nodes: ReturnType<typeof pathNodes>) => nodes.map(n => n.state);

describe('pathNodes', () => {
  it('marks the first unpassed quiz lesson next, the ones after it locked, earlier passed ones done', () => {
    const p = progress({ quizLessonIds: ['l1', 'l2', 'l4'], passedLessonIds: ['l1'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['done', 'next', 'locked', 'locked']);
  });

  it('draws a handed-in quiz as awaiting, and keeps what follows locked', () => {
    const p = progress({ quizLessonIds: ['l2'], awaitingLessonIds: ['l2'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['open', 'awaiting', 'locked', 'locked']);
  });

  it('marks the last lesson next when it holds the only unpassed quiz (nothing after it is locked)', () => {
    assert.deepEqual(states(pathNodes(LESSONS, progress({ quizLessonIds: ['l4'] }), [])), ['open', 'open', 'open', 'next']);
    const done = progress({ quizLessonIds: ['l3', 'l4'], passedLessonIds: ['l3'] });
    assert.deepEqual(states(pathNodes(LESSONS, done, [])), ['open', 'open', 'done', 'next']);
  });

  it('leaves a lesson with no quiz open, and it never blocks the next one', () => {
    assert.deepEqual(states(pathNodes(LESSONS, progress(), [])), ['open', 'open', 'open', 'open']);
    const p = progress({ quizLessonIds: ['l3'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['open', 'open', 'next', 'open']);
  });

  it('draws everything done once every quiz is passed', () => {
    const p = progress({ quizLessonIds: ['l1', 'l2'], passedLessonIds: ['l1', 'l2'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['done', 'done', 'open', 'open']);
  });

  it('counts a lesson the server lists as passed (a teacher override is already inside that list)', () => {
    const p = progress({ quizLessonIds: ['l2'], passedLessonIds: ['l1'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['done', 'next', 'locked', 'locked']);
  });

  it('draws no progress while the gate is off or the read failed', () => {
    const off = { ...progress({ quizLessonIds: ['l1'], passedLessonIds: ['l2'] }), enabled: false };
    assert.deepEqual(states(pathNodes(LESSONS, off, [])), ['open', 'open', 'open', 'open']);
    assert.deepEqual(states(pathNodes(LESSONS, NO_PROGRESS, [])), ['open', 'open', 'open', 'open']);
  });

  it('attaches a practice score to its lesson and never lets it change a state', () => {
    const p = progress({ quizLessonIds: ['l1'] });
    const practice = [{ lessonId: 'l1', correct: 10, total: 10 }, { lessonId: 'l3', correct: 9, total: 10 }];
    const withScores = pathNodes(LESSONS, p, practice);
    const without = pathNodes(LESSONS, p, []);
    assert.deepEqual(states(withScores), states(without));
    assert.deepEqual(withScores[0]!.practice, { lessonId: 'l1', correct: 10, total: 10 });
    assert.equal(withScores[1]!.practice, null);
    assert.equal(withScores[2]!.practice?.correct, 9);
    assert.equal(withScores[0]!.state, 'next');
  });

  it('does not mutate its inputs', () => {
    const p = progress({ quizLessonIds: ['l1'] });
    const frozen = JSON.stringify(p);
    pathNodes(LESSONS, p, []);
    assert.equal(JSON.stringify(p), frozen);
  });
});

describe('blockingLessonId', () => {
  it('is the first quiz lesson not passed, even when it is the last lesson', () => {
    assert.equal(blockingLessonId(LESSONS, progress({ quizLessonIds: ['l2', 'l4'] })), 'l2');
    assert.equal(blockingLessonId(LESSONS, progress({ quizLessonIds: ['l2', 'l4'], passedLessonIds: ['l2'] })), 'l4');
  });

  it('is null with every quiz passed, with no quiz, and while the gate is off', () => {
    assert.equal(blockingLessonId(LESSONS, progress({ quizLessonIds: ['l1'], passedLessonIds: ['l1'] })), null);
    assert.equal(blockingLessonId(LESSONS, progress()), null);
    assert.equal(blockingLessonId(LESSONS, NO_PROGRESS), null);
  });
});

describe('leadNode', () => {
  it('is the first next or awaiting node, or null', () => {
    const p = progress({ quizLessonIds: ['l2'] });
    assert.equal(leadNode(pathNodes(LESSONS, p, []))?.lessonId, 'l2');
    const a = progress({ quizLessonIds: ['l2'], awaitingLessonIds: ['l2'] });
    assert.equal(leadNode(pathNodes(LESSONS, a, []))?.state, 'awaiting');
    assert.equal(leadNode(pathNodes(LESSONS, progress(), [])), null);
  });
});

describe('pathCounts', () => {
  it('counts quiz lessons only: passed over passed-plus-waiting', () => {
    const p = progress({ quizLessonIds: ['l2', 'l3'], passedLessonIds: ['l1'] });
    assert.deepEqual(pathCounts(LESSONS, p), { done: 1, total: 3 });
  });

  it('is 0 of 0 with no quiz, and while the gate is off', () => {
    assert.deepEqual(pathCounts(LESSONS, progress()), { done: 0, total: 0 });
    assert.deepEqual(pathCounts(LESSONS, NO_PROGRESS), { done: 0, total: 0 });
  });

  it('ignores a quiz for a lesson outside this unit', () => {
    assert.deepEqual(pathCounts(LESSONS, progress({ quizLessonIds: ['elsewhere'] })), { done: 0, total: 0 });
  });
});

describe('pickUnitId', () => {
  const units = [
    { id: 'u1', subjectId: 'mathematics', lessonIds: ['a1', 'a2'] },
    { id: 'u2', subjectId: 'mathematics', lessonIds: ['b1', 'b2'] },
    { id: 'u3', subjectId: 'science', lessonIds: ['c1', 'c2'] },
  ];

  it('is the first unit that holds a blocking quiz lesson, in any subject', () => {
    assert.equal(pickUnitId(units, progress({ quizLessonIds: ['c1'] })), 'u3');
    assert.equal(pickUnitId(units, progress({ quizLessonIds: ['b2', 'c1'] })), 'u2');
  });

  it('finds a unit whose only unpassed quiz is its last lesson', () => {
    assert.equal(pickUnitId(units, progress({ quizLessonIds: ['c2'] })), 'u3');
    assert.equal(pickUnitId(units, progress({ quizLessonIds: ['a2', 'c2'], passedLessonIds: ['a2'] })), 'u3');
  });

  it('skips a unit whose quizzes are all passed', () => {
    const p = progress({ quizLessonIds: ['a1', 'b1'], passedLessonIds: ['a1'] });
    assert.equal(pickUnitId(units, p), 'u2');
  });

  it('falls back to the first unit when nothing blocks, the gate is off, or there are no units', () => {
    assert.equal(pickUnitId(units, progress()), 'u1');
    assert.equal(pickUnitId(units, NO_PROGRESS), 'u1');
    assert.equal(pickUnitId([], progress()), null);
  });
});

describe('grade rules', () => {
  it('draws nodes for Grades 5–9, the list for Grade 10, and nothing for the rest', () => {
    for (const g of ['grade-5', 'grade-6', 'grade-7', 'grade-8', 'grade-9']) assert.equal(pathStyle(g), 'nodes', g);
    assert.equal(pathStyle('grade-10'), 'list');
    for (const g of ['grade-1', 'grade-4', 'grade-11', 'tawjihi', '']) assert.equal(pathStyle(g), null, g);
  });

  it('takes the first Grade 5–10 among a student\'s grades', () => {
    assert.equal(pathGradeId(['grade-3', 'grade-6', 'grade-10']), 'grade-6');
    assert.equal(pathGradeId(['grade-3']), null);
    assert.equal(pathGradeId(undefined), null);
    assert.equal(pathGradeId([]), null);
  });

  it('shows the card to a student in Grade 5–10 only', () => {
    assert.equal(showsPathCard({ role: 'student', gradeIds: ['grade-7'] }), true);
    assert.equal(showsPathCard({ role: 'student', gradeIds: ['grade-4'] }), false);
    assert.equal(showsPathCard({ role: 'student', gradeIds: [] }), false);
    assert.equal(showsPathCard({ role: 'parent', gradeIds: ['grade-7'] }), false);
    assert.equal(showsPathCard({ role: 'teacher', gradeIds: ['grade-7'] }), false);
    assert.equal(showsPathCard(null), false);
    assert.equal(showsPathCard(undefined), false);
  });
});

describe('orderSubjectIds', () => {
  it('puts mathematics first, then the rest in their given order', () => {
    assert.deepEqual(orderSubjectIds(['arabic', 'english', 'mathematics', 'science']), ['mathematics', 'arabic', 'english', 'science']);
  });

  it('puts the student\'s own subjects before mathematics, in their order', () => {
    assert.deepEqual(
      orderSubjectIds(['arabic', 'mathematics', 'science'], ['science', 'arabic']),
      ['science', 'arabic', 'mathematics'],
    );
  });

  it('ignores a preferred subject that has no book, and keeps an empty list empty', () => {
    assert.deepEqual(orderSubjectIds(['arabic', 'mathematics'], ['chemistry']), ['mathematics', 'arabic']);
    assert.deepEqual(orderSubjectIds([]), []);
  });
});

describe('cleanPractice', () => {
  it('keeps well-formed scores and drops anything else', () => {
    const raw = [
      { lessonId: 'a', correct: 8, total: 10 },
      { lessonId: 'b', correct: 11, total: 10 },
      { lessonId: 'c', correct: 1, total: 0 },
      { lessonId: 'd', correct: -1, total: 5 },
      { lessonId: 'e', correct: 1.5, total: 5 },
      { correct: 1, total: 2 },
      null,
      'x',
    ];
    assert.deepEqual(cleanPractice(raw), [{ lessonId: 'a', correct: 8, total: 10 }]);
  });

  it('answers [] for anything that is not a list', () => {
    for (const raw of [undefined, null, {}, 'a', 3]) assert.deepEqual(cleanPractice(raw), []);
  });
});
```

- [ ] **Step 2: Run it, see it fail.**
  Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/studentPath.test.ts`
  Expected: FAIL (cannot find `../studentPath.ts`).

- [ ] **Step 3: Implement.** Create `studentPath.ts`:

```ts
/**
 * «مسارك» — what a student's path says about each lesson of a unit.
 * Design: docs/superpowers/specs/2026-12-10-student-path-design.md.
 *
 * Pure and free of React Native, so the bare runner loads it
 * (services/__tests__/studentPath.test.ts). It adds no rule of its own about
 * locking: `lockState` (lessonLock.ts) decides which lessons are held back, and a
 * gate that is off or a progress read that failed (`NO_PROGRESS`) draws nothing
 * done, nothing next, nothing locked — it fails open, exactly as the lock does.
 *
 * **Only a passed quiz makes a lesson done.** A Math Corner practice score is a
 * separate marker on the node; it never changes a state and never unlocks anything
 * (the schema says «Practice never feeds mastery»). A lesson with no open quiz is
 * plain `open`: nothing has checked it, so it is never «done» and never blocks.
 */
import { lockState, type MasteryProgress } from './lessonLock.ts';

export type PathState = 'done' | 'awaiting' | 'next' | 'locked' | 'open';

export interface PracticeScore {
  lessonId: string;
  correct: number;
  total: number;
}

export interface PathNode {
  lessonId: string;
  state: PathState;
  practice: PracticeScore | null;
}

export interface PathCounts {
  done: number;
  total: number;
}

export interface PathUnit {
  id: string;
  subjectId: string;
  lessonIds: readonly string[];
}

/**
 * The lesson holding the rest of the unit back: the first quiz lesson not yet passed,
 * which is the gate's own rule. Deliberately NOT `lockState().blockedBy`: that is null
 * whenever nothing after the blocking lesson is locked, so a unit whose only unpassed
 * quiz is its last lesson would have no `next` and would be skipped by `pickUnitId`.
 */
export function blockingLessonId(lessonIds: readonly string[], progress: MasteryProgress): string | null {
  if (!progress.enabled) return null;
  const quiz = new Set(progress.quizLessonIds);
  const passed = new Set(progress.passedLessonIds);
  return lessonIds.find(id => quiz.has(id) && !passed.has(id)) ?? null;
}

export function pathNodes(
  lessonIds: readonly string[],
  progress: MasteryProgress,
  practice: readonly PracticeScore[],
): PathNode[] {
  const scores = new Map(practice.map(p => [p.lessonId, p]));
  const passed = new Set(progress.passedLessonIds);
  const awaiting = new Set(progress.awaitingLessonIds);
  const lock = lockState(lessonIds, progress);
  const blocking = blockingLessonId(lessonIds, progress);
  return lessonIds.map(lessonId => {
    let state: PathState = 'open';
    if (progress.enabled) {
      if (passed.has(lessonId)) state = 'done';
      else if (awaiting.has(lessonId)) state = 'awaiting';
      else if (lock.locked.has(lessonId)) state = 'locked';
      else if (lessonId === blocking) state = 'next';
    }
    return { lessonId, state, practice: scores.get(lessonId) ?? null };
  });
}

/** The lesson the unit is waiting on: the first `next`, or the quiz handed in and not yet released. */
export function leadNode(nodes: readonly PathNode[]): PathNode | null {
  return nodes.find(n => n.state === 'next' || n.state === 'awaiting') ?? null;
}

/**
 * «٣ من ٨ دروس»: counted over lessons that have (or had) a quiz, so a lesson
 * nothing checks is never counted as pending. 0 of 0 means "no quizzes here".
 */
export function pathCounts(lessonIds: readonly string[], progress: MasteryProgress): PathCounts {
  if (!progress.enabled) return { done: 0, total: 0 };
  const quiz = new Set(progress.quizLessonIds);
  const passed = new Set(progress.passedLessonIds);
  let done = 0;
  let total = 0;
  for (const id of lessonIds) {
    if (passed.has(id)) {
      done += 1;
      total += 1;
    } else if (quiz.has(id)) {
      total += 1;
    }
  }
  return { done, total };
}

/** The first unit holding a blocking quiz lesson, whatever its subject; else the first unit. */
export function pickUnitId(units: readonly PathUnit[], progress: MasteryProgress): string | null {
  for (const u of units) {
    if (blockingLessonId(u.lessonIds, progress)) return u.id;
  }
  return units[0]?.id ?? null;
}

const NODE_GRADES: readonly string[] = ['grade-5', 'grade-6', 'grade-7', 'grade-8', 'grade-9'];

/** Rounded nodes for Grades 5–9, the compact list for Grade 10, nothing outside Grades 5–10. */
export function pathStyle(gradeId: string): 'nodes' | 'list' | null {
  if (NODE_GRADES.includes(gradeId)) return 'nodes';
  return gradeId === 'grade-10' ? 'list' : null;
}

export function pathGradeId(gradeIds: readonly string[] | null | undefined): string | null {
  return (gradeIds ?? []).find(g => pathStyle(g) !== null) ?? null;
}

/** The card is a student's, in Grade 5–10. A parent, a teacher and Grades 1–4 never see it. */
export function showsPathCard(user: { role?: string; gradeIds?: readonly string[] } | null | undefined): boolean {
  return user?.role === 'student' && pathGradeId(user.gradeIds) !== null;
}

/**
 * Subjects in the order the switcher shows them. A student's grade picker saves no
 * subjects, so `preferred` is normally empty: mathematics leads, the rest keep the
 * catalog's order. Anything in `preferred` that is not a candidate is ignored.
 */
export function orderSubjectIds(candidates: readonly string[], preferred: readonly string[] = []): string[] {
  const rank = (id: string): number => {
    const p = preferred.indexOf(id);
    if (p >= 0) return p;
    return id === 'mathematics' ? preferred.length : preferred.length + 1;
  };
  return candidates
    .map((id, index) => ({ id, index }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.index - b.index)
    .map(x => x.id);
}

/** What the practice read may hand back, defended: a malformed row is dropped, never drawn. */
export function cleanPractice(raw: unknown): PracticeScore[] {
  if (!Array.isArray(raw)) return [];
  const out: PracticeScore[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const { lessonId, correct, total } = r as Record<string, unknown>;
    if (
      typeof lessonId === 'string' &&
      Number.isInteger(correct) &&
      Number.isInteger(total) &&
      (total as number) > 0 &&
      (correct as number) >= 0 &&
      (correct as number) <= (total as number)
    ) {
      out.push({ lessonId, correct: correct as number, total: total as number });
    }
  }
  return out;
}
```

- [ ] **Step 4: Run it, see it pass.** Same command. Expected: all PASS.

- [ ] **Step 5: Commit.**

```bash
git add artifacts/mobile/services/studentPath.ts artifacts/mobile/services/__tests__/studentPath.test.ts
git diff --cached --stat
git commit -m "Student path: the pure rules (states, counts, unit and subject choice, grade bands)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhdKAgVj4494FSW2bPq"
```

---

### Task 3: Strings, the practice read and the hook

**Files:**
- Modify: `artifacts/mobile/services/locales/ar.ts` (after `classResultWeakest`)
- Modify: `artifacts/mobile/services/locales/en.ts` (after `classResultWeakest`)
- Create: `artifacts/mobile/services/studentPractice.ts`
- Create: `artifacts/mobile/hooks/useStudentPath.ts`

**Interfaces:**
- Consumes: everything Task 2 produces; `getMyProgress` (`services/studentExam.ts`); `apiJson` (`services/apiClient.ts`); `SUBJECTS`, `getBooksForSubjectGrade`, `getUnitsForBook`, `getLessonsForUnit`, `getLessonById`, `getUnitById`, `isCurriculumBookVisible` (all through `@/services/curriculumData`); `unitNames` (`@/services/contentLanguage`).
- Produces: locale keys `pathKicker`, `pathCardNext`, `pathCardWaiting`, `pathCardOpen`, `pathCardCount(done,total)`, `pathTitle`, `pathSubject`, `pathStateDone`, `pathStateNext`, `pathStateAwaiting`, `pathStateLocked`, `pathStateOpen`, `pathPractice(correct,total)`, `pathNoQuizzes`, `pathEmpty`; `getMyPractice(): Promise<PracticeScore[]>`; and

```ts
export interface PathViewNode extends PathNode { title: string }
export interface StudentPathView {
  ready: boolean;                 // both reads answered (or failed) and the student is eligible
  gradeId: string | null;
  style: 'nodes' | 'list' | null;
  subjectIds: string[];           // the switcher, in order
  subjectId: string | null;
  unitId: string | null;
  unitTitle: string;
  nodes: PathViewNode[];
  counts: PathCounts;
  lead: PathViewNode | null;
}
export function useStudentPath(wantedSubjectId?: string | null): StudentPathView
```

- [ ] **Step 1: Add the strings.** In `locales/ar.ts`, after the `classResultWeakest` line, add:

```ts
  pathKicker: 'مسارك',
  pathCardNext: 'الدرس التالي',
  pathCardWaiting: 'بانتظار معلمك',
  pathCardOpen: 'افتح الدرس',
  // «أنجزت N من M», as `firstRunProgress`: grammatical at any count (a «دروس» suffix is not at 1 or 2).
  pathCardCount: (done: number, total: number) => `أنجزت ${done} من ${total}`,
  pathTitle: 'مسارك',
  pathSubject: 'المادة',
  pathStateDone: 'منجز',
  pathStateNext: 'الدرس التالي',
  pathStateAwaiting: 'بانتظار معلمك',
  pathStateLocked: 'مقفل',
  pathStateOpen: 'مفتوح',
  pathPractice: (correct: number, total: number) => `تدرّبت · ${correct} من ${total}`,
  pathNoQuizzes: 'لم يضع معلمك اختبارات لهذه الوحدة بعد.',
  pathEmpty: 'لا توجد دروس في هذه الوحدة بعد.',
```

  In `locales/en.ts`, after its `classResultWeakest` line:

```ts
  pathKicker: 'Your path',
  pathCardNext: 'Next lesson',
  pathCardWaiting: 'Waiting for your teacher',
  pathCardOpen: 'Open a lesson',
  pathCardCount: (done: number, total: number) => `${done} of ${total} done`,
  pathTitle: 'Your path',
  pathSubject: 'Subject',
  pathStateDone: 'Done',
  pathStateNext: 'Next lesson',
  pathStateAwaiting: 'Waiting for your teacher',
  pathStateLocked: 'Locked',
  pathStateOpen: 'Open',
  pathPractice: (correct: number, total: number) => `Practised · ${correct} of ${total}`,
  pathNoQuizzes: "Your teacher hasn't set any quizzes for this unit yet.",
  pathEmpty: 'There are no lessons in this unit yet.',
```

  Read the lines you insert after first, to keep the file's two-space indentation.

- [ ] **Step 2: Run the key and terminology guards.**
  Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/i18nTerminology.test.ts services/__tests__/i18nKeys*.test.ts`
  Expected: PASS. (A key present in one language file only, a «طلاب» or a bare `اً` fails here; fix the copy, not the test.)

- [ ] **Step 3: The practice read.** Create `services/studentPractice.ts`:

```ts
/**
 * The signed-in student's best Math Corner score per maths lesson, for the markers
 * on «مسارك». Never throws: a failed read costs the markers, never the path.
 * Maths only, and only for a student with a class (scores are stored per class roster row).
 */
import { apiJson } from './apiClient.ts';
import { cleanPractice, type PracticeScore } from './studentPath.ts';

export async function getMyPractice(): Promise<PracticeScore[]> {
  try {
    const data = await apiJson<{ results?: unknown }>('/student/math-practice');
    return cleanPractice(data.results);
  } catch {
    return [];
  }
}
```

- [ ] **Step 4: The hook.** Create `hooks/useStudentPath.ts`:

```ts
import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { getMyProgress } from '@/services/studentExam';
import { getMyPractice } from '@/services/studentPractice';
import type { MasteryProgress } from '@/services/lessonLock';
import {
  SUBJECTS,
  getBooksForSubjectGrade,
  getLessonById,
  getLessonsForUnit,
  getUnitById,
  getUnitsForBook,
  isCurriculumBookVisible,
} from '@/services/curriculumData';
import { unitNames } from '@/services/contentLanguage';
import {
  leadNode,
  orderSubjectIds,
  pathCounts,
  pathGradeId,
  pathNodes,
  pathStyle,
  pickUnitId,
  showsPathCard,
  type PathCounts,
  type PathNode,
  type PathUnit,
  type PracticeScore,
} from '@/services/studentPath';

export interface PathViewNode extends PathNode {
  title: string;
}

export interface StudentPathView {
  ready: boolean;
  gradeId: string | null;
  style: 'nodes' | 'list' | null;
  subjectIds: string[];
  subjectId: string | null;
  unitId: string | null;
  unitTitle: string;
  nodes: PathViewNode[];
  counts: PathCounts;
  lead: PathViewNode | null;
}

const EMPTY_COUNTS: PathCounts = { done: 0, total: 0 };

const booksOf = (subjectId: string, gradeId: string) =>
  getBooksForSubjectGrade(subjectId, gradeId, 'student').filter(b => isCurriculumBookVisible(b.id));

/**
 * The signed-in student's path: their grade's subjects, the unit to show, and its
 * lessons with a state each. Progress and practice are read together whenever the
 * screen regains focus (a student who passes a quiz and comes back must see the
 * next lesson open); nothing is exposed until both have answered or failed, and a
 * newer load wins over one still in flight. Anyone who is not a Grade 5–10 student
 * is never `ready` and makes no call.
 */
export function useStudentPath(wantedSubjectId?: string | null): StudentPathView {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const eligible = showsPathCard(user);
  const gradeId = pathGradeId(user?.gradeIds);
  const [loaded, setLoaded] = useState<{ progress: MasteryProgress; practice: PracticeScore[] } | null>(null);
  const seq = useRef(0);

  useFocusEffect(
    useCallback(() => {
      if (!eligible) {
        setLoaded(null);
        return;
      }
      const mine = ++seq.current;
      void Promise.all([getMyProgress(), getMyPractice()]).then(([progress, practice]) => {
        if (mine === seq.current) setLoaded({ progress, practice });
      });
      return () => {
        seq.current += 1;
      };
    }, [eligible]),
  );

  const world = useMemo(() => {
    if (!gradeId) return null;
    const candidates = SUBJECTS.filter(s => s.grades.includes(gradeId) && booksOf(s.id, gradeId).length > 0).map(s => s.id);
    const subjectIds = orderSubjectIds(candidates, user?.subjectIds ?? []);
    const units: PathUnit[] = subjectIds.flatMap(subjectId =>
      booksOf(subjectId, gradeId).flatMap(book =>
        getUnitsForBook(book.id).map(u => ({ id: u.id, subjectId, lessonIds: getLessonsForUnit(u.id).map(l => l.id) })),
      ),
    );
    return { subjectIds, units };
  }, [gradeId, user?.subjectIds]);

  const none: StudentPathView = {
    ready: false,
    gradeId,
    style: gradeId ? pathStyle(gradeId) : null,
    subjectIds: world?.subjectIds ?? [],
    subjectId: null,
    unitId: null,
    unitTitle: '',
    nodes: [],
    counts: EMPTY_COUNTS,
    lead: null,
  };
  if (!eligible || !world || !loaded) return none;

  const { progress, practice } = loaded;
  const overall = pickUnitId(world.units, progress);
  const defaultSubject = world.units.find(u => u.id === overall)?.subjectId ?? world.subjectIds[0] ?? null;
  const subjectId = wantedSubjectId && world.subjectIds.includes(wantedSubjectId) ? wantedSubjectId : defaultSubject;
  const unitId = pickUnitId(world.units.filter(u => u.subjectId === subjectId), progress);
  const unit = world.units.find(u => u.id === unitId);
  if (!unit) return { ...none, ready: true, subjectId };

  const nodes: PathViewNode[] = pathNodes(unit.lessonIds, progress, practice).map(n => {
    const lesson = getLessonById(n.lessonId);
    const title = lesson ? (lang === 'ar' ? lesson.titleAr || lesson.title : lesson.title) : n.lessonId;
    return { ...n, title };
  });
  const unitRow = getUnitById(unit.id);
  return {
    ...none,
    ready: true,
    subjectId,
    unitId: unit.id,
    unitTitle: unitRow ? unitNames(unitRow, subjectId ?? undefined, lang).title : '',
    nodes,
    counts: pathCounts(unit.lessonIds, progress),
    lead: leadNode(nodes) as PathViewNode | null,
  };
}
```

  `unitNames(unit, subjectId: string | null | undefined, uiLang)` takes a missing subject (checked in `services/contentLanguage.ts`), so the call above is right as written.

- [ ] **Step 5: Typecheck.**
  Run: `cd artifacts/mobile && npx tsc --noEmit`
  Expected: clean. (A fresh worktree needs `pnpm install --frozen-lockfile` and `npx tsc --build` at the repo root first, or typecheck prints phantom `TS6305` errors.)

- [ ] **Step 6: Commit.**

```bash
git add artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/studentPractice.ts artifacts/mobile/hooks/useStudentPath.ts
git diff --cached --stat
git commit -m "Student path: strings, the practice read and the hook

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhdKAgVj4494FSW2bPq"
```

---

### Task 4: The path screen and its row

**Files:**
- Create: `artifacts/mobile/components/school/PathNodeRow.tsx`
- Create: `artifacts/mobile/app/student-path.tsx`
- Modify: `artifacts/mobile/services/routeGating.ts` (`NON_TEACHER_ROUTES`, after `'/my-exams'`/`'/exam-review'`)
- Modify: `artifacts/mobile/services/__tests__/routeGating.test.ts` (the list at about line 173)

**Interfaces:**
- Consumes: `useStudentPath`, `PathViewNode`, `StudentPathView` (Task 3); the locale keys of Task 3; existing `masteryLockedTitle/Body`, `masteryAwaitingTitle/Body`, `masteryGoToExams`, `masteryClose` (as `unit.tsx` uses them); `confirm` (`@/services/confirm`); `BackButton`.
- Produces: the route `/student-path`; `<PathNodeRow node index compact onPress />`.

- [ ] **Step 1: Pin the route in the gating test (failing first).** In `routeGating.test.ts`, in the list that contains `'/my-exams'` (about line 173), add `'/student-path'` next to it. Run
  `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/routeGating.test.ts`
  Expected: FAIL on `/student-path`.

- [ ] **Step 2: Allow the route.** In `routeGating.ts`, in `NON_TEACHER_ROUTES` after `'/exam-review',` add:

```ts
  // «مسارك», opened from the card on «المدرسة» (a Grade 5–10 student's lesson path).
  '/student-path',
```

  Re-run the gating test. Expected: PASS.

- [ ] **Step 3: The row.** Create `components/school/PathNodeRow.tsx`:

```tsx
import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { palette } from '@/constants/colors';
import { ICON } from '@/constants/icons';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { PressableScale } from '@/components/ui/PressableScale';
import { Entrance } from '@/components/ui/Entrance';
import type { PathViewNode } from '@/hooks/useStudentPath';
import type { TranslationKey } from '@/services/i18n';

const STATE_KEY: Record<PathViewNode['state'], TranslationKey> = {
  done: 'pathStateDone',
  next: 'pathStateNext',
  awaiting: 'pathStateAwaiting',
  locked: 'pathStateLocked',
  open: 'pathStateOpen',
};

/**
 * One lesson of the path: a round node (Grades 5–9) or a compact one (Grade 10),
 * the title, and — beneath it — the practice score, which is a marker and never a
 * state. Amber is for `next` only. The row is a button even when locked (it
 * explains itself), so `aria-disabled` says "held back" and the label says why.
 */
export function PathNodeRow({
  node,
  index,
  compact,
  onPress,
}: {
  node: PathViewNode;
  index: number;
  compact: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const size = compact ? 32 : 52;
  const stateLabel = t(STATE_KEY[node.state]);
  const locked = node.state === 'locked';

  let fill = 'transparent';
  let ink: string = colors.foreground;
  let border: string = colors.border;
  let glyph: React.ReactNode = <Text style={{ color: ink, fontFamily: 'ReadexPro_700Bold', fontSize: compact ? TYPE.caption : TYPE.body }}>{index + 1}</Text>;
  if (node.state === 'done') {
    fill = colors.primary;
    border = colors.primary;
    glyph = <Ionicons name="checkmark" size={compact ? ICON.md : ICON.xl} color={colors.primaryForeground} />;
  } else if (node.state === 'next') {
    fill = palette.live;
    border = palette.live;
    glyph = <Text style={{ color: '#FFFFFF', fontFamily: 'ReadexPro_700Bold', fontSize: compact ? TYPE.caption : TYPE.body }}>{index + 1}</Text>;
  } else if (node.state === 'awaiting') {
    glyph = <Ionicons name="time-outline" size={compact ? ICON.md : ICON.xl} color={colors.mutedForeground} />;
  } else if (locked) {
    glyph = <Ionicons name="lock-closed" size={compact ? ICON.sm : ICON.lg} color={colors.mutedForeground} />;
  }

  return (
    <Entrance index={index}>
      <PressableScale
        onPress={onPress}
        aria-label={`${node.title}، ${stateLabel}`}
        aria-disabled={locked}
        style={{
          flexDirection: isRTL ? 'row-reverse' : 'row',
          alignItems: 'center',
          gap: SPACE.md,
          minHeight: 56,
          paddingVertical: SPACE.sm,
          paddingHorizontal: SPACE.md,
          borderRadius: RADIUS.lg,
          backgroundColor: colors.card,
          opacity: locked ? 0.65 : 1,
        }}
      >
        <View
          style={{
            width: size,
            height: size,
            borderRadius: RADIUS.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: fill,
            borderWidth: node.state === 'done' || node.state === 'next' ? 0 : 2,
            borderColor: border,
          }}
        >
          {glyph}
        </View>
        <View style={{ flex: 1, gap: SPACE.xxs }}>
          <Text
            style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}
          >
            {node.title}
          </Text>
          {node.practice ? (
            <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption, textAlign: isRTL ? 'right' : 'left' }}>
              {t('pathPractice', node.practice.correct, node.practice.total)}
            </Text>
          ) : null}
        </View>
        {node.state !== 'open' ? (
          <Text style={{ color: node.state === 'next' ? palette.live : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption }}>
            {stateLabel}
          </Text>
        ) : null}
      </PressableScale>
    </Entrance>
  );
}
```

  `t` is `(key, ...args) => string` (checked in `context/LanguageContext.tsx`), so `t('pathPractice', correct, total)` is right as written. The row sits on a `useSurface()` look through its own `backgroundColor: colors.card` and no border — if `iconSystem.test.ts` or `designScale.test.ts` objects, switch the container to `style={[surface, …]}` with `const surface = useSurface()` and drop `backgroundColor`.

- [ ] **Step 4: The screen.** Create `app/student-path.tsx`:

```tsx
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useStudentPath } from '@/hooks/useStudentPath';
import { SUBJECTS } from '@/services/curriculumData';
import { confirm } from '@/services/confirm';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { BackButton } from '@/components/ui/BackButton';
import { PressableScale } from '@/components/ui/PressableScale';
import { PathNodeRow } from '@/components/school/PathNodeRow';

/**
 * «مسارك» — a Grade 5–10 student's lessons for one subject and unit, each marked
 * done / next / waiting / locked / open (services/studentPath.ts). A Stack screen,
 * so it pays `insets.top` (the «المدرسة» tab that links here does not).
 */
export default function StudentPathScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const [picked, setPicked] = useState<string | null>(null);
  const path = useStudentPath(picked);
  const align = isRTL ? 'right' : 'left';

  const open = (lessonId: string, state: string) => {
    if (state === 'locked' || state === 'awaiting') {
      const awaiting = state === 'awaiting';
      confirm({
        title: t(awaiting ? 'masteryAwaitingTitle' : 'masteryLockedTitle'),
        message: t(awaiting ? 'masteryAwaitingBody' : 'masteryLockedBody'),
        confirmLabel: t('masteryGoToExams'),
        cancelLabel: t('masteryClose'),
      }).then(go => {
        if (go) router.push('/my-exams' as never);
      });
      return;
    }
    router.push({ pathname: '/curriculum/lesson-detail', params: { lessonId, subjectColor: colors.primary } } as never);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top + SPACE.md, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md, gap: SPACE.sm, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <BackButton color={colors.foreground} style={{ alignSelf: isRTL ? 'flex-end' : 'flex-start' }} />
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.headline, textAlign: align }}>{t('pathTitle')}</Text>
        {path.unitTitle ? (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align }}>{path.unitTitle}</Text>
        ) : null}
        {path.subjectIds.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[{ gap: SPACE.sm, flexDirection: isRTL ? 'row-reverse' : 'row' }, isRTL && { minWidth: '100%' }]}
            accessibilityLabel={t('pathSubject')}
          >
            {path.subjectIds.map(id => {
              const on = id === path.subjectId;
              const subject = SUBJECTS.find(s => s.id === id);
              return (
                <PressableScale
                  key={id}
                  aria-pressed={on}
                  onPress={() => setPicked(id)}
                  style={{
                    minHeight: 44,
                    justifyContent: 'center',
                    paddingHorizontal: SPACE.lg,
                    borderRadius: RADIUS.pill,
                    borderWidth: 1,
                    borderColor: on ? colors.primary : colors.border,
                    backgroundColor: on ? colors.primary : colors.card,
                  }}
                >
                  <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
                    {subject ? (lang === 'ar' ? subject.nameAr : subject.name) : id}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: SPACE.lg, paddingBottom: SPACE.hero, gap: SPACE.sm, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
      >
        {path.ready && path.counts.total === 0 && path.nodes.length > 0 ? (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align }}>{t('pathNoQuizzes')}</Text>
        ) : null}
        {path.ready && path.nodes.length === 0 ? (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align }}>{t('pathEmpty')}</Text>
        ) : null}
        {path.nodes.map((node, i) => (
          <PathNodeRow key={node.lessonId} node={node} index={i} compact={path.style === 'list'} onPress={() => open(node.lessonId, node.state)} />
        ))}
      </ScrollView>
    </View>
  );
}
```

  A screen for a user who is not eligible (a typed URL by a Grade 4 student) must not crash: `useStudentPath` returns `ready: false` and an empty list, so it renders a header and nothing else. Leave it so; do not add a redirect.

- [ ] **Step 5: Verify.**
  Run: `cd artifacts/mobile && npx tsc --noEmit` then
  `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/designScale.test.ts services/__tests__/ariaState.test.ts services/__tests__/iconSystem.test.ts services/__tests__/i18nTerminology.test.ts services/__tests__/routeGating.test.ts services/__tests__/studentPath.test.ts`
  Expected: clean and PASS. `designScale` counts off-scale radii (use `RADIUS` only), `ariaState` fails `accessibilityState`, `iconSystem` fails an `Ionicons size` off 14/16/20/24: fix the code, not the test.

- [ ] **Step 6: Commit.**

```bash
git add artifacts/mobile/components/school/PathNodeRow.tsx artifacts/mobile/app/student-path.tsx artifacts/mobile/services/routeGating.ts artifacts/mobile/services/__tests__/routeGating.test.ts
git diff --cached --stat
git commit -m "Student path: the screen and its rows

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhdKAgVj4494FSW2bPq"
```

---

### Task 5: The card on «المدرسة»

**Files:**
- Create: `artifacts/mobile/components/school/PathCard.tsx`
- Modify: `artifacts/mobile/app/(tabs)/school.tsx` (import, and one element after the exams section)

**Interfaces:**
- Consumes: `useStudentPath` (Task 3), the locale keys (Task 3), `/student-path` (Task 4).
- Produces: `<PathCard />` — renders nothing unless the student is eligible, both reads have answered and a unit exists.

- [ ] **Step 1: The card.** Create `components/school/PathCard.tsx`:

```tsx
import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useStudentPath } from '@/hooks/useStudentPath';
import { ICON } from '@/constants/icons';
import { SPACE, TYPE } from '@/constants/theme';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';

/**
 * «مسارك» on «المدرسة»: the lesson the student's teacher is waiting on, and how many
 * of the unit's quiz lessons are done. It sits under homework and exams, so what is
 * due today still comes first. It paints nothing until progress has answered; a
 * failed read is a plain list («افتح الدرس»), never an error.
 */
export function PathCard() {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL } = useLanguage();
  const path = useStudentPath();
  if (!path.ready || !path.unitId) return null;

  const align = isRTL ? 'right' : 'left';
  const waiting = path.lead?.state === 'awaiting';
  const headline = path.lead ? path.lead.title : path.unitTitle;
  const kicker = path.lead ? t(waiting ? 'pathCardWaiting' : 'pathCardNext') : t('pathCardOpen');

  return (
    <PressableScale
      onPress={() => router.push('/student-path' as never)}
      aria-label={`${t('pathKicker')}، ${headline}`}
      style={[surface, { padding: SPACE.lg, gap: SPACE.sm, flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center' }]}
    >
      <View style={{ flex: 1, gap: SPACE.xs }}>
        <Text style={{ color: colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption, textAlign: align }}>
          {t('pathKicker')} · {kicker}
        </Text>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg, textAlign: align }} numberOfLines={2}>
          {headline}
        </Text>
        {path.counts.total > 0 ? (
          <Text style={{ color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', fontSize: TYPE.body, textAlign: align }}>
            {t('pathCardCount', path.counts.done, path.counts.total)}
          </Text>
        ) : null}
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={ICON.lg} color={colors.mutedForeground} />
    </PressableScale>
  );
}
```

- [ ] **Step 2: Mount it.** In `school.tsx` add, with the other component imports,
  `import { PathCard } from '@/components/school/PathCard';`
  and place `<PathCard />` between the end of the exams section and the timetable section: after the closing `</View>` that follows `{upcoming.map(exam => (… <UpcomingExamRow … /> ))}` (about line 430) and before `<View style={{ gap: SPACE.md, marginTop: SPACE.md }}>` that opens the timetable. The card is for a student only and renders nothing for a parent (the hook gates on the role), so no extra condition here. Read the surrounding lines first and keep the existing indentation.

- [ ] **Step 3: Verify.**
  Run: `cd artifacts/mobile && npx tsc --noEmit` and the guard files from Task 4 Step 5.
  Expected: clean and PASS.

- [ ] **Step 4: Commit.**

```bash
git add artifacts/mobile/components/school/PathCard.tsx "artifacts/mobile/app/(tabs)/school.tsx"
git diff --cached --stat
git commit -m "Student path: the «مسارك» card on «المدرسة»

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhdKAgVj4494FSW2bPq"
```

---

### Task 6: «ما الجديد», the log, the full checks, a look in a browser, the draft PR

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts` (new top entry), `locales/ar.ts`, `locales/en.ts` (`whatsNewStudentPathTitle/Body`)
- Modify: `docs/status-log.md` (new entry at the TOP)

- [ ] **Step 1: The entry.** In `whatsNew.ts`, above the top entry (`first-run-checklist`), add:

```ts
  {
    // No `route`: the dialog opens on «المدرسة», where the card is.
    id: 'student-path',
    // The day it merges — a later day stays hidden until it comes; re-date it if the merge is another day.
    date: '2026-12-10',
    roles: ['student'],
    titleKey: 'whatsNewStudentPathTitle',
    bodyKey: 'whatsNewStudentPathBody',
  },
```

  Add to `locales/ar.ts` / `en.ts` (next to the other `whatsNew…` keys):
  AR `whatsNewStudentPathTitle: 'مسارك في الدروس'`, `whatsNewStudentPathBody: 'في «المدرسة» بطاقة «مسارك»: الدرس التالي الذي ينتظره معلمك، وكم أنجزت من دروس الوحدة. افتحها لترى كل دروس الوحدة وما أنجزته منها.'`;
  EN `whatsNewStudentPathTitle: 'Your path through the lessons'`, `whatsNewStudentPathBody: 'On School there is now a «Your path» card: the next lesson your teacher is waiting on, and how many of the unit\'s lessons you have done. Open it to see every lesson in the unit and what you have finished.'`.
  Run `whatsNew.test.ts` and `i18nKeys*.test.ts`. Expected: PASS.

- [ ] **Step 2: The log entry.** At the TOP of `docs/status-log.md` (above the first existing entry; read its first 30 lines for the heading style), add an entry «مسارك» — a student path for Grades 5–10 — 2026-12-10 with the sections What changed / Verified / Looked at in a browser / Not verified / Limits, filled with what actually happened in Steps 3–5 below (not before). No `STATUS.md` edit unless a line there stops being true.

- [ ] **Step 3: The full checks.** From the repo root, after `pnpm install --frozen-lockfile` and `npx tsc --build` in the worktree:
  - `pnpm run typecheck` — clean.
  - `cd artifacts/api-server && pnpm build && pnpm test` — all pass; the `*.db.test.ts` files skip without a Postgres (say so in the PR), `mountOrder` runs against the build.
  - `cd artifacts/mobile && pnpm test` — all pass (10+ minutes, silent until the end; run it in the background and wait for the `EXIT` line in its log, never trust the «background command completed» notice).
  - `cd lib/curriculum && pnpm test && pnpm run verify` and `cd artifacts/math-verifier && python -X utf8 test_equations.py` are what CI runs; this change touches neither, so run them only if a file under them changed.

- [ ] **Step 4: Look at it in a browser.** Build and serve as for the first-run card (`EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web` in `artifacts/mobile`; `node serve.mjs` in `e2e/`, port 8098), stub `**/api/**` with Playwright `ctx.route`, sign in by localStorage (`iqra_access_token`, `iqra_refresh_token`, `@iqra_user_snapshot_v1` with `role: 'student'`, `gradeIds: ['grade-6']`, `hasRosterLink: true`, plus `@iqra_tour_off_v1`, `@iqra_whats_new_off`, `@iqra_intro_seen_v1`, `@iqra_language`). Adapt `/tmp/claude-0/s/071072835901/scratchpad/first-run-shots.mjs`; copy the script into `e2e/` as `_sp.mjs` and delete it after. Stub `/student/progress` (`enabled`, `passedLessonIds`, `awaitingLessonIds`, `quizLessonIds` using real lesson ids from the grade's maths book) and `/student/math-practice`. Look at, at phone 390 and 360 and desktop 1366, light and dark, Arabic and English at 390:
  1. a student with a next lesson (card shows it and «٣ من ٨»; the screen shows done / next / locked and a practice marker);
  2. everything passed; 3. no quizzes (plain list and the «لم يضع معلمك اختبارات» line); 4. the gate off; 5. the progress read failing (plain list, no error); 6. a handed-in quiz (awaiting);
  7. Grade 10 (the compact list); 8. a parent (no card); 9. a Grade 4 student (no card); 10. a tap on a locked node (the explanation) and on an open one (lesson page);
  11. the card paints nothing while the stubbed answers are delayed 1.5 s, then appears (a `MutationObserver` for a flash of the plain card).
  View the screenshots. Fix what looks wrong, then re-run the affected tests.

- [ ] **Step 5: Commit and push.**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts docs/status-log.md
git diff --cached --stat
git commit -m "Student path: «ما الجديد» entry and the log

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhdKAgVj4494FSW2bPq"
git fetch origin main && git merge --no-edit origin/main
git push -u origin claude/student-path
```

  If `main` moved and the merge conflicts, they will be top-of-file entries in `docs/status-log.md`, `whatsNew.ts` or the locale files: keep both sides, mine on top, then re-run the targeted tests and `tsc --noEmit`.

- [ ] **Step 6: Open the draft PR** (`gh api -X POST repos/NizarAbuahmad/Iqraa/pulls`, `draft=true`, base `main`, title «مسارك»: a student path for Grades 5–10 (step 5)). Body sections as in #1670: What / How / Limits / Verified / Looked at in a browser / Not verified, ending with the required `🤖 Generated with [Claude Code](https://claude.com/claude-code)` and the session URL. Say plainly: the one API route and that the `.db.test.ts` ran only in CI unless a Postgres was available; that the spec's subject source was amended (students have no saved subjects); and that nothing was tried against the real API, a real device, Safari or a screen reader. Then `subscribe_pr_activity` and tell the user it is watched. Keep it a draft until the user says to mark it ready.

---

## Self-review (run against the spec)

- **Spec coverage.** States and rules → Task 2. Done = passed quiz only; practice separate → Task 2 (`pathNodes`, tests «never change a state»). API read, own rows, best per lesson, 403s, no-class `[]` → Task 1. Hook, subject source (amended), unit rule → Task 3 + Task 2 (`orderSubjectIds`, `pickUnitId`). Card on «المدرسة», Grade 5–10 student only, paints nothing until ready, failed read = plain list → Tasks 2 and 5. Path screen, nodes vs list, locked explanation, subject switcher → Task 4. Route allow-list → Task 4. Copy, «ما الجديد», log → Tasks 3 and 6. Left-out items (readiness %, daily challenge, tree level, Grades 1–4, parents, read tracking) have no task, on purpose. Testing list → Tasks 1, 2 and 6.
- **Placeholders.** None: every code step carries code. The two «read X first» notes (`t` signature, `unitNames`) name a specific file and the exact fallback.
- **Type consistency.** `PathNode`, `PathCounts`, `PathUnit`, `PracticeScore`, `leadNode`, `pickUnitId`, `pathNodes`, `pathCounts`, `showsPathCard`, `pathGradeId`, `pathStyle`, `orderSubjectIds`, `cleanPractice` are defined in Task 2 and used by those names in Tasks 3–5; `PathViewNode` / `StudentPathView` / `useStudentPath` are defined in Task 3 and used by those names in Tasks 4–5; locale keys are defined in Task 3 and used by those names in Tasks 4–5 and `pathCardCount` / `pathPractice` take two numbers everywhere.
