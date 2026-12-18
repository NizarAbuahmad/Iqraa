# Question bank PR 2d — «ورقة عمل» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the bank screen a teacher ticks questions and presses «ورقة عمل»; a worksheet built from them opens in the existing worksheet screen.

**Architecture:** A pure converter maps `quizQuestionFromBank` results into a `WorksheetOutput`; the screen saves it as an ordinary saved worksheet and navigates to `/ai-tools/worksheet?savedId=…`. No API, worksheet-screen or export change.

**Tech Stack:** TypeScript, Expo / React Native (+web), `node --test` (bare, `--experimental-strip-types`), react-query.

**Spec:** `docs/superpowers/specs/2026-12-18-question-bank-worksheet-export-design.md` (parents: PR 2c's spec and `2026-12-17-question-bank-design.md`). Branch `claude/question-bank-pr2d`, worktree `/home/user/wt-qb-pr2d`, stacked on `claude/question-bank-pr2c` (draft #1736).

## Global Constraints

- Commit only on `claude/question-bank-pr2d`; stage named paths (never `-A` / `.`); check `git diff --cached --stat`; never push (the controller asks the user).
- No `sed -i` / `perl -pi` on source; Edit / Write only. Files are UTF-8 with Arabic and `${…}`. A `git diff --stat` line `Bin N -> M bytes` for a text file means corruption.
- Never read, print or commit `.env` files or a DB URL with a password; use `<throwaway>` in anything committed.
- Tested services are pure: no `react-native`, `expo-*`, `apiClient` at module scope; explicit `.ts` extensions in relative imports. Tests live only in `artifacts/mobile/services/__tests__/`; run one with `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>`.
- UI: colours from `useColors()` only (no `palette`, no hex / rgba literals), 44-point targets, `aria-*` state, `TYPE.*` sizes, RTL-first; no `KeyboardAvoidingView`.
- Copy: Arabic product language, never «طلاب», exact «اقرأ», "Iqraa", "roster", "please " (`i18nTerminology.test.ts`). New `qb*` keys appended to **both** `services/locales/ar.ts` and `en.ts` with the same arity.
- No provenance: never set `fromBank` (it means the offline bank), `workedExample`, `lessonId`, `lesson`; never add a badge or a `solution` line. `verified` is never set from a client fallback.
- Still behind `QUESTION_BANK_ENABLED` and the hidden Tools card: **no «ما الجديد» entry**.
- The Latin product name in copy is "Iqrra"; the Arabic brand «إقرأ».
- The paper's saved `language`, title and topic follow `contentLang(subjects[subjectIdx].id, uiLang)` exactly as the worksheet screen computes `outLang` (2c review: a row-derived language let an English-subject paper be saved as Arabic); rows only choose the true/false pair (`quizLanguageForRows`, abstaining on notation).
- Before handing back: root `pnpm run typecheck`; `cd artifacts/mobile && pnpm test` (prints nothing for minutes — not a hang).
- Local DB for the browser run: `pg_ctlcluster 16 main start`; throwaway DB `iqraa_throwaway`, role `iqraa_test` (password in the session notes, not in files); API with `QUESTION_BANK_ENABLED=true AI_LIVE_MODE=false` and a dummy `OPENAI_API_KEY`; do not start Expo with `CI=1`.

## File Structure

- Create `artifacts/mobile/services/questionBankWorksheet.ts` — the converter (pure; imports `quizQuestionFromBank`, skip types from `./questionBankQuiz.ts`).
- Create `artifacts/mobile/services/__tests__/questionBankWorksheet.test.ts`.
- Modify `artifacts/mobile/app/ai-tools/question-bank.tsx` — the «ورقة عمل» action beside «ورقة اختبار».
- Modify `services/locales/ar.ts`, `en.ts` (+ `questionBankStrings.test.ts`): `qbWorksheetAction`, `qbWorksheetTitle`, `qbWorksheetInstructions`, `qbWorksheetFailed`.
- Create `artifacts/mobile/services/__tests__/questionBankWorksheetScreen.test.ts` — source pins with mutations.
- Modify `docs/status-log.md` — entry «Question bank, PR 2d — worksheet from the bank — 2026-12-18».

---

### Task 1: The converter

**Files:** create `services/questionBankWorksheet.ts` and its test.

**Interfaces:**
- Consumes: `quizQuestionFromBank`, `QuizSkip`, `QuizSkipReason` (`./questionBankQuiz.ts`); `WorksheetOutput`, `WorksheetSection`, `WorksheetQuestion`, `WorksheetAnswerKeyItem` (type-only, `./ai/AIService.ts`); `QUIZ_TYPE_ORDER` (`@workspace/exam-paper`); `BankQuestion`.
- Produces:
```ts
export interface BankWorksheet { worksheet: WorksheetOutput | null; skipped: QuizSkip[]; eligible: number }
export function bankRowsToWorksheet(
  rows: readonly BankQuestion[],
  opts: { pairLang: 'ar' | 'en'; lang: 'ar' | 'en'; title: string; instructions: string },
): BankWorksheet;
```
`pairLang` is passed to `quizQuestionFromBank` (the true/false pair); `lang` picks the section titles and the answer-space wording. `title` and `instructions` are supplied by the screen (locale keys), so the converter holds no UI copy except the section titles below.

**Rules:**
- Convert each row with `quizQuestionFromBank(row, pairLang)`; a string result is a skip (same reasons).
- Sections by type in `QUIZ_TYPE_ORDER` (stable within a type); section `type` = the question type; `title` per the worksheet's own wording: ar `أولًا – اختيار متعدد [N نقطة]`, `ثانيًا – إجابة قصيرة`, `ثالثًا – إكمال الفراغات`, `رابعًا – صح أو خطأ` (the ordinal follows the section's PLACE in this paper, not the type's fixed letter: first present section is «أولًا», then «ثانيًا», «ثالثًا», «رابعًا»), en `Section A – Multiple Choice [N pts]` … with A, B, C, D by place; N = the section's total points. Read `sectionTitleAr/En` in `services/ai/generators.ts` and copy the wording exactly (it is module-private there: do NOT export or import it, copy the wording and pin it with a test).
- Short-answer questions get the generator's answer space appended to `text` (fill-blank only if its stem has no `/_{3,}/` and does not already end in the «الإجابة:/Answer:» + underscores line, as the generator's `pushQuestion` guards it) (copy its exact two-line wording, ar «الإجابة:» / en «Answer:», from `generators.ts` ~line 1773, and pin it); MC and true/false get none.
- `answer` = the quiz question's `correctAnswer`; `options` kept for MC and true/false; `points`, `visual` carried; no other field.
- `answerKey`: `{ num: i + 1, answer }` in paper order across sections; no `solution`.
- Nothing converts → `{ worksheet: null, skipped, eligible: 0 }`.
- The worksheet carries only `title`, `instructions`, `sections`, `answerKey`.

