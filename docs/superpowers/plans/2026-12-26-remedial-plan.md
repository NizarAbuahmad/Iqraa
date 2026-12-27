# Remedial plan per exam («خطة العلاج») Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After marking, one tap on the results screen opens a printable remedial plan for the exam: weak objectives, the students under the line on each, reteach lines, and per-objective worksheet and warm-up buttons.

**Architecture:** One new read-only API endpoint (`GET /evaluations/:id/remedial-plan`, pure core in `modules/assessment/remedialPlan.ts`) returns per-objective student lists from the exam's finished papers. A pure app-side assembler (`services/remedialPlan.ts`) joins that with the insights, recommendations and wrong-answer tally the results screen already loads and produces one card model per objective; a new screen, the print/Word/text exports and the existing worksheet/warm-up routes consume it. No new AI call, no schema change, nothing stored.

**Tech Stack:** TypeScript, Express + Drizzle (api-server), Expo / React Native Web (mobile), `node --test`, `docx` (passed in as an argument).

**Spec:** `docs/superpowers/specs/2026-12-26-remedial-plan-design.md` — read its "Amendments after reading the code" section; it is binding and overrides the body where they differ.

## Global Constraints

- **Never push to `main`; never push at all without the user's say-so.** Work only in the worktree `/home/user/wt-plan` (branch `claude/remedial-plan`); never switch HEAD in `/home/user/Iqraa`.
- No `sed -i` / `perl -pi` / replace scripts on source: use the Edit tool. Stage named paths only; check `git diff --cached --stat` for `Bin N -> M bytes` and files you did not touch. Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`.
- Mobile pure modules import nothing from `react-native`/`expo-*` and use **extensionful relative imports** (`'./x.ts'`) — they must load under bare `node --test`. API files likewise use `.ts` where the neighbours do.
- Mobile single-test command (bare `node --test` fails the appHelp tests): from `artifacts/mobile`, `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>.test.ts`. API single file: from `artifacts/api-server`, `OPENAI_API_KEY=dummy node --experimental-strip-types --test <path>`.
- Arabic copy: «طلبة» not «طلاب»; never the bare «اقرأ»; never «تم التحقق»; tanwin on the letter before the alif (`ًا`); Latin product name "Iqrra" in copy. No claim that anything is verified or Ministry-approved. The plan creates **no maths content** (owner's rule: maths comes from the books): reteach lines are fixed teaching advice, the worksheet is the existing generator.
- `STUDENT_GAP_PERCENT` = 60 (`classInsights.ts`) is the only "under the line" threshold. Weak objective = class percent < 60. Only finished (non-provisional) papers count, exactly as `/evaluations/:id/insights`.
- A user-visible change adds a «ما الجديد» entry to `WHATS_NEW` (`services/whatsNew.ts`), dated the day it merges, no `toolId` (it is a screen, not a Tools tool).
- Status-log write-up goes at the **top** of `docs/status-log.md`. No schema change (so no migration), no new env var, no flag, no `app.json` version bump.
- Before the PR: root `pnpm run typecheck`; `cd artifacts/api-server && pnpm build && pnpm test`; `cd artifacts/mobile && pnpm test` (silent ~9 minutes — not a hang).

---

## File Structure

| File | Responsibility |
| --- | --- |
| `artifacts/api-server/src/modules/assessment/remedialPlan.ts` (new) | Pure: papers → weak objectives with the students under the line |
| `artifacts/api-server/src/modules/assessment/__tests__/remedialPlan.test.ts` (new) | Its tests |
| `artifacts/api-server/src/routes/evaluations.ts` (modify) | `GET /evaluations/:id/remedial-plan` |
| `artifacts/api-server/src/routes/__tests__/remedialPlanRoute.test.ts` (new) | Source-scan test of the route |
| `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` (modify) | 401 entry |
| `artifacts/mobile/services/evaluations.ts` (modify) | `getRemedialPlan` + response types |
| `artifacts/mobile/services/remedialPlan.ts` (new) | Pure assembler → `PlanModel` |
| `artifacts/mobile/services/__tests__/remedialPlan.test.ts` (new) | Its tests |
| `artifacts/mobile/services/planExport.ts` (new) | `formatPlanText`; re-exports `buildPlanHTML` |
| `artifacts/mobile/services/exportHtml.ts` (modify) | `buildPlanHTML` (inside, because `htmlBase` is module-private) |
| `artifacts/mobile/services/planDocx.ts` (new) | `buildPlanDocx` |
| `artifacts/mobile/services/__tests__/planExport.test.ts` (new) | Export tests |
| `artifacts/mobile/services/share.ts` (modify) | Re-exports |
| `artifacts/mobile/hooks/useGapWarmup.ts` (new) | The warm-up flow extracted from `ClassGaps` |
| `artifacts/mobile/app/evaluations/[id]/results.tsx` (modify) | Uses the hook; «خطة العلاج» button |
| `artifacts/mobile/app/evaluations/[id]/plan.tsx` (new) | The screen |
| `artifacts/mobile/app/_layout.tsx` (modify) | `Stack.Screen` |
| `artifacts/mobile/services/locales/{ar,en}.ts` (modify) | Keys |
| `artifacts/mobile/services/whatsNew.ts`, `appHelp.ts` (+ tests) | Registration |
| `artifacts/mobile/services/__tests__/remedialPlanScreen.test.ts` (new) | Source-scan of the screen + button |
| `docs/status-log.md` (modify) | Entry at the top |

---

### Task 1: The pure server core

**Files:**
- Create: `artifacts/api-server/src/modules/assessment/remedialPlan.ts`
- Test: `artifacts/api-server/src/modules/assessment/__tests__/remedialPlan.test.ts`

**Interfaces:**
- Consumes: `aggregateClass`, `finishedAttempts`, `STUDENT_GAP_PERCENT` from `./classInsights.ts`; `ObjectiveScore` from `./scoring.ts`.
- Produces:

```ts
export const MAX_PLAN_OBJECTIVES = 4;
export interface PlanPaper {
  studentId: string;
  displayName: string;
  isProvisional: boolean;
  objectiveScores: ObjectiveScore[];
}
export interface PlanObjectiveInfo { title: string; titleAr: string; lessonId: string | null; lessonTitleAr: string }
export interface PlanStudent { studentId: string; displayName: string; percent: number }
export interface PlanObjective {
  objectiveId: string; title: string; titleAr: string;
  lessonId: string | null; lessonTitleAr: string;
  classPercent: number; studentsBelowGap: number; studentCount: number;
  students: PlanStudent[];
}
export interface RemedialPlan { paperCount: number; leftOut: number; objectives: PlanObjective[] }
export function buildRemedialPlan(
  papers: readonly PlanPaper[],
  describe: (objectiveId: string) => PlanObjectiveInfo | undefined,
): RemedialPlan;
```

- [ ] **Step 1: Write the failing test**

```ts
// artifacts/api-server/src/modules/assessment/__tests__/remedialPlan.test.ts
/**
 * The remedial plan's core: weak objectives (class percent under 60, the gaps panel's rule), the students under the line
 * on each in THIS exam, finished papers only.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildRemedialPlan, MAX_PLAN_OBJECTIVES, type PlanPaper } from "../remedialPlan.ts";
import type { ObjectiveScore } from "../scoring.ts";

function o(objectiveId: string, earned: number, total: number): ObjectiveScore {
  return { objectiveId, earned, total, percent: total > 0 ? (earned / total) * 100 : 0,
    questionCount: 1, marksLost: total - earned, bloomsRank: 2 };
}
const paper = (studentId: string, name: string, scores: ObjectiveScore[], isProvisional = false): PlanPaper =>
  ({ studentId, displayName: name, isProvisional, objectiveScores: scores });
const info = (id: string) => ({ title: `T ${id}`, titleAr: `هدف ${id}`, lessonId: id === "oX" ? null : `kbl-${id}`, lessonTitleAr: `درس ${id}` });

describe("buildRemedialPlan", () => {
  it("returns no objectives for an exam with no marked paper", () => {
    assert.deepEqual(buildRemedialPlan([], info), { paperCount: 0, leftOut: 0, objectives: [] });
  });

  it("lists only objectives whose class percent is under 60, with who is under the line", () => {
    const plan = buildRemedialPlan([
      paper("s1", "أحمد", [o("oA", 1, 10), o("oB", 9, 10)]),
      paper("s2", "ليلى", [o("oA", 5, 10), o("oB", 8, 10)]),
      paper("s3", "عمر", [o("oA", 9, 10), o("oB", 9, 10)]),
    ], info);
    assert.equal(plan.paperCount, 3);
    assert.deepEqual(plan.objectives.map(x => x.objectiveId), ["oA"]); // oA class = 15/30 = 50; oB = 26/30
    const a = plan.objectives[0]!;
    assert.equal(a.classPercent, 50);
    assert.equal(a.studentCount, 3);
    assert.equal(a.studentsBelowGap, 2);
    assert.deepEqual(a.students.map(s => [s.studentId, s.percent]), [["s1", 10], ["s2", 50]]); // weakest first
    assert.equal(a.titleAr, "هدف oA");
    assert.equal(a.lessonId, "kbl-oA");
  });

  it("a student exactly at 60% is not under the line", () => {
    const plan = buildRemedialPlan([
      paper("s1", "أحمد", [o("oA", 6, 10)]),
      paper("s2", "ليلى", [o("oA", 0, 10)]),
    ], info);
    assert.deepEqual(plan.objectives[0]!.students.map(s => s.studentId), ["s2"]);
  });

  it("leaves provisional papers out and says how many", () => {
    const plan = buildRemedialPlan([
      paper("s1", "أحمد", [o("oA", 0, 10)]),
      paper("s2", "ليلى", [o("oA", 0, 10)], true),
    ], info);
    assert.equal(plan.paperCount, 1);
    assert.equal(plan.leftOut, 1);
    assert.deepEqual(plan.objectives[0]!.students.map(s => s.studentId), ["s1"]);
  });

  it("ignores papers with no objective breakdown (unmarked)", () => {
    const plan = buildRemedialPlan([paper("s1", "أحمد", []), paper("s2", "ليلى", [o("oA", 0, 10)])], info);
    assert.equal(plan.paperCount, 1);
    assert.equal(plan.leftOut, 0);
  });

  it("orders by marks lost, caps at the maximum, and breaks ties by objective id", () => {
    const scores = ["o1", "o2", "o3", "o4", "o5"].map((id, i) => o(id, 0, 10 + i));
    const plan = buildRemedialPlan([paper("s1", "أحمد", scores)], info);
    assert.equal(plan.objectives.length, MAX_PLAN_OBJECTIVES);
    assert.deepEqual(plan.objectives.map(x => x.objectiveId), ["o5", "o4", "o3", "o2"]);
    const tie = buildRemedialPlan([paper("s1", "أحمد", [o("oB", 0, 10), o("oA", 0, 10)])], info);
    assert.deepEqual(tie.objectives.map(x => x.objectiveId), ["oA", "oB"]);
  });

  it("keeps an objective the catalogue cannot describe, with empty titles and no lesson", () => {
    const plan = buildRemedialPlan([paper("s1", "أحمد", [o("prior:x", 0, 10)])], () => undefined);
    assert.equal(plan.objectives[0]!.titleAr, "");
    assert.equal(plan.objectives[0]!.lessonId, null);
  });

  it("an objective met by only some students counts only those who met it", () => {
    const plan = buildRemedialPlan([
      paper("s1", "أحمد", [o("oA", 0, 10)]),
      paper("s2", "ليلى", [o("oB", 10, 10)]),
    ], info);
    const a = plan.objectives.find(x => x.objectiveId === "oA")!;
    assert.equal(a.studentCount, 1);
    assert.equal(a.studentsBelowGap, 1);
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `artifacts/api-server`): `OPENAI_API_KEY=dummy node --experimental-strip-types --test src/modules/assessment/__tests__/remedialPlan.test.ts`
Expected: FAIL — module `../remedialPlan.ts` not found.

- [ ] **Step 3: Write the implementation**

```ts
// artifacts/api-server/src/modules/assessment/remedialPlan.ts
/**
 * The remedial plan for one exam: which objectives were weak, and who was under the line on each.
 *
 * "Weak" is the results screen's own flag — the class's marks-weighted percent on the objective is under 60 — so the plan
 * and the gaps panel never disagree. "Under the line" is one student's own percent on that objective in THIS exam under
 * `STUDENT_GAP_PERCENT`, the same threshold `aggregateClass` counts `studentsBelowGap` with. Only finished papers count,
 * as in `/evaluations/:id/insights`: a provisional result is scored over only what the machine could mark.
 *
 * Pure: the route fetches plain rows. The reteach text is NOT here — the app already holds the recommendations and the
 * wrong-answer tally, and joins them itself (one rule, one place).
 */
