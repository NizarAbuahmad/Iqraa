# Question bank — the AI batch and the admin approval screen (PR 3a) design

Parent design: `2026-12-17-question-bank-design.md` («AI batch and approval», «API», «Failure and safety»). PRs 1–2e shipped the schema,
the book-item seed, the read and write API, the teacher screen and «احفظ في بنكي». Until this PR a teacher sees the book's items plus
their own saves. This PR adds the only other way a question reaches the shared catalog: an offline AI batch whose output waits as
`draft` until a `system_admin` reads it and approves it.

**Out of scope:** PR 3b (the teacher report endpoint, the `bank_question_reports` table, migration 0039); the PR that turns
`QUESTION_BANK_ENABLED` on; school sharing; a chemistry verifier; **running the batch for real** (a separate, user-approved step with a
cost cap — nothing in this PR calls a model with a key, and its tests use fakes).

## Goal

Grade 10 mathematics and chemistry lessons get AI-written catalog questions, each checked as far as the product can check it, stored
as `draft`, and released to teachers only by an admin's explicit approval. Nothing a teacher sees changes until then, and nothing a
teacher sees changes at all while the bank flag is off.

## What already exists and is reused (verified in the code)

| need | existing piece |
|---|---|
| the model prompt, parsing, per-type contracts | `generateWithModel(req, callModel)` in `modules/assessment/llmGenerator.ts`; `callModel` is injected and «the route keeps ownership of budget guards and usage recording» |
| competency mix and fixed marks | `allocateQuestions(total, difficulty, supplied?)` (`competency.ts`); a request with `quota` is prompt version `exam-gen-9` (`generationPromptVersion`) |
| book excerpts | `groundingForObjectives(objectives, isAr)` (`lib/grounding.ts`) → `{unitId, sources, block} \| null`; `null` when no page was read for those units |
| structural validation incl. near-duplicates | `validateGenerated(questions, {allowedObjectiveIds, allowedTypes})`; it rejects a stem whose `stemSimilarity` to an earlier accepted one is `> DUPLICATE_THRESHOLD` (0.85) |
| key checks | `verifyAnswerKeys(questions, relateAnswerKey)` → `kept[{question, verification}]`; codes `verified`, `no_key`, `verifier_unreachable`, `undecided`, `contradicted`, `key_unlinked`, `edited` |
| grounding verdict | `checkGrounding(questions, sourceText)` → `{index, status: supported\|weak\|uncheckable, support?}[]`; **defined and tested but called by no route today** |
| key basis rule | `keyBasisForSave({kind:'evaluation_question', source:'ai', verification, aiMetadata:null})` returns `verified` only for `{verified:true, code:'verified'}`, else `ai_unchecked`; `computed` needs `aiMetadata.generator==='book'` and cannot come out of this path |
| row whitelist | `rebuildQuestion(raw)` (`questionBank/rebuild.ts`); **drops `visual`** |
| stem identity | `questionIdentityHash(type, body)` (`questionBank/keyBasis.ts`) |
| model call, budget, ledger | `completeAi` (imports the OpenAI client lazily), `assertLiveModeEnabled`, `assertBudgetAvailable`, `hydrateSpendFromStore`, `getPricing`, `recordUsage(usage, model, {kind, promptVersion, userId})` — `userId` is optional and stored as null |
| admin gate and shape | `ARTIFACT_ADMIN_ROLES = ["system_admin"]`, `GET /moderation/artifact-reports`, `POST /moderation/lesson-explanations/approve` in `routes/moderation.ts` (which already imports `systemDb as db`) |
| curriculum walk | `getBooksForSubjectGrade`, `getUnitsForBook`, `getLessonsForUnit`, `getObjectivesForLesson(lessonId)` (`@workspace/curriculum`); lesson ids are `kbl-…` |

## The batch

### Shape

`artifacts/api-server/scripts/generate-question-bank.ts`, run bundled like the seed
(`node ./scripts/run-bundled.mjs scripts/generate-question-bank.ts`, `pnpm --filter @workspace/api-server run generate:question-bank`).
It runs **in this process**: no HTTP, so no teacher quota path, and no route can start it. It is the only caller of a new pure
orchestrator, `modules/questionBank/aiBatch.ts`, which gets its model, verifier, grounding, stem source and writer injected.