- [ ] **Step 1: Write the failing tests:** one per rule above; specifically (a) reuse: for a mixed set the skipped ids and reasons equal `bankRowsToQuiz`'s; (b) section order and place-based ordinals/letters with a missing type (e.g. no MC → first section is «أولًا» and is the true/false one); (c) section point totals; (d) answer space on short answer (fill-blank only if its stem has no blank), never MC / true-false, in ar and en; (e) key numbering across sections and equals each question's `answer`; (f) `visual` carried; (g) forbidden fields absent (`fromBank`, `lessonId`, `lesson`, `workedExample`, `shortfall`, `sources`, `lab`, `solution`); (h) nothing converts → null; (i) source pin: no `react-native`, `expo`, `apiClient`, `palette`, `fromBank`.
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement.** Also check how `worksheet.tsx` renders `answer` for MC (text vs letter) and a true/false question with `options`, and match the offline generator's convention; report what you found.
- [ ] **Step 4: Run the test + root `pnpm run typecheck`; expect PASS.**
- [ ] **Step 5: Commit** — `git add artifacts/mobile/services/questionBankWorksheet.ts artifacts/mobile/services/__tests__/questionBankWorksheet.test.ts && git commit -m "feat(question-bank): convert bank rows into a worksheet"` (with the trailers `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`).

---

### Task 2: The «ورقة عمل» action on the bank screen

**Files:** modify `app/ai-tools/question-bank.tsx`, `services/locales/ar.ts`, `en.ts`, `questionBankStrings.test.ts`; create `questionBankWorksheetScreen.test.ts`.

