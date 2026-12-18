# Question bank PR 2c — «ورقة اختبار» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the bank screen a teacher ticks questions and presses «ورقة اختبار»; a quiz built from them opens in the existing quiz screen.

**Architecture:** A pure converter turns eligible bank rows into a `QuizOutput`; the screen saves it as an ordinary saved quiz (`saveItem({ type: 'quiz' })`) and navigates to `/ai-tools/quiz?savedId=…&lessonId=…`, the path a reopened material already takes. No API, quiz-screen or export change.

**Tech Stack:** TypeScript, Expo / React Native (+web), `node --test` (bare, `--experimental-strip-types`), react-query.

**Spec:** `docs/superpowers/specs/2026-12-17-question-bank-quiz-export-design.md` (parent: `2026-12-17-question-bank-design.md`). Branch `claude/question-bank-pr2c`, stacked on `claude/question-bank-pr2b` (draft #1721).

## Global Constraints

- Worktree `/home/user/wt-qb-pr2c`; commit only on `claude/question-bank-pr2c`; stage named paths (never `-A` / `.`); check `git diff --cached --stat`; never push (the controller asks the user).
- No `sed -i` / `perl -pi` on source; Edit / Write, or a script that asserts exactly one match. Files are UTF-8 with Arabic and `${…}`. A `git diff --stat` line `Bin N -> M bytes` for a text file means corruption.
- Never read, print or commit `.env` files or a DB URL with a password; use `<throwaway>` in anything committed.
- Tested services are pure: no `react-native`, `expo-*`, `apiClient` at module scope; explicit `.ts` extensions in relative imports. Tests live only in `artifacts/mobile/services/__tests__/`; run one with `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>`.
- UI: colours from `useColors()` only (no `palette`, no hex / rgba literals), 44-point targets, `aria-*` state, `TYPE.*` sizes, RTL-first; no `KeyboardAvoidingView`.
- Copy: Arabic product language, never «طلاب», exact «اقرأ», "Iqraa", "roster", "please " (`i18nTerminology.test.ts`). New `qb*` keys are appended to **both** `services/locales/ar.ts` and `en.ts` with the same arity.
- `verified` is never set from a client fallback. A quiz question carries **no** provenance flag: never set `fromBank` (it means the offline bank), never add a badge.
- Still behind `QUESTION_BANK_ENABLED` and the hidden Tools card: **no «ما الجديد» entry** (the enabling PR adds it).
- The Latin product name in copy is "Iqrra"; the Arabic brand «إقرأ».
- Before handing back: root `pnpm run typecheck`; `cd artifacts/mobile && pnpm test` (prints nothing for minutes — not a hang).
- Local DB for the browser run: `pg_ctlcluster 16 main start`; throwaway DB `iqraa_throwaway`, role `iqraa_test` (password in the session notes, not in files); API with `QUESTION_BANK_ENABLED=true AI_LIVE_MODE=false` and a dummy `OPENAI_API_KEY`; do not start Expo with `CI=1`.

## File Structure

- Create `artifacts/mobile/services/questionBankQuiz.ts` — the converter (pure).
- Create `artifacts/mobile/services/__tests__/questionBankQuiz.test.ts` — converter tests.
- Modify `artifacts/mobile/app/ai-tools/question-bank.tsx` — the «ورقة اختبار» action (standalone mode).
- Modify `artifacts/mobile/services/locales/ar.ts`, `en.ts` — new `qb*` keys; extend `services/__tests__/questionBankStrings.test.ts`.
- Create `artifacts/mobile/services/__tests__/questionBankQuizScreen.test.ts` — source pins with mutations (style of `questionBankScreen.test.ts`).
- Modify `docs/status-log.md` — entry «Question bank, PR 2c — quiz from the bank — 2026-12-17».

---

### Task 1: The converter

**Files:**
- Create: `artifacts/mobile/services/questionBankQuiz.ts`
- Test: `artifacts/mobile/services/__tests__/questionBankQuiz.test.ts`

**Interfaces:**
- Consumes: `BankQuestion` (`./questionBank.ts`), `QuizOutput` / `QuizQuestion` (`./ai/AIService.ts`, type-only), `QUIZ_TYPE_ORDER` (`@workspace/exam-paper`, via `./quizPaper.ts` re-export is NOT used — import the package directly to keep the file free of `examBlocks`), `showBlanks` (`./evaluationBlanks.ts`).
- Produces:
```ts
export type QuizSkipReason = 'type' | 'multi_select' | 'options' | 'key' | 'blanks' | 'text';
export interface QuizSkip { id: string; reason: QuizSkipReason }
export interface BankQuiz { quiz: QuizOutput | null; skipped: QuizSkip[]; eligible: number }
export function quizQuestionFromBank(row: BankQuestion, lang: 'ar' | 'en'): QuizQuestion | QuizSkipReason;
export function bankRowsToQuiz(rows: readonly BankQuestion[], opts: { lang: 'ar' | 'en'; title: string }): BankQuiz;
export function quizDurationMinutes(questionCount: number): number;
export function dominantSkipReason(skipped: readonly QuizSkip[]): QuizSkipReason | null;
```
`quiz` is `null` when nothing converts. `eligible` = converted count. `QuizQuestion.id` is assigned by `bankRowsToQuiz` (`bq-1…`) after ordering; `quizQuestionFromBank` returns it with `id: ''`.

**Rules (from the spec's table — implement exactly):**
- `multiple_choice`: skip `multi_select` if `body.multiSelect === true`; options = `body.options` entries `{id, text}` with trimmed non-empty text, ≥ 2 and distinct texts else skip `options`; correct = options whose id ∈ `expectedAnswer.optionIds`; exactly one else skip `key`; `text` = `body.stem` trimmed non-empty else skip `text`.
- `true_false`: `text` = `body.statement` (non-empty else `text`); `expectedAnswer.value` must be a boolean else `key`; `options` = ar `['صح','خطأ']` / en `['True','False']`; `correctAnswer` = first when true, second when false.
- `fill_blank`: `text` = `showBlanks(body.template)` after checking `countBlanks(template) === 1` else `blanks`; `expectedAnswer.blanks[0].accept[0]` trimmed non-empty else `key`.
- `short_answer`: `text` = `body.prompt` non-empty else `text`; `correctAnswer` = `expectedAnswer.modelAnswer` non-empty else `key`.
- any other type: skip `type`.
- `points` = `row.marks` (a positive finite number, else skip `key`); `explanation: ''`; `visual` = `body.visual` when it is a non-null object (copied as-is — it is already in the figure gate's canonical form); no `fromBank`, no `lessonId`, no `lesson`.
- `bankRowsToQuiz`: converts every row, orders the converted ones by `QUIZ_TYPE_ORDER` (stable within a type, original order kept), ids `bq-1…`, `totalPoints` = sum of points, `duration` = `quizDurationMinutes(n)` = `Math.max(10, Math.ceil((n * 2) / 5) * 5)`, `title` = `opts.title`.
- `dominantSkipReason`: the reason with the most skips (ties → first in the order `type, multi_select, options, key, blanks, text`); `null` for an empty list.

- [ ] **Step 1: Write the failing tests** (`questionBankQuiz.test.ts`, `node:test` + `node:assert/strict`). Build rows with a small `row(partial)` helper returning a full `BankQuestion` (id, lessonId `kbl-x`, type, body, expectedAnswer, rubric null, difficulty `standard`, marks 2, gradingMode `auto`, keyBasis `ai_unchecked`, verification null, origin `ai_batch`, mine false). Cases, each its own `test(...)`:
  1. MC converts: stem, option texts in order, `correctAnswer` is the text of the id in `optionIds`, `points` = marks.
  2. MC skips: `multiSelect: true` → `multi_select`; one option → `options`; duplicate option texts → `options`; two ids in `optionIds` → `key`; id not among options → `key`; empty stem → `text`.
  3. True/false: `value: true` → first of the pair, `false` → second; `'true'` (string) → `key`; en uses `True`/`False`.
  4. Fill blank: `{{1}}` once → text has `______`, answer = first `accept`; two blanks → `blanks`; no accepts → `key`.
  5. Short answer: prompt + modelAnswer convert; empty modelAnswer → `key`.
  6. `matching`, `open_ended`, `problem_solving`, `practical_task` → `type`.
  7. `bankRowsToQuiz` orders by `QUIZ_TYPE_ORDER` (feed short_answer, MC, fill_blank, true_false → MC, true_false, fill_blank, short_answer), ids `bq-1…bq-4`, `totalPoints` is the sum, mixed marks kept.
  8. `quizDurationMinutes`: 1→10, 5→10, 6→15, 10→20, 11→25, 20→40.
  9. `visual` carried when present, absent when not; `fromBank`, `lessonId`, `lesson` never present on any converted question (assert `'fromBank' in q === false`).
  10. Nothing converts → `quiz: null`, `eligible: 0`, every row in `skipped`.
  11. `dominantSkipReason`: counts, tie order, empty → `null`.
  12. Source pin: reading `questionBankQuiz.ts` as text — no `fromBank`, no `react-native`, no `expo`, no `apiClient`, no `palette`.
- [ ] **Step 2: Run it; expect FAIL** (module not found).
- [ ] **Step 3: Implement `questionBankQuiz.ts`** per the rules above (pure; `import type` for the AIService types; `QUIZ_TYPE_ORDER` from `@workspace/exam-paper`; `showBlanks`/`countBlanks` from `./evaluationBlanks.ts`).
- [ ] **Step 4: Check the empty-explanation rendering.** Grep how the quiz screen, `services/exportHtml.ts` (quiz export) and the answer-key view print `explanation`; if an empty string prints an empty line, bullet or label, make the converter's `explanation` something that doesn't (state what you chose and why) and update test 1. Record the finding in the commit body.
- [ ] **Step 5: Run the test + `pnpm run typecheck` (root); expect PASS.**
- [ ] **Step 6: Commit** — `git add artifacts/mobile/services/questionBankQuiz.ts artifacts/mobile/services/__tests__/questionBankQuiz.test.ts && git commit -m "feat(question-bank): convert bank rows into a quiz paper"` (with the trailers).

---

### Task 2: The «ورقة اختبار» action on the bank screen

**Files:**
- Modify: `artifacts/mobile/app/ai-tools/question-bank.tsx`
- Modify: `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`; extend `artifacts/mobile/services/__tests__/questionBankStrings.test.ts`
- Test (create): `artifacts/mobile/services/__tests__/questionBankQuizScreen.test.ts`

**Interfaces:**
- Consumes: Task 1's `bankRowsToQuiz`, `dominantSkipReason`, `BankQuiz`; `saveItem` (`@/services/workspace`); the quiz screen's route (`/ai-tools/quiz`, params `savedId`, `lessonId`); `contentLang`, `subjectPickerLabels`, `grades`/`subjects` as `quiz.tsx` uses them for `subject`, `grade`, `language` (read `quiz.tsx:587-595` and `handleSave` at `:539-573` and copy its payload shape exactly).
- Produces: new locale keys (append at the end of both files):
  - `qbQuizAction: (eligible: number, ticked: number) => string` — ar «ورقة اختبار (٧ من ٩)» / en "Quiz (7 of 9)"; a plain «ورقة اختبار» / "Quiz" when `eligible === ticked`.
  - `qbQuizSkipped: (n: number, reason: 'type' | 'multi_select' | 'options' | 'key' | 'blanks' | 'text') => string` — one line saying how many ticked questions were left out and why, e.g. ar «تركنا ٢ من الأسئلة المحددة: لا يمكن وضع هذا النوع في اختبار.» (write a natural line per reason; singular/dual/plural handled as `qbSelectedCount` does).
  - `qbQuizNone: string` — nothing ticked can go in a quiz.
  - `qbQuizFailed: string` — the paper could not be created, try again (neutral, not "offline").
  - `qbQuizTitle: (topic: string) => string` — ar «اختبار: {topic}» / en "Quiz: {topic}" (same wording as `quiz.tsx`'s `getExportTitle`).

**Behaviour (standalone mode only — no `evaluationId` param; pick mode shows no quiz action):**
- Bottom bar: a secondary button next to the existing add action: `qbQuizAction(eligible, ticked)`. `eligible` and `skipped` come from `bankRowsToQuiz(tickedRows, …)` recomputed from the ticked rows (memoised). Disabled when `ticked === 0` or `eligible === 0`; when `ticked > 0 && eligible === 0` show `qbQuizNone` as the hint; when `skipped.length > 0` show `qbQuizSkipped(skipped.length, dominantSkipReason(skipped))` as a one-line notice under the bar's count. 44-point target, `accessibilityRole="button"`, `aria-disabled`, colours from `useColors()`.
- Press: ref latch (released in `finally` on every path); `bankRowsToQuiz` with `title = qbQuizTitle(topic)` and the saved `language`, title and topic all in the quiz language (`contentLang(subject id, uiLang)` as `quiz.tsx` computes it, never row-derived: an English-subject paper saved as `'ar'` is overwritten by `useEnglishRefresh`); the rows pick only the true/false pair (`quizLanguageForRows(rows, lang)`); `saveItem({ type: 'quiz', title, subject, grade, topic, language, content: JSON.stringify(quiz), formState: { gradeIdx, subjectIdx, topic } })` with `subject`/`grade` produced exactly as `quiz.tsx`'s `getExportMeta()`; then `router.push({ pathname: '/ai-tools/quiz', params: { savedId: saved.id, lessonId, gradeIdx, subjectIdx, topic } })` (param names exactly as `quiz.tsx` reads them; strings). A failure shows `qbQuizFailed` in the existing notice and keeps the selection; the selection is cleared after a successful navigation.
- The picked lesson's `gradeIdx` / `subjectIdx` / `topic` are the screen's existing scope values (`usePickedLesson` / `useTeacherScope`); do not re-derive anything from the title (CLAUDE.md: carry the KB id).
- The whole action renders only inside `BankScreen` (already behind the flag and the unavailable state).

- [ ] **Step 1: Write the failing tests.**
  - `questionBankStrings.test.ts`: the five new keys exist in both locales with identical arity; exact strings for `qbQuizAction` at (3,3), (7,9), (0,2) in both locales; `qbQuizSkipped` for each reason, with n = 1, 2, 5, 12 for one reason.
  - `questionBankQuizScreen.test.ts` (read `question-bank.tsx` as text; follow the `violations(src)` + mutation style of `questionBankScreen.test.ts`; each mutation asserts `broken.includes(name)`): the file imports `bankRowsToQuiz` from `@/services/questionBankQuiz`; calls `saveItem(` with `type: 'quiz'`; pushes `/ai-tools/quiz` with `savedId`; the quiz action sits behind the standalone-mode condition (no `evaluationId`); a `useRef` latch with `finally`; the title comes from `qbQuizTitle`; no `fromBank`; no `palette`, no hex / rgba literal (nor `+ '33'` alpha suffix); every `qb*` key the file uses exists in both locales; `TopicSelector` / `LessonCard` still not conditional (the existing pin in `questionBankScreen.test.ts` stays green).
- [ ] **Step 2: Run both; expect FAIL.**
- [ ] **Step 3: Add the locale keys** to both files (append at the end; read the Arabic aloud: natural, not translated).
- [ ] **Step 4: Implement the action in `question-bank.tsx`.**
- [ ] **Step 5: Run** `questionBankQuiz`, `questionBankQuizScreen`, `questionBankScreen`, `questionBankStrings`, `questionBank`, `i18nTerminology`, `iconSystem`, `generatorScreens`, `designScale`, `typeFloor`, `cornerTheme`, `statusBar`, `toolCatalog` and root `pnpm run typecheck`; expect PASS.
- [ ] **Step 6: Verify in a browser against the real API** (Global Constraints: local DB, API with the flag on, seeded bank — `pnpm --filter @workspace/api-server run seed:question-bank` — a throwaway teacher whose verification code is in the API log; grade onboarding via `PATCH /api/auth/users/profile` if needed; Expo web on :8081; Playwright; screenshots to the scratchpad directory, not the repo). Flow: open the bank screen on a lesson with book items → tick questions of mixed types (at least one that is not quiz-eligible, e.g. a `matching` or open one if the lesson has any; if none, say so) → see the count «(x من y)» and the skipped line → press «ورقة اختبار» → land in the quiz screen with the questions in ministry order, marks and total right, the answer key correct for each type (read the keys yourself) → export / print preview opens → go to «موادي» and reopen the saved quiz. Phone, light and dark, RTL; one English LTR. Report what you saw, or exactly what blocked you.
- [ ] **Step 7: Commit** — `git add artifacts/mobile/app/ai-tools/question-bank.tsx artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/__tests__/questionBankStrings.test.ts artifacts/mobile/services/__tests__/questionBankQuizScreen.test.ts && git commit -m "feat(question-bank): make a quiz paper from ticked bank questions"` (with the trailers).

---

### Task 3: Write-up and full checks

**Files:**
- Modify: `docs/status-log.md` (a new entry at the top, directly under the header paragraph, above «Question bank, PR 2b»)

- [ ] **Step 1: Status-log entry** «Question bank, PR 2c — quiz from the bank — 2026-12-17»: **What** (the converter and its rules, the action, the saved-quiz route, what a paper does and does not carry), **Verified** (only commands actually run, real totals, what was seen in the browser), **Not verified** (a phone or device; anything not seen), **Known limits** (the spec's list: multi-select / multi-blank / matching / open types never reach a quiz; no per-question provenance; derived duration; the quiz is an ordinary saved material, edits don't touch the bank; worksheet export and the generator-result save button remain for later). Say that no «ما الجديد» entry is added (card hidden, flag off).
- [ ] **Step 2: Full checks:** root `pnpm run typecheck`; `cd artifacts/mobile && pnpm test`; `cd artifacts/api-server && pnpm build && pnpm test` with `DATABASE_URL` / `TEST_DATABASE_URL` / `RLS_TEST_DATABASE_URL` set to the local throwaway server and `REQUIRE_DB_TESTS=true` (the API is untouched, so this proves nothing regressed). Report the real totals.
- [ ] **Step 3: Hygiene:** `git diff --stat origin/claude/question-bank-pr2b...HEAD` has no `Bin N -> M` lines and no NUL bytes; no screenshots, mock files or pid files in the diff; `git status` clean.
- [ ] **Step 4: Commit** — `git add docs/status-log.md && git commit -m "docs: status-log entry for question bank PR 2c"` (with the trailers).

---

## Self-review

- Spec coverage: converter table and rules ✓ (Task 1); standalone-only action, eligible/skipped counts, save-and-open via the reopen path ✓ (Task 2); honesty (no `fromBank`, no badges, no `verified` claim) ✓ (Task 1 test 9 and 12, Task 2 pins); real-API browser flow including export and «موادي» reopen ✓ (Task 2 Step 6); status log and known limits ✓ (Task 3). Out of scope (worksheet, generator-result save, API / quiz-screen changes) is not touched.
- No placeholders: the converter rules, signatures, locale key shapes and test cases are spelled out; the locale wording is the implementer's to write from the given examples and is pinned by exact-string tests.
- Type consistency: `BankQuiz`, `QuizSkip`, `QuizSkipReason`, `bankRowsToQuiz`, `quizQuestionFromBank`, `quizDurationMinutes`, `dominantSkipReason` are used with the same names in Tasks 1–2; `qbQuizAction`, `qbQuizSkipped`, `qbQuizNone`, `qbQuizFailed`, `qbQuizTitle` likewise.
- Unknowns the executor resolves by reading, not guessing: how an empty `explanation` renders (Task 1 Step 4); the exact `saveItem` payload and route param names (copied from `quiz.tsx`); whether the screen already holds the ticked rows as objects (it holds ids + the loaded pages — look up rows from the loaded list).