| flag | meaning |
|---|---|
| (none) | **dry run**: prints the plan (lessons, count per lesson, skips and why, an *upper-bound* cost estimate). No model call, no verifier call, no write. |
| `--go` | actually generate. Refused unless `--cap` is also given. |
| `--cap=<usd>` | stop before the next model call once this run's own estimated spend reaches it. Counted from `completion.usage` priced with `getPricing`, not from the shared `AI_BUDGET_USD` counter (which also guards every other workload and stays in force underneath). |
| `--lesson=<kbl id>` (repeatable) | only these lessons; an id outside Grade 10 maths/chemistry is an error, never silently ignored. |
| `--subject=math\|chem` | only that subject. |
| `--count=<n>` | questions asked of the model per lesson, 1–20, default 10. |
| `--sample=<file>`, `--sample-size=<n>` | where the review sample goes (default size 30). Default path is under `os.tmpdir()`; a path inside the repository checkout is refused (a sample holds generated content that no PR should carry). |

It prints one JSON line of counts (`lessons`, `skipped` by reason, `calls`, `generated`, `rejected`, `dropped_contradicted`,
`dropped_duplicate`, `dropped_visual`, `inserted`, `conflicted`, `estimatedUsd`, `stopped: null|'cap'|'budget'`).

### Lessons planned

Grade 10 (`grade-10`) mathematics (`mathematics`) and chemistry (`chemistry`) books, every lesson of every unit, in catalog order. A
lesson with no objectives is skipped (`no_objectives`). **A chemistry lesson is batched only when `groundingForObjectives` returns a
block** (`no_excerpts` otherwise): chemistry has no verifier, so the book page is the only external thing a draft can be read
against. A mathematics lesson with no excerpts is still batched (SymPy checks its keys); its grounding verdict is `uncheckable`. A
lesson that already holds `count` or more non-retired `ai_batch` rows is skipped (`full`), so a re-run after a stop spends only on
what is missing.

### One lesson, one call

1. `avoid` = `signatureLines` over the stems of (a) every catalog row of the lesson in the bank, any status, owner `NULL` — never a
   teacher's private row — and (b) `bookItemsForLesson(lessonId)` (covers quarantined items the seed does not copy).
2. Request: that lesson's `getObjectivesForLesson` objectives, `gradeId: 'grade-10'`, `language: 'ar'`, `difficulty: 'standard'`,
   `assessmentTypes: [multiple_choice, true_false, fill_blank, short_answer]` (the four types the quiz and worksheet converters round-trip),
   `count`, `quota: allocateQuestions(count, 'standard')`, `bookExcerpts: grounding?.block`, `avoid`. No retry and no top-up call in this PR: a
   short reply is reported, not paid for twice.
3. Before the call: `assertLiveModeEnabled()` and `assertBudgetAvailable()` (via the injected `preflight`). After it:
   `recordUsage(usage, model, {kind: 'question-bank-batch', promptVersion, userId: null})`. `recordUsage` writes its ledger row
   fire-and-forget (`void recordGeneration`), so the script waits two seconds before it exits.
4. `validateGenerated` (structure, types, marks, answer-position and in-reply near-duplicates).
5. Drop every question whose body carries `visual`: `rebuildQuestion` would drop the drawing and a figure question without its
   figure reads wrong (the same reason PR 2e skips them).
6. `verifyAnswerKeys(accepted, relateAnswerKey)`.
7. **Drop every question whose verdict code is `contradicted`.** This is a deliberate departure from the paper generator, which keeps
   a contradicted question and flags it (`keyVerification.ts`: «removes nothing»), because there the teacher reads the paper and decides. A
   catalog draft goes to an admin who reads many; the verifier is right far more often than a model's key, and an unreadable catalog
   is worse than a smaller one. (If SymPy is wrong, the question is simply not in the catalog; nothing is lost that a rerun cannot re-ask.)
8. Near-duplicate against what the bank already holds for the lesson (`stemSimilarity(existing, stem) > DUPLICATE_THRESHOLD`) and
   against the drafts accepted earlier in this run. A duplicate is dropped and counted.
9. `checkGrounding(survivors, grounding.block)` when there is a block, else every verdict is `uncheckable`.
10. `rebuildQuestion` over each survivor (the whitelist; a rejection is counted `rejected`).
11. Insert (below). Maths Arabic text is never judged as maths: the verifier is only ever given the `check` the model restated in Latin
    (`lib/math-verify` gates stay where they are); a question with no `check` is `no_key` and stays `ai_unchecked`.

