# Question bank PR 3a — the AI batch and the admin approval screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline, capped, dry-run-by-default batch writes AI questions for Grade 10 maths and chemistry lessons into the shared bank as `draft`; a `system_admin` reads them on a new admin screen and approves or retires them. Nothing a teacher sees changes until approval, and the bank stays behind its flag.

**Architecture:** A pure orchestrator (`aiBatch.ts`) takes its model call, verifier, grounding, stem source and writer by injection and reuses the exam generator, validator, SymPy key check and grounding check unchanged. A thin script wires the real pieces (in-process, no HTTP). Three admin routes in `routes/moderation.ts` (system_admin, `systemDb`) list, approve and retire catalog AI rows. A mobile admin screen with a pure service shows them.

**Tech Stack:** TypeScript, Express + Drizzle (`systemDb`), `node --test` (api-server: `--experimental-strip-types`, DB tests gated by `REQUIRE_DB_TESTS`), Expo / React Native (+web).

**Spec:** `docs/superpowers/specs/2026-12-20-question-bank-ai-batch-design.md` (parent `2026-12-17-question-bank-design.md`). Branch `claude/question-bank-pr3a`, worktree `/home/user/wt-qb-pr3a`, stacked on `claude/question-bank-pr2e`.

**Out of scope:** PR 3b (teacher report endpoint, `bank_question_reports`, migration 0039); the enabling PR; school sharing; a chemistry verifier; **a real batch run** (a separate, user-approved step with a cost cap — no task here calls a live model).

## Global Constraints

- Commit only on `claude/question-bank-pr3a`; stage named paths (never `-A` / `.`); check `git diff --cached --stat`; never push (the controller asks the user). Draft PR when opened.
- No `sed -i` / `perl -pi` on source; Edit / Write only. Files are UTF-8 with Arabic and `${…}`. A `git diff --stat` line `Bin N -> M bytes` for a text file means corruption.
- Never read, print or commit `.env` files or a DB URL with a password; use `<throwaway>` in anything committed. DB tests run with `DATABASE_URL` / `RLS_TEST_DATABASE_URL` = the throwaway URL, `TEST_DATABASE_URL` = the same server's `/postgres`, `REQUIRE_DB_TESTS=true` (the password lives in the session notes).
- **No schema change, no migration.** `bank_questions` already allows everything used here (`origin 'ai_batch'`, `status 'draft'`, `key_basis` in `verified | admin_approved_ai | ai_unchecked`, catalog rows with `owner_id NULL`). If a task finds it needs one, stop and report.
- **Honesty:** `verified` is written only from a verifier result (`keyBasisForSave`), never from a code-computed fallback; approval never downgrades `verified`; no UI text says «تم التحقق» except for a row whose `keyBasis` is `verified`; the batch never writes `computed`, `book-key`, `teacher`.
- `aiBatch.ts`, `batchSample.ts`, `batchArgs.ts` and `adminBody.ts` import no value from `@workspace/db` (so `node --test` loads them) and use explicit `.ts` extensions. The OpenAI client is imported lazily (`completeAi` already does it; the script imports nothing else from the SDK).
- Routers: no `router.use` in `moderation.ts`; per-route guards. A new file that imports `systemDb` must be added to `ALLOWED` in `lib/__tests__/systemDbFiles.test.ts` with its reason (here: `modules/questionBank/aiBatchStore.ts`); `routes/moderation.ts`'s reason string is widened.
- Mobile: tested services are pure (no `react-native`, `expo-*`, `apiClient` at module scope; explicit `.ts` extensions; tests only under `artifacts/mobile/services/__tests__/`; run one with `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>`). Colours from `useColors()` only (no `palette`, no hex/rgba literals, no `ACCENT` constant), 44-point targets, `aria-*` state, `TYPE.*`, RTL-first, no `KeyboardAvoidingView`.
- Copy: Arabic product language; never «طلاب», exact «إقرأ», "Iqrra" in Latin copy, never "roster" / "please " (`i18nTerminology.test.ts`). New `qbAdmin*` keys go to **both** `locales/ar.ts` and `en.ts` with the same arity. Read the Arabic aloud.
- No «ما الجديد» entry (admin-only screen, bank flagged off); the PR body says so.
- Before handing back: root `pnpm run typecheck`; `cd artifacts/api-server && pnpm build && pnpm test`; `cd artifacts/mobile && pnpm test` (prints nothing for minutes — not a hang).

## File Structure

api-server (`artifacts/api-server`):
- Create `src/modules/questionBank/aiBatch.ts` — pure orchestrator, lesson planner, draft-row builder.
- Create `src/modules/questionBank/batchArgs.ts` — flag parsing and validation (pure).
- Create `src/modules/questionBank/batchSample.ts` — random sample pick and text format (pure).
- Create `src/modules/questionBank/aiBatchStore.ts` — `systemDb` reads/writes for the batch (existing stems, counts, insert).
- Create `src/modules/questionBank/adminBody.ts` — pure parsers for the admin routes (ids body, list query).
- Create `scripts/generate-question-bank.ts`; modify `package.json` (`generate:question-bank`).
- Modify `src/routes/moderation.ts` — three routes (+ the lesson-label helper, in `adminBody.ts` or a small `adminLabels.ts` if it needs `@workspace/curriculum`).
- Modify `src/lib/__tests__/systemDbFiles.test.ts`, `src/routes/__tests__/mountOrder.test.ts`.
- Tests: `src/modules/questionBank/__tests__/aiBatch.test.ts`, `batchArgs.test.ts`, `batchSample.test.ts`, `adminBody.test.ts`, `aiBatchStore.db.test.ts`; `src/routes/__tests__/questionBankAdmin.db.test.ts`.