import { aggregateClass, finishedAttempts, STUDENT_GAP_PERCENT } from "./classInsights.ts";
import type { ObjectiveScore } from "./scoring.ts";

/** The same cap as the results screen's gaps panel. */
export const MAX_PLAN_OBJECTIVES = 4;

export interface PlanPaper {
  studentId: string;
  displayName: string;
  isProvisional: boolean;
  objectiveScores: ObjectiveScore[];
}

export interface PlanObjectiveInfo {
  title: string;
  titleAr: string;
  lessonId: string | null;
  lessonTitleAr: string;
}

export interface PlanStudent {
  studentId: string;
  displayName: string;
  percent: number;
}

export interface PlanObjective {
  objectiveId: string;
  title: string;
  titleAr: string;
  lessonId: string | null;
  lessonTitleAr: string;
  classPercent: number;
  studentsBelowGap: number;
  studentCount: number;
  students: PlanStudent[];
}

export interface RemedialPlan {
  /** Finished, marked papers the plan describes. */
  paperCount: number;
  /** Marked papers left out because they are still provisional. */
  leftOut: number;
  objectives: PlanObjective[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function buildRemedialPlan(
  papers: readonly PlanPaper[],
  describe: (objectiveId: string) => PlanObjectiveInfo | undefined,
): RemedialPlan {
  const marked = papers.filter(p => p.objectiveScores.length > 0);
  const finished = finishedAttempts(marked);
  const leftOut = marked.length - finished.length;
  const insights = aggregateClass(finished);

  const objectives: PlanObjective[] = insights.objectiveScores
    .filter(o => o.percent < STUDENT_GAP_PERCENT)
    // `objectiveScores` is already weakest-by-marks-lost first; the id breaks exact ties so the order never flickers.
    .sort((a, b) => b.marksLost - a.marksLost || a.objectiveId.localeCompare(b.objectiveId))
    .slice(0, MAX_PLAN_OBJECTIVES)
    .map(o => {
      const info = describe(o.objectiveId);
      const students: PlanStudent[] = [];
      for (const p of finished) {
        const mine = p.objectiveScores.find(s => s.objectiveId === o.objectiveId);
        if (mine && mine.percent < STUDENT_GAP_PERCENT) {
          students.push({ studentId: p.studentId, displayName: p.displayName, percent: round2(mine.percent) });
        }
      }
      students.sort((a, b) => a.percent - b.percent || a.displayName.localeCompare(b.displayName, "ar"));
      return {
        objectiveId: o.objectiveId,
        title: info?.title ?? "",
        titleAr: info?.titleAr ?? "",
        lessonId: info?.lessonId ?? null,
        lessonTitleAr: info?.lessonTitleAr ?? "",
        classPercent: o.percent,
        studentsBelowGap: o.studentsBelowGap,
        studentCount: o.studentCount,
        students,
      };
    });

  return { paperCount: finished.length, leftOut, objectives };
}
```

- [ ] **Step 4: Run it to see it pass**

Run: same command as Step 2. Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add artifacts/api-server/src/modules/assessment/remedialPlan.ts artifacts/api-server/src/modules/assessment/__tests__/remedialPlan.test.ts
git diff --cached --stat
git commit -m "API: remedial plan core (weak objectives and who is under the line)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 2: The route

**Files:**
- Modify: `artifacts/api-server/src/routes/evaluations.ts` (add after the `/evaluations/:id/insights` handler, which ends at the `catch` following `res.json({ insights: …, distractors })`)
- Create: `artifacts/api-server/src/routes/__tests__/remedialPlanRoute.test.ts`
- Modify: `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts`

**Interfaces:**
- Consumes: Task 1's `buildRemedialPlan`; `ownedEvaluation`, `db`, `attemptResults`, `attempts`, `students`, `objectiveTitles`, `getObjectiveById` (check the existing import in `routes/roster.ts`: `getObjectiveById` comes from `@workspace/curriculum` — import it the same way), `eq`, `logger`.
- Produces: `GET /evaluations/:id/remedial-plan` → `{ evaluationId, paperCount, leftOut, objectives: PlanObjective[] }`; 404 `{ error: "Evaluation not found" }` for another teacher's exam.

- [ ] **Step 1: Write the failing source-scan test**

Read an existing route source-scan test first (`routes/__tests__/assessmentMethodRoute.test.ts` exists only on another branch; use any `*Route.test.ts` in that folder — e.g. `grep -l "readFileSync" src/routes/__tests__/*.test.ts | head -3` — and copy its way of reading `routes/evaluations.ts`).

```ts
// artifacts/api-server/src/routes/__tests__/remedialPlanRoute.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "evaluations.ts"), "utf8");
const start = src.indexOf('router.get("/evaluations/:id/remedial-plan"');
const block = start === -1 ? "" : src.slice(start, start + 3500);

describe("GET /evaluations/:id/remedial-plan", () => {
  it("exists, is owner-checked and answers 404 for another teacher's exam", () => {
    assert.ok(start !== -1, "route missing");
    assert.match(block, /ownedEvaluation\(req\.params\["id"\] as string, req\.user!\.id\)/);
    assert.match(block, /res\.status\(404\)\.json\(\{ error: "Evaluation not found" \}\)/);
  });
  it("builds the plan through the pure core, from the exam's own attempts", () => {
    assert.match(block, /buildRemedialPlan\(/);
    assert.match(block, /eq\(attempts\.evaluationId, evaluation\.id\)/);
  });
  it("fetches the names from the roster, never from the request", () => {
    assert.match(block, /students\.displayName/);
  });
  it("returns the evaluation id with the plan and logs failures", () => {
    assert.match(block, /evaluationId: evaluation\.id/);
    assert.match(block, /logger\.error/);
  });
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `artifacts/api-server`): `OPENAI_API_KEY=dummy node --experimental-strip-types --test src/routes/__tests__/remedialPlanRoute.test.ts`
Expected: FAIL — "route missing".

- [ ] **Step 3: Add the route**

First read the end of the insights handler (`catch (err) { … }` after it) to copy its error response shape exactly. Then insert after it:

```ts
/**
 * The remedial plan: this exam's weak objectives and who is under the line on each. Names go only to the exam's teacher
 * (`ownedEvaluation`). The reteach text is not built here — the app joins the insights it already holds.
 */
router.get("/evaluations/:id/remedial-plan", async (req: AuthenticatedRequest, res) => {
  try {
    const evaluation = await ownedEvaluation(req.params["id"] as string, req.user!.id);
    if (!evaluation) {
      res.status(404).json({ error: "Evaluation not found" });
      return;
    }

    const rows = await db
      .select({
        studentId: attempts.studentId,
        displayName: students.displayName,
        objectiveScores: attemptResults.objectiveScores,
        isProvisional: attemptResults.isProvisional,
      })
      .from(attemptResults)
      .innerJoin(attempts, eq(attempts.id, attemptResults.attemptId))
      .innerJoin(students, eq(students.id, attempts.studentId))
      .where(eq(attempts.evaluationId, evaluation.id));

    const papers = rows.map(r => ({
      studentId: r.studentId,
      displayName: r.displayName,
      isProvisional: r.isProvisional === true,
      objectiveScores: (r.objectiveScores as ObjectiveScore[]) ?? [],
    }));

    // Titles for curriculum objectives and a readiness check's `prior:` ids alike; the lesson only for the former.
    const ids = [...new Set(papers.flatMap(p => p.objectiveScores.map(s => s.objectiveId)))];
    const titles = objectiveTitles(ids);
    const plan = buildRemedialPlan(papers, id => {
      const t = titles.get(id);
      const obj = getObjectiveById(id);
      return {
        title: t?.title ?? "",
        titleAr: t?.titleAr ?? "",
        lessonId: obj?.lessonId ?? null,
        lessonTitleAr: obj ? obj.lessonTitleAr || obj.lessonTitle || "" : "",
      };
    });

    res.json({ evaluationId: evaluation.id, ...plan });
  } catch (err) {
    logger.error({ err }, "remedial plan failed");
    res.status(500).json({ error: "Failed to load the remedial plan" });
  }
});
```

Add the imports the file lacks (check first with `grep -n "students\b\|getObjectiveById\|buildRemedialPlan" src/routes/evaluations.ts`): `students` from `@workspace/db` (it already imports `attempts`, `attemptResults` from there — extend that import), `getObjectiveById` from `@workspace/curriculum` (match how `routes/roster.ts` imports it), and `import { buildRemedialPlan } from "../modules/assessment/remedialPlan.ts";` beside the `classInsights` import. If the insights handler's 500 body differs from the one above, use its exact text.

- [ ] **Step 4: Add the 401 entry**

In `routes/__tests__/mountOrder.test.ts`, find the list/test that asserts unauthenticated evaluation routes answer 401 (search for `evaluations/` near line ~191–210 and the `/evaluations` prefix-guard test near ~436) and add `GET /evaluations/00000000-0000-4000-8000-000000000000/remedial-plan` in the same form as its neighbour. Run the build first (`pnpm build`) because that suite boots the bundle.

- [ ] **Step 5: Run the tests**

Run (from `artifacts/api-server`): `pnpm build && OPENAI_API_KEY=dummy node --experimental-strip-types --test src/routes/__tests__/remedialPlanRoute.test.ts src/routes/__tests__/mountOrder.test.ts src/modules/assessment/__tests__/remedialPlan.test.ts`
Expected: PASS. Also `cd /home/user/wt-plan && pnpm run typecheck` (clean; a fresh worktree needs a full `pnpm install` and `tsc --build` first — see CLAUDE.md).

- [ ] **Step 6: Commit**

```bash
git add artifacts/api-server/src/routes/evaluations.ts artifacts/api-server/src/routes/__tests__/remedialPlanRoute.test.ts artifacts/api-server/src/routes/__tests__/mountOrder.test.ts
git diff --cached --stat
git commit -m "API: GET /evaluations/:id/remedial-plan

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 3: The client call and the pure assembler

**Files:**
- Modify: `artifacts/mobile/services/evaluations.ts` (after `getClassInsights`)
- Create: `artifacts/mobile/services/remedialPlan.ts`
- Test: `artifacts/mobile/services/__tests__/remedialPlan.test.ts`

**Interfaces:**
- Consumes: `Recommendation`, `ClassDistractors` (types, `services/evaluations.ts`); `remedialFactsFor`, `RemedialItem` (`./remedialFacts.ts`); `remedialWorksheetParams` (`./lessonPrep.ts`); `worksheetAction` (`./studentRecord.ts`).
- Produces:

```ts
// services/evaluations.ts
export interface RemedialPlanStudent { studentId: string; displayName: string; percent: number }
export interface RemedialPlanObjective {
  objectiveId: string; title: string; titleAr: string; lessonId: string | null; lessonTitleAr: string;
  classPercent: number; studentsBelowGap: number; studentCount: number; students: RemedialPlanStudent[];
}
export interface RemedialPlanResponse { evaluationId: string; paperCount: number; leftOut: number; objectives: RemedialPlanObjective[] }
export async function getRemedialPlan(evaluationId: string): Promise<RemedialPlanResponse>

// services/remedialPlan.ts
export const RETEACH_PERCENT = 30;   // mirrors api-server recommend.ts
export interface PlanCard {
  objectiveId: string; title: string; lessonTitle: string; percentLine: string; gapLine: string;
  names: { name: string; percent: string }[];
  reteach: string[]; recheck: string;
  worksheet: { pathname: '/ai-tools/worksheet'; params: Record<string, string> } | null;
  canWarmup: boolean;
}
export interface PlanModel {
  title: string; examTitle: string; paperLine: string; leftOutLine: string;
  cards: PlanCard[]; emptyLine: string; empty: boolean;
}
export function buildPlanModel(input: {
  plan: RemedialPlanResponse; recommendations: readonly Recommendation[];
  distractors: ClassDistractors | undefined; lang: 'ar' | 'en'; examTitle: string;
}): PlanModel
```

- [ ] **Step 1: Add the client call** (no test — it is a one-line `apiFetch`, covered by the screen's source scan)

In `services/evaluations.ts`, below `getClassInsights`, add the interfaces above and:

```ts
/** This exam's weak objectives and who is under the line on each. Teacher only. */
export async function getRemedialPlan(evaluationId: string): Promise<RemedialPlanResponse> {
  const res = await apiFetch(`/evaluations/${evaluationId}/remedial-plan`);
  return readJson(res, 'Loading the remedial plan');
}
```

- [ ] **Step 2: Write the failing assembler test**

```ts
// artifacts/mobile/services/__tests__/remedialPlan.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPlanModel, RETEACH_PERCENT } from '../remedialPlan.ts';
import type { ClassDistractors, QuestionTally, Recommendation, RemedialPlanResponse } from '../evaluations.ts';

const row = (id: string, pct: number, over: Record<string, unknown> = {}) => ({
  objectiveId: id, title: `T ${id}`, titleAr: `هدف ${id}`, lessonId: null as string | null, lessonTitleAr: '',
  classPercent: pct, studentsBelowGap: 2, studentCount: 5,
  students: [{ studentId: 's1', displayName: 'أحمد', percent: 10 }, { studentId: 's2', displayName: 'ليلى', percent: 40 }],
  ...over,
});
const plan = (objectives: ReturnType<typeof row>[], over: Partial<RemedialPlanResponse> = {}): RemedialPlanResponse =>
  ({ evaluationId: 'e1', paperCount: 5, leftOut: 0, objectives, ...over });
const rec = (id: string, kind: Recommendation['kind']): Recommendation => ({
  id: `r-${id}`, kind, objectiveId: id, generatedBy: 'rule',
  payload: { objectiveTitle: `T ${id}`, objectiveTitleAr: `هدف ${id}`, percent: 20, marksLost: 4, questionCount: 2 },
});
const q = (id: string, over: Partial<QuestionTally> = {}): QuestionTally => ({
  questionId: id, objectiveId: 'oA', type: 'multiple_choice', stem: `سؤال ${id}`, sat: 10, unanswered: 0, correct: 2, other: 0,
  options: [], topDistractor: { id: 'b', text: 'الخيار ب', count: 6, isKey: false }, candidate: true, pattern: true, ...over,
});
const dist = (qs: QuestionTally[], big = true): ClassDistractors =>
  ({ classPapers: big ? 12 : 5, classBigEnough: big, aiAvailable: false, byObjective: { oA: qs } });
const base = { lang: 'ar' as const, examTitle: 'اختبار الوحدة' };

describe('buildPlanModel', () => {
  it('one card per weak objective, with the gap line and the names weakest first', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 42)]), recommendations: [], distractors: undefined, ...base });
    assert.equal(m.empty, false);
    assert.equal(m.cards.length, 1);
    assert.equal(m.cards[0]!.title, 'هدف oA');
    assert.match(m.cards[0]!.percentLine, /42/);
    assert.match(m.cards[0]!.gapLine, /2/);
    assert.match(m.cards[0]!.gapLine, /5/);
    assert.deepEqual(m.cards[0]!.names.map(n => n.name), ['أحمد', 'ليلى']);
  });

  it('an exam with no weak objective is empty and says the class is above the line', () => {
    const m = buildPlanModel({ plan: plan([]), recommendations: [], distractors: undefined, ...base });
    assert.equal(m.empty, true);
    assert.equal(m.cards.length, 0);
    assert.ok(m.emptyLine.length > 0);
  });

  it('reteach line follows the recommendation kind, and falls back to the percent when there is none', () => {
    const withRec = buildPlanModel({ plan: plan([row('oA', 20)]), recommendations: [rec('oA', 'practice')], distractors: undefined, ...base });
    const noRecLow = buildPlanModel({ plan: plan([row('oA', RETEACH_PERCENT - 1)]), recommendations: [], distractors: undefined, ...base });
    const noRecMid = buildPlanModel({ plan: plan([row('oA', RETEACH_PERCENT + 1)]), recommendations: [], distractors: undefined, ...base });
    assert.notEqual(withRec.cards[0]!.reteach[0], noRecLow.cards[0]!.reteach[0]); // practice != reteach-from-scratch
    assert.equal(noRecLow.cards[0]!.reteach[0], buildPlanModel({ plan: plan([row('oA', 5)]), recommendations: [rec('oA', 'review')], distractors: undefined, ...base }).cards[0]!.reteach[0]);
    assert.equal(noRecMid.cards[0]!.reteach[0], withRec.cards[0]!.reteach[0]);
  });

  it('adds up to two wrong-answer lines only when the class is big enough (8 papers)', () => {
    const qs = [q('1'), q('2'), q('3')];
    const big = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: dist(qs, true), ...base });
    const small = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: dist(qs, false), ...base });
    const patternLines = (m: typeof big) => m.cards[0]!.reteach.slice(1);
    assert.equal(patternLines(big).length, 2);
    assert.match(patternLines(big)[0]!, /الخيار ب/);
    assert.equal(patternLines(small).length, 0);
  });

  it('worksheet: remedial params when there are facts, the lesson worksheet otherwise, none without a lesson', () => {
    const noLesson = buildPlanModel({ plan: plan([row('oA', 30)]), recommendations: [], distractors: undefined, ...base });
    assert.equal(noLesson.cards[0]!.worksheet, null);
    assert.equal(noLesson.cards[0]!.canWarmup, false);
    const withLesson = buildPlanModel({ plan: plan([row('oA', 30, { lessonId: 'kbl-x' })]), recommendations: [], distractors: undefined, ...base });
    assert.equal(withLesson.cards[0]!.canWarmup, true);
  });

  it('English names and lines', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 42)]), recommendations: [], distractors: undefined, lang: 'en', examTitle: 'Unit test' });
    assert.equal(m.cards[0]!.title, 'T oA');
    assert.match(m.cards[0]!.recheck, /three/i);
  });

  it('says how many unfinished papers were left out', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 42)], { leftOut: 2 }), recommendations: [], distractors: undefined, ...base });
    assert.match(m.leftOutLine, /2/);
    assert.equal(buildPlanModel({ plan: plan([row('oA', 42)]), recommendations: [], distractors: undefined, ...base }).leftOutLine, '');
  });

  it('RETEACH_PERCENT mirrors the API rule', () => {
    const api = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'api-server', 'src', 'modules', 'assessment', 'recommend.ts'), 'utf8');
    assert.match(api, new RegExp(`const RETEACH_PERCENT = ${RETEACH_PERCENT};`));
  });

  it('no banned wording', () => {
    const m = buildPlanModel({ plan: plan([row('oA', 42, { lessonId: 'kbl-x' })]), recommendations: [], distractors: dist([q('1')]), ...base });
    const all = JSON.stringify(m);
    for (const bad of ['طلاب', 'تم التحقق', 'منزلي']) assert.ok(!all.includes(bad), bad);
    assert.ok(!/اقرأ(?!ً)/.test(all.replace(/اقرَأ/g, '')));
  });
});
```

- [ ] **Step 3: Run it to see it fail**

Run (from `artifacts/mobile`): the mobile single-test command with `services/__tests__/remedialPlan.test.ts`. Expected: FAIL — module not found.

- [ ] **Step 4: Implement the assembler**

```ts
// artifacts/mobile/services/remedialPlan.ts
/**
 * «خطة العلاج» — the pure half. No react-native import, so bare `node --test` loads it.
 *
 * Joins what the API says about THIS exam (weak objectives and who is under the line) with what the results screen already
 * holds (the rule-based recommendations, the wrong-answer tally) into one card model per objective. The screen, the print,
 * Word and text exports only draw it; this is the one place the buttons' targets and the wording are decided.
 *
 * The reteach lines are fixed teaching advice by recommendation kind (a recommendation carries a kind and numbers, no text)
 * plus up to two wrong-answer lines from the class tally. Nothing here writes maths: the stems are the exam's own questions
 * and the worksheet is the existing remedial generator. Design: docs/superpowers/specs/2026-12-26-remedial-plan-design.md.
 */
import type { ClassDistractors, Recommendation, RemedialPlanResponse } from './evaluations.ts';
import { remedialWorksheetParams } from './lessonPrep.ts';
import { remedialFactsFor } from './remedialFacts.ts';
import { worksheetAction } from './studentRecord.ts';

/** Mirrors `RETEACH_PERCENT` in api-server `recommend.ts` (a test pins them together): below this, reteach from scratch. */
export const RETEACH_PERCENT = 30;
const MAX_PATTERN_LINES = 2;

type Lang = 'ar' | 'en';

export interface PlanCard {
  objectiveId: string;
  title: string;
  lessonTitle: string;
  percentLine: string;
  gapLine: string;
  names: { name: string; percent: string }[];
  reteach: string[];
  recheck: string;
  worksheet: { pathname: '/ai-tools/worksheet'; params: Record<string, string> } | null;
  canWarmup: boolean;
}

export interface PlanModel {
  title: string;
  examTitle: string;
  paperLine: string;
  leftOutLine: string;
  cards: PlanCard[];
  emptyLine: string;
  empty: boolean;
}

const L = (lang: Lang, ar: string, en: string) => (lang === 'ar' ? ar : en);

function reteachLine(kind: 'review' | 'practice' | 'other', lang: Lang): string {
  if (kind === 'review') {
    return L(lang,
      'أعد شرح الهدف من البداية: أغلب الصف لم يتقنه بعد، فالتدريب وحده لن يكفي.',
      'Reteach the objective from the start: most of the class has not got it yet, so practice alone will not be enough.');
  }
  return L(lang,
    'تدريب موجّه على الأسئلة التي أخطأ فيها الصف، مع مراجعة سريعة للفكرة قبله.',
    'Guided practice on the questions the class missed, with a quick review of the idea first.');
}

function kindFor(percent: number, rec: Recommendation | undefined): 'review' | 'practice' | 'other' {
  if (rec && rec.kind === 'review') return 'review';
  if (rec && rec.kind === 'practice') return 'practice';
  return percent < RETEACH_PERCENT ? 'review' : 'practice';
}

export function buildPlanModel(input: {
  plan: RemedialPlanResponse;
  recommendations: readonly Recommendation[];
  distractors: ClassDistractors | undefined;
  lang: Lang;
  examTitle: string;
}): PlanModel {
  const { plan, recommendations, distractors, lang, examTitle } = input;
  const recFor = (id: string) => recommendations.find(r => r.objectiveId === id && r.kind !== 'reassess');

  const cards: PlanCard[] = plan.objectives.map(o => {
    const title = (lang === 'ar' ? o.titleAr : o.title) || o.titleAr || o.title || o.objectiveId;
    const facts = remedialFactsFor(distractors, o.objectiveId, lang).slice(0, MAX_PATTERN_LINES);
    const patterns = facts.map(f => f.wrongChoice
      ? L(lang, `اختار معظمهم «${f.wrongChoice}» في: ${f.stem}`, `Most picked “${f.wrongChoice}” in: ${f.stem}`)
      : L(lang, `أخطأ معظمهم في: ${f.stem}`, `Most got this wrong: ${f.stem}`));

    const remedial = o.lessonId ? remedialWorksheetParams(o.objectiveId, facts, lang) : null;
    const plain = o.lessonId ? worksheetAction({ lessonId: o.lessonId }) : null;
    const worksheet = remedial
      ? { pathname: '/ai-tools/worksheet' as const, params: remedial }
      : plain ?? null;

    return {
      objectiveId: o.objectiveId,
      title,
      lessonTitle: o.lessonTitleAr,
      percentLine: L(lang, `نتيجة الصف: ${Math.round(o.classPercent)}%`, `Class result: ${Math.round(o.classPercent)}%`),
      gapLine: L(lang,
        `${o.studentsBelowGap} من ${o.studentCount} طلبة دون الخط`,
        `${o.studentsBelowGap} of ${o.studentCount} students below the line`),
      names: o.students.map(s => ({ name: s.displayName, percent: `${Math.round(s.percent)}%` })),
      reteach: [reteachLine(kindFor(o.classPercent, recFor(o.objectiveId)), lang), ...patterns],
      recheck: L(lang,
        'تحقق بعد التدريس: ثلاثة أسئلة قصيرة للمجموعة نفسها.',
        'Check afterwards: three short questions for the same group.'),
      worksheet,
      canWarmup: o.lessonId !== null,
    };
  });

  return {
    title: L(lang, 'خطة العلاج', 'Remedial plan'),
    examTitle,
    paperLine: L(lang, `أوراق محسوبة: ${plan.paperCount}`, `Papers counted: ${plan.paperCount}`),
    leftOutLine: plan.leftOut > 0
      ? L(lang, `${plan.leftOut} ورقة لم تكتمل مراجعتها فلم تُحسب.`, `${plan.leftOut} paper(s) still being marked were not counted.`)
      : '',
    cards,
    emptyLine: L(lang,
      'الصف فوق الخط في كل أهداف هذا الاختبار، فلا حاجة لخطة علاج.',
      'The class is above the line on every objective of this exam, so there is no remedial plan to make.'),
    empty: cards.length === 0,
  };
}
```

Adjust only where a signature differs from the real one (open `services/lessonPrep.ts` `remedialWorksheetParams` and `services/studentRecord.ts` `worksheetAction`; the test's `'/ai-tools/worksheet'` path and `params` shape follow `worksheetAction`). The Arabic sentence «طلبة دون الخط» uses digits: that is display text, matching the neighbouring screens.

- [ ] **Step 5: Run it to see it pass**

Run the same single-test command. Expected: PASS, 9 tests. Then `pnpm run typecheck` from the repo root.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/evaluations.ts artifacts/mobile/services/remedialPlan.ts artifacts/mobile/services/__tests__/remedialPlan.test.ts
git diff --cached --stat
git commit -m "Mobile: remedial plan client call and card assembler

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 4: Exports — text, print HTML, Word

**Files:**
- Create: `artifacts/mobile/services/planExport.ts`, `artifacts/mobile/services/planDocx.ts`
- Modify: `artifacts/mobile/services/exportHtml.ts` (add `buildPlanHTML` near `buildQuizHTML`), `artifacts/mobile/services/share.ts` (re-exports beside the quiz ones)
- Test: `artifacts/mobile/services/__tests__/planExport.test.ts`

**Interfaces:**
- Consumes: `PlanModel` (Task 3); inside `exportHtml.ts`: `htmlBase`, `esc`, `PrintStyle`; `wordLockupHeader` (`./brandLockup.ts`), `isolateForeignRuns`/`normalizeExponents` (`./mathRender.ts`).
- Produces:

```ts
export function formatPlanText(model: PlanModel, isAr: boolean): string                       // planExport.ts
export function buildPlanHTML(model: PlanModel, isAr: boolean, style?: PrintStyle): string    // exportHtml.ts, re-exported by planExport.ts
export function buildPlanDocx(model: PlanModel, isAr: boolean, docx: typeof Docx): Docx.Document // planDocx.ts
```

Ruling baked into this task: the HTML uses the `'quiz'` document kind (`DOC_ACCENT.quiz`) so no new `DocKind` key (and no `iconSystem.test.ts` key-list change) is needed; a plan is the evaluation family's document. Reading the existing `buildQuizHTML` (~756 of `exportHtml.ts`) and `buildQuizDocx` (`quizDocx.ts`) before writing is mandatory: copy their masthead/`school-header`, `.q-card`/`.marks-table` classes, `break-inside` rules, `wordLockupHeader` use, `ComplexScript` size/bold on every Arabic run, `visuallyRightToLeft: isAr`, and no `AlignmentType.RIGHT` on bidi paragraphs.

- [ ] **Step 1: Write the failing tests**

```ts
// artifacts/mobile/services/__tests__/planExport.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatPlanText, buildPlanHTML } from '../planExport.ts';
import { buildPlanDocx } from '../planDocx.ts';
import type { PlanModel } from '../remedialPlan.ts';

const model = (over: Partial<PlanModel> = {}): PlanModel => ({
  title: 'خطة العلاج', examTitle: 'اختبار <الوحدة> & الثانية', paperLine: 'أوراق محسوبة: 5', leftOutLine: '',
  cards: [{
    objectiveId: 'oA', title: 'حل معادلة <x> & y', lessonTitle: 'المعادلات', percentLine: 'نتيجة الصف: 42%',
    gapLine: '2 من 5 طلبة دون الخط',
    names: [{ name: 'أحمد', percent: '10%' }, { name: 'ليلى', percent: '40%' }],
    reteach: ['أعد شرح الهدف من البداية.', 'اختار معظمهم «٣» في: سؤال'],
    recheck: 'تحقق بعد التدريس: ثلاثة أسئلة قصيرة للمجموعة نفسها.',
    worksheet: null, canWarmup: false,
  }],
  emptyLine: 'لا حاجة لخطة علاج.', empty: false, ...over,
});

describe('plan exports', () => {
  it('text lists every objective with its names, reteach lines and the re-check', () => {
    const t = formatPlanText(model(), true);
    assert.match(t, /حل معادلة/);
    assert.match(t, /أحمد/);
    assert.match(t, /أعد شرح الهدف/);
    assert.match(t, /تحقق بعد التدريس/);
  });

  it('an empty plan prints only the empty line', () => {
    const t = formatPlanText(model({ cards: [], empty: true }), true);
    assert.match(t, /لا حاجة لخطة علاج/);
    assert.ok(!/أحمد/.test(t));
  });

  it('HTML escapes every interpolated field and carries a done cell per objective', () => {
    const h = buildPlanHTML(model(), true);
    assert.ok(!h.includes('<الوحدة>') && !h.includes('<x>'));
    assert.match(h, /&lt;x&gt;/);
    assert.match(h, /plan-done/);
    assert.match(h, /dir="rtl"/);
  });

  it('HTML keeps each objective block whole across pages, and works in all three print styles', () => {
    for (const style of ['colour', 'ink', 'large'] as const) {
      const h = buildPlanHTML(model(), true, style);
      assert.match(h, /break-inside:\s*avoid/);
    }
  });

  it('English HTML is left to right', () => {
    assert.match(buildPlanHTML(model(), false), /dir="ltr"/);
  });

  it('Word: one table per objective, RTL for Arabic, a done cell, and ComplexScript on Arabic runs', async () => {
    const docx = await import('docx');
    const calls: { rtl: boolean | undefined; rows: number }[] = [];
    const RealTable = docx.Table;
    const spy = { ...docx, Table: class extends RealTable { constructor(o: any) { calls.push({ rtl: o.visuallyRightToLeft, rows: o.rows.length }); super(o); } } };
    const doc = buildPlanDocx(model(), true, spy as typeof docx);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.rtl, true);
    const xml = Buffer.from(await docx.Packer.toBuffer(doc)).toString('latin1');
    assert.ok(xml.length > 0);
    const { default: JSZip } = await import('jszip').catch(() => ({ default: null as any }));
    if (JSZip) {
      const zip = await JSZip.loadAsync(await docx.Packer.toBuffer(doc));
      const body = await zip.file('word/document.xml')!.async('string');
      assert.match(body, /<w:szCs /);
      assert.match(body, /أحمد/);
      assert.ok(!/<w:jc w:val="right"\/>/.test(body));
    }
  });
});
```

(If `jszip` is not importable in the mobile package, replace the zip block with the way `assessmentExport.test.ts`/`quizDocx` tests read `document.xml` — search `grep -ln "document.xml" services/__tests__/`.)

- [ ] **Step 2: Run it to see it fail** — single-test command with `services/__tests__/planExport.test.ts`. Expected: FAIL (modules missing).

- [ ] **Step 3: Implement `buildPlanHTML` in `exportHtml.ts`**

Add, beside `buildQuizHTML`, using the same helpers (`esc`, `htmlBase(content, isRTL, title, 'quiz', style)`):

```ts
/** «خطة العلاج» printed: one block per weak objective, kept whole across pages. Names appear on the teacher's own copy only. */
export function buildPlanHTML(model: import('./remedialPlan.ts').PlanModel, isRTL: boolean, style: PrintStyle = 'colour'): string {
  const L = (ar: string, en: string) => (isRTL ? ar : en);
  const blocks = model.empty
    ? `<div class="section"><p>${esc(model.emptyLine)}</p></div>`
    : model.cards.map((c, i) => `
      <div class="section plan-card" style="break-inside:avoid">
        <h3>${i + 1}. ${esc(c.title)}</h3>
        ${c.lessonTitle ? `<p class="meta">${esc(c.lessonTitle)}</p>` : ''}
        <p><strong>${esc(c.percentLine)}</strong> · ${esc(c.gapLine)}</p>
        ${c.names.length ? `<p>${L('الطلبة', 'Students')}: ${c.names.map(n => `${esc(n.name)} (${esc(n.percent)})`).join('، ')}</p>` : ''}
        <ul>${c.reteach.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
        <p>${esc(c.recheck)}</p>
        <table class="marks-table plan-table"><tr><th>${L('الخطوة', 'Step')}</th><th class="plan-done">${L('تم', 'Done')}</th></tr>
          <tr><td>${L('إعادة الشرح', 'Reteach')}</td><td class="plan-done">&nbsp;</td></tr>
          <tr><td>${L('الورقة العلاجية', 'Remedial worksheet')}</td><td class="plan-done">&nbsp;</td></tr>
          <tr><td>${L('التحقق', 'Check')}</td><td class="plan-done">&nbsp;</td></tr>
        </table>
      </div>`).join('');
  const content = `
    <div class="page">
      <h1 class="doc-title">${esc(model.title)}</h1>
      <p class="meta">${esc(model.examTitle)} · ${esc(model.paperLine)}</p>
      ${model.leftOutLine ? `<p class="meta">${esc(model.leftOutLine)}</p>` : ''}
      ${blocks}
    </div>`;
  return htmlBase(content, isRTL, `${model.title} — ${model.examTitle}`, 'quiz', style);
}
```

Check the real `.section`, `h1`/`.doc-title` and `.meta` class names in `htmlBase`'s CSS and use the ones that exist (reuse, do not add CSS, except `.plan-done { width: 22mm; }`, one line, added beside the `.marks-table` rules). Keep `.section`'s existing `break-inside: avoid`; the inline style is only a belt for the test. Import the `PlanModel` type with `import type` at the top of the file (type-only, so no cycle).

- [ ] **Step 4: Implement `formatPlanText` and the re-export**

```ts
// artifacts/mobile/services/planExport.ts
/** Plan exports. The HTML builder lives in exportHtml.ts (htmlBase is module-private); this file holds the text form. */
import type { PlanModel } from './remedialPlan.ts';
export { buildPlanHTML } from './exportHtml.ts';

export function formatPlanText(model: PlanModel, isAr: boolean): string {
  const L = (ar: string, en: string) => (isAr ? ar : en);
  const lines: string[] = [model.title, model.examTitle, model.paperLine];
  if (model.leftOutLine) lines.push(model.leftOutLine);
  lines.push('');
  if (model.empty) { lines.push(model.emptyLine); return lines.join('\n'); }
  model.cards.forEach((c, i) => {
    lines.push(`${i + 1}. ${c.title}`);
    if (c.lessonTitle) lines.push(c.lessonTitle);
    lines.push(`${c.percentLine} — ${c.gapLine}`);
    if (c.names.length) lines.push(`${L('الطلبة', 'Students')}: ${c.names.map(n => `${n.name} (${n.percent})`).join('، ')}`);
    for (const r of c.reteach) lines.push(`- ${r}`);
    lines.push(c.recheck, '');
  });
  return lines.join('\n').trimEnd();
}
```

- [ ] **Step 5: Implement `buildPlanDocx`**

Model it on `quizDocx.ts` (read its top ~120 lines first). One title block, then for each card a heading paragraph, the percent/gap line, the names line, the reteach lines as paragraphs, the re-check line and one `Table` (`visuallyRightToLeft: isAr`, `TableLayoutType.FIXED`, widths summing to the text width) with a header row and three step rows each ending in an empty «تم» cell. Every Arabic `TextRun` carries both `size`/`sizeComplexScript` and `bold`/`boldComplexScript` when bold. Text passes through `isolateForeignRuns(normalizeExponents(s))` for Arabic only (see `quizDocx.ts`'s `text`; apply `normalizeExponents` in both languages as the assessment export did after review). Header from `wordLockupHeader(isAr, docx)`. Signature: `export function buildPlanDocx(model: PlanModel, isAr: boolean, docx: typeof Docx): Docx.Document`.

- [ ] **Step 6: Re-export from `share.ts`**

Beside the quiz exports in `services/share.ts`, add `export { buildPlanHTML, formatPlanText } from './planExport.ts'; export { buildPlanDocx } from './planDocx.ts';` (share.ts imports react-native, so tests import the builder files directly).

- [ ] **Step 7: Run tests and typecheck**

Run the single-test command for `planExport.test.ts`, then the existing `exportHtml`/`quizDocx`/`printStyle` tests (find them: `ls services/__tests__ | grep -i -E "exportHtml|quizDocx|printStyle"`), then root `pnpm run typecheck`. Expected: PASS, quiz output unchanged.

- [ ] **Step 8: Commit**

```bash
git add artifacts/mobile/services/exportHtml.ts artifacts/mobile/services/planExport.ts artifacts/mobile/services/planDocx.ts artifacts/mobile/services/share.ts artifacts/mobile/services/__tests__/planExport.test.ts
git diff --cached --stat
git commit -m "Mobile: remedial plan exports (text, print, Word)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 5: Extract the warm-up flow into a hook

**Files:**
- Create: `artifacts/mobile/hooks/useGapWarmup.ts`
- Modify: `artifacts/mobile/app/evaluations/[id]/results.tsx` (`ClassGaps`: replace its inline `warming`/`warmError`/`startWarmup` with the hook; behaviour unchanged)
- Test: extend the existing results-screen source-scan test if one exists (`grep -ln "results.tsx" services/__tests__/*.ts`), else add assertions in Task 6's screen test.

**Interfaces:**
- Produces:

```ts
export function useGapWarmup(lang: 'ar' | 'en', failedText: string): {
  /** The objective whose warm-up is being made, or null. */
  busyId: string | null;
  error: string;
  start: (objectiveId: string) => Promise<void>;
};
```

- [ ] **Step 1: Write the hook** — move the body of `startWarmup` from `results.tsx` (lines around 405-430: `buildGapWarmupRequest`, `aiService.generateActivity(gap.request)`, `lessonPrepPickerIndices`, `saveItem({ type: 'activity', … formState … })`, `router.push('/ai-tools/activity', …)`) into the hook verbatim, replacing `worst[0].objectiveId` with the `objectiveId` argument and `setWarming(true/false)` with `busyId`. Keep the existing `ponytail:` comment about Regenerate. `failedText` is `t('generationFailed')`, passed in so the hook has no locale dependency.

- [ ] **Step 2: Use it in `ClassGaps`**

```tsx
const { busyId, error: warmError, start: startWarmup } = useGapWarmup(lang as 'ar' | 'en', t('generationFailed'));
const warming = busyId !== null;
// button: onPress={() => { if (worst[0]) void startWarmup(worst[0].objectiveId); }}
```
Delete the now-unused local state and imports (`useState` stays if other state uses it; run typecheck to find leftovers). `gap` (from `buildGapWarmupRequest`) is still needed to decide whether to show the button — keep that line.

- [ ] **Step 3: Verify nothing changed for users**

Run the mobile tests that reference the results screen or warm-up (`grep -ln "classGapWarmup\|buildGapWarmupRequest\|startWarmup" services/__tests__/*.ts`), then root `pnpm run typecheck`. Expected: PASS, no diff in behaviour.

- [ ] **Step 4: Commit**

```bash
git add artifacts/mobile/hooks/useGapWarmup.ts "artifacts/mobile/app/evaluations/[id]/results.tsx"
git diff --cached --stat
git commit -m "Mobile: warm-up flow becomes a hook both gap screens can use

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 6: The screen, the button, the copy

**Files:**
- Create: `artifacts/mobile/app/evaluations/[id]/plan.tsx`
- Modify: `artifacts/mobile/app/evaluations/[id]/results.tsx` (button), `artifacts/mobile/app/_layout.tsx`, `artifacts/mobile/services/locales/ar.ts`, `en.ts`
- Test: `artifacts/mobile/services/__tests__/remedialPlanScreen.test.ts`

**Interfaces:**
- Consumes: `getRemedialPlan`, `getClassInsights`, `getEvaluation` (`services/evaluations.ts`); `buildPlanModel`; `useGapWarmup`; `buildPlanHTML`/`formatPlanText`/`buildPlanDocx` via `services/share.ts`; the export helpers the quiz/worksheet screens use (`ExportMenu`, `usePrintStyle`, and `useGeneratorExport` made optional for a no-save tool if a prior branch has not already done it — read `hooks/useGeneratorExport.ts` first; if it still requires `ensureSaved`/`buildSlidesHTML`, make them optional with a test, or use `ExportMenu` directly with only the handlers this screen has).
- Produces: route `/evaluations/[id]/plan`; locale keys below.

Locale keys (add to both `ar.ts` and `en.ts`; Arabic copy follows the Global Constraints):

| key | ar | en |
| --- | --- | --- |
| `remedialPlanButton` | `خطة العلاج` | `Remedial plan` |
| `remedialPlanTitle` | `خطة العلاج` | `Remedial plan` |
| `remedialPlanLoadFailed` | `تعذّر تحميل خطة العلاج. حاول مرة أخرى.` | `Could not load the remedial plan. Try again.` |
| `remedialPlanWorksheet` | `ورقة علاجية` | `Remedial worksheet` |
| `remedialPlanWarmup` | `تهيئة` | `Warm-up` |
| `remedialPlanNames` | `الطلبة دون الخط` | `Students under the line` |
| `remedialPlanReteach` | `ماذا أعيد تدريسه` | `What to reteach` |
| `remedialPlanPrint` | `طباعة الخطة` | `Print the plan` |

- [ ] **Step 1: Write the failing source-scan test**

```ts
// artifacts/mobile/services/__tests__/remedialPlanScreen.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const screen = read('app/evaluations/[id]/plan.tsx');
const results = read('app/evaluations/[id]/results.tsx');
const layout = read('app/_layout.tsx');
const ar = read('services/locales/ar.ts');
const en = read('services/locales/en.ts');
const KEYS = ['remedialPlanButton', 'remedialPlanTitle', 'remedialPlanLoadFailed', 'remedialPlanWorksheet', 'remedialPlanWarmup', 'remedialPlanNames', 'remedialPlanReteach', 'remedialPlanPrint'];

describe('remedial plan screen', () => {
  it('is routed, and every key exists in both languages', () => {
    assert.match(layout, /name="evaluations\/\[id\]\/plan"/);
    for (const k of KEYS) { assert.match(ar, new RegExp(`\\b${k}:`)); assert.match(en, new RegExp(`\\b${k}:`)); }
  });
  it('loads the plan and the insights, and assembles through the pure model', () => {
    assert.match(screen, /getRemedialPlan\(/);
    assert.match(screen, /getClassInsights\(/);
    assert.match(screen, /buildPlanModel\(/);
  });
  it('uses colours from the hook, never the palette or a hand-written hex', () => {
    assert.ok(!/from '@\/constants\/colors'/.test(screen) || !/\bpalette\b/.test(screen));
    assert.ok(!/#[0-9a-fA-F]{6}\b/.test(screen));
  });
  it('has no KeyboardAvoidingView (the root Stack already does that)', () => {
    assert.ok(!/KeyboardAvoidingView/.test(screen));
  });
  it('per-objective buttons: worksheet route from the model and the shared warm-up hook', () => {
    assert.match(screen, /useGapWarmup\(/);
    assert.match(screen, /card\.worksheet/);
    assert.match(screen, /accessibilityRole="button"/);
  });
  it('the results screen opens the plan only when there is a weak objective', () => {
    assert.match(results, /evaluations\/\[id\]\/plan/);
    assert.match(results, /remedialPlanButton/);
  });
  it('targets are at least 44 points', () => {
    assert.match(screen, /minHeight:\s*44/);
  });
});
```

- [ ] **Step 2: Run it to see it fail** — single-test command with `services/__tests__/remedialPlanScreen.test.ts`. Expected: FAIL (file missing).

- [ ] **Step 3: Build the screen**

Read `app/evaluations/[id]/results.tsx` (header band, `BackButton`, `useQuery` usage, `useColors`, `useLanguage`, `TYPE`) and `app/ai-tools/teaching-methods.tsx` (export wiring) and follow them. Structure of `plan.tsx`:

```tsx
export default function RemedialPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, isRTL, lang } = useLanguage();
  const language = lang === 'ar' ? 'ar' : 'en';
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['remedial-plan', id],
    queryFn: async () => {
      const [{ evaluation }, plan, view] = await Promise.all([getEvaluation(id as string), getRemedialPlan(id as string), getClassInsights(id as string)]);
      return { evaluation, plan, recommendations: view.recommendations, distractors: view.distractors };
    },
    enabled: !!id,
    staleTime: 60_000,
  });
  const warm = useGapWarmup(language, t('generationFailed'));
  const model = useMemo(() => data ? buildPlanModel({
    plan: data.plan, recommendations: data.recommendations, distractors: data.distractors, lang: language,
    examTitle: (language === 'ar' ? data.evaluation.titleAr : data.evaluation.title) || data.evaluation.title,
  }) : null, [data, language]);
  // header band like results.tsx (BackButton, title t('remedialPlanTitle'), exam title);
  // ExportMenu (or the shared export hook) with text / print (usePrintStyle) / Word from formatPlanText / buildPlanHTML / buildPlanDocx;
  // loading spinner; isError → error box with t('remedialPlanLoadFailed') and a retry Pressable calling refetch;
  // model.empty → muted card with model.emptyLine; else a ScrollView of cards:
  //   title (Almarai/Readex like results.tsx), lessonTitle, percentLine + gapLine, a «remedialPlanNames» label then name chips ("name · pct"),
  //   a «remedialPlanReteach» label then each reteach line, the re-check line (muted), and a button row:
  //   {card.worksheet ? <Pressable accessibilityRole="button" style={{ minHeight: 44 }} onPress={() => router.push(card.worksheet as never)}> … t('remedialPlanWorksheet') </Pressable> : null}
  //   {card.canWarmup ? <Pressable accessibilityRole="button" style={{ minHeight: 44 }} disabled={warm.busyId !== null} onPress={() => { void warm.start(card.objectiveId); }}> … t('remedialPlanWarmup') </Pressable> : null}
  // warm.error shown under the card whose objective failed (or once at the bottom).
}
```

Use `Surface`/`useSurface()` for cards (delete any own `borderWidth: 1`), `Entrance` for motion (gated by `useReduceMotion`), `Band`/`useLightStatusBar()` only if the header pays `insets.top`, text colours from `useColors()`, accents `readableOn(ACCENT, colors.card)` (copy the exact import and constant `ACCENT` that `results.tsx` uses), icons via `<Ionicons>` at scale sizes (`ICON.*`). No `palette` import in the new file, no hex.

- [ ] **Step 4: Add the results-screen button**

In `results.tsx`, in the results header area next to the existing actions (read the file around `ClassGaps`'s call site, ~line 264), add a `Pressable` (`accessibilityRole="button"`, 44-point) shown when `insights && insights.objectiveScores.some(o => o.percent < 60)`:

```tsx
<Pressable
  onPress={() => router.push({ pathname: '/evaluations/[id]/plan', params: { id: id as string } })}
  accessibilityRole="button"
  style={[styles.classGapBtn, { borderColor: ACCENT, minHeight: 44, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
>
  <Ionicons name="medkit-outline" size={ICON[16]} color={ACCENT} />
  <Text style={{ color: ACCENT, fontFamily: 'ReadexPro_500Medium', fontSize: 12 }}>{t('remedialPlanButton')}</Text>
</Pressable>
```
(Use whatever scale constant the file already uses for icon sizes — see how its other `Ionicons` are sized; use `60` via the same constant `ClassGaps` uses for `weak`, or export one from a shared place if `results.tsx` has it as a literal.)

- [ ] **Step 5: Route and locale keys**

`app/_layout.tsx`: add `<Stack.Screen name="evaluations/[id]/plan" options={{ headerShown: false }} />` beside the `results` line (~272). Add the eight keys above to `ar.ts` and `en.ts` next to `resultsDashboardTitle`.

- [ ] **Step 6: Run the tests**

Single-test command for `remedialPlanScreen.test.ts`; then `i18nTerminology`, `cornerTheme`, `designScale`, `statusBar`, `iconSystem`, `generatorScreens` single-file runs (a new screen in `app/` is scanned by several of these); then root `pnpm run typecheck`. Expected: PASS. Fix any pin a new file trips by changing the new file, never the pin.

- [ ] **Step 7: Commit**

```bash
git add "artifacts/mobile/app/evaluations/[id]/plan.tsx" "artifacts/mobile/app/evaluations/[id]/results.tsx" artifacts/mobile/app/_layout.tsx artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/__tests__/remedialPlanScreen.test.ts
git diff --cached --stat
git commit -m "Mobile: remedial plan screen and its button on the results screen

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```

---

### Task 7: Registration, full verification, browser check, status log

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `services/locales/{ar,en}.ts` (what's-new keys), `services/appHelp.ts` + its test, `docs/status-log.md`; `STATUS.md` only if a line there stops being true.

- [ ] **Step 1: «ما الجديد» entry.** Add at the top of `WHATS_NEW` (newest first), date = the day it merges (use today's date, `2026-12-26`, and say in the PR body it must be re-dated if the merge is later; an earlier date is fine, a later one stays hidden):

```ts
{
  id: 'remedial-plan',
  date: '2026-12-26',
  roles: ['teacher'],
  titleKey: 'whatsNewRemedialPlanTitle',
  bodyKey: 'whatsNewRemedialPlanBody',
  route: '/evaluations',   // read whatsNew.test.ts: the route must be one every named role may open; use the exams list route the tests accept
},
```
Keys — ar title `خطة علاج لكل اختبار`; ar body `بعد التصحيح، افتح نتائج الاختبار واضغط «خطة العلاج»: الأهداف الضعيفة، والطلبة دون الخط في كل هدف، وما تعيد تدريسه، وورقة علاجية وتهيئة لكل هدف، قابلة للطباعة.`; en title `A remedial plan for every exam`; en body `After marking, open the exam's results and tap “Remedial plan”: the weak objectives, who is under the line on each, what to reteach, and a worksheet and warm-up for each, ready to print.` Run `whatsNew.test.ts`; if it rejects the route, use the closest route it accepts.

- [ ] **Step 2: Help keywords.** In `services/appHelp.ts`, find the entry that answers questions about exam results (search `results\|نتائج`); if none fits, add a new help entry following its neighbours. Keywords in the file's normalised style (hamza folded, «ال» dropped, ta marbuta as ه): «خطه علاج», «علاج», «ضعف الصف», "remedial plan". Add pins in `appHelp.test.ts`: «كيف اعمل خطة علاج بعد الاختبار» resolves to that entry; an existing quiz query and an evaluations query still resolve as before.

- [ ] **Step 3: Full suites.** In order, record exact counts: root `pnpm run typecheck`; `cd artifacts/api-server && pnpm build && pnpm test`; `cd artifacts/mobile && pnpm test` (run in the background with a generous timeout; silent ~9+ minutes).

- [ ] **Step 4: Browser check.** Throwaway Postgres (`pg_ctlcluster 16 main start`; DB `iqraa_throwaway`, role `iqraa_test`, local password `test`, 127.0.0.1:5432; env inline only, never in a file): API bundle with `AI_LIVE_MODE=false`, Expo web with `EXPO_PUBLIC_DEMO_MODE=true` and `EXPO_PUBLIC_API_BASE_URL=http://localhost:8080/api` (never `CI=1`). With Playwright (`/usr/bin/google-chrome --no-sandbox`) as a throwaway teacher: create a class with several students, an exam with questions on two objectives, enter marks so one objective is weak and one is not, open results → «خطة العلاج»; check phone (390×844) and desktop, Arabic and English, light and dark; the empty state (all marks high); names, reteach lines, the worksheet and warm-up buttons route correctly; print HTML in colour, ink and large (page 1 filled, no objective block split); the Word XML has one table per objective. Screenshots to the scratchpad; read them. Stop only processes you started.

- [ ] **Step 5: Status-log entry** at the **top** of `docs/status-log.md`, titled «Remedial plan per exam (2026-12-26)», in the log's existing style: what was built; what was verified (exact counts, what the browser check viewed and did not); no live-AI run; known limits — re-check is a printed line only (PR 2 builds the group-check creation screen; `/evaluations/mini` from the 2026-10-09 support-groups design is not on `main`), names under the line come from this exam only (the class page's support groups span all papers), unfinished papers are left out and counted, up to four objectives, objectives with no lesson (readiness-check `prior:` ids) get no worksheet or warm-up button, reteach lines are fixed advice by recommendation kind, the plan is computed per open and not stored or assignable, fewer than 8 papers means no wrong-answer lines, `ClassGaps` keeps its single button, the warm-up logic moved into `useGapWarmup`.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/appHelp.ts artifacts/mobile/services/__tests__/appHelp.test.ts docs/status-log.md
git diff --cached --stat
git commit -m "Remedial plan: what's new, help, status log

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY"
```
(Add `STATUS.md` to the `git add` only if a line there changed.) The controller then asks the user for a push say-so before pushing `claude/remedial-plan` and opening a draft PR.
