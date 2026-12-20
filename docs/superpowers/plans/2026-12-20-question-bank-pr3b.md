# Question bank PR 3b — teacher report flow — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher can report an approved catalog question; a `system_admin` sees the queue and approves (soft-retires the question) or dismisses.

**Architecture:** New protected table `bank_question_reports` (migration 0039), a teacher route and an admin pair of routes that mirror the artifact-report flow, a report modal on the teacher's bank screen, and a «البلاغات» tab on the admin question-bank screen.

**Tech Stack:** Express + Drizzle + Postgres RLS (api-server, `lib/db`), Expo / React Native web (mobile), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-20-question-bank-report-design.md` (read it first — it fixes every status code and field name used below).

## Global Constraints

- Everything stays behind `QUESTION_BANK_ENABLED` (off). No «ما الجديد» entry (the PR body says why).
- No `sed -i`/`perl -pi` on source; use Edit/Write. No NUL bytes; `git diff --stat` must never show `Bin N -> M bytes`.
- Stage named paths only; check `git diff --cached --stat` before each commit. Commits end with
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhZyPUHsWz7kijYcAtY`.
- Schema changes are migrations only (`pnpm --filter @workspace/db run generate`; never `push`). Never read `.env` files.
  Never write a database URL into a file.
- Routes mounted without a prefix: guards are per-route or path-scoped, never `router.use(mw)` unscoped.
- Admin routes use `systemDb` (already imported as `db` in `routes/moderation.ts`); teacher routes use the scoped `db`.
- Copy: Latin name "Iqrra"; `i18nTerminology` bans «طلاب», plain «اقرأ», "Iqraa", «رمز الصف», "please "; toasts never say «تم التحقق».
- Mobile tests live in `artifacts/mobile/services/__tests__/`, api-server tests in `src/**/__tests__/`. Relative imports
  loaded by `node --test` need an explicit `.ts` extension. Anything importing `react-native`/`expo-*` cannot be unit-tested.
- Local test env (set inline only): `DATABASE_URL` and `RLS_TEST_DATABASE_URL` = the throwaway database URL,
  `TEST_DATABASE_URL` = same server `/postgres`, `REQUIRE_DB_TESTS=true`, `OPENAI_API_KEY=dummy`.
  Start Postgres with `pg_ctlcluster 16 main start` if it is down.

---

### Task 1: Table, migration 0039, RLS classification

**Files:**
- Create: `lib/db/src/schema/bankQuestionReports.ts`
- Modify: `lib/db/src/schema/index.ts` (export it, next to `bankQuestions`)
- Create (generated, then edited): `lib/db/migrations/0039_*.sql` and `lib/db/migrations/meta/*`
- Modify: `lib/db/src/__tests__/rlsCoverage.test.ts` (`"bank_question_reports"` into `PROTECTED`)
- Create: `lib/db/src/__tests__/bankQuestionReportsRls.test.ts` (model it on `bankQuestionsRls.test.ts`)

**Interfaces:**
- Produces: `bankQuestionReports` table, types `BankQuestionReportRow`, `BankQuestionReportStatus = 'open'|'approved'|'dismissed'`, exported from `@workspace/db`.

- [ ] **Step 1: Schema file** — columns, check and indexes exactly as in the spec's *Data* section (uuid pks, FKs with the stated `onDelete`, `check("bank_question_reports_status_chk", sql`${t.status} in ('open','approved','dismissed')`)`, partial unique index `uniqueIndex("bank_question_reports_open_uq").on(t.questionId, t.reporterUserId).where(sql`${t.status} = 'open'`)`, `index(...).on(t.status, t.createdAt)`, `index(...).on(t.questionId)`). Follow `bankQuestions.ts` for imports and the `$inferSelect` type export.
- [ ] **Step 2: Generate** — `pnpm --filter @workspace/db run generate`; confirm exactly one new file `0039_*.sql` plus meta, and that `0039` is purely `CREATE TABLE`/`ALTER TABLE ADD CONSTRAINT`/`CREATE INDEX` (no DROP/RENAME).
- [ ] **Step 3: Append RLS to the generated SQL** (after the generated statements, each separated by `--> statement-breakpoint`, as 0038 does):

