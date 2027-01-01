# A school manager appraises a teacher on a fixed set of criteria — design

_Status: design approved in conversation on 2026-12-29; not built. Workshop item 16 («إدارة المدرسة تقيّم المعلمين»)._

## Problem

A school manager can already follow what each teacher publishes, open a teacher's
published work, comment on it and approve it («معتمد») — see
`2026-12-04-school-manager-design.md`. That is feedback on **material**. The
workshop teachers also asked for the school's management to **evaluate the
teachers themselves**: a periodic, structured appraisal with a score, kept by the
school.

Nothing in the app records a judgement about a person today, and what the manager
reads (counts, published items) must not turn into one by accident.

## Decisions (made in conversation 2026-12-29)

| Question | Decision |
| --- | --- |
| What "evaluate" means | A **scored appraisal**: a form with fixed criteria, each rated 1–4, written by a manager about one teacher. |
| Where the criteria come from | A **starter set** proposed here, **marked as a draft for the owner to approve**. It is not the Ministry's form and no copy may say it is. |
| Does the teacher see it | **Yes, a finalised appraisal about themselves, read-only.** A draft is never visible to them. |
| Weights / totals | None. A per-criterion profile plus a plain average **for reference only**. |
| Edit after finalising | **No.** A mistake is a new appraisal that supersedes the old one; the old one stays visible to managers. |
| Push on finalising | **No** in this version. The teacher sees it next time they open «ملاحظات المدير». |
| Use of app metrics | The manager may read the teacher's activity beside the form. It **never** feeds a rating. |

## Out of scope

Rankings across teachers, school-to-school comparison, any automatic scoring from
app data, export, print, a school-wide report, trend charts, a push on finalising,
an unread count, editing after finalising, coordinator-level (subject-scoped)
appraisers, a teacher in two schools.

## 1. The form

Six criteria, rated on four levels. Both live in code as a versioned constant
(`APPRAISAL_CRITERIA_V1`), and each appraisal stores the version it was written
against, so improving the wording later never changes what an old appraisal said.

| id | Criterion (Arabic shown in the app) |
| --- | --- |
| `planning` | التخطيط والإعداد للدروس |
| `methods` | أساليب التدريس وإشراك الطلبة |
| `assessment` | التقويم والتغذية الراجعة للطلبة |
| `classroom` | إدارة الصف |
| `tools` | استخدام أدوات التطبيق ومواده في التعليم |
| `conduct` | السلوك المهني والتعاون |

Scale (stored as the integer 1–4, shown with its label and a one-line meaning):

| value | label |
| --- | --- |
| 1 | يحتاج إلى دعم كبير |
| 2 | في طور التطور |
| 3 | يحقق التوقعات |
| 4 | يتجاوز التوقعات |

A rating may carry a short plain-text note (≤ 500 characters); the appraisal ends
with one overall comment (≤ 2000). The **average** is the mean of the six ratings,
rounded to one decimal, shown as «المتوسط (للاطلاع فقط)». An appraisal can only be
finalised when **all six criteria are rated**; a draft may be partial.

The exact Arabic wording of criteria and scale labels is the part the owner must
approve before this ships; it is a constant, so changing it later is a one-file edit
that does not touch stored appraisals (they keep their version).

## 2. Who sees what

| Viewer | Draft | Final |
| --- | --- | --- |
| Manager of the teacher's school | yes | yes |
| The appraised teacher | **404** | yes, read-only |
| Any other teacher, parent, student | 404 | 404 |
| A manager of another school | 404 | 404 |
| A platform admin through normal screens | 404 | 404 |

A stranger always gets **404, never 403**, as the review routes do. The one 403 is
a manager appraising **themselves**. A teacher who has **left** the school loses
access with their membership; their appraisals stay with the school, read-only to
its managers, marked «معلم سابق». If the teacher's account is deleted,
`teacher_id` becomes null and the record stays.

## 3. Data model

One additive migration (the next free number after `0038`): no `DROP`, `RENAME`, `SET NOT NULL` or type change.

**`teacher_appraisals`**

| Column | |
| --- | --- |
| `id` | uuid pk |
| `school_id` | FK `schools`, cascade |
| `teacher_id` | FK `users`, **set null** on delete |
| `manager_id` | FK `users`, set null on delete |
| `criteria_version` | integer, `1` |
| `status` | `draft` \| `final` |
| `overall_comment` | text, nullable, ≤ 2000 |
| `finalised_at` | timestamptz, null while a draft |
| `supersedes_id` | FK `teacher_appraisals`, set null, nullable |
| `created_at`, `updated_at` | |

**`teacher_appraisal_ratings`** — `appraisal_id` (FK, cascade), `criterion` (text
id from the constant), `rating` (smallint, check 1–4), `note` (text, nullable,
≤ 500); primary key (`appraisal_id`, `criterion`).

Both tables are **DEFERRED** in `rlsCoverage.test.ts` with a hand-appended
`GRANT … TO iqraa_app` in the migration, exactly as `material_reviews` and
`review_comments` were. Reads and writes go through plain `db` and the existing
school-membership helpers (`isManagerOf`, `lockSchool`) in
`lib/schoolMembership.ts`; no new `systemDb` file is added.

