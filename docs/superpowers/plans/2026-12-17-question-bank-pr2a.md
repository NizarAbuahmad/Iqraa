# Question Bank, PR 2a — Write API and From-Bank Copy — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a teacher save a question into their own bank (from one of their evaluation questions, or from content the app sends), edit and retire their own questions, and copy bank questions into a draft evaluation they own. API only; flag stays off; no UI.

**Architecture:** A pure rebuild step turns untrusted JSON into a whitelisted, type-validated question (the `parseRemedial` pattern) and a pure rule decides `key_basis` — the client never chooses it and `verified` is only ever inherited from a verifier result already stored on the teacher's own evaluation question. Writes go through the RLS-scoped `db` with an explicit owner filter. The copy route lives in `routes/evaluations.ts` beside the other question writes so it reuses `ownedEvaluation`, `withLockedDraft` and `recomputeTotalIn`.

**Tech Stack:** Express, Drizzle, `QUESTION_TYPES` registry, `node --test` with `--experimental-strip-types`, DB tests via `describeDb` / `setupTestDb` / `startServer` / `call`.

**Spec:** `docs/superpowers/specs/2026-12-17-question-bank-design.md` (API and Failure-and-safety sections). PR 2 is split here: **2a = API (this plan)**, **2b = teacher screen, «احفظ في بنكي» / «من البنك» buttons, «ما الجديد»**, **PR 3 = AI batch, admin approval, the report endpoint**. Builds on PR 1 (draft PR #1719, branch `claude/question-bank-pr1`); this branch is stacked on it.

## Global Constraints

- Never `sed -i` / `perl -pi` on source; use the Edit tool or an exact-match script that asserts its match count.
- No schema change in this PR: no migration, no change to `lib/db`.
- `verified` means a verifier confirmed it. The save route never trusts a client `key_basis`, `verification`, `status`, `visibility`, `origin`, `owner_id`, `approved_*` or `stem_hash`. A bank row is only ever `visibility='private'`, `status='approved'` (own row, immediately usable by its owner), `origin ∈ {'saved_from_paper','typed'}`.
- Not-yours and not-there are both 404; never distinguish.
- Routes stay path-scoped and behind the PR 1 guards (`/question-bank`: auth → TEACHER_ROLES → flag 404). The copy route (`POST /evaluations/:id/questions/from-bank`) must also answer 404 when `questionBankEnabled()` is false, after the evaluation router's own auth.
- The write routes use the RLS-scoped `db`, never `systemDb`; do not touch `systemDbFiles.test.ts`.
- Errors are `{ error: string, code?: string }`. Cap sizes yourself (the global body limit is 12 mb): stem/prompt ≤ 4000 chars, an option/blank/pair text ≤ 500, ≤ 12 options, ≤ 12 pairs/blanks, rubric JSON ≤ 8 KB, `lessonId` ≤ 100 chars.
- Only these types are saveable: `multiple_choice`, `true_false`, `matching`, `fill_blank`, `short_answer`, `open_ended`, `problem_solving`, `practical_task`. `read_aloud` and `dictation` → 400 `type_not_supported`.
- Rate limit: `createRateLimiter({ windowMs: 60_000, max: 60, name: "question-bank-write", key: user id })`, registered wherever `RATE_LIMITS` names are listed (read `lib/rateLimit.ts`).
- The copy keeps provenance honest: `evaluation_questions.verification` stays `null` (a bank copy makes no verifier claim); the key's basis travels in `ai_metadata` (`bankQuestionId`, `bankKeyBasis`, and for book-origin rows `generator:"book"`, `bookItemId`, `bookStatus`, citation/label fields so `previousBookItemIds` and the existing badge keep working).
- Short-answer rows keep `rubric` null in the bank; the copy builds the rubric with `buildRubric(competencyKey, marks)` (export it from `mockGenerator.ts`).
- Work in `/home/user/wt-qb-pr2a` (branch `claude/question-bank-pr2a`). Stage named paths only. Never push without the controller's say-so. Use a throwaway Postgres, `<throwaway>` (migrate it if empty: `DATABASE_URL=<throwaway> pnpm --filter @workspace/db run migrate -- --from-env`); DB tests also read `TEST_DATABASE_URL` (the same server's admin database).
- Write-up goes at the TOP of `docs/status-log.md`. No «ما الجديد» entry in this PR (flag off, no UI) — say so in the PR body.