```sql
ALTER TABLE "bank_question_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "bank_question_reports" TO iqraa_app;--> statement-breakpoint
-- A teacher reads only their own reports; admins read and resolve through the owner connection.
CREATE POLICY "bank_question_reports_select" ON "bank_question_reports" FOR SELECT TO iqraa_app
  USING (reporter_user_id = app_uid());--> statement-breakpoint
CREATE POLICY "bank_question_reports_insert" ON "bank_question_reports" FOR INSERT TO iqraa_app
  WITH CHECK (reporter_user_id = app_uid() AND status = 'open'
              AND app_role() IN ('teacher', 'school_admin', 'system_admin'));
```

No UPDATE/DELETE policy on purpose: the app role can neither change nor delete a report.
- [ ] **Step 4: Failing-then-passing tests** — in `rlsCoverage.test.ts` add the table to `PROTECTED`. In the new RLS test (use `rlsHarness` like `bankQuestionsRls.test.ts`) assert: a teacher can insert a report for themselves and read it; cannot insert one as another user; cannot read another teacher's; cannot update or delete their own (0 rows affected); a `student` role cannot insert; a second open report for the same (question, reporter) violates the unique index while a report after the first is `approved` succeeds.
- [ ] **Step 5: Run** — `cd lib/db && pnpm test` against the throwaway DB (migrate it first with the repo's `migrate -- --from-env` flow); also `pnpm --filter @workspace/db run typecheck`. Expected: all pass, `rlsCoverage` green.
- [ ] **Step 6: Commit** — `git add` the named files only; message `feat(db): bank_question_reports table, migration 0039 and RLS`.

---

### Task 2: Teacher report route

**Files:**
- Create: `artifacts/api-server/src/modules/questionBank/report.ts`
- Create: `artifacts/api-server/src/modules/questionBank/reportBody.ts` (pure parser, no db import)
- Modify: `artifacts/api-server/src/routes/questionBank.ts` (add the route after the DELETE route)
- Modify: `artifacts/api-server/src/lib/adminNotify.ts` (add `notifyAdminsOfBankQuestionReport`)
- Create: `artifacts/api-server/src/modules/questionBank/__tests__/reportBody.test.ts`
- Create: `artifacts/api-server/src/routes/__tests__/questionBankReport.db.test.ts`
- Modify: `artifacts/api-server/src/routes/__tests__/mountOrder.test.ts` only if it lists the question-bank paths.

**Interfaces:**
- Produces: `parseReportBody(body: unknown): { ok: true; value: { reason: string } } | { ok: false; code: 'invalid_reason'; error: string }`;
  `reportBankQuestion(userId: string, questionId: string, reason: string): Promise<{ ok: false } | { ok: true; created: boolean; lessonId: string }>`.

- [ ] **Step 1: Failing unit test for `parseReportBody`** — `undefined`/`{}` → reason `""`; `{reason:'  خطأ  '}` → `"خطأ"`; 500 chars ok, 501 → `invalid_reason`; `{reason: 5}` and `{reason: ['x']}` → `invalid_reason`; a non-object body (array, string) → `invalid_reason`.
- [ ] **Step 2: Implement `reportBody.ts`** to pass it (`REASON_MAX = 500`, trim, reject non-string).
- [ ] **Step 3: Failing DB tests** (`questionBankReport.db.test.ts`, same harness as `questionBankWrite.db.test.ts`; flag on) for every teacher-side case in the spec's test plan.
- [ ] **Step 4: Implement `report.ts`** — with the scoped `db`: select the row `WHERE id = $1 AND owner_id IS NULL AND visibility = 'catalog' AND status = 'approved'` (RLS is the second wall); none → `{ ok: false }`. Then `INSERT ... ON CONFLICT DO NOTHING RETURNING id`; a returned row → `created: true`, none → `created: false` (the open report already exists; confirm it by selecting the caller's own open report, which RLS permits).
- [ ] **Step 5: Route** — `router.post("/question-bank/questions/:id/report", writeLimiter, ...)`: non-uuid → `notFound`; bad body → 400 `{error, code}`; `{ok:false}` → `notFound`; else `res.status(created ? 201 : 200).json({ reported: true, created })`; on `created`, `await notifyAdminsOfBankQuestionReport({ lessonLabel, reason }).catch(log)` — `lessonLabel` from `getLessonById(lessonId)` with the title, falling back to the id. Never include the question text.
- [ ] **Step 6: `notifyAdminsOfBankQuestionReport`** — copy the shape of `notifyAdminsOfArtifactReport` (admins' push tokens + email, never throws); title/body mention the lesson label and the reason only.
- [ ] **Step 7: Run** — `cd artifacts/api-server && pnpm build && pnpm test` with the test env; Expected: all pass (previously 4726 + new).
- [ ] **Step 8: Commit** — `feat(question-bank): a teacher reports a catalog question`.

---

### Task 3: Admin queue routes

**Files:**
- Modify: `artifacts/api-server/src/modules/questionBank/adminBody.ts` (add `parseReportsQuery`, `parseResolveBody`)
- Modify: `artifacts/api-server/src/routes/moderation.ts` (two routes after the existing question-bank routes)
- Modify: `artifacts/api-server/src/modules/questionBank/__tests__/adminBody.test.ts` (or the file that tests it today)
- Create: `artifacts/api-server/src/routes/__tests__/questionBankReportAdmin.db.test.ts`

**Interfaces:**
- Consumes: `bankQuestionReports`, `bankQuestions`, `users` from `@workspace/db`; `getLessonById` label helper already used by the drafts route.
- Produces: `GET /moderation/question-bank/reports`, `POST /moderation/question-bank/reports/:id/resolve` with the shapes in the spec's *Admin side*.

- [ ] **Step 1: Failing parser tests** — `parseReportsQuery`: default `{status:'open', limit:50, offset:0}`; `status` other than the three → error; `limit` clamps to 1..200; array/object values are errors (use the same `one()` helper as `parseDraftsQuery`). `parseResolveBody`: only `'approved'`/`'dismissed'`.
- [ ] **Step 2: Implement the parsers.**
- [ ] **Step 3: Failing DB tests** for every admin case in the spec's test plan, including: list `total` follows the filter while `openCount` is every open report; `approved` closes sibling open reports of the same question and retires it (and a second teacher's open report on it is closed as `approved`); retiring failure path is covered by asserting the transaction (simulate by resolving a report whose question row was deleted → 404/consistent, no half state); `already_resolved` → 409; non-admin teacher → 403 on both routes.
- [ ] **Step 4: Implement the routes** with `authMiddleware, requireRole(...ARTIFACT_ADMIN_ROLES)` on each route. List: join `bank_question_reports` → `bank_questions` → `users` (reporter), correlated count of open reports per question, newest first. Resolve: one `db.transaction`: lock the report row (`FOR UPDATE`), 404/409, then for `approved` `UPDATE bank_questions SET status='retired', updated_at=now() WHERE id=… AND status <> 'retired'` and `UPDATE bank_question_reports SET status='approved', resolved_at=now(), resolved_by=$admin WHERE question_id=… AND status='open'` (returns `closed`); for `dismissed` update only that row.
- [ ] **Step 5: Run** the api-server build + tests; also confirm `systemDbFiles.test.ts` still passes (no new file uses the owner connection).
- [ ] **Step 6: Commit** — `feat(question-bank): admin queue for reported questions`.

---

### Task 4: Mobile API clients, view helpers and strings

**Files:**
- Modify: `artifacts/mobile/services/questionBankApi.ts` (+ `report(id, reason?)`)
- Modify: `artifacts/mobile/services/questionBankAdmin.ts` (+ `AdminReport`, `listReports`, `resolveReport`, `reportView`)
- Modify: `artifacts/mobile/services/locales/ar.ts`, `locales/en.ts` (`qbReport*`, `qbAdminReport*`)
- Modify: `artifacts/mobile/services/__tests__/questionBankApi.test.ts`, `questionBankAdmin.test.ts`, `questionBankAdminStrings.test.ts` (add the new keys to its lists)

**Interfaces:**
- Produces: `api.report(id: string, reason?: string): Promise<{ created: boolean }>`;
  `adminApi.listReports(q: { status: 'open'|'approved'|'dismissed'; limit?: number; offset?: number }): Promise<{ items: AdminReport[]; total: number; openCount: number }>`;
  `adminApi.resolveReport(id: string, outcome: 'approved'|'dismissed'): Promise<{ retired: boolean; closed: number }>`;
  `reportView(r: AdminReport, lang: 'ar'|'en'): ReportView` reusing the draft card's stem/key/basis helpers.
- Strings (both languages, same keys): `qbReportAction`, `qbReportTitle`, `qbReportHint`, `qbReportReasonLabel`, `qbReportSend`, `qbReportCancel`, `qbReportSent`, `qbReportGone`, `qbReportFailed`, `qbAdminTabDrafts`, `qbAdminTabReports`, `qbAdminReportsEmpty`, `qbAdminReportApprove`, `qbAdminReportDismiss`, `qbAdminReportBy`, `qbAdminReportReason`, `qbAdminReportNoReason`, `qbAdminReportOpenCount`, `qbAdminReportRetired`, `qbAdminReportResolvedApproved`, `qbAdminReportResolvedDismissed`.

- [ ] **Step 1: Failing tests** — client builds `POST /question-bank/questions/<id>/report` with `{reason}` (omitted when empty), maps 201/200 to `created`, 404 to `QuestionBankError` with `status 404`; admin client builds the `GET` query string and the resolve body; `reportView` shows "no reason" text when `reason === ''`, marks `questionStatus: 'retired'`; every new key exists in both locales and the Arabic values pass the terminology bans.
- [ ] **Step 2: Implement** the client methods, types and `reportView`; add the strings (Arabic first, written by hand — no machine copy).
- [ ] **Step 3: Run** `cd artifacts/mobile && pnpm test` (prints nothing until done); `pnpm run typecheck` at the root.
- [ ] **Step 4: Commit** — `feat(question-bank): report clients and strings`.

---

### Task 5: Teacher screen — report action and modal

**Files:**
- Create: `artifacts/mobile/components/ReportQuestionModal.tsx`
- Modify: `artifacts/mobile/app/ai-tools/question-bank.tsx` (catalog rows only; near the `q.mine` branch around line 593)
- Create: `artifacts/mobile/services/questionBankReport.ts` (pure state helper: `nextReportState`, the sent-set, 404 handling) and its test `services/__tests__/questionBankReport.test.ts`

**Interfaces:**
- Consumes: `api.report` and the `qbReport*` strings from Task 4.
- Produces: `ReportQuestionModal({ visible, onClose, onSubmit(reason): Promise<void> })`.

- [ ] **Step 1: Failing test for the pure helper** — a sent id is remembered and the action disabled; a 404 yields `{ gone: true }` (screen reloads); another error keeps the modal open with the retry text; the reason is capped at 500.
- [ ] **Step 2: Implement helper, modal and the row action.** The modal wraps its body in `KeyboardSafeView`, uses `useColors()` (never `palette`), 44-point targets, `aria-*` state, `useLightStatusBar` is not needed (not a band). Reason input is multiline with a live counter; Send is disabled while busy. Never call it «تم التحقق».
- [ ] **Step 3: Run** mobile tests and root typecheck; `generatorScreens`/design tests that scan `.tsx` must stay green.
- [ ] **Step 4: Commit** — `feat(question-bank): report action on catalog rows`.

---

### Task 6: Admin screen — reports tab

**Files:**
- Modify: `artifacts/mobile/app/admin/question-bank.tsx` (top switch + reports list)
- Create: `artifacts/mobile/services/questionBankAdminReports.ts` (pure paging/seq/notice helpers; reuse `pageAfterEmptyReload`) and `services/__tests__/questionBankAdminReports.test.ts`
- Modify: `artifacts/mobile/services/__tests__/questionBankAdminScreen.test.ts` if it pins the screen's structure

**Interfaces:**
- Consumes: `adminApi.listReports`, `adminApi.resolveReport`, `reportView`.

- [ ] **Step 1: Failing tests** for the helper: a stale response (older `seq`) is ignored; resolving the last item on a non-first page steps back one page; a resolve that fails keeps the item and shows the failure notice; a partial result is announced with neutral wording.
- [ ] **Step 2: Implement** the switch «المسودات / البلاغات», the report cards (stem, key, basis chip, reason, reporter, open count, retired state) and the two actions for open reports. A 403 shows the same forbidden state the drafts tab has. Drafts tab behaviour is unchanged.
- [ ] **Step 3: Run** mobile tests and root typecheck.
- [ ] **Step 4: Commit** — `feat(question-bank): admin reports tab`.

---

### Task 7: Whole-branch verification and write-up (controller)

- [ ] Root `pnpm run typecheck`; api-server `pnpm build && pnpm test`; mobile `pnpm test`; `lib/db` tests.
- [ ] Hygiene: NUL-byte check with Python, no `Bin` lines in `git diff --stat`, no secrets.
- [ ] Real-API browser run: teacher reports → admin tab shows it → approve → the row is gone from the teacher's list; dismiss leaves it; AR/RTL, EN, light and dark.
- [ ] `docs/status-log.md`: entry «Question bank, PR 3b — teacher report flow — 2026-12-20» at the very top, above PR 3a's, with what was verified and what was not.
- [ ] Commit, then wait for the user's say-so to push.