**Interfaces:**
- Consumes: Task 1's `bankRowsToWorksheet`; everything the 2c quiz action already uses in this file (read it first and mirror it: `tickedRows`, `paperLang`/`pairLang` logic, `lang = contentLang(...)`, `paperTopic`, saved-id ref, press latch, toast, `uniformSkipReason`, `qbQuizSkipped`).
- Produces locale keys (append): `qbWorksheetAction: (eligible: number, ticked: number) => string` (ar «ورقة عمل (٧ من ٩)», plain «ورقة عمل» when equal; en "Worksheet (7 of 9)" / "Worksheet"); `qbWorksheetTitle: (topic: string) => string` (ar «ورقة عمل: {topic}», en "Worksheet: {topic}"); `qbWorksheetInstructions: string` (ar a short natural line, e.g. «أجب عن الأسئلة الآتية في المساحة المخصصة لكل سؤال.», en "Answer each question in the space provided."); `qbWorksheetFailed: string` (neutral "could not make the worksheet, try again").

**Behaviour:** standalone mode only, same as the quiz action. The skipped line and `qbQuizNone` are shared (one line, reasons are the quiz's); `eligible`/`skipped` come from one memoised conversion used by both buttons. Both buttons share the press latch; the saved-id ref key includes the material type. Save with `saveItem({ type: 'worksheet', … })` and navigate to `/ai-tools/worksheet` with `{ savedId, lessonId, gradeIdx, subjectIdx, topic }`; `formState` as `worksheet.tsx`'s handleSave stores it (read it: `gradeIdx`, `subjectIdx`, `topic`, and `lessonId` when picked — do not copy fields the bank paper does not have, e.g. `remedial`). The bar must still fit two action buttons plus the existing add button on a phone width in RTL and LTR.

- [ ] **Step 1: Write the failing tests** (strings: exact values, arity, both locales; screen pins with mutations in the `questionBankQuizScreen.test.ts` style: imports `bankRowsToWorksheet`; `saveItem` with `type: 'worksheet'`; `language: lang`; navigates to `/ai-tools/worksheet` with `savedId`; shared latch released in `finally`; no `fromBank`/`palette`/hex; not rendered when `evaluationId`; the quiz action's pins still pass).
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Add locale keys.** Read the Arabic aloud.
- [ ] **Step 4: Implement the action.**
- [ ] **Step 5: Run** the question-bank suites (`questionBankWorksheet`, `questionBankWorksheetScreen`, `questionBankQuiz`, `questionBankQuizScreen`, `questionBankScreen`, `questionBankStrings`, `questionBank`), `i18nTerminology`, `iconSystem`, `generatorScreens`, `designScale`, `typeFloor`, `cornerTheme`, and root `pnpm run typecheck`.
- [ ] **Step 6: Browser check against the real API** (Global Constraints): tick 8 mixed rows (MC, true/false, fill-blank, short answer, and two ineligible) → «ورقة عمل (٦ من ٨)» → the worksheet screen shows sections in order with the right titles, answer space on short answer (not on fill-blank, whose stem already has its blank), answer key correct per question and no working lines; English UI; dark; reopen from «ملفاتي»; the export sheet and print preview. Verify the true/false and MC keys by reading them against the source rows. Report what you saw.
- [ ] **Step 7: Commit** the five named files.

---

### Task 3: Write-up and full checks

- [ ] **Step 1:** Status-log entry «Question bank, PR 2d — worksheet from the bank — 2026-12-18» at the TOP of `docs/status-log.md` (above «Question bank, PR 2c»): What / Verified (only commands run, real totals, browser observations) / Not verified / Known limits (spec's list, plus matching deferred, no working lines, no worked example); say there is no «ما الجديد» entry.
- [ ] **Step 2:** root `pnpm run typecheck`; `cd artifacts/mobile && pnpm test`; `cd artifacts/api-server && pnpm build && pnpm test` with the throwaway DB env and `REQUIRE_DB_TESTS=true`.
- [ ] **Step 3:** Hygiene: `git diff --stat origin/claude/question-bank-pr2c...HEAD` has no `Bin N -> M` lines or NUL bytes, no screenshots/mocks/pid files, no passwords or DB URLs, `git status` clean.
- [ ] **Step 4:** Commit `docs: status-log entry for question bank PR 2d` (with the trailers).

---

## Self-review

- Spec coverage: converter reuse + sections + key + answer space (Task 1); standalone action, shared latch/ref, route (Task 2); honesty and limits and the write-up (Task 3).
- Type consistency: `BankWorksheet`, `bankRowsToWorksheet`, `QuizSkip` and the four `qbWorksheet*` keys carry the same names across tasks.
- Unknowns resolved by reading, not guessing: the worksheet's answer convention for MC and true/false (Task 1 Step 3); `worksheet.tsx`'s saved `formState` fields; how the 2c quiz action is structured in the screen file.