## File Structure

| File | Responsibility |
| --- | --- |
| `artifacts/api-server/src/modules/questionBank/rebuild.ts` (new) | Pure: untrusted JSON → whitelisted saveable question, or an error |
| `artifacts/api-server/src/modules/questionBank/keyBasis.ts` (new) | Pure: which `key_basis` a save may carry; `stemText(type, body)` |
| `artifacts/api-server/src/modules/questionBank/save.ts` (new) | Save / patch / retire service over `db` |
| `artifacts/api-server/src/modules/questionBank/toEvaluation.ts` (new) | Pure: bank row → evaluation-question insert values |
| `artifacts/api-server/src/routes/questionBank.ts` (modify) | POST/PATCH/DELETE `/question-bank/questions` |
| `artifacts/api-server/src/routes/evaluations.ts` (modify) | `POST /evaluations/:id/questions/from-bank` |
| `artifacts/api-server/src/modules/assessment/mockGenerator.ts` (modify) | `export` `buildRubric` |
| `artifacts/api-server/src/lib/rateLimit.ts` (modify if it lists names) | Register `question-bank-write` |
| tests under `modules/questionBank/__tests__/` and `routes/__tests__/` | See tasks |
| `docs/status-log.md` | Top entry |

---

### Task 1: Pure rebuild of a saveable question

**Files:**
- Create: `artifacts/api-server/src/modules/questionBank/rebuild.ts`
- Test: `artifacts/api-server/src/modules/questionBank/__tests__/rebuild.test.ts`

**Interfaces:**
- Consumes: `QUESTION_TYPES` and `QuestionType` (`modules/assessment/questionTypes.ts` — read its validators, lines ~82–450, and copy the exact body/expectedAnswer shapes), `Difficulty`.
- Produces:
```ts
export const SAVEABLE_TYPES: readonly QuestionType[];
export interface RebuiltQuestion {
  type: QuestionType;
  body: Record<string, unknown>;
  expectedAnswer: Record<string, unknown>;
  rubric: Record<string, unknown> | null;
  difficulty: Difficulty;          // basic|standard|advanced, default standard
  marks: number;                   // 0 < marks <= 20, 2 decimals
}
export type RebuildResult =
  | { ok: true; value: RebuiltQuestion }
  | { ok: false; error: string; code: "type_not_supported" | "invalid_question" | "too_large" };
export function rebuildQuestion(raw: unknown): RebuildResult;
```