### The row

Inserted through `systemDb` (the app role has no catalog write): `owner_id NULL`, `visibility 'catalog'`, `status 'draft'`,
`origin 'ai_batch'`, `origin_ref` = `${model}:${lessonId}:${stemHash}`, `stem_hash` = `questionIdentityHash(type, body)`,
`objective_id` and `competency_key` from the generated question, `marks` as generated, `grading_mode` = the type's registry default (as
the seed does), `difficulty` as generated, `rubric` from `rebuildQuestion`.

`key_basis` = `keyBasisForSave({kind:'evaluation_question', source:'ai', verification: <the verifier's verdict>, aiMetadata: null})`:
**`verified` only when SymPy confirmed the key (`verified: true, code: 'verified'`), otherwise `ai_unchecked`.** This is the existing
«verified only from a verifier result» rule, reused rather than re-implemented; the batch never writes `computed`, `book-key`,
`teacher` or `admin_approved_ai`. All of `verified`, `ai_unchecked` and `admin_approved_ai` are inside the table's `key_basis` check.

`verification` (jsonb) = `{ key: <raw KeyVerification verdict>, grounding: {status, support?}, batch: {model, promptVersion, generatedAt} }`. The raw verdict is
kept whatever the key basis ends up as, so an admin sees what the verifier said and a later approval never erases it.

`INSERT … ON CONFLICT DO NOTHING` with **no conflict target**, so it covers both unique indexes: `bank_questions_owner_lesson_stem_uq`
(one catalog stem per lesson — the index has no `status` in it, so a *retired* stem still occupies its slot and is never resurrected) and
`bank_questions_origin_ref_uq`. A second run inserts nothing for a question it already made.

### The review sample

After a `--go` run the script writes `--sample` (default `<tmpdir>/question-bank-sample-<timestamp>.txt`): `--sample-size` drafts chosen at random
from **the rows this run inserted**, each with its lesson, type, stem, options, the key, key basis, the verifier's code and the grounding
verdict, in the order a reviewer reads them. The pure picking and formatting live in `batchSample.ts` (seedable `rng`, so the test is exact).
**`QUESTION_BANK_ENABLED` stays off until a person has read a sample of Arabic questions and keys** (CLAUDE.md: «a model's Arabic reads
fluently either way»). Approving is available to an admin earlier — it only moves a row to approved; teachers see nothing while the flag is off —
but turning the flag on is a later PR and a human decision. Chemistry drafts are all `ai_unchecked` with code `no_key`; the admin screen says so.

## Admin API (`routes/moderation.ts`, `system_admin` only)

Per-route guards `authMiddleware, requireRole(...ARTIFACT_ADMIN_ROLES)`; **no `router.use`** (a bare one would shadow every router mounted
after, CLAUDE.md). Not behind `QUESTION_BANK_ENABLED`: an admin reviews while the bank is off. All reads and writes use `systemDb` (`db` in that file).

