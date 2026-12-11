# The 14 px type floor, migration 2: the generator screens: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task.

**Goal:** Move the literal font sizes under 14 on the five generator screens (quiz, worksheet / homework, lesson plan, activity, slides) and the shared pieces they draw to the type floor: `TYPE.caption` (14) for text people read, `TYPE.dense` (12) for the dense kinds, and lower the ratchet to match.

**Spec:** `docs/superpowers/specs/2026-12-06-type-floor-design.md` ("Migration PRs", item 2). The foundation shipped in NizarAbuahmad/Iqraa#1630, migration 1 (Today and the tabs) in #1633; this plan follows the same rules.

## Scope (measured 2026-12-07 on `main` 05209fce: 707 literals under 14 in all; 82 of them here, the table's sum)

All paths under `artifacts/mobile/`. Count of `fontSize: N` literals with N < 14:

| File | n |
|---|---|
| `app/ai-tools/quiz.tsx` | 8 |
| `app/ai-tools/worksheet.tsx` (also serves homework) | 17 |
| `app/ai-tools/lesson-plan.tsx` | 0 |
| `app/ai-tools/activity.tsx` | 5 |
| `app/ai-tools/slides.tsx` | 2 |
| `components/slides/SlideEditModal.tsx` | 6 |
| `components/slides/DeckActions.tsx` | 3 |
| `components/slides/DeckOutline.tsx` | 2 |
| `components/ui/LessonAttachments.tsx` | 5 |
| `components/ui/GenerationStatus.tsx` | 5 |
| `components/ui/LessonResources.tsx` | 4 |
| `components/ui/ExportMenu.tsx` | 3 |
| `components/ui/BookFiguresPanel.tsx` | 3 |
| `components/ui/TopicSelector.tsx` | 2 |
| `components/ui/SendWorksheetSheet.tsx` | 2 |
| `components/ui/ReportProblemSheet.tsx` | 2 |
| `components/ui/GroundingNotice.tsx` | 2 |
| `components/ui/FigurePickerSheet.tsx` | 2 |
| `components/ui/VerificationSummaryRow.tsx` | 1 |
| `components/ui/ToolHeader.tsx` | 1 |
| `components/ui/StrandedSelectionNote.tsx` | 1 |
| `components/ui/ShortPaperNotice.tsx` | 1 |
| `components/ui/PickerField.tsx` | 1 |
| `components/ui/LessonPlanView.tsx` | 1 |
| `components/ui/LessonLabItems.tsx` | 1 |
| `components/ui/FeedbackWidget.tsx` | 1 |
| `components/ui/CoverageNotice.tsx` | 1 |

The set is the five screens plus every component they import directly (`from '@/components/...'`) that holds a literal under 14. `components/generator/*` is already at 0. Imports of imports are not followed: a shared piece reached only through another component stays for the "everything else" PR.

**Out of scope, deliberately:** the other `app/ai-tools/*` screens (`lesson-flow`, `parent-message`, `prompt-slides`, `game`, `classroom/*`, `whiteboard`, `coming-soon`), which the spec does not name for this PR; they move with "everything else".

## Global Constraints

