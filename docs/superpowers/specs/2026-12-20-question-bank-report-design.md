# Question bank, PR 3b — a teacher reports a catalog question

Date: 2026-12-20. Builds on PR 3a (`claude/question-bank-pr3a`, #1742). The whole bank is still behind
`QUESTION_BANK_ENABLED` (off) with its Tools card hidden; this PR changes nothing a user can see until that flag flips.

## Why

An approved catalog row (a book item or an admin-approved AI item) is served to every teacher. If one is wrong, a
teacher needs a way to say so, and an admin needs a queue to act on. The pooled artifacts already work this way
(`reportVariant` → `ai_artifact_reports` → `/moderation/artifact-reports*`): **a report is a claim, not a decision**.
Filing one retires nothing; the row keeps serving until an admin resolves the report as `approved`.

## Teacher side

`POST /question-bank/questions/:id/report`, body `{ reason?: string }` — inside the existing `/question-bank` guards
(auth, `TEACHER_ROLES`, flag off → 404) and the same per-user write limiter.

- `:id` must be a uuid (else 404 `not_found`).
- The question must be visible to the caller as an **approved catalog row** (`owner_id IS NULL`, `visibility =
  'catalog'`, `status = 'approved'`). A teacher's own row, another teacher's row, a draft, a retired row and an unknown
  id are all the same 404 `not_found` — the route never says which.
- `reason`: optional string, trimmed, at most 500 characters; longer is a 400 `invalid_reason`; a non-string is a 400.
  Empty after trimming is stored as `""`.
- One **open** report per (question, reporter). A repeat returns the existing report: `200 { reported: true,
  created: false }`. A first report: `201 { reported: true, created: true }`. Neither response carries the report id
  or any other teacher's data.
- Filing a report does **not** touch `bank_questions`.
- After a first report (not a repeat, and not one an admin filed) the admins are told by push and email, best effort,
  never failing the call. It is awaited under `pushWithin` (4 s cap: Cloud Run throttles CPU after the response). The
  push has the lesson label only; the email adds the reporter's reason — never the question text, the key or the
  reporter's identity beyond what the existing artifact-report email already sends.

## Data

New table `bank_question_reports` (migration `0039`, additive — no destructive-migration acknowledgement needed):

| column | type |
| --- | --- |
| `id` | uuid pk default random |
| `question_id` | uuid not null → `bank_questions.id` on delete cascade |
| `reporter_user_id` | uuid not null → `users.id` on delete cascade |
| `reason` | text not null default `''` |
| `status` | text not null default `'open'`, check in (`open`,`approved`,`dismissed`) |
| `created_at` | timestamptz not null default now() |
| `resolved_at` | timestamptz null |
| `resolved_by` | uuid null → `users.id` on delete set null |

Indexes: partial unique `(question_id, reporter_user_id) WHERE status = 'open'` (the one-open rule is enforced by the
database, the route uses `ON CONFLICT DO NOTHING` then reads the existing row); `(status, created_at)`; `(question_id)`.

**RLS: protected** (moved to `PROTECTED` in `rlsCoverage.test.ts`). `iqraa_app` gets SELECT/INSERT/UPDATE/DELETE as
the coverage test demands of every protected table, but the policies are only:
- SELECT: `reporter_user_id = app_uid()` — a teacher sees only their own reports (the open-report lookup).
- INSERT: `reporter_user_id = app_uid() AND status = 'open' AND app_role() IN ('teacher','school_admin','system_admin')`.
No UPDATE or DELETE policy, so the app role can neither change nor delete a report. Admin reads and resolves go through
`systemDb` (the admin routes in `moderation.ts` already use it). The teacher route uses the scoped `db`.

## Admin side

Both in `routes/moderation.ts`, `system_admin` only, per-route guards (never router-wide — see CLAUDE.md on
prefix-less routers).

`GET /moderation/question-bank/reports?status=open|approved|dismissed&limit=&offset=` (default `open`, limit ≤ 200,
default 50). Newest first. Each item: `id`, `status`, `createdAt`, `reason`, `reporterName`, `openCount` (open
reports on that question, whatever the filter), and the question: `questionId`, `lessonId`, `lessonLabel` (read from
the catalog by id, as the drafts list does), `type`, `body`, `expectedAnswer`, `keyBasis`, `verification`, `origin`,
`questionStatus` (`approved`/`retired`). Response `{ items, total, openCount }` where `openCount` is every open report.

`POST /moderation/question-bank/reports/:id/resolve`, body `{ outcome: 'approved' | 'dismissed' }`.
- 400 for a bad outcome, 404 for an unknown/non-uuid id.
- `dismissed`: closes that one report only (`status`, `resolved_at`, `resolved_by`); the question is untouched.
- `approved`: soft-retires the question (`status = 'retired'`, same as 3a's retire — the stem keeps its unique-index
  slot, so a later batch cannot regenerate it) **and** closes every open report on that question as `approved` in one
  transaction. A question already retired still closes the reports (nothing left to retire). If the retire fails the
  transaction rolls back, the route answers 500 and the report stays open.
- Resolving an already-resolved report: 409 `already_resolved`, nothing changes (a double tap must not flip a
  dismissed report to approved).
- Response `{ report: { id, status }, retired: boolean, closed: number }`.

## Mobile

- `services/questionBankApi.ts`: `report(id, reason?)` → `{ created: boolean }`; 404 → `QuestionBankError` as the other calls.
- `app/ai-tools/question-bank.tsx`: a catalog row (`!q.mine`) gets «بلّغ عن مشكلة». It opens a small modal
  (`components/ReportQuestionModal.tsx`, wrapped in `KeyboardSafeView` because it holds a text input) with an optional
  reason (500 max, counter), «أرسل البلاغ» / «إلغاء». On success the row shows «تم إرسال بلاغك» and the action is
  disabled for the rest of the visit (kept in a per-screen set, never persisted); a 404 shows «لم يعد هذا السؤال
  متاحًا» and reloads the list; any other failure keeps the modal open with a retry notice. Copy never says «تم التحقق».
- `services/questionBankAdmin.ts`: `listReports`, `resolveReport`, `ReportView`, `reportView(r, lang)`.
- `app/admin/question-bank.tsx`: a top switch «المسودات / البلاغات». The reports tab lists reports with the question
  card (stem, key, how it was established — reusing 3a's view helpers), the reporter's reason and name, and, for an open
  report, «اسحب السؤال من البنك» (approve; a destructive confirm, «سحب السؤال من البنك», comes first) / «أغلق البلاغ»
  (dismiss). Same paging, stale-response `seq` guard and
  `pageAfterEmptyReload` step-back as the drafts tab. The dashboard tile's count stays drafts-only (unchanged).
  The admin push carries the lesson label only (the teacher's reason is in the email, never on a lock screen), is not
  sent when the reporter is a `system_admin`, and opens the screen with `?tab=reports`
  (`data.screen: "question-bank-reports"`); any other `tab` value opens the drafts tab. The reports tab's load failure
  has its own string, `qbAdminReportsLoadFailed`.
- Strings in `locales/ar.ts` and `en.ts`: `qbReport*` (teacher) and `qbAdminReport*` (admin); the existing
  `i18nTerminology` bans apply (no «طلاب», no plain «اقرأ», no «رمز الصف», no "please ").
- Arabic digits only at display time; maths in the stem is shown as the bank already shows it.

## Out of scope (stated, not forgotten)

Telling the reporter the outcome; auto-retiring after N reports; reporting a teacher's own rows; a «ما الجديد» entry
(the feature is hidden behind the off flag — the enabling PR adds it).

## Known limits to record

An approved report retires the question for everyone, including teachers who already put it in a saved paper (their
paper is unchanged; only the bank stops serving it). A retired book row can be re-approved only by hand in the
database — there is no un-retire route, as in 3a.

## Test plan

- DB tests (`questionBankReport.db.test.ts`): report creates then repeats; own/other-teacher/draft/retired/unknown →
  404; reason too long/non-string → 400; question untouched after a report; two teachers → two reports; flag off →
  404; non-teacher → 403; a teacher cannot read or change another's report (RLS); admin list shape and filters;
  resolve approved retires + closes siblings atomically; resolve dismissed leaves the question; already resolved →
  409; non-admin → 403 on both admin routes.
- `rlsCoverage` classification, `systemDbFiles` pin unchanged unless a new systemDb file appears,
  `mountOrder` still passes.
- Mobile unit tests for the API client, the admin view/helpers, string parity (en/ar keys), and a screen test in the
  style of `questionBankAdminScreen.test.ts`.
- Browser check against the real API: report from a teacher, see it in the admin tab, approve, confirm the row is gone
  from the teacher's list; AR/RTL and EN; light and dark.
