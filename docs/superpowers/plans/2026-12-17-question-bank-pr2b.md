# Question Bank, PR 2b — Teacher Screen and Buttons — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a teacher browse the bank («بنك الأسئلة»), save a question from an evaluation into their own bank («احفظ في بنكي»), and add bank questions to a draft evaluation («من البنك»), all hidden until the server flag is on.

**Architecture:** A testable API client (injected `apiFetch` factory) and pure helpers (badge mapping, lesson candidates, error classification) live in `artifacts/mobile/services/`; screens only wire them. The server exposes `QUESTION_BANK_ENABLED` through `/healthz/features`; the app reads it and shows nothing while it is off. The screen is `app/ai-tools/question-bank.tsx`, built from the generator pieces (`ToolHeader`, `LessonCard`, `TopicSelector`, `usePickedLesson`) and a checkbox list.

**Tech Stack:** Expo Router / React Native (RTL Arabic), react-query, `node --test` with `--experimental-strip-types` for services, Express for the one server line.

**Spec:** `docs/superpowers/specs/2026-12-17-question-bank-design.md` (Teacher flow). 2b is the second slice of PR 2; the API it uses is PR 2a (draft PR #1720, stacked on #1719). **Out of scope, recorded for a later PR (2c):** «ورقة اختبار» / «ورقة عمل» from the bank (quiz and worksheet types are lossy for matching / open / problem / practical, so it needs its own design), the «احفظ في بنكي» button on the generator-result screens, and the report endpoint (PR 3).

## Global Constraints

- **Hidden until enabled.** Nothing a teacher can see changes while the flag is off: the Tools-tab card is `hidden: true`, and the «احفظ في بنكي» / «من البنك» buttons render only when the features endpoint says `questionBank: true`. No «ما الجديد» entry in 2b (it would announce a feature that is off); the PR that turns the flag on adds it with `toolId` and un-hides the card. Say so in the PR body.
- Never `sed -i` / `perl -pi` on source (UTF-8 Arabic, `${}`); use Edit/Write or a script that asserts its match count. Stage named paths only.
- Mobile tests run only from `artifacts/mobile/services/__tests__/**/*.test.ts` with bare `node --test`: a tested service must not import `react-native`, `expo-*` or `./apiClient` at module scope. Relative imports use explicit `.ts` extensions. Screens are pinned by tests that read the screen's source text (pattern: `services/__tests__/teachingMethodsScreen.test.ts`).
- Carry the KB lesson id; never re-derive a lesson from a title (CLAUDE.md). `lessonId` sent to the API must be a curriculum lesson id. A hand-written question is saved with `origin: "typed"`.
- UI pins that apply to any new file: no `palette` import and no hex / rgba literal in screens and components (colours from `useColors()` / `CONCEPTS`); text in a concept colour on a card is `readableOn(ACCENT, colors.card)`; solid fills take `textOn`; 44-point touch targets; `aria-*` state on checkable rows; cards via `useSurface()`; motion via `PressableScale` / `useReduceMotion`; only literal `fontSize` ≥ 14 or `TYPE.*` tokens (`typeFloor.test.ts`); fonts only the four allowed families; RTL via `isRTL` row-reverse / textAlign; no `KeyboardAvoidingView` in screens.
- Copy: Arabic is the product language; keys are added to **both** `services/locales/ar.ts` and `en.ts` with identical keys and function arities (append at the end). Banned words (`i18nTerminology.test.ts`): «طلاب» (use «طلبة»), exact «اقرأ», «Iqraa»/«IQRA» (Latin brand is "Iqrra"), "roster" (say "class list"), "guardian", «رمز الصف», «منزلي», "please ". Never draw ✓ ✕ ⚠ 💡 as text; use Ionicons.
- Source badges: `keyBasis` `verified` → «تم التحقق» style (checked); `computed` → «محسوبة» (computed, not checked against the book's key); `book-key` → same as verified family; `teacher` → «لي» (owned, **not checked** — never render it with the verified shield); `ai_unchecked` → «غير متحقق منه»; `admin_approved_ai` → «معتمد من الإدارة» (PR 3, mapped now so it never renders blank).
- A test to touch when you add a catalog entry: `services/__tests__/toolCatalog.test.ts` `OFFERED_TOOLS` is an exact ordered list; a `hidden` tool must still satisfy the catalog's other invariants. A concept's colour must pass `iconSystem.test.ts` (white text 4.5:1; CIEDE2000 ≥ 8 from every Tools-tab concept on the light and on the dark card; ≥ 7 from every concept; not amber). Omit `glyph` (no new drawing).
- Do not touch `app.json` `version` or add a native module.
- Work in `/home/user/wt-qb-pr2b` (branch `claude/question-bank-pr2b`, stacked on `claude/question-bank-pr2a`). Never push without the controller's say-so. Write-up goes at the TOP of `docs/status-log.md`.

## File Structure

| File | Responsibility |
| --- | --- |
| `artifacts/api-server/src/routes/health.ts` (modify) | `questionBank` in `GET /healthz/features` |
| `artifacts/mobile/services/features.ts` (modify) + new hook | Read the flag |
| `artifacts/mobile/services/questionBank.ts` (new) | Pure helpers: types, badge mapping, lesson candidates, error classification |
| `artifacts/mobile/services/questionBankApi.ts` + `.default.ts` (new) | Injected-fetch API client + binding |
| `artifacts/mobile/services/locales/ar.ts`, `en.ts` (modify) | Strings |
| `artifacts/mobile/constants/icons.ts`, `services/toolCatalog.ts` (modify) | Concept and hidden Tools card |
| `artifacts/mobile/app/ai-tools/question-bank.tsx` (new) | The screen |
| `artifacts/mobile/app/evaluations/[id]/index.tsx` (modify) | «احفظ في بنكي», «من البنك» |
| tests under `artifacts/mobile/services/__tests__/` | See tasks |
| `docs/status-log.md` | Top entry |

---

### Task 1: Expose the flag to the app

**Files:**
- Modify: `artifacts/api-server/src/routes/health.ts` (the `/healthz/features` handler, ~line 180, currently `{ studentAccounts }`)
- Modify: `artifacts/mobile/services/features.ts` (`Features`, `fetchFeatures`, cache)
- Create: `artifacts/mobile/hooks/useQuestionBankEnabled.ts`
- Test: the existing api-server test for `/healthz/features` (find it: `grep -rn "healthz/features" artifacts/api-server/src`), `artifacts/mobile/services/__tests__/features.test.ts` (extend)

**Interfaces:**
- Produces: `GET /healthz/features` → `{ studentAccounts: boolean, questionBank: boolean }` (`questionBank = questionBankEnabled()` from `lib/features.ts`, read per request); mobile `Features` gains `questionBank: boolean`, **false** on failure / unknown (fails closed); hook `useQuestionBankEnabled(): boolean` (true only when the fetched features say so and the signed-in role is a teacher role: `isTeacherRole` from `@/context/AuthContext`).

- [ ] **Step 1: Failing tests** — server: flag off → `questionBank:false`, `QUESTION_BANK_ENABLED=true` → `true` (set and restore the env in the test; the flag is read per call), the endpoint stays unauthenticated exactly as before. Mobile: a response with `questionBank:true` is surfaced; a response missing the field → `false`; a failed fetch → `false`; the existing studentAccounts behaviour is unchanged.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Read `features.ts` first and follow its cache / retry pattern; the hook is thin (react-query or the module's existing hook idiom — copy whatever `studentAccounts` uses).
- [ ] **Step 4: Run** the api-server test and `cd artifacts/mobile && node --experimental-strip-types --test --import ./scripts/testAliasResolver.mjs services/__tests__/features.test.ts` (copy the exact runner flags from `package.json` `test`); root `pnpm run typecheck`.
- [ ] **Step 5: Commit** — `git add <the files> && git commit -m "feat(question-bank): expose the flag to the app"`

---

### Task 2: Pure helpers and the API client

**Files:**
- Create: `artifacts/mobile/services/questionBank.ts`
- Create: `artifacts/mobile/services/questionBankApi.ts`, `artifacts/mobile/services/questionBankApi.default.ts`
- Test: `services/__tests__/questionBank.test.ts`, `services/__tests__/questionBankApi.test.ts`

**Interfaces** (exact; the screen and editor use these names):
```ts
// questionBank.ts  (pure; may import types and getObjectiveById from @workspace/curriculum, bookItemNote.ts)
export type BankType = 'multiple_choice'|'true_false'|'matching'|'fill_blank'|'short_answer'|'open_ended'|'problem_solving'|'practical_task';
export type BankKeyBasis = 'verified'|'computed'|'book-key'|'admin_approved_ai'|'ai_unchecked'|'teacher';
export interface BankQuestion {            // the PR 1 list DTO
  id: string; lessonId: string; type: BankType; body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>; rubric: Record<string, unknown> | null;
  difficulty: 'basic'|'standard'|'advanced'; marks: number; gradingMode: string;
  keyBasis: BankKeyBasis; verification: Record<string, unknown> | null;
  origin: string; mine: boolean;
}
export interface BankListQuery { lessonId: string; scope?: 'catalog'|'mine'|'all'; type?: BankType; difficulty?: 'basic'|'standard'|'advanced'; limit?: number; offset?: number }
export type BadgeKind = 'checked'|'computed'|'owned'|'unchecked'|'approved';
export function keyBasisBadge(keyBasis: BankKeyBasis): { kind: BadgeKind; labelKey: TranslationKey };
export function bankBookNote(q: Pick<BankQuestion,'origin'|'verification'>, lang: 'ar'|'en'): string | null; // maps citationAr/En, labelAr/En to bookItemNote's keys; null when not a book row
export function bankQuestionStem(q: Pick<BankQuestion,'type'|'body'>, isAr: boolean): string;   // text to show on a card, per type; never throws on odd bodies
export function lessonCandidates(objectiveIds: readonly string[]): string[];   // unique curriculum lesson ids of an evaluation's objectives, in order; ids that resolve to no lesson (e.g. `prior:`) are dropped
export function saveLessonId(objectiveId: string): string | undefined;          // getObjectiveById(id)?.lessonId
export type BankFailure = 'disabled'|'not_found'|'not_draft'|'objective_required'|'competency_required'|'too_many'|'rate_limited'|'offline'|'other';
export function classifyBankError(err: unknown): BankFailure;   // 404 with empty code on the list call = 'disabled'; code/status mapping per below
```
```ts
// questionBankApi.ts
export interface QuestionBankApiDeps { apiFetch(path: string, init?: RequestInit): Promise<Response> }
export class QuestionBankError extends Error { constructor(message: string, readonly status: number, readonly code?: string) }
export function makeQuestionBankApi(deps: QuestionBankApiDeps): {
  list(q: BankListQuery): Promise<{ items: BankQuestion[]; total: number }>;
  saveFromEvaluationQuestion(args: { evaluationQuestionId: string; lessonId: string }): Promise<{ item: BankQuestion; created: boolean }>;
  retire(id: string): Promise<void>;
  copyToEvaluation(evaluationId: string, args: { bankQuestionIds: string[]; objectiveId?: string; competencyKey?: string }): Promise<{ created: unknown[]; totalMarks: number }>;
};
```
Error mapping in `classifyBankError` (server contract, verified against the routes): `QuestionBankError` or an object with `status`/`code`: 404 with `code` `bank_question_not_found` → `not_found`; 404 with no `code` → `disabled`; 409 `no_longer_draft` (or status 409) → `not_draft`; 400 `objective_required` / `competency_required` → those; 400 `too_many_questions` → `too_many`; 429 → `rate_limited`; a network error (`TypeError`/fetch failure) → `offline`; everything else `other`. `list` sends `scope`, `type`, `difficulty`, `limit`, `offset` only when set, `encodeURIComponent` on every value; `saveFromEvaluationQuestion` POSTs `{evaluationQuestionId, lessonId}` (201 and 200 both succeed, `created` from the body); `retire` sends DELETE and accepts 204; ids in paths are encoded; a non-JSON error body (HTML 502, empty) never throws a SyntaxError.

- [ ] **Step 1: Failing tests.** `questionBank.test.ts`: badge mapping for all six bases (assert `teacher` is `owned`, never `checked`; `admin_approved_ai` is `approved`); `bankBookNote` for a catalog book row `{origin:'book', verification:{citationAr:'كتاب الطالب ص 61', labelAr:'محسوبة', …}}` → a string containing the citation in Arabic and the English one in `en`, `null` for a typed row; `bankQuestionStem` for each of the 8 types plus `{}` / missing keys / non-string values (returns '' never throws); `lessonCandidates` dedupes, keeps order, drops unresolved ids (use real objective ids from `@workspace/curriculum`: read `lib/curriculum/src/objectives.ts` for a few, and a `prior:x` id); `classifyBankError` table. `questionBankApi.test.ts`: harness with a fake `apiFetch` (copy `services/__tests__/teacherSubmissionsApi.test.ts`'s `harness()`): query string building, 404-no-code, error parsing with a non-JSON body, 201 vs 200 save, 204 retire, copy request body and path.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Model `questionBankApi.ts` on `services/teacherSubmissionsApi.ts` (typed error with `status`, `code`, local `readJson`), and `.default.ts` as `export const questionBankApi = makeQuestionBankApi({ apiFetch })` with `apiFetch` from `./apiClient`.
- [ ] **Step 4: Run** the two test files with the package's runner flags; typecheck.
- [ ] **Step 5: Commit** — `git add <files> && git commit -m "feat(question-bank): mobile client and pure helpers"`

---

### Task 3: Strings, concept and hidden Tools card

**Files:**
- Modify: `artifacts/mobile/services/locales/ar.ts`, `en.ts`
- Modify: `artifacts/mobile/constants/icons.ts` (`CONCEPTS`)
- Modify: `artifacts/mobile/services/toolCatalog.ts`, `services/__tests__/toolCatalog.test.ts`
- Test: existing `i18n.test.ts`, `i18nTerminology.test.ts`, `iconSystem.test.ts`, `toolCatalog.test.ts`

**Interfaces:**
- Produces the string keys the screen and editor use (prefix `qb`): `qbTitle` («بنك الأسئلة» / "Question bank"), `qbSubtitle`, `qbScopeAll`, `qbScopeCatalog` («جاهزة من إقرأ»), `qbScopeMine` («أسئلتي»), `qbTypeAll`, `qbDifficultyAll`, `qbBadgeChecked` («تم التحقق»), `qbBadgeComputed` («محسوبة»), `qbBadgeOwned` («لي»), `qbBadgeUnchecked` («غير متحقق منه»), `qbBadgeApproved` («معتمد من الإدارة»), `qbPickLesson`, `qbEmpty`, `qbEmptyMine`, `qbSelectedCount(n)`, `qbAddToEvaluation` («أضف إلى تقييم»), `qbPickEvaluation`, `qbNoDraftEvaluations`, `qbAdded(n)`, `qbSaveToMyBank` («احفظ في بنكي»), `qbSaved`, `qbAlreadySaved`, `qbFromBank` («من البنك»), `qbRetire` and its confirm, and one error string per `BankFailure` (`qbErrDisabled`, `qbErrNotFound`, `qbErrNotDraft`, `qbErrObjective`, `qbErrCompetency`, `qbErrTooMany`, `qbErrRate`, `qbErrOffline`, `qbErrOther`). Existing keys to reuse, do not duplicate: `typeMultipleChoice` and the other type labels (`TYPE_LABEL_KEY` in `app/evaluations/[id]/index.tsx:84-95`), `marksAbbrev`, `cancel`, `selectLesson`, `genLessonFromCurriculum`, `errOffline`.
- Tool: `CONCEPTS['question-bank']` `{ icon: 'albums-outline', color: <your choice> }` (no `glyph`); catalog entry `{ id: 'question-bank', titleKey: 'qbTitle', descKey: 'qbSubtitle', route: '/ai-tools/question-bank', hidden: true, ...look('question-bank') }` in `AFTER_CLASS_ALL` (after `teaching-strategies`), with a comment `// hidden until QUESTION_BANK_ENABLED is turned on: the enabling PR removes this and adds the ما الجديد entry`.

- [ ] **Step 1: Failing/guard tests first:** add `'question-bank'` to the exact-order list in `toolCatalog.test.ts` only if hidden tools are in that list (read the test: if `OFFERED_TOOLS` is the non-hidden list, assert instead that the hidden tool exists in `ALL_TOOLS` and is absent from the offered / tab list); run `iconSystem.test.ts` after choosing the colour and iterate the colour until it passes every pin (list in Global Constraints) — report the colour chosen and the ΔE margins.
- [ ] **Step 2: Implement** strings in both locales (same keys, same arities; Arabic first, then a faithful English). Read the terminology test's banned list before writing copy; run an Arabic read-through of every string yourself.
- [ ] **Step 3: Run** `i18n`, `i18nTerminology`, `iconSystem`, `toolCatalog`, `glyphs`, `whatsNew`, `appHelp` tests (the whole mobile suite is run in Task 6); typecheck.
- [ ] **Step 4: Commit** — `git add <files> && git commit -m "feat(question-bank): strings, concept and hidden tool card"`

---

### Task 4: The screen «بنك الأسئلة»

**Files:**
- Create: `artifacts/mobile/app/ai-tools/question-bank.tsx`
- Test: `artifacts/mobile/services/__tests__/questionBankScreen.test.ts` (source-pin test; pattern: `teachingMethodsScreen.test.ts`)

**Behaviour** (read `app/ai-tools/quiz.tsx:688-715` for the lesson-card wiring, `app/ai-tools/teaching-methods.tsx` for the non-generator header, `app/teaching-strategies/index.tsx` for list cards, `components/ui/CheckRow.tsx`, `ChipGroup`, `EmptyState`, `LoadError`):
- Route params (all optional strings): `lessonId`, `topic`, `gradeIdx`, `subjectIdx`, `evaluationId`. With `evaluationId` the screen is in **pick mode**: after choosing, the single action is «أضف إلى هذا التقييم» and, on success, `router.back()` with the refreshed evaluation (the editor refetches on focus / via the query key `['evaluation', id]`, which the screen must `invalidateQueries`). Without it, the action is «أضف إلى تقييم»: a sheet / modal lists the teacher's **draft** evaluations (use the existing list service `listEvaluations` in `services/evaluations.ts`; read its signature) and copying goes to the chosen one; none → `qbNoDraftEvaluations`.
- `ToolHeader concept="question-bank" sourceBadge={false}`; the lesson is picked with `LessonCard` + `TopicSelector` + `usePickedLesson` (**never conditionally rendered**; `lessonId` is the KB id from `onSelectionDetail`, carried not re-derived; copy the quiz's grade/subject scope handling or, simpler and acceptable, reuse `lessonPickerParams`/`scopePickerParams` and `useTeacherScope`). The query only runs once a `lessonId` exists; before that show `qbPickLesson`.
- Filters: a `SegmentedControl` for scope (all / ready-made / mine), `ChipGroup single` for type (from the eight types, labels reuse the existing type-label keys) and difficulty. Server paging: `limit 50`, a «المزيد» / load-more button using `offset`.
- Each card (`useSurface`, `PressableScale`-free: the whole card is a `CheckRow`): stem via `bankQuestionStem`, the figure through `QuestionFigure`/`QuestionVisual` if `body.visual` (reuse the editor's components), type chip, marks (`marksAbbrev`), difficulty, the badge from `keyBasisBadge` (colour from `useColors()`; `owned` and `unchecked` never use the success colour), the book note via `bankBookNote`, and for `mine` rows a small «حذف» (retire) action with a confirm (`classifyBankError` for failures).
- Selection state is a `Set<string>` of ids, capped at 20 (the API's limit); a sticky bottom bar shows `qbSelectedCount(n)` and the action. A copy that fails with `objective_required` / `competency_required` shows the matching string; with `not_draft`/`too_many`/`rate_limited`/`offline` likewise. A `disabled` failure on the list call shows `qbErrDisabled` as an empty state (the flag is off server-side), never a crash.
- The whole screen renders `null` / a «غير متاح» state if `useQuestionBankEnabled()` is false (so a deep link while the flag is off shows nothing useful rather than an error).
- Accessibility: rows `accessibilityRole="checkbox"` + `aria-checked` via `CheckRow`; ≥ 44-point targets; RTL.

**Source pins** (`questionBankScreen.test.ts`, reads the file text): no `palette` import; no `#hex` / `rgba(`; `TopicSelector` appears and is not inside a ternary / `&&` condition (copy how `generatorScreens.test.ts` asserts it for the quiz); `usePickedLesson` used; `lessonId` is passed to the list call; no `KeyboardAvoidingView`; every `qb*` key the file uses exists in both locales; `isNonTeacherRoute('/ai-tools/question-bank')` is false.

- [ ] **Step 1: Write the pin test; run, expect FAIL.**
- [ ] **Step 2: Implement the screen.**
- [ ] **Step 3: Run** the pin test + typecheck. **Then look at it in a browser:** build and serve the web app (`cd artifacts/mobile && EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web`, or `pnpm run dev:mobile:web`) against a local API started with `QUESTION_BANK_ENABLED=true` and the seed (`pnpm --filter @workspace/api-server run seed:question-bank` against the throwaway DB), sign in as a throwaway teacher (the API logs the verification code when there is no `RESEND_API_KEY`; read CLAUDE.md "To run the app from a worktree"; never open `.env` files), and use Playwright to screenshot the screen on a phone viewport and a desktop viewport, light and dark, RTL, with a lesson that has book items. Report what you saw, or exactly what blocked you (if the web app cannot be run here, say so; do not claim it looks right).
- [ ] **Step 4: Commit** — `git add <files> && git commit -m "feat(question-bank): the bank screen"`

---

### Task 5: Buttons in the evaluation editor

**Files:**
- Modify: `artifacts/mobile/app/evaluations/[id]/index.tsx` (question card header ~L818-870; the draft-only action block ~L924-1000)
- Test: `services/__tests__/questionBankEditor.test.ts` (source pins) and, for logic, extend `services/__tests__/questionBank.test.ts` if a pure helper is added

**Behaviour:**
- «احفظ في بنكي» on each question card, **offered when** `useQuestionBankEnabled()` and the question is saveable (type in the eight saveable types — export `isBankSaveable(type)` from `services/questionBank.ts`, with a test — not `read_aloud`/`dictation`, not `isPaperQuestion(q)`) and `saveLessonId(q.objectiveId)` is defined. It sits **outside** the draft-only gate (the save route does not need a draft). Press → `questionBankApi.saveFromEvaluationQuestion({ evaluationQuestionId: q.id, lessonId })`; show `qbSaved` (201) or `qbAlreadySaved` (200 `created:false`) as a transient confirmation in the existing toast / inline idiom the editor uses; failures through `classifyBankError` → the `qbErr*` strings. Never mark the card as verified or change it.
- «من البنك» in the draft-only action block next to `addOwnQuestionBtn`: navigates to `/ai-tools/question-bank` with `evaluationId`, and `lessonId` = `lessonCandidates(evaluation.objectiveIds)[0]` when there is at least one (pass `gradeIdx` / `subjectIdx` from `lessonPickerParams(lessonId, lang)` in `services/lessonPrep.ts` so the picker opens on the right lesson). Rendered only when the flag is on.
- On return from the screen the editor shows the added questions (invalidate / refetch the `['evaluation', id]` query).
- A hand-typed question the teacher adds in the editor is `source: 'teacher'` and is saved via the evaluation-question route, so no `origin: 'typed'` content save exists in 2b; the content-save path of the API stays unused by the app (record this in the status-log).

**Pins:** the new JSX uses no `palette`/hex; both strings come from `qb*` keys; the «احفظ في بنكي» block is not inside `status === 'draft'`; the «من البنك» block is.

- [ ] **Step 1: Failing pin tests; run, expect FAIL.**
- [ ] **Step 2: Implement** the two buttons and `isBankSaveable`.
- [ ] **Step 3: Run** the new tests + typecheck. **Then verify in the browser the same way as Task 4**: open an evaluation in the editor with the flag on, save a question (see the toast and that pressing again says it is already saved), open «من البنك», pick two questions, add them, and see them appear. Report screenshots taken or exactly what blocked you.
- [ ] **Step 4: Commit** — `git add <files> && git commit -m "feat(question-bank): save-to-bank and add-from-bank buttons in the evaluation editor"`

---

### Task 6: Write-up and full checks

**Files:**
- Modify: `docs/status-log.md` (top entry «Question bank, PR 2b — the screen and buttons — 2026-12-17»)

- [ ] **Step 1:** status-log entry: **What** (the screen, the two buttons, the flag exposure, the hidden card), **Verified** (only commands actually run, real totals, what was seen in the browser), **Not verified** (a phone or device; real Arabic of seeded questions read by a person; dark mode if not checked), **Known limits** (quiz / worksheet export is 2c; the generator-result screens have no save button; the content-save path of the API is unused; the card and «ما الجديد» entry are held back until the flag is enabled; hand-typed questions are not saveable except through an evaluation).
- [ ] **Step 2: Full checks:** root `pnpm run typecheck`; `cd artifacts/mobile && pnpm test` (prints nothing for minutes); `cd artifacts/api-server && pnpm build && pnpm test` (with `DATABASE_URL`/`TEST_DATABASE_URL`/`RLS_TEST_DATABASE_URL` set to the local throwaway Postgres and `REQUIRE_DB_TESTS=true`); `lib/curriculum` `pnpm test` is not needed unless curriculum was touched.
- [ ] **Step 3: Hygiene:** `git diff --stat origin/claude/question-bank-pr2a...HEAD` has no `Bin N -> M` lines and no NUL bytes; `git status` clean.
- [ ] **Step 4: Commit** — `git add docs && git commit -m "docs: status-log entry for question bank PR 2b"`

---

## Self-review

- Spec «Teacher flow»: one screen with the generators' lesson picker ✓ (Task 4), filters by type / difficulty / mine vs ready-made ✓, source badges ✓ (Global Constraints + Task 2), tick questions and «أضف إلى تقييم» ✓; «ورقة اختبار» / «ورقة عمل» **deferred to 2c** (explained in the header: the quiz has four types, so five of the eight bank types would be dropped or distorted — it needs its own design). «احفظ في بنكي» on the evaluation editor ✓ (Task 5); on generator results **deferred** (needs the content-save path and verification of true/false suggested-answer stripping). Card on the Tools tab + «ما الجديد» ✓ built, **held back** until the flag is on.
- Hard requirements from 2a's known limits: KB `lessonId` carried (Tasks 4–5), `origin: 'typed'` only matters for content saves, which 2b does not use (recorded), true/false tail stripping not needed because no quiz content is saved.
- Type/name consistency: `BankQuestion`, `BankListQuery`, `BankFailure`, `keyBasisBadge`, `bankBookNote`, `bankQuestionStem`, `lessonCandidates`, `saveLessonId`, `classifyBankError`, `isBankSaveable`, `makeQuestionBankApi` / `questionBankApi` (`list`, `saveFromEvaluationQuestion`, `retire`, `copyToEvaluation`), `useQuestionBankEnabled`, string keys prefixed `qb`.
- Unknowns the executor must resolve by reading, not guessing: `features.ts` cache idiom (Task 1), `listEvaluations` signature (Task 4), exact quiz scope wiring (Task 4), whether `OFFERED_TOOLS` includes hidden tools (Task 3), how the editor shows transient confirmations (Task 5).