- [ ] **Step 1: Write the failing tests** — one table-driven test per type with a valid minimal input and the exact output expected; plus: unknown keys dropped (`{type:"short_answer", body:{prompt:"x", evil:1}, …}` → `body` is `{prompt:"x"}`); a client `visual` key stripped from body; control and bidi characters stripped from strings and strings trimmed; `read_aloud` → `type_not_supported`; oversize prompt (4001 chars) → `too_large`; MCQ with 2 options → `invalid_question` (the registry's validator message is surfaced); `marks: 0`, `-1`, `"abc"`, `21` → `invalid_question`; marks default 1; difficulty outside the set → default `standard`; `rubric` of 9 KB → `too_large`; non-object input → `invalid_question`.

- [ ] **Step 2: Run, expect FAIL** — `cd artifacts/api-server && node --experimental-strip-types --test src/modules/questionBank/__tests__/rebuild.test.ts`

- [ ] **Step 3: Implement.** For each type write a small whitelist builder that reads ONLY the documented keys (e.g. `multiple_choice`: `body {stem, multiSelect?: boolean, options: [{id, text}]}`, `expectedAnswer {optionIds: string[]}`; `true_false`: `body {statement}`, `expectedAnswer {value: boolean}`; `matching`: `body {left:[{id,text}], right:[{id,text}]}`, `expectedAnswer {pairs:[{left,right}]}`; `fill_blank`: `body {template}`, `expectedAnswer {blanks:[{accept:string[]}]}`; `short_answer`/`open_ended`: `body {prompt}`, `expectedAnswer {modelAnswer, keyConcepts?: string[]}`; `problem_solving`: add `body.scenario?`; `practical_task`: `body {prompt}`, `expectedAnswer {successCriteria: string[]}` — confirm each against the registry validators before coding, and use the registry's real key names). Clean every string with the same rules as `clean()` in `lib/remedial.ts` (read it: control/bidi stripping, trimming) but WITHOUT its quote-stripping or truncation (a question may contain quotes; reject over-length instead). Run `QUESTION_TYPES[type].validate({ type, body, expectedAnswer, rubric })` on the rebuilt value; any problem → `invalid_question` with `problems.join("; ")`. `rubric`: accept a plain JSON object only (≤ 8 KB serialised) else null.

- [ ] **Step 4: Run, expect PASS.** Then `pnpm run typecheck` at the worktree root.

- [ ] **Step 5: Commit** — `git add artifacts/api-server/src/modules/questionBank/rebuild.ts artifacts/api-server/src/modules/questionBank/__tests__/rebuild.test.ts && git commit -m "feat(question-bank): rebuild a saveable question from untrusted JSON"`

---

### Task 2: key_basis rule, stem text, and the save/patch/retire service

**Files:**
- Create: `artifacts/api-server/src/modules/questionBank/keyBasis.ts`
- Create: `artifacts/api-server/src/modules/questionBank/save.ts`
- Test: `__tests__/keyBasis.test.ts` (pure), `__tests__/save.db.test.ts` (DB; copy the bundling pattern of `seedBook.db.test.ts` only if `save.ts` cannot be imported by `node --test` because of `@workspace/db` — it probably cannot, as in PR 1; then test the service through the route in Task 3 and keep Task 2's DB coverage in the route test)

**Interfaces:**
- Consumes: `RebuiltQuestion` (Task 1); `stemHash` (`./stemHash.ts`); `bankQuestions`, `BankQuestionRow` from `@workspace/db`; `evaluationQuestions` row type.
- Produces:
```ts
// keyBasis.ts (pure, no DB import)
export function stemText(type: QuestionType, body: Record<string, unknown>): string;
// Which basis a save may carry. `verification` and `aiMetadata` come ONLY from the caller's own stored evaluation question.
export function keyBasisForSave(src:
  | { kind: "client"; origin: "typed" | "saved_from_paper" }
  | { kind: "evaluation_question"; source: "ai" | "teacher" | "ai_edited";
      verification: { verified?: unknown; code?: unknown } | null;
      aiMetadata: Record<string, unknown> | null }
): "verified" | "computed" | "ai_unchecked" | "teacher";
// save.ts
export type SaveInput =
  | { from: "evaluation_question"; evaluationQuestionId: string; lessonId: string }
  | { from: "content"; origin: "typed" | "saved_from_paper"; lessonId: string; question: RebuiltQuestion };
export type SaveResult =
  | { ok: true; created: boolean; row: BankQuestionRow }
  | { ok: false; status: 400 | 404; error: string; code: string };
export async function saveToBank(userId: string, input: SaveInput): Promise<SaveResult>;
export async function patchBankQuestion(userId: string, id: string, patch: { difficulty?: Difficulty; marks?: number; objectiveId?: string | null; competencyKey?: CompetencyKey | null }): Promise<BankQuestionRow | null>;
export async function retireBankQuestion(userId: string, id: string): Promise<boolean>;
```

Rules, all pinned by tests:
- `keyBasisForSave`: `client/typed` → `teacher`; `client/saved_from_paper` → `ai_unchecked`; `evaluation_question` with `source==="teacher"` → `teacher`; with `aiMetadata.generator==="book"` and `aiMetadata.bookStatus==="computed"` → `computed`; `verification.verified === true && verification.code === "verified"` and source `"ai"` (not `ai_edited`) → `verified`; everything else → `ai_unchecked`. Never `book-key`, `admin_approved_ai` (admin-only, PR 3).
- `stemText`: MCQ `body.stem`; true_false `body.statement`; fill_blank `body.template`; matching `left`/`right` texts joined with `|`; open types `body.prompt` (+ `scenario` for problem_solving); practical_task `body.prompt`. Same hash input for the same question regardless of how it was saved.
- `saveToBank` from an evaluation question: load it with `db` joined to the caller's own evaluation (`evaluations.teacherId = userId` explicit; 404 `not_found` otherwise — never distinguish), reject soft-deleted rows, rebuild its `type/body/expectedAnswer/rubric/difficulty/marks` with `rebuildQuestion` (an already-stored question that no longer rebuilds → 400 `invalid_question`), copy `objectiveId`/`competencyKey`, set `origin='saved_from_paper'`, `origin_ref = <evaluationQuestionId>`, `key_basis = keyBasisForSave(...)`, `verification` = `{ fromEvaluationQuestionId, evaluationVerification: <the stored verification object or null> }`. Inserted with `visibility:'private'`, `owner_id:userId`, `status:'approved'`, `stem_hash = stemHash(stemText(type, body))`.
- Duplicate (unique index `bank_questions_owner_lesson_stem_uq`, `isUniqueViolation` from `lib/pgErrors.ts`) → return the existing row with `created:false` (look it up by owner + lesson + hash).
- `patchBankQuestion`: only `difficulty`, `marks`, `objectiveId`, `competencyKey`; `UPDATE … WHERE id AND owner_id = userId AND visibility='private' AND status <> 'retired' RETURNING`; null → route 404. Content edits are NOT supported in 2a (a content edit would change the stem hash and the key's basis; teachers save a new one).
- `retireBankQuestion`: sets `status='retired'` (and `updated_at`) on the caller's own row; true/false.

- [ ] **Step 1: Failing pure tests** for `keyBasisForSave` (the table above, plus: a client can never yield `verified`; `ai_edited` with `verified:true` stored → `ai_unchecked`; unknown source → `ai_unchecked`) and `stemText` (per type, plus: same stem hash for the same question built two ways).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement `keyBasis.ts`**, then `save.ts` against the schema in `lib/db/src/schema/bankQuestions.ts` (read it; read `routes/evaluations.ts:264` `ownedEvaluation` for the ownership idiom, and `lib/pgErrors.ts`).
- [ ] **Step 4: Run pure tests, expect PASS; typecheck.** The DB-backed behaviour is covered in Task 3's route test.
- [ ] **Step 5: Commit** — `git add artifacts/api-server/src/modules/questionBank && git commit -m "feat(question-bank): key-basis rule and save/patch/retire service"`

---

### Task 3: Write routes

**Files:**
- Modify: `artifacts/api-server/src/routes/questionBank.ts`
- Modify: `artifacts/api-server/src/lib/rateLimit.ts` (only if it enumerates limiter names — read it)
- Test: `artifacts/api-server/src/routes/__tests__/questionBankWrite.db.test.ts` (new; copy the server/user/fixture helpers pattern from `questionBank.db.test.ts`)

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces (all under the existing `/question-bank` guards):
  - `POST /question-bank/questions` body either `{ evaluationQuestionId: string, lessonId: string }` or `{ lessonId, origin?: "typed"|"saved_from_paper", question: <raw> }`. 201 `{ item: BankQuestionDto, created: true }`, 200 `{ item, created: false }` for a duplicate. Any other top-level key (e.g. `key_basis`, `keyBasis`, `status`, `ownerId`) is ignored, never read.
  - `PATCH /question-bank/questions/:id` `{ difficulty?, marks?, objectiveId?, competencyKey? }` → 200 `{ item }`; nothing valid to change → 400; not yours/absent → 404.
  - `DELETE /question-bank/questions/:id` → 204; not yours/absent/already retired → 404.
  - `BankQuestionDto` is the PR 1 type from `modules/questionBank/list.ts` — import and reuse its `toDto`; export it there if it is not exported.

- [ ] **Step 1: Failing DB tests** (RLS-enforced server, flag on, teacher A and B, plus a parent): unauthenticated 401; parent 403; flag off → teacher 404; A saves from their own evaluation question (insert via SQL fixtures: evaluation + question with `source='ai'`, verification `{verified:true, code:'verified', source:'sympy'}`) → 201, row has `key_basis='verified'`, `origin='saved_from_paper'`, `visibility='private'`, `owner_id=A`; same question again → 200 `created:false`, same id; a question with `source='ai'` and no verification → `ai_unchecked`; `source='teacher'` → `teacher`; **client sending `key_basis:'verified'` / `keyBasis` / `status:'draft'` / `ownerId:B` / `visibility:'catalog'` in the body changes nothing** (assert stored values); content form `origin:'typed'` → `teacher`, `origin:'saved_from_paper'` → `ai_unchecked`, and a content form can never produce `verified`; B tries to save A's evaluation question → 404 and nothing inserted; soft-deleted evaluation question → 404; type `read_aloud` → 400 `type_not_supported`; oversize → 400; PATCH own difficulty/marks → 200 and `GET` shows it; PATCH B's row as A → 404 and unchanged (owner-pool recheck); PATCH with `{}` or invalid marks → 400; DELETE own → 204 and it disappears from `GET /question-bank/questions`; DELETE twice → second 404; DELETE a catalog row → 404 and it still exists; rate limiter exists (call 61 times quickly only if cheap, else assert registration by name).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** the three routes with try/catch, `{ error, code? }` bodies, `writeLimiter` placed after the guards. Validate `lessonId` (non-empty string ≤ 100) and `evaluationQuestionId` (uuid-shaped; reject others with 400) before touching the DB.
- [ ] **Step 4: Run the new test with `TEST_DATABASE_URL` set and with it unset (must skip cleanly); then `pnpm build && pnpm test` once without a DB; typecheck.**
- [ ] **Step 5: Commit** — `git add artifacts/api-server/src/routes/questionBank.ts artifacts/api-server/src/routes/__tests__/questionBankWrite.db.test.ts <rateLimit.ts if changed> && git commit -m "feat(question-bank): save, edit and retire routes"`

---

### Task 4: Copy bank questions into an evaluation

**Files:**
- Modify: `artifacts/api-server/src/modules/assessment/mockGenerator.ts` (add `export` to `buildRubric` — nothing else)
- Create: `artifacts/api-server/src/modules/questionBank/toEvaluation.ts`
- Modify: `artifacts/api-server/src/routes/evaluations.ts` (add one route near the other `/evaluations/:id/questions` routes)
- Test: `modules/questionBank/__tests__/toEvaluation.test.ts` (pure), `routes/__tests__/questionBankFromBank.db.test.ts` (DB)

**Interfaces:**
- Consumes: `BankQuestionRow`; `QUESTION_TYPES[t].defaultGradingMode`; `buildRubric(competency, marks)`; in the route `ownedEvaluation`, `withLockedDraft`, `recomputeTotalIn`, `MAX_QUESTIONS`.
- Produces:
```ts
// toEvaluation.ts (pure)
export interface CopyChoice { objectiveId?: string; competencyKey?: CompetencyKey }
export type CopyValues = {
  type: QuestionType; body: unknown; expectedAnswer: unknown; rubric: unknown | null;
  objectiveId: string; competencyKey: CompetencyKey; marks: string; difficulty: Difficulty;
  gradingMode: GradingMode; source: "teacher"; verification: null;
  aiMetadata: Record<string, unknown>;
};
export function bankRowToEvaluationValues(
  row: BankQuestionRow,
  evaluation: { objectiveIds: string[] },
  choice: CopyChoice,
): { ok: true; values: CopyValues } | { ok: false; code: "objective_required" | "competency_required"; error: string };
```
- Route: `POST /evaluations/:id/questions/from-bank` body `{ bankQuestionIds: string[] (1–20, uuids, de-duplicated), objectiveId?: string, competencyKey?: string }` → 201 `{ created: Question[], totalMarks: number }`.

Rules:
- Objective: `row.objectiveId` if it is in `evaluation.objectiveIds`; else `choice.objectiveId` if it is in `evaluation.objectiveIds`; else `{ok:false, code:"objective_required"}`. Competency: `row.competencyKey`, else `choice.competencyKey` (must be in `COMPETENCY_KEYS`), else `competency_required`.
- `gradingMode = QUESTION_TYPES[row.type].defaultGradingMode` (never copy the bank's `math_equivalence`).
- `rubric`: the row's if present; for `short_answer`/`open_ended`/`problem_solving` with null rubric → `buildRubric(competencyKey, marks)`.
- `aiMetadata = { ...(row.verification as object ?? {}), generator: row.origin === "book" ? "book" : "bank", bankQuestionId: row.id, bankKeyBasis: row.keyBasis }` — for a book row `row.verification` carries `bookItemId`, `bookStatus`, citation/label fields (PR 1 `fromBookItem.ts`), which keeps `previousBookItemIds` and the badge working. For a non-book row, do NOT spread `row.verification` (it holds an evaluation verification object); instead `{ generator:"bank", bankQuestionId, bankKeyBasis }`.
- `verification: null` always.
- Route: flag off → 404; `ownedEvaluation(id, req.user.id)` → 404 if not owned; status must be draft (`withLockedDraft`, 409 `no_longer_draft` as the sibling routes do); the 50-question cap (`MAX_QUESTIONS`) counts live questions + requested; all requested ids must be visible to the caller through RLS-scoped `db` (approved catalog or own, not retired) — any missing → 404 `bank_question_not_found` with nothing inserted; insert all in ONE transaction in the order requested with `orderIndex` appended after the current max; `recomputeTotalIn` after.

- [ ] **Step 1: Failing pure tests**: objective resolution order; `objective_required` when neither is in the evaluation; competency fallback; `short_answer` null rubric gets `buildRubric(...)`'s object; a book row keeps `bookItemId` and `generator:"book"`; a saved row never spreads its `verification`; `gradingMode` comes from the registry; `verification` is `null`; `source` is `"teacher"`; marks formatted `"1.00"`.
- [ ] **Step 2: Failing DB tests** (RLS-on server): A copies two catalog book questions + one own question into A's draft evaluation → 201, rows exist in the requested order after existing questions, `source='teacher'`, `ai_metadata.bankQuestionId` set, book ones carry `bookItemId`, `total_marks` equals the sum; B's evaluation → 404 and nothing inserted; published evaluation → 409; another teacher's private bank row id → 404 and **no partial insert** (assert count unchanged); duplicate ids in the request inserted once; 51st question → 400; flag off → 404; a retired bank row → 404; copying the same bank question twice is allowed (a teacher may repeat a question on purpose) and both rows exist.
- [ ] **Step 3: Run, expect FAIL.**
- [ ] **Step 4: Implement** `toEvaluation.ts`, export `buildRubric`, add the route (read `evaluations.ts:1625–1736` and `:324` first; match its error shapes, rate limiting and `try/catch`).
- [ ] **Step 5: Run unit + DB tests, `pnpm build && pnpm test` (no DB, then with DB), typecheck.**
- [ ] **Step 6: Commit** — `git add <the files above> && git commit -m "feat(question-bank): copy bank questions into a draft evaluation"`

---

### Task 5: Write-up and full checks

**Files:**
- Modify: `docs/status-log.md` (new top entry «Question bank, PR 2a — save, edit and copy API — 2026-12-17»)
- Modify: `docs/superpowers/specs/2026-12-17-question-bank-design.md` (a short «Delivery» note that PR 2 is split into 2a/2b, and that PR 2a never calls the verifier — `check` is not persisted on evaluation questions, so `verified` is inherited only from the verifier result stored on the teacher's own evaluation question)

- [ ] **Step 1:** status-log entry in the file's style: **What** (routes, rules), **Verified** (only commands actually run, with real totals), **Not verified** (no browser/mobile; no live verifier call; the Arabic of any saved question; flag still off in production; PR 1's migration/seed not yet on production so this cannot be exercised there), **Known limits** (no content edit — save a new one; the verifier is not called on save; report endpoint and admin approval are PR 3; the screen and buttons are PR 2b).
- [ ] **Step 2: Full checks, reading the real output:** `pnpm run typecheck`; `cd artifacts/api-server && pnpm build && pnpm test` once with no DB env and once with `DATABASE_URL`/`TEST_DATABASE_URL`/`RLS_TEST_DATABASE_URL`; `cd lib/db && pnpm test` with the DB env (unchanged, but the migration chain must still apply); `cd artifacts/mobile && pnpm test` (nothing changed there; it prints nothing for minutes).
- [ ] **Step 3: Hygiene:** `git diff --stat origin/claude/question-bank-pr1...HEAD` shows no `Bin N -> M` lines; `git diff … | grep -cP '\x00'` → 0; `git status` clean (`.superpowers/` is scratch).
- [ ] **Step 4: Commit** — `git add docs && git commit -m "docs: status-log entry for question bank PR 2a"`

---

## Self-review (against the spec's API / safety / test sections)

- `POST /question-bank/questions` rebuilds every field, ignores client `key_basis`, `verified` only from a verifier result (inherited from the evaluation question) → Tasks 1–3. The spec's «runs the existing verifier» is **not** done in 2a: `check` is not stored, so there is nothing to verify; ruled and recorded in the spec note (Task 5).
- Duplicate save returns the existing row → Task 2/3.
- `PATCH`/`DELETE` own rows only, delete retires → Tasks 2–3 (PATCH limited to metadata; content edits deferred, recorded).
- `POST /evaluations/:id/questions/from-bank` checks ownership of the evaluation, keeps the bank id in `ai_metadata` → Task 4.
- A student has no route → inherited from the PR 1 guard; the parent 403 test covers the guard on the new routes.
- Tests listed in the spec (client key_basis ignored; from-bank ownership; retired invisible; mount order) → Tasks 3–4; the mount-order guard is PR 1's path-scoped router, untouched.
- Not in 2a: report endpoint, admin routes, AI batch (PR 3); screen, save/«من البنك» buttons, concept, «ما الجديد», quiz/worksheet export (PR 2b).
- Names consistent across tasks: `rebuildQuestion`, `RebuiltQuestion`, `SAVEABLE_TYPES`, `stemText`, `keyBasisForSave`, `saveToBank`, `SaveInput`, `SaveResult`, `patchBankQuestion`, `retireBankQuestion`, `bankRowToEvaluationValues`, `CopyChoice`, `CopyValues`, `buildRubric`.
- Unknowns the executor must resolve by reading, not guessing: the exact registry key names per type (Task 1), whether `toDto` is exported (Task 3), whether `rateLimit.ts` enumerates limiter names (Task 3), `GradingMode` type location and `ownedEvaluation`/`withLockedDraft` signatures (Task 4).