An appraisal is a **frozen record once final**: every write route refuses a final
row (409). A new appraisal may name `supersedes_id`; the old row is untouched and
the manager's list shows it as superseded.

## 4. Routes (in `routes/school.ts`, logic in a new `lib/teacherAppraisals.ts`)

| Route | Who | Does |
| --- | --- | --- |
| `POST /school/:schoolId/teachers/:teacherId/appraisals` | manager | create a draft (optionally `supersedesId`) |
| `PUT /school/appraisals/:id` | manager | save ratings, notes, comment while draft |
| `POST /school/appraisals/:id/finalise` | manager | all six rated → freeze, stamp `finalised_at` |
| `GET /school/:schoolId/teachers/:teacherId/appraisals` | manager | list, newest first, drafts and finals |
| `GET /school/appraisals/:id` | manager, or the appraised teacher once final | one appraisal |
| `GET /school/appraisals/mine` | teacher | the teacher's own **final** appraisals |

`/school/appraisals/mine` and `/school/appraisals/:id` are registered so the fixed
segment is not swallowed by `:id` (the same ordering the review routes use).
Validation: `criterion` must be one of the six ids, `rating` an integer 1–4, text
fields trimmed and length-capped; anything else is a 400. Finalise is one
conditional `UPDATE … WHERE status = 'draft'`, so two concurrent finalises cannot
both report a change. The target must be a current member of the manager's school
at creation and not the manager themselves (403).

## 5. App

**Manager** — the existing `/manage-school/teacher/[id]` gains an «التقييم» section
listing that teacher's appraisals (draft/final, date, superseded marker). «تقييم
جديد» opens `/manage-school/appraisal/[id]`: six criteria, each with four rating
targets (44 pt, `aria-checked`, label and meaning beside the number), an optional
note, an overall comment, and a read-only strip of the teacher's recent activity
taken from data the manager already reads. «حفظ المسودة» and «اعتماد التقييم»;
finalising asks to confirm that the teacher will see it and that it cannot be
edited. A teacher marked «معلم سابق» opens read-only.

**Teacher** — `/manager-notes` gains a «تقييماتي» section listing finalised
appraisals about me, each opening a read-only view of the ratings, notes and
comment. No unread count (that needs a seen marker and another migration).

Pure logic (average, rating clamp, `canFinalise`, label lookup) lives in one
leaf module, `artifacts/mobile/services/teacherAppraisal.ts`, and the API keeps its
own copy of the criteria constant; a test pins the two criteria lists equal so they
cannot drift (the same two-places-move-together
trap CLAUDE.md records for activity formats). Colours come from `useColors()`;
text on a `colors.primary` fill is `primaryForeground`; the screens are not a
corner and take no `CornerThemeProvider`.

**Wording rules.** «طلبة» (never «طلاب»), no «تم التحقق», no "Iqraa", no
«منزلي». The average is never described as a grade or a ranking. Copy says «تقييم
داخلي للمدرسة», not an official or Ministry appraisal.

**«ما الجديد» and help.** One manager-only entry (`teacher-appraisal`, route
`/manage-school`, no `toolId`), dated the day it merges; one short section in the
manager guide; one help sentence for the teacher's «تقييماتي».

## 6. Tests

- **API (`teacherAppraisals.db.test.ts`)**: manager-only writes; strangers and
  other schools' managers get 404; a manager appraising themselves is 403; a draft
  is invisible to the teacher (404) and a final one is visible; finalise needs all
  six ratings (400) and then freezes (further `PUT` or finalise → 409); concurrent
  finalise reports one change; invalid `criterion`/`rating` → 400; a leaver's
  appraisals stay readable to managers and not to the teacher; deleting the teacher
  account keeps the row with `teacher_id` null; `supersedesId` must belong to the
  same school and teacher.
- **Pure (`teacherAppraisal.test.ts`)**: average rounding, clamp, `canFinalise`,
  label lookup, and the mobile/API criteria lists equal.
- **Mobile source-scan**: 44-pt targets, `aria-checked`, no `palette`, banned
  wording absent in the added copy, `whatsNew` entry shape (the existing
  `whatsNew.test.ts` covers keys and role/route).
- **Schema**: both tables classified in `rlsCoverage`; CI's migrations-match-schema
  and a fresh-database migrate pass.

## 7. Risks and known limits

- **A score about a named person is the most sensitive thing the app stores.**
  The starter criteria are a proposal; the owner must approve the wording and the
  decision that the teacher sees it before this reaches production.
- A manager can write whatever they like in a note; there is no moderation. The
  notes are plain text and never enter an AI prompt or the shared artifact pool.
- No browser check is part of the build: the form, the rating targets in RTL and
  dark mode, and phone versus desktop layout stay unverified until someone looks.
- No audit trail beyond `created_at`, `updated_at`, `finalised_at` and
  `manager_id`; a superseded appraisal is the only history of a correction.
- The app's own activity figures sit beside the form as context. A manager may
  still let them colour a rating; the app only guarantees it does not compute one.
