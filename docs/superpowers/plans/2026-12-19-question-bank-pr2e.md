# Question bank PR 2e — «احفظ في بنكي» on generator results Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the quiz and worksheet generator results a teacher can save the whole paper's questions, or one question, to their own bank.

**Architecture:** A pure converter turns a paper question into the `question` object the existing `POST /question-bank/questions` (`from: 'content'`) route rebuilds; one new client method posts it; the two generator screens get a whole-paper action and a per-question button, gated on the bank flag and a carried lesson id. No API change.

**Tech Stack:** TypeScript, Expo / React Native (+web), `node --test` (bare, `--experimental-strip-types`), react-query.

**Spec:** `docs/superpowers/specs/2026-12-19-question-bank-save-from-paper-design.md` (parents: 2c/2d specs and `2026-12-17-question-bank-design.md`). Branch `claude/question-bank-pr2e`, worktree `/home/user/wt-qb-pr2e`, stacked on `claude/question-bank-pr2d` (draft #1739).

## Global Constraints

- Commit only on `claude/question-bank-pr2e`; stage named paths (never `-A` / `.`); check `git diff --cached --stat`; never push (the controller asks the user).
- No `sed -i` / `perl -pi` on source; Edit / Write only. Files are UTF-8 with Arabic and `${…}`. A `git diff --stat` line `Bin N -> M bytes` for a text file means corruption.
- Never read, print or commit `.env` files or a DB URL with a password; use `<throwaway>` in anything committed.
- Tested services are pure: no `react-native`, `expo-*`, `apiClient` at module scope; explicit `.ts` extensions in relative imports. Tests live only in `artifacts/mobile/services/__tests__/`; run one with `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>`.
- UI: colours from `useColors()` only (no `palette`, no hex / rgba literals), 44-point targets, `aria-*` state, `TYPE.*` sizes, RTL-first; no `KeyboardAvoidingView`. The generator screens are pinned by `generatorScreens.test.ts` (state names, option arrays, `TopicSelector` inside the card, no `PickerField` for a short list): do not break its pins; run it.
- Copy: Arabic product language, never «طلاب», exact «اقرأ», "Iqraa", "roster", "please " (`i18nTerminology.test.ts`). New `qb*` keys appended to **both** `services/locales/ar.ts` and `en.ts` with the same arity.
- Honesty: a saved paper question is never claimed verified: no «تم التحقق», no key-basis field sent (the server ignores it; send none), no `verified`/`computed` anywhere in the new code. The lesson id is the KB id the screen carries (`usePickedLesson`), never derived from a title; no lesson id → no button.
- Still behind `QUESTION_BANK_ENABLED` and the hidden Tools card: **no «ما الجديد» entry**.
- The Latin product name in copy is "Iqrra"; the Arabic brand «إقرأ».
- Before handing back: root `pnpm run typecheck`; `cd artifacts/mobile && pnpm test` (prints nothing for minutes — not a hang).
- Local DB for the browser run: `pg_ctlcluster 16 main start`; throwaway DB `iqraa_throwaway`, role `iqraa_test` (password in the session notes, not in files); API with `QUESTION_BANK_ENABLED=true AI_LIVE_MODE=false` and a dummy `OPENAI_API_KEY`; do not start Expo with `CI=1`; stop only the servers you start.

## File Structure

- Create `artifacts/mobile/services/questionBankFromPaper.ts` — converter (pure) + `paperQuestionTier` helper if needed.
- Create `artifacts/mobile/services/__tests__/questionBankFromPaper.test.ts`.
- Modify `artifacts/mobile/services/questionBankApi.ts` (+ its existing test file) — `saveContent`.
- Modify `artifacts/mobile/app/ai-tools/quiz.tsx`, `worksheet.tsx` (and a small shared component under `components/` if the two screens would otherwise duplicate it) — the actions.
- Modify `services/locales/ar.ts`, `en.ts`, `questionBankStrings.test.ts` — `qbSavePaper*` keys.
- Create `artifacts/mobile/services/__tests__/questionBankSavePaperScreen.test.ts` — source pins with mutations.
- Modify `docs/status-log.md` — entry «Question bank, PR 2e — save from a generated paper — 2026-12-19».

---

### Task 1: Converter and client method

**Files:** create `services/questionBankFromPaper.ts` + test; modify `services/questionBankApi.ts` (+ the existing API test).

**Interfaces:**
- Consumes: `QuizQuestion`, `WorksheetQuestion` (type-only, `./ai/AIService.ts`); the bank's own reading of a body (`./questionBank.ts`: `BankType`); the 2c/2d converters only in tests (round-trips).
- Produces:
```ts
export type PaperSkipReason = 'type' | 'figure' | 'from_bank' | 'options' | 'key' | 'blanks' | 'text' | 'marks';
export interface PaperQuestionInput {
  kind: 'quiz' | 'worksheet';
  question: QuizQuestion | WorksheetQuestion;   // the screen's own object
  tier: 'easy' | 'medium' | 'hard';              // the screen's difficulty picker value
}
export interface BankSaveQuestion { type: BankType; body: Record<string, unknown>; expectedAnswer: Record<string, unknown>; difficulty: 'basic' | 'standard' | 'advanced'; marks: number }
export function bankQuestionFromPaper(input: PaperQuestionInput): BankSaveQuestion | PaperSkipReason;
export function bankQuestionsFromPaper(inputs: readonly PaperQuestionInput[]): { questions: { index: number; question: BankSaveQuestion }[]; skipped: { index: number; reason: PaperSkipReason }[] };
// questionBankApi: saveContent(args: { lessonId: string; question: BankSaveQuestion }): Promise<{ item: BankQuestion; created: boolean }>
```
**Rules:** exactly the spec's table. Details the implementer decides by READING the code (report them): how a bank-made paper's questions are marked (2c quiz ids `bq-…`; 2d worksheet questions carry nothing — a flag is NOT allowed to be added to the saved papers; if the worksheet cannot be told apart, the whole-paper action is simply hidden for a paper the screen knows came from `?savedId=` of a bank paper, or the screen tracks "came from the bank" some other way: propose the smallest honest option and report it); the exact blank text a quiz/worksheet fill-blank carries (`showBlanks` in `evaluationBlanks.ts` shows blanks as `______`; rebuild the `{{1}}` template from that); how the worksheet appends its answer space (`generators.ts` ~1773) and strip exactly that suffix from a short answer; difficulty mapping easy→basic, medium→standard, hard→advanced. `marks` = `points` rounded to 2 decimals, `> 0` and `<= 20` else skip `marks`. A question with `visual` or `figure` skips `figure`. Types `match`/`order`/`spot_error`/`graph`/`draw` skip `type`. The returned object contains only the five keys.

- [ ] **Step 1: Write the failing tests** — one per table row and skip reason; answer-space removal (ar and en, trailing spaces); the five-key shape; tier mapping; round-trips: a representative bank row → `quizQuestionFromBank` → `bankQuestionFromPaper` gives an equivalent bank question (same stem/statement/prompt, same key meaning, marks) for each of the four types, and the same through `bankRowsToWorksheet`; client method with a fake `apiFetch` (POST to `/question-bank/questions`, JSON body `{ lessonId, question, origin?: absent }` — send NO `origin` and NO key-basis field; 201 → created true, 200 → created false; a 400 with a code surfaces as `QuestionBankError` with that code); source pin: no `react-native`/`expo`/`apiClient`/`palette`, none of `verified`, `computed`, `keyBasis`, `key_basis`, `verification`.
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the test files + root `pnpm run typecheck`; expect PASS.**
- [ ] **Step 5: Commit** — `git add artifacts/mobile/services/questionBankFromPaper.ts artifacts/mobile/services/__tests__/questionBankFromPaper.test.ts artifacts/mobile/services/questionBankApi.ts <the api test file you edited> && git commit -m "feat(question-bank): convert a generated paper's questions for saving"` with the trailers `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`.

---

### Task 2: The whole-paper action on the quiz and worksheet screens

**Files:** modify `app/ai-tools/quiz.tsx`, `app/ai-tools/worksheet.tsx` (+ a shared component if it avoids duplication), `services/locales/ar.ts`, `en.ts`, `questionBankStrings.test.ts`; create `questionBankSavePaperScreen.test.ts`.

**Interfaces:**
- Consumes: Task 1; `useQuestionBankStatus` (`hooks/useQuestionBankEnabled.ts`); each screen's picked-lesson id (`usePickedLesson`) and difficulty value; the screens' existing result action row (`GeneratorResultActions` / `GeneratorSaveBar` — read them; add the action where the screen already offers «حفظ»/export, with no change to the other three generator screens' behaviour).
- Produces locale keys (append): `qbSavePaperAction` (ar «احفظ أسئلة الورقة في بنكي», en "Save this paper's questions to my bank"); `qbSavePaperDone: (saved: number, already: number, skipped: number) => string` (one natural toast; omit zero parts; ar plural agreement like `qbQuizSkipped`; always says «في بنكي»/"to your bank" — never «تم التحقق»); `qbSavePaperNone` (nothing on this paper can go in the bank); `qbSavePaperFailed` (could not save, try again; some may have been saved).

**Behaviour:** visible only when the bank is `on` AND the screen has a lesson id AND the result is present and not a bank-made paper; one press latch released in `finally`; saves convertible questions sequentially; a failure on one is counted and the rest continue; the toast reports counts; nothing is stored in the paper itself (saving to the bank must not mark the paper dirty or change `savedId`). The screen's existing pins must still pass.

- [ ] **Step 1: Failing tests** (strings: exact values and arity in both locales; screen pins with mutations in the style of `questionBankQuizScreen.test.ts`: both screens import the converter and `useQuestionBankStatus`; the action renders only under the bank-on + lesson-id condition; lesson id comes from the picked-lesson hook not the topic; latch released in `finally`; no `palette`/hex; no `verified`/`computed`/`key_basis`; the result's `savedId`/dirty state untouched).
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Locale keys.** Read the Arabic aloud.
- [ ] **Step 4: Implement on both screens.**
- [ ] **Step 5: Run** the new tests + `questionBankStrings`, `generatorScreens`, `questionBankQuiz*`, `questionBankWorksheet*`, `i18nTerminology`, `iconSystem`, `designScale`, `typeFloor`, `cornerTheme` + root typecheck.
- [ ] **Step 6: Commit** the named files.

---

### Task 3: The per-question button

**Files:** modify `quiz.tsx`, `worksheet.tsx` (the question card render), locale files + strings test, the pins test.

**Interfaces:** consumes Tasks 1–2. Produces locale keys `qbSaveOneAction` («احفظ في بنكي» / "Save to my bank"), `qbSaveOneDone` («حُفظ في بنكي» / "Saved to your bank"), `qbSaveOneAlready` («محفوظ في بنكي من قبل» / "Already in your bank"), `qbSaveOneCannot` (this question type can't go in the bank), `qbSaveOneFailed`.

**Behaviour:** a small secondary button on each question card (same gating as Task 2; hidden on a question the converter skips with `type`/`figure`/`from_bank`, and when a skip is for another reason it stays and answers `qbSaveOneCannot` on press); per-question saved state kept in screen state keyed by the question's position+text so a second tap says «محفوظ من قبل» without posting; editing the question text clears its saved state; shares the paper-level latch with Task 2's action so the two cannot overlap; 44-point target, `aria-label`, `colors.*` only. Keep the card layout intact in RTL and LTR.

- [ ] **Step 1: Failing tests** (strings + pins/mutations: gating, latch shared, saved-state keyed and cleared on edit, no `palette`, aria).
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Locale keys.**
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** the same suites as Task 2 + root typecheck.
- [ ] **Step 6: Browser check against the real API** (Global Constraints): offline-generate a quiz (4 types) and a worksheet for the carried lesson `kbl-math-s2-nccd-u6_l3` (maths), save one question and then the whole paper on each; open the bank screen on that lesson, scope «أسئلتي»: the saved questions show with «غير متحقق منه» and «لي»; a second press says already there and the row count does not grow; a matching/graph question (if the generator yields one) shows the cannot-save answer; flag off (`QUESTION_BANK_ENABLED` unset) hides both buttons; English and dark; phone width in RTL and LTR (screenshots). Verify the saved stems and keys against the paper by reading them. Report what you saw, each claim.
- [ ] **Step 7: Commit** the named files.

---

### Task 4: Write-up and full checks

- [ ] **Step 1:** Status-log entry «Question bank, PR 2e — save from a generated paper — 2026-12-19» at the TOP of `docs/status-log.md` (above «Question bank, PR 2d»): What / Verified (only commands run, real totals, browser observations) / Not verified / Known limits (spec's list); say there is no «ما الجديد» entry.
- [ ] **Step 2:** root `pnpm run typecheck`; `cd artifacts/mobile && pnpm test`; `cd artifacts/api-server && pnpm build && pnpm test` with the throwaway DB env and `REQUIRE_DB_TESTS=true`.
- [ ] **Step 3:** Hygiene: `git diff --stat claude/question-bank-pr2d...HEAD` has no `Bin N -> M` lines or NUL bytes, no screenshots/mocks/pid files, no passwords or DB URLs, `git status` clean.
- [ ] **Step 4:** Commit `docs: status-log entry for question bank PR 2e` (with the trailers).

---

## Self-review

- Spec coverage: converter table and skips, client method (Task 1); gating, whole-paper action, honest toast (Task 2); per-question button, saved state, browser check (Task 3); limits and write-up (Task 4).
- Type consistency: `PaperSkipReason`, `PaperQuestionInput`, `BankSaveQuestion`, `bankQuestionFromPaper`, `bankQuestionsFromPaper`, `saveContent` and the `qbSavePaper*` / `qbSaveOne*` keys keep the same names across tasks.
- Unknowns resolved by reading, not guessing: how a bank-made paper is recognised (Task 1), the exact fill-blank text and answer-space suffix, where the screens keep the lesson id and difficulty, where the action row lives (Task 2).