- `GET /moderation/question-bank/drafts?status=draft|approved&subject=math|chem&lessonId=&limit=&offset=`: catalog `ai_batch` rows (owner NULL,
  `visibility 'catalog'`), `status` default `draft`; `subject` filters on the id prefix (`kbl-math-` / `kbl-chem-`, which is Grade 10 — other
  grades' ids carry a `g{n}` segment); `limit` 1–200 (default 50), `offset` ≥ 0. Response:
  `{ items: [{ id, lessonId, lessonLabel: {ar, en, unitAr, unitEn}, subject, type, body, expectedAnswer, difficulty, marks, keyBasis, verification, grounding: {status, support?} | null, status, model, createdAt }], total, openCount }`
  where `total` follows the filters and `openCount` is every draft. `status=approved` exists so an admin can retire an approved AI row.
- `POST /moderation/question-bank/approve` `{ ids: uuid[1..200] }` → `{ requested, approved }`. One statement:
  `UPDATE bank_questions SET status='approved', approved_by=$admin, approved_at=now(), updated_at=now(), key_basis = CASE WHEN key_basis='verified' THEN 'verified' ELSE 'admin_approved_ai' END WHERE id = ANY($ids) AND status='draft' AND origin='ai_batch' AND owner_id IS NULL AND visibility='catalog'`.
  So it cannot touch a book row, a private row, a retired row or an already-approved one; a second call approves 0 (idempotent). **Approval never downgrades `verified`**, and
  the raw verdict stays in `verification`.
- `POST /moderation/question-bank/retire` `{ ids }` → `{ requested, retired }`. `UPDATE … SET status='retired', updated_at=now() WHERE id = ANY($ids) AND owner_id IS NULL AND visibility='catalog' AND status IN ('draft','approved')`.
  **Soft:** a copy already in an evaluation or a saved paper is unchanged (the copy is a snapshot, `toEvaluation.ts`), so a published exam never changes under students. A private row is
  untouchable here (a teacher retires their own through `DELETE /question-bank/questions/:id`). Retiring any catalog row (a book row too) is allowed by this statement; the screen only lists `ai_batch` rows.

`GET /question-bank/questions` already shows a teacher approved catalog rows plus their own non-retired ones (`list.ts`; and the table's RLS select policy); a
draft or retired catalog row is invisible to every teacher. This PR adds the route-level tests that pin it.

## The admin screen (`artifacts/mobile/app/admin/question-bank.tsx`)

Modelled on `app/admin/artifact-reports.tsx`; `system_admin` only (the dashboard tuple is inside the same admin list; a non-admin who opens the URL sees a refusal and no request is made). Filter chips:
status (drafts / approved), subject (all / maths / chemistry), and a lesson chip row fed from the loaded page's lessons. Each card shows the lesson, the type, the stem, the
options with the key marked (or the model answer), the marks, a **key-basis line** and the **verifier verdict** in words, and the **grounding verdict**. Multi-select with a
«تحديد الكل في الصفحة» control, then «اعتمد المحدد» and «اسحب المحدد» (each behind `confirm`), paging with the API's `limit/offset`.

Honesty rules, pinned by tests: «تم التحقق» appears **only** for a row whose `keyBasis === 'verified'`; every other draft says it was *not* checked by a verifier
(chemistry: «لا يوجد مدقّق للكيمياء — اقرأ المفتاح بنفسك»); a `weak` grounding verdict is shown in the warning colour; colours come from `useColors()` only (no
`palette`, no hex, no `ACCENT` literal — `artifact-reports.tsx` has one, this screen must not copy it); 44-point targets; `aria-*` state; `TYPE.*` sizes. A pure service
`services/questionBankAdmin.ts` holds the API client (injected `apiFetch`, like `questionBankApi.ts`) and the row view-model; the screen holds no logic a test cannot reach.

No «ما الجديد» entry: the screen is admin-only and the bank is flagged off (the PR body says so).

## Failure and safety

- Live mode off → the script stops before any call (`AiLiveModeOffError`). `AiBudgetExceededError` → stop, print the counts so far, exit non-zero; rows already written stay.
- Verifier down (`verifier_unreachable`): the question is kept as `ai_unchecked` draft (an admin reads it anyway); the report counts `unreachable`.
- A crash between two lessons loses nothing: each lesson's survivors are inserted in one statement right after its call.
- No route, job or deploy step runs the script. `deploy.yml` is untouched.
- Unique indexes make a re-run safe; `--go` needs `--cap`; the dry run is the default.

## Tests (summary; the plan lists each)

Orchestrator with fakes (contradicted dropped; `verified` stored `verified`; unverified stored `ai_unchecked`; duplicate against an existing row and within the run
dropped; idempotent re-run; budget error stops and reports; chemistry without excerpts skipped; cap respected; dry run makes no call and no write; visual dropped; `full` skipped).
Admin routes against a real database (guard 401/403, list filters and totals, approve guards and the `verified` rule, idempotence, retire soft and guarded, teacher read never shows a draft or retired row,
RLS-on server). `mountOrder` lines. `systemDbFiles` pin for the one new file. Mobile service and screen source pins, locale strings.

## Known limits

- The grounding check is a word-overlap heuristic on factual types only (`checkGrounding`); `uncheckable` is the common verdict for open types.
- Maths keys are verified only where the model supplied a Latin `check`; the rest are `ai_unchecked` until an admin approves, and approval changes the label, not the evidence.
- No retry or top-up per lesson; a short reply stays short.
- Figure questions are not batched.
- The batch cannot run without `AI_LIVE_MODE=true` and a model key, so this PR proves it with fakes only.