mobile (`artifacts/mobile`):
- Create `services/questionBankAdmin.ts` (+ `questionBankAdmin.default.ts` binding `apiFetch`, like `questionBankApi.default.ts`), `app/admin/question-bank.tsx`.
- Modify `app/admin/dashboard.tsx` (one tuple), `services/locales/ar.ts`, `en.ts`.
- Tests: `services/__tests__/questionBankAdmin.test.ts`, `questionBankAdminScreen.test.ts`, `questionBankAdminStrings.test.ts`.

Docs: `docs/status-log.md` — entry «Question bank, PR 3a — AI batch and approval — 2026-12-20» at the top (above «Question bank, PR 2e»).

---

### Task 1: Pure batch pieces (args, sample, orchestrator, row builder)

**Files:** create `batchArgs.ts`, `batchSample.ts`, `aiBatch.ts` and their three test files under `src/modules/questionBank/__tests__/`.

**Interfaces** (exact names; the implementer READS each imported function's real signature first and reports any mismatch with this plan):

```ts
// batchArgs.ts
export interface BatchArgs { go: boolean; capUsd: number | null; lessons: string[]; subject: 'math' | 'chem' | null; count: number; samplePath: string | null; sampleSize: number }
export type ParsedArgs = { ok: true; args: BatchArgs } | { ok: false; error: string };
export function parseBatchArgs(argv: readonly string[]): ParsedArgs;
// --go without --cap → error; --cap must be a finite number > 0; --count integer 1..20 (default 10);
// --sample-size integer 1..200 (default 30); --subject math|chem; --lesson repeatable and must start 'kbl-'; unknown flag → error.
export function insideRepo(file: string, repoRoot: string): boolean;   // path.relative-based, true for the root itself

// batchSample.ts
export interface SampleRow { lessonId: string; lessonTitleAr: string; type: string; body: Record<string, unknown>; expectedAnswer: Record<string, unknown>; keyBasis: string; verification: Record<string, unknown> }
export function pickSample<T>(rows: readonly T[], n: number, rng?: () => number): T[];   // Fisher–Yates on a copy, first n; n >= length returns all, shuffled
export function formatSample(rows: readonly SampleRow[], meta: { generatedAt: string; model: string }): string;

// aiBatch.ts
export const BATCH_TYPES: readonly QuestionType[];      // multiple_choice, true_false, fill_blank, short_answer
export const BATCH_KIND = 'question-bank-batch';
export interface BatchLesson { lessonId: string; subject: 'math' | 'chem'; titleAr: string; objectives: CurriculumObjective[] }
export function planLessons(filter: { subject: 'math' | 'chem' | null; lessons: readonly string[] }): { lessons: BatchLesson[]; unknown: string[] };
export type SkipReason = 'no_objectives' | 'no_excerpts' | 'full';
export interface BatchDeps {
  preflight(): void;                                                       // assertLiveModeEnabled + assertBudgetAvailable; throws
  grounding(objectives: readonly CurriculumObjective[]): { block: string } | null;   // groundingForObjectives(objs, true)
  existingStems(lessonId: string): Promise<string[]>;                      // catalog rows of the lesson (any status, owner NULL) + book items
  aiBatchCount(lessonId: string): Promise<number>;                         // non-retired ai_batch rows of the lesson
  callModel(prompt: { system: string; user: string }): Promise<{ parsed: unknown; model: string; costUsd: number }>;
  relate: RelateKeyFn;                                                     // relateAnswerKey
  write(rows: BankRowInput[]): Promise<{ insertedRefs: string[]; conflicted: number }>;
  now?(): Date;
}
export interface BatchReport { lessons: number; skipped: Record<SkipReason, number>; calls: number; generated: number; rejected: number; droppedVisual: number; droppedContradicted: number; droppedDuplicate: number; unreachable: number; inserted: number; conflicted: number; estimatedUsd: number; stopped: null | 'cap' | 'budget' | 'live_off'; inserted_rows: SampleRow[] }
export function toDraftRow(args: { q: GeneratedQuestion; verification: KeyVerification; grounding: GroundingVerdict; lessonId: string; model: string; promptVersion: string; generatedAt: string }): BankRowInput | null;  // null when rebuildQuestion refuses
export async function runBatch(args: { lessons: readonly BatchLesson[]; count: number; capUsd: number | null; go: boolean }, deps: BatchDeps): Promise<BatchReport>;
export function estimateUpperBoundUsd(model: string, calls: number, count: number): number;   // getPricing(model); input ≈ 8000 tokens, output = min(24000, max(8000, 2000 + 700·count)); labelled an upper bound
```

**Rules** (spec «The batch»): `toDraftRow` builds `{ownerId:null, visibility:'catalog', status:'draft', origin:'ai_batch', originRef:`${model}:${lessonId}:${hash}`, stemHash: questionIdentityHash(type, body), keyBasis: keyBasisForSave({kind:'evaluation_question', source:'ai', verification, aiMetadata:null}), verification:{key: verification, grounding:{status, support?}, batch:{model, promptVersion, generatedAt}}, gradingMode: QUESTION_TYPES[type].defaultGradingMode, marks: String(...), objectiveId, competencyKey}` from the **`rebuildQuestion`** result (type/body/expectedAnswer/rubric/difficulty/marks), never from the raw generated body. `runBatch` order per lesson is the spec's steps 1–11; a dry run (`go:false`) returns the plan counts (`skipped` computed from `grounding`/`aiBatchCount`, `calls` = lessons that would be called, `estimatedUsd` = upper bound) with **no** `callModel`, `relate`, `write` call. `AiBudgetExceededError` from `preflight` or `callModel` → `stopped:'budget'` and a normal return of the counts so far; `AiLiveModeOffError` → `stopped:'live_off'`; any other error propagates. Cap: before each call, if `estimatedUsd >= capUsd` stop with `'cap'` (the spend is only known after a call, so one call may overshoot by its own cost — documented, tested). Stems for near-duplicate: `questionStem(body)` (`llmGenerator.ts`) against `existingStems` and earlier survivors of this run.

- [ ] **Step 1: Write the failing tests** (`node:test`, no DB, no network; build the fakes inline).
  `batchArgs.test.ts`: defaults (dry run, count 10, size 30); `--go` alone is refused with an error naming `--cap`; `--go --cap=2.5` ok; `--cap=0`, `--cap=abc`, `--count=0|21|1.5`, `--subject=physics`, `--lesson=x`, an unknown flag → errors; `--lesson` repeats; `insideRepo('/r/a/x.txt','/r')` true, `'/tmp/x'` false, `'/r/../x'` false, the root itself true.
  `batchSample.test.ts`: `pickSample` with a seeded rng is exact and stable; `n` larger than the list returns all; does not mutate the input; `formatSample` prints, for one math MCQ, the lesson title, the type, the stem, each option with the key marked, the key basis, the verifier code and the grounding status, and contains «لا يوجد مفتاح قابل للفحص» (or the chosen no-check line) for a `no_key` chemistry row; never contains «تم التحقق» unless `keyBasis === 'verified'`.
  `aiBatch.test.ts` (fake `callModel` returns a canned `{parsed:{questions:[…]}}` in the exact shape `parseGeneratedQuestions` reads — build it by calling the real parser's own contract in `llmGenerator.ts`, then assert from real output; fake `relate` returns `KeyRelationResult` values keyed by question; fake `write` records rows):
    1. `planLessons({subject:'math'})` returns only Grade 10 maths lessons with objectives, all ids start `kbl-math-`; `{subject:'chem'}` `kbl-chem-`; an unknown `--lesson` id is returned in `unknown`; counts equal the catalog's own (assert against `getLessonsForUnit` totals, not a literal).
    2. dry run: `callModel`, `relate`, `write`, `preflight` all uncalled (counters 0); report has `calls > 0`, `estimatedUsd > 0`, `inserted 0`.
    3. a `contradicted` question is not written and `droppedContradicted === 1`; a `verified` one is written with `keyBasis 'verified'` and `verification.key.code === 'verified'`; a `no_key`, `undecided`, `verifier_unreachable` and `key_unlinked` one is written `ai_unchecked`; `verification.key` is the verifier's object verbatim.
    4. every written row: `ownerId null`, `visibility 'catalog'`, `status 'draft'`, `origin 'ai_batch'`, `originRef` matches `^[^:]+:kbl-.+:[0-9a-f]{64}$`, `stemHash` 64 hex, `grounding` present, none has `keyBasis` outside `verified|ai_unchecked`.
    5. a question whose stem is `> 0.85` similar to an `existingStems` entry is dropped (`droppedDuplicate`); one at exactly the threshold is kept; two near-identical survivors in one run: one kept.
    6. a question with `body.visual` is dropped (`droppedVisual`).
    7. idempotent re-run: a stateful fake `write` that keeps a set of `(lessonId, stemHash)` returns `conflicted` for repeats, `inserted` 0 on the second run, and the report's `inserted + conflicted` equals the number of survivors.
    8. budget: `callModel` throws `AiBudgetExceededError` on the 2nd lesson → report `stopped 'budget'`, the 1st lesson's rows were written, no throw; `preflight` throwing `AiBudgetExceededError` before the first call → `calls 0`; `AiLiveModeOffError` → `'live_off'`; a `TypeError` from `callModel` propagates.
    9. chemistry lesson with `grounding()` → null is skipped `no_excerpts` and never calls the model; with a block it is batched and every row is `ai_unchecked` with `verification.key.code === 'no_key'`; a maths lesson with null grounding is batched and its grounding verdict is `uncheckable`.
    10. `aiBatchCount(lesson) >= count` → skipped `full`, no call.
    11. cap: `capUsd` 0.01 with a fake `costUsd` of 0.02 per call and three lessons → exactly one call, `stopped 'cap'`, `estimatedUsd 0.02`; `capUsd null` runs all three.
    12. the request passed to `callModel` (capture the prompt): contains the objectives' text, the excerpts block when present, every `existingStems` stem in the avoid section, and `allocateQuestions(count,'standard')` quota text; `count` = `--count`.
    13. `toDraftRow` returns null for a question `rebuildQuestion` refuses and never copies a key the generator invented (an extra `evil` field in the body is absent from the row).
    14. source pins on `aiBatch.ts`: no `@workspace/db` value import, no `process.env`, no `computed` / `book-key` / `'teacher'` key-basis literal, imports `keyBasisForSave` from `./keyBasis.ts`.
- [ ] **Step 2: Run; expect FAIL** (`cd artifacts/api-server && node --experimental-strip-types --test src/modules/questionBank/__tests__/aiBatch.test.ts` and the two others).
- [ ] **Step 3: Implement** `batchArgs.ts`, `batchSample.ts`, `aiBatch.ts`. Lesson walk: `getBooksForSubjectGrade('mathematics' | 'chemistry', 'grade-10')` → `getUnitsForBook` → `getLessonsForUnit` → `getObjectivesForLesson`; **read** whether `INVESTOR_MVP_CURRICULUM` (true today) hides a Grade 10 book from `getBooksForSubjectGrade` and, if it does, read `BOOKS` directly and say so in the report. Subject = id prefix check (`kbl-math-s` / `kbl-chem-s`), asserted in a test so a Grade 9 id (`kbl-g9-…`) can never be planned.
- [ ] **Step 4: Run the three test files + root `pnpm run typecheck`; expect PASS.**
- [ ] **Step 5: Commit** — `git add artifacts/api-server/src/modules/questionBank/{aiBatch,batchArgs,batchSample}.ts artifacts/api-server/src/modules/questionBank/__tests__/{aiBatch,batchArgs,batchSample}.test.ts && git commit -m "feat(question-bank): the AI batch orchestrator, args and review sample"` with the trailers `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`.

---

### Task 2: The store and the script

**Files:** create `src/modules/questionBank/aiBatchStore.ts`, `scripts/generate-question-bank.ts`, `src/modules/questionBank/__tests__/aiBatchStore.db.test.ts`; modify `package.json`, `src/lib/__tests__/systemDbFiles.test.ts`.

**Interfaces:**
```ts
// aiBatchStore.ts  (imports systemDb — the only new file that does)
export async function existingCatalogStems(lessonId: string): Promise<string[]>;   // stems of owner-NULL rows of the lesson, any status; stem read with questionStem-equivalent of body (prompt|stem|statement|template)
export async function countAiBatch(lessonId: string): Promise<number>;             // origin 'ai_batch', owner NULL, status in (draft, approved)
export async function insertDrafts(rows: BankRowInput[]): Promise<{ insertedRefs: string[]; conflicted: number }>;
// one statement per call: systemDb.insert(bankQuestions).values(rows).onConflictDoNothing().returning({ originRef: bankQuestions.originRef })   — NO conflict target
```
`package.json`: `"generate:question-bank": "node ./scripts/run-bundled.mjs scripts/generate-question-bank.ts"`.

**Script behaviour** (shape of `seed-question-bank.ts`; no logic that a test cannot reach beyond wiring): parse args (`parseBatchArgs`, print the error and exit 2); `await hydrateSpendFromStore()` first (so the month's real spend counts); build deps — `preflight = () => { assertLiveModeEnabled(); assertBudgetAvailable(); }`, `grounding = o => groundingForObjectives(o, true)`, `existingStems` = `existingCatalogStems` plus `bookItemsForLesson(id)` stems (`displayMath(\`${instruction}\n${stem}\`)` as `bookItemToBankRow` builds them) through `signatureLines`' input shape, `callModel` = `completeAi({model: getGenerationModel(), maxTokens: Math.min(24000, Math.max(8000, 2000 + 700 * count)), messages: [system, user]})` then `recordUsage(completion.usage, completion.model, {kind: BATCH_KIND, promptVersion: generationPromptVersion({quota}), userId: null})`, `costUsd` from `getPricing(completion.model)` and `usage` tokens, `parsed = extractJSON(completion.text ?? "{}")`, `relate = relateAnswerKey`; run `runBatch`; print the report as one JSON line **without** `inserted_rows`; with `--go` and rows, write the sample (`pickSample` + `formatSample`) to `--sample` or `path.join(os.tmpdir(), \`question-bank-sample-${stamp}.txt\`)`, refuse a path `insideRepo(…, path.resolve(artifactDir,'../..'))`, print its path; `await new Promise(r => setTimeout(r, 2000))` (the ledger insert is fire-and-forget) then `process.exit(report.stopped ? 1 : 0)`. A dry run prints the plan and `DRY RUN — pass --go --cap=<usd> to generate`. It must not import the OpenAI SDK directly.

- [ ] **Step 1: Failing tests.** `aiBatchStore.db.test.ts` in the style of `seedBook.db.test.ts` (bundle with `bundleTs`, `describeDb`, `setupTestDb`, close pools, remove the bundle): `insertDrafts` inserts N rows as catalog drafts; a second call with the same rows returns `insertedRefs: []`, `conflicted: N`, and the table count is unchanged; a row whose stem was **retired** earlier (same lesson, same `stem_hash`, owner NULL) is not resurrected (still `retired`, nothing inserted); a row with a fresh stem but a repeated `origin_ref` is also skipped; a private teacher row with the same `stem_hash` and lesson does **not** block it (different owner); `existingCatalogStems` returns draft, approved and retired catalog stems and **never** a teacher's private stem; `countAiBatch` ignores retired and book rows. Pin test (`systemDbFiles.test.ts`): `modules/questionBank/aiBatchStore.ts` is in `ALLOWED` with reason «writes AI-batch drafts into the shared catalog (owner NULL), which the app role's row-level security refuses; runs from a script with no user». Source pin (in `aiBatch.test.ts` or a new `generateScript.test.ts`): the script contains `hydrateSpendFromStore`, `assertLiveModeEnabled`, `assertBudgetAvailable`, `recordUsage`, `userId: null`, `insideRepo`, and no `from "openai"` / `integrations-openai` import.
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement** the store, the script, the `package.json` line, the `ALLOWED` entry.
- [ ] **Step 4: Run** `systemDbFiles`, `aiBatchStore.db` (with the DB env) and Task 1's tests; root `pnpm run typecheck`; `cd artifacts/api-server && pnpm build` (the script is bundled by `run-bundled`, not by `build.mjs`: check the script compiles with `node ./scripts/run-bundled.mjs scripts/generate-question-bank.ts --lesson=kbl-math-s1-nccd-u1_l1` run as a **dry run only**, with no `--go`, and paste its printed plan in the report; it must make no network or model call — confirm by running it with `AI_LIVE_MODE` unset and no key).
- [ ] **Step 5: Commit** the named files (`aiBatchStore.ts`, `generate-question-bank.ts`, `package.json`, the two tests).

---

### Task 3: The admin routes

**Files:** create `src/modules/questionBank/adminBody.ts` (+ `__tests__/adminBody.test.ts`), `src/routes/__tests__/questionBankAdmin.db.test.ts`; modify `src/routes/moderation.ts`, `src/lib/__tests__/systemDbFiles.test.ts` (reason string for `routes/moderation.ts`), `src/routes/__tests__/mountOrder.test.ts`.

**Interfaces:**
```ts
// adminBody.ts (pure)
export const ADMIN_IDS_MAX = 200;
export function parseIdsBody(body: unknown): string[] | null;   // { ids: uuid[1..200] }, lower-cased, de-duplicated; anything else null (reuse isUuid from writeBody.ts)
export interface DraftsQuery { status: 'draft' | 'approved'; subject: 'math' | 'chem' | null; lessonId: string | null; limit: number; offset: number }
export function parseDraftsQuery(q: Record<string, unknown>): { ok: true; value: DraftsQuery } | { ok: false; error: string };   // limit clamp 1..200 default 50; offset >= 0; unknown status/subject → error; lessonId must start 'kbl-'
export const SUBJECT_PREFIX: Record<'math' | 'chem', string>;   // 'kbl-math-' / 'kbl-chem-'
export function lessonLabelOf(lessonId: string): { ar: string; en: string; unitAr: string; unitEn: string } | null;   // getLessonById + getUnitById (@workspace/curriculum); null for an unknown id
export function groundingOf(verification: unknown): { status: 'supported' | 'weak' | 'uncheckable'; support?: number } | null;
export function subjectOf(lessonId: string): 'math' | 'chem' | null;
```
Routes (in `moderation.ts`, after the lesson-explanations route; each `authMiddleware, requireRole(...ARTIFACT_ADMIN_ROLES)`; errors logged and answered `500 {error}` like the siblings; 400 `{error, code:'invalid_ids'|'invalid_query'}`):
- `GET /moderation/question-bank/drafts` — the spec's response; the WHERE is `owner_id IS NULL AND visibility='catalog' AND origin='ai_batch' AND status=$status` plus the filters (`lesson_id LIKE prefix%` for subject — escape nothing: the prefix is a fixed constant; `lesson_id = $lessonId`); order `lesson_id, created_at, id`; `total` follows the filters, `openCount` counts every `draft` row of that shape; `marks` returned as a number; `model` = `verification->'batch'->>'model'`.
- `POST /moderation/question-bank/approve` and `/retire` — the single `UPDATE … RETURNING id` statements from the spec (use Drizzle `sql` for the `CASE`); respond `{ requested, approved }` / `{ requested, retired }` with `requested = ids.length` after de-duplication; log `moderatorId`, counts.

- [ ] **Step 1: Failing tests.**
  `adminBody.test.ts`: ids body (valid, 0, 201, non-uuid, duplicates collapse, upper-case lowered, missing key); drafts query defaults and every error; `subjectOf('kbl-math-s2-nccd-u6_l3') === 'math'`, `'kbl-chem-s1-nccd-u1_l1' === 'chem'`, `'kbl-g9-math-s1-nccd-u1_l1' === null`; `lessonLabelOf` of a real id has Arabic and English titles and null for `kbl-nope`; `groundingOf` reads `verification.grounding` and returns null for a book row's verification.
  `mountOrder.test.ts` (new `it`, next to the artifact-reports one): `GET /moderation/question-bank/drafts`, `POST …/approve`, `POST …/retire` → 401 without a token; and a path that merely starts like them (`/moderation/question-banks`) is 404, not 401.
  `questionBankAdmin.db.test.ts` (`describeDb`, `setupTestDb`, `startServer` with `QUESTION_BANK_ENABLED` **unset** for the admin server — the admin routes must work with the flag off — and a second server with `QUESTION_BANK_ENABLED:'true', RLS_ENFORCE:'on'`; users: `system_admin`, `school_admin`, two teachers; rows planted through `db.pool`):
    1. guard: no token 401; teacher, school_admin, parent → 403 on all three routes; system_admin 200.
    2. GET: returns only owner-NULL catalog `ai_batch` rows; excludes a draft `book` row, a private `saved_from_paper` row, a retired AI row; `status=approved` returns the approved AI rows; `subject=chem` returns only `kbl-chem-` rows; `lessonId` narrows; `limit/offset` page and `total` follows the filters while `openCount` stays the draft count; the item carries `lessonLabel`, `subject`, `grounding` (null for a row with none) and the raw `verification`; 400 for `status=retired`, `subject=physics`, `limit=0`.
    3. approve: a draft AI row → `approved: 1`, row has `status 'approved'`, `approved_by` = the admin, `approved_at` set, `key_basis 'admin_approved_ai'` (was `ai_unchecked`) and `verification` unchanged; a **`verified`** draft stays `verified` (never downgraded) and is approved; a second identical call → `{requested: n, approved: 0}` and no row changes (`updated_at` unchanged); ids mixing a draft with a book row, a private row, a retired AI row and a random uuid → only the draft changes, others byte-identical (compare full rows before/after); 400 for 0 or 201 ids and for a non-uuid; a duplicate id counts once.
    4. retire: draft and approved AI rows → `retired`; `retired` count excludes private rows, already-retired rows and unknown ids; a `book` catalog row is retired by this statement (documented) — assert it so the behaviour is deliberate; **soft**: an evaluation question copied from the bank before the retire (`bankRowToEvaluationValues`-shaped row planted in `evaluation_questions`) is unchanged afterwards; a retired stem is not recreated by `insertDrafts` (cross-check with Task 2's helper through the bundle, or by a direct `ON CONFLICT DO NOTHING` insert).
    5. teacher visibility (RLS-on server): `GET /question-bank/questions?lessonId=<lesson>` as a teacher shows an **approved** AI row only after approval; before it (draft) and after retire it is absent; the same through the RLS-off server (the list's own WHERE); the list DTO of an approved AI row carries `keyBasis 'admin_approved_ai'` (or `verified`) and `origin 'ai_batch'`, and no owner identity.
    6. a teacher cannot write a catalog row through `POST /question-bank/questions` with `origin:'ai_batch'` (400 or ignored — assert the real behaviour of `parseSaveBody` and that no `ai_batch` row appears), and `PATCH`/`DELETE /question-bank/questions/:id` on a catalog AI row returns 404 for a teacher.
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement** `adminBody.ts`, the three routes, the `ALLOWED` reason string for `routes/moderation.ts` (e.g. append «; and the question-bank approval queue reads and moves the shared catalog's AI rows, which a teacher's identity cannot write»).
- [ ] **Step 4: Run** `adminBody`, `mountOrder` (after `pnpm build`), `systemDbFiles`, `questionBankAdmin.db` and the existing `questionBank*.db` and `rlsCoverage`/`bankQuestionsRls` suites (with the DB env); root `pnpm run typecheck`.
- [ ] **Step 5: Commit** the named files.

---

### Task 4: Mobile service, strings and screen

**Files:** create `services/questionBankAdmin.ts`, `services/questionBankAdmin.default.ts`, `app/admin/question-bank.tsx`, the three test files; modify `app/admin/dashboard.tsx`, `services/locales/ar.ts`, `en.ts`.

**Interfaces:**
```ts
// questionBankAdmin.ts (pure; deps injected like questionBankApi.ts)
export interface AdminDraft { id: string; lessonId: string; lessonLabel: { ar: string; en: string; unitAr: string; unitEn: string } | null; subject: 'math' | 'chem' | null; type: BankType; body: Record<string, unknown>; expectedAnswer: Record<string, unknown>; difficulty: 'basic' | 'standard' | 'advanced'; marks: number; keyBasis: BankKeyBasis; verification: Record<string, unknown> | null; grounding: { status: 'supported' | 'weak' | 'uncheckable'; support?: number } | null; status: 'draft' | 'approved'; model: string | null; createdAt: string }
export interface AdminListQuery { status?: 'draft' | 'approved'; subject?: 'math' | 'chem'; lessonId?: string; limit?: number; offset?: number }
export function makeQuestionBankAdminApi(deps: { apiFetch(path: string, init?: RequestInit): Promise<Response> }): {
  list(q: AdminListQuery): Promise<{ items: AdminDraft[]; total: number; openCount: number }>;
  approve(ids: readonly string[]): Promise<{ requested: number; approved: number }>;
  retire(ids: readonly string[]): Promise<{ requested: number; retired: number }>;
};   // throws QuestionBankError (from ./questionBankApi.ts) with status and server code
export interface DraftView { id: string; lessonTitle: string; stem: string; options: { id: string; text: string; correct: boolean }[] | null; keyText: string | null; marks: number; basisLabelKey: BankBadgeLabelKey; checkedByVerifier: boolean; verdictKey: 'qbAdminVerdictVerified' | 'qbAdminVerdictNoKey' | 'qbAdminVerdictUnreachable' | 'qbAdminVerdictUndecided' | 'qbAdminVerdictUnlinked' | 'qbAdminVerdictNone'; groundingKey: 'qbAdminGroundingSupported' | 'qbAdminGroundingWeak' | 'qbAdminGroundingUncheckable' | null; weakGrounding: boolean; chemistryNoVerifier: boolean }
export function draftView(d: AdminDraft, lang: 'ar' | 'en'): DraftView;   // stem via bankQuestionStem; options/key by type (MCQ optionIds, true_false value, fill_blank accept[0], short_answer modelAnswer); never throws on a malformed body
export function toggleSelection(selected: ReadonlySet<string>, id: string): Set<string>;
export function selectPage(selected: ReadonlySet<string>, ids: readonly string[], all: boolean): Set<string>;
export const ADMIN_PAGE_SIZE = 50;
```
**Locale keys** (append to both files, same arity; Arabic in the product's voice, not literal English): `qbAdminTitle` («بنك الأسئلة — المراجعة»), `qbAdminDraftsChip`, `qbAdminApprovedChip`, `qbAdminSubjectAll|Math|Chem`, `qbAdminLessonAll`, `qbAdminSelectPage`, `qbAdminClearSelection`, `qbAdminSelected: (n: number) => string` (ar plural agreement), `qbAdminApprove`, `qbAdminRetire`, `qbAdminApproveConfirm: (n) => string`, `qbAdminRetireConfirm: (n) => string` (says a copy already in an exam is unchanged), `qbAdminApproved: (done: number, requested: number) => string`, `qbAdminRetired: (…)`, `qbAdminEmpty`, `qbAdminLoadFailed`, `qbAdminActionFailed`, `qbAdminForbidden`, `qbAdminKeyLabel` («المفتاح»), `qbAdminMarks: (n) => string`, `qbAdminVerdictVerified` («دقّق مدقّق الرياضيات هذا المفتاح»), `qbAdminVerdictNone` («لم يدقّقه مدقّق»), `qbAdminVerdictNoKey` («لا يوجد مفتاح قابل للفحص»), `qbAdminVerdictUnreachable`, `qbAdminVerdictUndecided`, `qbAdminVerdictUnlinked`, `qbAdminChemNoVerifier` («لا يوجد مدقّق للكيمياء — اقرأ المفتاح بنفسك»), `qbAdminGroundingSupported|Weak|Uncheckable`, `qbAdminPrev`, `qbAdminNext`, `qbAdminPage: (from, to, total) => string`, `qbAdminDashboardTile` («مراجعة بنك الأسئلة» / "Question bank review"). **«تم التحقق» is not used in any of them**; the existing `qbBadgeChecked` is the only label that may say checked and `draftView` returns it only for `keyBasis === 'verified'`.

Dashboard tuple, in the list next to the artifact-reports one: `['/admin/question-bank', 'checkmark-done-outline', 'مراجعة بنك الأسئلة', 'Question bank review']` (the list is already inside the admin-only dashboard; the screen checks `ADMIN_ROLES = ['system_admin']` itself, as `artifact-reports.tsx` does, and makes no request for another role).

**Screen** (`app/admin/question-bank.tsx`, modelled on `artifact-reports.tsx` — read it first; do not copy its `ACCENT` hex): loads with `questionBankAdminApi.list` for the chips' state; chips for status, subject and lesson (lessons from the loaded page); each card from `draftView`: lesson title, type, marks, the stem, options with the key marked, the key basis chip, the verifier verdict line, the grounding line (warning colour when `weakGrounding`), the chemistry note when `chemistryNoVerifier`; a select toggle (44-point, `aria-checked`); a bottom bar with the selected count and two buttons («اعتمد المحدد», «اسحب المحدد») each behind `confirm`; one in-flight latch released in `finally`; after an action reload the page and clear the selection; paging with `ADMIN_PAGE_SIZE`; on a 403 show `qbAdminForbidden`. Marked blocks `qb-admin:begin` / `end` around the pinned logic for the source test.

- [ ] **Step 1: Failing tests.**
  `questionBankAdmin.test.ts` (fake `apiFetch`): `list` builds `/moderation/question-bank/drafts?status=draft&subject=math&lessonId=…&limit=50&offset=0` with encoding and omits unset filters; `approve`/`retire` POST `{ids}` as JSON to `/moderation/question-bank/approve|retire` and return the counts; a 403 / 400 / non-JSON 502 surfaces as `QuestionBankError` with status and code; `draftView`: MCQ shows options and exactly the key option `correct`, true/false and fill-blank and short-answer keys, a malformed body gives an empty-safe view, `keyBasis 'verified'` → `basisLabelKey 'qbBadgeChecked'` and `verdictKey 'qbAdminVerdictVerified'`; **`ai_unchecked` and `admin_approved_ai` never get `qbBadgeChecked` or `qbAdminVerdictVerified`**; `no_key` → `qbAdminVerdictNoKey`; a chemistry row → `chemistryNoVerifier true`; grounding `weak` → `weakGrounding true`, null grounding → `groundingKey null`; `toggleSelection`/`selectPage` are pure and do not mutate. Source pin: no `react-native`, `expo`, `apiClient`, `palette`, hex, and none of `computed` / `تم التحقق`.
  `questionBankAdminStrings.test.ts`: every `qbAdmin*` key exists in both locales with the same arity and the exact Arabic above for the fixed strings; plural agreement for 1, 2, 3, 11, 100 in `qbAdminSelected`; no value contains «تم التحقق», «طلاب», "please ", "roster".
  `questionBankAdminScreen.test.ts` (style of `questionBankSavePaperScreen.test.ts`, with mutations: remove each pinned line and see the pin fail): role guard `ADMIN_ROLES = ['system_admin']` and no request before it; list loaded through the service; confirm before approve and before retire; latch released in `finally`; selection cleared after an action; colours only from `useColors` (no `palette`, no `#`, no `rgba(`, no `ACCENT`); `minHeight`/`minWidth` 44 on the buttons; `aria-checked` on the select toggle; `TYPE.` sizes; no `KeyboardAvoidingView`; the weak-grounding line uses `colors.warning` (read the token's real name from `useColors`); `qbBadgeChecked` is reached only through `draftView`; `dashboard.tsx` contains the tuple and `whatsNew.ts` is **not** modified by this PR.
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Locale keys** (read the Arabic aloud), then the service, then the screen and the dashboard tuple.
- [ ] **Step 4: Run** the three new tests + `questionBank*` (existing), `i18nTerminology`, `iconSystem`, `designScale`, `typeFloor`, `cornerTheme`, `whatsNew`, `generatorScreens` and root `pnpm run typecheck`.
- [ ] **Step 5: Browser check** (`pnpm run dev:mobile:web`, throwaway DB per the 2e plan's constraints, API with `QUESTION_BANK_ENABLED` unset and `AI_LIVE_MODE=false`): sign in as a seeded `system_admin`, plant three draft AI rows (one `verified`, one `ai_unchecked` maths, one chemistry `no_key`, one with a `weak` verdict) through SQL on the **throwaway** DB only; open the screen; check each card's wording by reading it, filters, select-all, approve (the row leaves the drafts tab and appears under approved with `admin_approved_ai`, the `verified` one still says checked), retire, paging, a teacher account opening the URL sees the refusal, English and dark, RTL and LTR phone width. Report what you saw, each claim; screenshots are not committed.
- [ ] **Step 6: Commit** the named files.

---

### Task 5: Write-up and full checks

- [ ] **Step 1:** Status-log entry «Question bank, PR 3a — AI batch and approval — 2026-12-20» at the TOP of `docs/status-log.md` (above «Question bank, PR 2e»): What (batch, admin API, screen) / Verified (only commands run, real totals, the dry-run plan, browser observations) / **Not verified: a real batch run, the real Arabic quality of any generated question, the `groundingForObjectives` hit rate on chemistry lessons, the cost of a full run** / Known limits (the spec's list) / what stays off (`QUESTION_BANK_ENABLED`; a person must read a sample before it is turned on) / out of scope (PR 3b etc.); say there is no «ما الجديد» entry and that the draft PR carries it.
- [ ] **Step 2:** root `pnpm run typecheck`; `cd artifacts/api-server && pnpm build && pnpm test` with the throwaway DB env and `REQUIRE_DB_TESTS=true`; `cd artifacts/mobile && pnpm test`; curriculum `test` and `verify` untouched but run `pnpm --filter @workspace/curriculum test` if the planner read new exports.
- [ ] **Step 3:** Hygiene: `git diff --stat claude/question-bank-pr2e...HEAD` has no `Bin N -> M` lines or NUL bytes, no sample files, screenshots, pid files, passwords or DB URLs; `git status` clean; `app.json` and `whatsNew.ts` untouched; no `lib/db` change.
- [ ] **Step 4:** Commit `docs: status-log entry for question bank PR 3a` (with the trailers).

---

## Self-review

- Spec coverage: batch flags, dry-run default, cap, sample (Tasks 1–2); contradicted dropped, key basis and conflict-free insert (Task 1–2); admin API with the approve guard, the `verified` rule, soft retire (Task 3); admin screen, honesty rules, dashboard tuple (Task 4); write-up and checks (Task 5). Out-of-scope list repeated at the top.
- Type consistency: `BatchDeps`, `BatchReport`, `toDraftRow`, `insertDrafts`, `parseIdsBody`, `parseDraftsQuery`, `AdminDraft`, `draftView` and the `qbAdmin*` keys keep one name across tasks.
- Unknowns resolved by reading, not guessing: whether `getBooksForSubjectGrade` hides Grade 10 books under `INVESTOR_MVP_CURRICULUM`; the exact `parseGeneratedQuestions` input shape for the fake model reply; `parseSaveBody`'s behaviour for `origin:'ai_batch'` (Task 3 test 6 asserts what it really does); the colour token name for a warning in `useColors`.
