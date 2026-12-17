# The 14 px type floor, migration 3: Classes, exams, homework and marks: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task.

**Goal:** Move the literal font sizes under 14 on the Classes, exams (evaluations), homework and marks screens, and the pieces they draw, to the type floor: `TYPE.caption` (14) for text people read, `TYPE.dense` (12) for the dense kinds, and lower the ratchet to match.

**Spec:** `docs/superpowers/specs/2026-12-06-type-floor-design.md` ("Migration PRs", item 3). The foundation shipped in NizarAbuahmad/Iqraa#1630, migration 1 (Today and the tabs) in #1633, migration 2 (the generator screens) in #1635; this plan follows the same rules.

## Scope (measured 2026-12-08 on `main` 62855af2: 625 literals under 14 in all; 152 of them here)

All paths under `artifacts/mobile/`. Count of `fontSize: N` literals with N < 14:

| File | n |
|---|---|
| `app/classes/[id]/index.tsx` (a class: roster, homework, resources, groups) | 23 |
| `app/classes/[id]/student/[studentId].tsx` | 3 |
| `app/classes/index.tsx` | 2 |
| `app/evaluations/index.tsx` | 1 |
| `app/evaluations/new.tsx` (exam builder) | 11 |
| `app/evaluations/[id]/index.tsx` (an exam: questions, publish, share) | 19 |
| `app/evaluations/[id]/results.tsx` | 17 |
| `app/evaluations/[id]/answers/index.tsx` | 2 |
| `app/evaluations/[id]/answers/[studentId].tsx` (a student's paper, marking) | 18 |
| `app/evaluations/[id]/scan-class.tsx` | 8 |
| `app/my-exams.tsx` | 5 |
| `app/take/[code].tsx` (a student sits an exam) | 5 |
| `components/classes/SupportGroupsSection.tsx` | 7 |
| `components/classes/LibraryPickerSheet.tsx` | 4 |
| `components/classes/LabPickerSheet.tsx` | 3 |
| `components/classes/ClassResourceRow.tsx` | 2 |
| `components/AddDictationModal.tsx` | 3 |
| `components/AddReadAloudModal.tsx` | 2 |
| `components/ui/ClassPickerSheet.tsx` | 1 |
| `components/QuestionInputs.tsx` | 5 |
| `components/ExamDateCard.tsx` | 3 |
| `components/EditQuestionModal.tsx` | 3 |
| `components/AnswerReviewCard.tsx` | 3 |
| `components/StudentResultCard.tsx` | 1 |
| `components/ui/QuestionFigure.tsx` | 1 |

Already at 0 and untouched: `app/evaluations/[id]/marks.tsx`, `app/exam-review/[id].tsx`, `app/homework-project/[id].tsx`, `app/homework-submissions/**`. The set is those screens plus every component they import directly (`from '@/components/...'`) that holds a literal under 14. Imports of imports are not followed.

**Out of scope, deliberately:** `components/ui/Input.tsx` (2): a primitive every form in the app draws, including sign-in and sign-up, which belong to the last PR and would change here unseen. The other screens in the spec's "everything else" (admin, settings, workspace, calendar, schedule, teaching plans, messaging, curriculum, corners, auth), `app/(tabs)/iqra.tsx`, and the other `app/ai-tools/*` screens.

## Global Constraints

- The floor is 14 px for text people read; `TYPE.dense` = 12 is the only smaller step, for **badges and pills, chart and map axis labels, counters, table and calendar cells, the periodic table**. When in doubt, `TYPE.caption`: a dense step that spreads defeats the floor. **These screens hold the app's densest tables** (the results grid, per-student marks, the roster, the scan list): a cell that is a number, a score or a count is dense; a name, a status word or a sentence a teacher reads is caption. A marks column header is a label: caption.
- Replace the literal with the token (`fontSize: TYPE.caption`), never with another literal. Import `TYPE` from `constants/theme` the way the file's neighbours do if it is not imported yet.
- Line-height ratio test (`typeFloor.test.ts`): ≥ 1.35 below 24 px, ≥ 1.25 from 24 to 47. A `lineHeight` that now falls short is raised to about 1.4× (14 → 20, 12 → 17). The test cannot see a style object with a nested `{}` or `${}`, nor a size written as a JSX prop (`fontSize={13}`): look for those by eye in the files you edit.
- **Fixed-height, fixed-width and tight rows:** a `height` / `maxHeight` / fixed `width` column / `numberOfLines` that cannot take the bigger text grows (`minHeight`, a wider column), the text does not shrink, the actions do not stack, and `numberOfLines` does not go to 2. When a row loses width, reclaim it from paddings and gaps. Look at the container of every edited text before and after: grade cells, score boxes, status chips, table columns and swipe or action rows are the likely places. In migrations 1 and 2 this was needed on the lesson bar, the prep rows, the activity meta row and the worksheet number columns.
- react-native-web drops `undefined` style values, so to override a base `height`, write `height: 'auto'`.
- No `sed -i` / `perl -pi` on source (CLAUDE.md): Edit tool only. `git diff --numstat | awk '$1=="-"'` must print nothing. `git add` named paths only.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhcW6UxcP5hVoJaYBMS`.
- No «ما الجديد» entry, no `app.json` version bump (JS and styling only), nothing in `artifacts/api-server` or `lib/`.
- Do not push and do not open a PR in a task: the controller does that.

---

### Task 1: Give the screenshot harness the class and exam screens

The harness (`e2e/screens.mjs`) stubs every `/api` call with `{}` or `[]`, so a class page, an exam and its results render empty and a before/after pair would show nothing. This task makes them render with data. It changes **only `e2e/screens.mjs`**.

**Files:** `e2e/screens.mjs`.

- [ ] **Step 1: Find the shapes.** For each screen below, read the screen and the service it calls (`artifacts/mobile/services/classes*.ts`, `services/evaluations*.ts`, `services/homework*.ts` or whatever the imports name) and the API route's response shape (`artifacts/api-server/src/routes/`) to learn exactly what the screen fetches and what it reads off the reply.
- [ ] **Step 2: Add stub data and routes.** Add, to the existing `ROUTES` list and `SHAPED`-style stubbing (extend it with a small path-matching function if a fixed map is not enough; keep the existing behaviour for every route already there):
  - `class-detail` → `/classes/c1`: a class with a roster of about 8 students (Arabic names, some with a linked account, some without), a homework item due today and one overdue, one library resource, one support group.
  - `evaluations-list` is the existing `evaluations` route: give `GET /evaluations` two exams (one published with submissions, one draft).
  - `exam-detail` → `/evaluations/<id>`: a published exam with 5 questions of mixed types (multiple choice, true/false, short answer), a share code, a class.
  - `exam-results` → `/evaluations/<id>/results`: a class of 8 with scores, one unsubmitted, per-question and per-objective gaps.
  - `exam-answers` → `/evaluations/<id>/answers/<studentId>`: one student's paper with answers, marks and a teacher comment.
  - `exam-new` → `/evaluations/new` (the builder).
  - `my-exams` → `/my-exams` as the student role is not available in the harness (it uses a teacher session): skip it, and say so.
  - `scan-class` → `/evaluations/<id>/scan-class`: only if it renders something with stubbed data; otherwise skip it and say so.
  Use data that exercises long Arabic names and 2-digit and decimal scores, because those are what overflow at 14 px.
- [ ] **Step 3: Check.** Build is already in `artifacts/mobile/dist` (do not rebuild) and `node e2e/serve.mjs` serves it on :8098 (start it in the background if it is not running). Run `ONLY=<your new route names> OUT=<scratch dir> node e2e/screens.mjs` and open at least the phone and the desktop light shot of every new route with the Read tool: each must show real rows, not an empty state or an error. Fix the stubs until it does. Do not edit any file under `artifacts/mobile`.
- [ ] **Step 4: Commit** `e2e/screens.mjs` only: `Type floor 3/4: class and exam screens in the screenshot harness`.

### Task 2: Classes and homework

**Files:** `app/classes/[id]/index.tsx`, `app/classes/[id]/student/[studentId].tsx`, `app/classes/index.tsx`, `components/classes/{SupportGroupsSection,LibraryPickerSheet,LabPickerSheet,ClassResourceRow}.tsx`, `components/AddDictationModal.tsx`, `components/AddReadAloudModal.tsx`, `components/ui/ClassPickerSheet.tsx` (50 literals).

- [ ] **Step 1: List every site.** For each file: `grep -nE 'fontSize: ?([0-9]|1[0-3])\b' <file>` and read the surrounding style. Write a table (file:line, current size, what the text is, chosen token, why) into the report file.
- [ ] **Step 2: Edit each site** with the Edit tool. Include enough context for a unique match.
- [ ] **Step 3: Fix line heights.** Run `node --test services/__tests__/typeFloor.test.ts`; the line-height test lists any style now under its minimum. Raise each, after looking at its container. Then grep the edited files for `fontSize={` and for a `lineHeight` beside a `${`.
- [ ] **Step 4: Check the containers.** Look at the container of each edited text (see the constraints) and fix what 14 px would break. Note each such site in the report.
- [ ] **Step 5: Verify.** From `artifacts/mobile`: `node --test services/__tests__/typeFloor.test.ts services/__tests__/designScale.test.ts services/__tests__/typeScale.test.ts` (fail 0; do **not** touch the ceiling here, Task 3 lowers it); from the repo root `pnpm run typecheck` (exit 0).
- [ ] **Step 6: Commit** named paths only: `Type floor 3/4: Classes and homework move to caption 14 / dense 12`.

### Task 3: Exams and marks, and the ratchet

**Files:** `app/evaluations/index.tsx`, `app/evaluations/new.tsx`, `app/evaluations/[id]/{index,results,scan-class}.tsx`, `app/evaluations/[id]/answers/{index,[studentId]}.tsx`, `app/my-exams.tsx`, `app/take/[code].tsx`, `components/{QuestionInputs,ExamDateCard,EditQuestionModal,AnswerReviewCard,StudentResultCard}.tsx`, `components/ui/QuestionFigure.tsx` (102 literals); `services/__tests__/typeFloor.test.ts` (ceiling only).

- [ ] **Steps 1-4:** as Task 2, for these files. A marks or results table cell that is a number is dense; a heading, name or status word is caption.
- [ ] **Step 5: Lower the ceiling.** Count what is left with the regex in `typeFloor.test.ts` (`fontSize: ?(\d+)\b`, values < 14, `app/` and `components/` `.tsx`, skipping `dev/`) and set `UNDER_14_CEILING` to exactly that (expected 625 − 152 = 473; if it differs, report why). Do not set it higher than the count.
- [ ] **Step 6: Verify.** From `artifacts/mobile`: `node --test services/__tests__/typeFloor.test.ts services/__tests__/designScale.test.ts services/__tests__/typeScale.test.ts` (fail 0); from the repo root `pnpm run typecheck` (exit 0).
- [ ] **Step 7: Commit** named paths only: `Type floor 3/4: exams and marks move to caption 14 / dense 12`.

### Task 4: Verify, look, document (controller)

- [ ] **Step 1:** Full mobile suite (`cd artifacts/mobile && pnpm test`, minutes, prints nothing until done) exit 0.
- [ ] **Step 2:** `build:web` exit 0 and `node scripts/check-web-bundle-size.mjs` ok.
- [ ] **Step 3:** After-screenshots with the harness (Arabic, then `UI_LANG=en`) of the new and existing class and exam routes, compared with the before-shots taken on `main` before any edit; read the pairs, say which, compare sha256.
- [ ] **Step 4:** Status-log entry at the TOP of `docs/status-log.md`, titled `## The type floor 3/4: Classes, exams, homework and marks (2026-12-08)`: What, Measured, Verified, Not verified, What is next. Only what the tasks showed. Commit it.