- The floor is 14 px for text people read; `TYPE.dense` = 12 is the only smaller step, for **badges and pills, chart and map axis labels, counters, table and calendar cells, the periodic table**. When in doubt, `TYPE.caption`: a dense step that spreads defeats the floor. A slide-editor or paper-preview label that a teacher reads as a sentence is caption.
- Replace the literal with the token (`fontSize: TYPE.caption`), never with another literal. Import `TYPE` from `constants/theme` the way the file's neighbours do if it is not imported yet.
- Line-height ratio test (`typeFloor.test.ts`): ≥ 1.35 below 24 px, ≥ 1.25 from 24 to 47. A `lineHeight` that now falls short is raised to about 1.4× (14 → 20, 12 → 17). The test cannot see a style object with a nested `{}` or `${}`, nor a size written as a JSX prop (`fontSize={13}`): look for those by eye in the files you edit.
- **Fixed-height and tight rows:** a `height` / `maxHeight` / `numberOfLines` that cannot take the bigger text grows (`minHeight`), the text does not shrink, the actions do not stack, and `numberOfLines` does not go to 2. When a row loses width, reclaim it from paddings and gaps. Look at the container of every edited text before and after. In migration 1 this was needed on the lesson bar and the Today prep rows: segmented controls, chip rows and the docked action bar are the likely places here.
- react-native-web drops `undefined` style values, so to override a base `height`, write `height: 'auto'`.
- No `sed -i` / `perl -pi` on source (CLAUDE.md): Edit tool only. `git diff --numstat | awk '$1=="-"'` must print nothing. `git add` named paths only.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhcW6UxcP5hVoJaYBMS`.
- No «ما الجديد» entry, no `app.json` version bump (JS and styling only), nothing in `artifacts/api-server` or `lib/`.
- Do not push and do not open a PR in a task: the controller does that.

---

### Task 1: Migrate the 82 literals and lower the ratchet

**Files:** the 26 files in the table with a count above 0; `services/__tests__/typeFloor.test.ts` (ceiling only).

- [ ] **Step 1: List every site.** For each file: `grep -nE 'fontSize: ?([0-9]|1[0-3])\b' <file>` and read the surrounding style. Write a table (file:line, current size, what the text is, chosen token, why) into the report file.
- [ ] **Step 2: Edit each site** with the Edit tool. Include enough context for a unique match.
- [ ] **Step 3: Fix line heights.** Run `node --test services/__tests__/typeFloor.test.ts`; the line-height test lists any style now under its minimum. Raise each, after looking at its container. Then grep the edited files for `fontSize={` and for a `lineHeight` beside a `${`.
- [ ] **Step 4: Lower the ceiling.** Count what is left with the regex in `typeFloor.test.ts` (`fontSize: ?(\d+)\b`, values < 14, `app/` and `components/` `.tsx`, skipping `dev/`) and set `UNDER_14_CEILING` to exactly that (expected 707 − 82 = 625; if it differs, report why). Do not set it higher than the count.
- [ ] **Step 5: Verify.** From `artifacts/mobile`: `node --test services/__tests__/typeFloor.test.ts services/__tests__/designScale.test.ts services/__tests__/typeScale.test.ts services/__tests__/generatorScreens.test.ts` (fail 0); from the repo root `pnpm run typecheck` (exit 0).
- [ ] **Step 6: Commit** the files + the test, named paths only: `Type floor 2/4: the generator screens move to caption 14 / dense 12`.

### Task 2: Verify, look, document

- [ ] **Step 1:** Full mobile suite (`cd artifacts/mobile && pnpm test`, minutes, prints nothing until done) exit 0.
- [ ] **Step 2:** `build:web` (`EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web`) exit 0 and `node scripts/check-web-bundle-size.mjs` ok.
- [ ] **Step 3:** After-screenshots with `e2e/serve.mjs` + `ONLY=quiz-tool,slides-tool,worksheet-tool,plan-tool,activity-tool OUT=<dir> node e2e/screens.mjs` (Arabic, then again with `UI_LANG=en`), compared with the before-shots the controller took on `main` before any edit. Read the before/after pairs with the Read tool; say exactly which you looked at and which you did not, and compare sha256 of every pair. The harness stops at each tool's form: the generated paper, the generation spinner, the export menu, the report sheet and the slide editor are not reached, and must be listed as not seen.
- [ ] **Step 4:** Status-log entry at the TOP of `docs/status-log.md`, titled `## The type floor 2/4: the generator screens (2026-12-07)`: What, Measured (the new ceiling), Verified, Not verified, What is next (Classes/exams/homework/marks, then the rest, then iqra.tsx with them). Only what Task 1-2 showed. Commit it.
