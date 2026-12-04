# A school manager sees, reviews and runs their school's teachers — design

_Status: design approved in conversation on 2026-12-04; not built._

## Problem

A headmaster (مدير المدرسة) has no way into Iqraa. Today a school is only a
name and a set of teachers who share an exam calendar (`schools`,
`users.school_id`, `GET /exam-calendar`); a platform admin assigns every
member by hand (Admin → المدارس). Everything a teacher makes — classes,
exams, homework, materials — belongs to that one teacher.

The `school_admin` role exists in code but must not be handed to a
headmaster: `/admin/users`, `/admin/usage-summary`, `/admin/signups`,
`/admin/metrics` and `/admin/ai-costs` accept it and read **the whole
platform**, not one school (checked on `main` at `c1fcb90`).

We want a headmaster to:

1. **Follow up (متابعة):** see that each teacher is active — what they publish,
   for which grades and subjects, how much they use the app.
2. **Review quality (جودة):** open the material that reached students and what
   a teacher sends for review, comment on it, and approve it (معتمد).
3. **Manage the school:** let teachers join, remove them, add co-managers.

And to **learn how**: a first-run tour and a short Arabic guide.

Out of scope for this version: student results and marks by class or school;
subject coordinators (the data allows them later); a teacher in two schools;
attachments in comments.

## Decisions (made in conversation)

| Question | Decision |
| --- | --- |
| What the manager sees of material | What reached students (published / sent), automatically, plus anything the teacher sends with «أرسل للمدير». Never drafts. |
| Feedback | Comments in both directions and an approval («معتمد»). |
| How a school starts | The platform admin creates the school and names its first manager. Teachers join with a **school code** and wait for a manager's approval. |
| What "manager" is | A **permission on a teacher account** (`school_staff` row), not a separate role or login. A manager keeps all teaching tools. |
| Scope | Managers only, full school, in v1. `school_staff.subject_ids` exists so coordinators need no migration later. |
| Architecture | **Hybrid (C):** counts read live as aggregates; published items listed live, read-only; a **frozen copy** is taken only when a review starts. |
| After a teacher leaves | Live access stops at once; reviews already made **stay with the school**, read-only, marked «معلم سابق». |
| Entry point | A Today card + a Profile row (+ desktop sidebar row). **No new tab.** |

## 1. Data model

All migrations are additive (no `DROP`/`RENAME`/`SET NOT NULL`).

**Membership stays on `users.school_id`.** It already drives the exam calendar,
so joining through the new flow also joins the calendar. One school per teacher.

**`schools` gains:** `join_code text unique` (nullable; generated when the first
manager is named) and `join_code_rotated_at timestamptz`. A manager may
regenerate the code; the old one stops working at once. No timed expiry.

**`school_staff`** — the "manages this school" permission.

| Column | |
| --- | --- |
| `school_id` | FK `schools`, cascade |
| `user_id` | FK `users`, cascade |
| `role` | text, `'manager'` only in v1 |
| `subject_ids` | jsonb, null = every subject (unused in v1) |
| `granted_by` | FK `users`, set null |
| `created_at` | |
| PK | (`school_id`, `user_id`) |

The table allows a user to manage several schools, but **in v1 a manager must be
a member of the school they manage** (`users.school_id`), so they manage one;
moving or removing a teacher from a school drops their manager row for it. The
first manager of a school is named by a
`system_admin`; a manager may add or remove other managers of **their own**
school, but not remove the last one (a school always keeps one manager, or the
platform admin must act).

**`school_join_requests`** — a request is a row here, **never a status on
membership** (the same rule as `roster_link_requests`): an unapproved teacher
has no school by construction.

| Column | |
| --- | --- |
| `id` | |
| `school_id` | FK, cascade |
| `teacher_id` | FK `users`, cascade, **unique** (one open request per teacher) |
| `created_at` | |

Approve → set `users.school_id`, delete the row, in one transaction, re-checking
the requester is still a `teacher` and the code's school still exists. Reject or
withdraw → delete the row. A teacher already in a school cannot request another
until they leave.

**`material_reviews`** — the frozen copy a review is about.

| Column | |
| --- | --- |
| `id` | |
| `school_id`, `teacher_id` | FKs; `teacher_id` set null on user delete |
| `source_kind` | `evaluation` \| `homework` \| `saved_material` \| `class_resource` \| `teaching_plan` |
| `source_id` | uuid of the original |
| `source_updated_at` | the original's `updated_at` (or `created_at`) when copied |
| `snapshot` | jsonb, the sanitised content (see §2) |
| `title`, `grade_id`, `subject_id` | for lists |
| `origin` | `teacher_sent` \| `manager_opened` |
| `teacher_note` | text, the note sent with «أرسل للمدير» |
| `status` | `pending` \| `commented` \| `approved` |
| `approved_by`, `approved_at` | |
| `created_at` | |

Sending an item again after editing it creates a **new** review; the earlier one
stays as history. A manager opening an already-reviewed published item reuses the
newest review of that source if its `source_updated_at` still matches the
original, otherwise takes a new copy.

**`review_comments`**: `id`, `review_id` (cascade), `author_id` (set null),
`body` (plain text, length-capped), `created_at`. Both the teacher and any
manager of the school may write.

**Follow-up counts are read from existing tables**: `evaluations` (published),
`homework`, `saved_materials` (shared), `class_resources`, `teaching_plans`,
`ai_generations` (by `kind`), `usage_minutes`, and `class_groups` for grades and
subjects. No new tracking. Deliberately **no "last seen"** per teacher.

## 2. Permissions and privacy

**A manager** is a teacher with a `school_staff` row. The `school_admin` role is
not assigned to anyone; a code comment says why. Narrowing or retiring it is a
separate change.

| A manager sees, for teachers of their school | A manager never sees |
| --- | --- |
| Counts per teacher per period | Any student's name, roster, marks, answers, attempts |
| Class name, grade, subject (no students) | Homework completions and submissions (incl. student photos) |
| Published exams: questions and keys | Share codes / join codes of exams, materials or classes |
| Sent homework: title, instructions, resources | Drafts, unsaved generations |
| Items shared with a class; anything sent for review | The teacher's chats and AI chat |

**A manager may:** read, comment, approve; approve or reject join requests;
remove a teacher from the school; add or remove co-managers; regenerate the
code. **A manager may not:** edit, delete or unpublish a teacher's material;
message students or parents as the teacher; touch the teacher's account
(password, email, AI budget — `passwordPolicy` already refuses non-system
admins).

**Enforcement**

- Every cross-teacher read is in **one module**, `artifacts/api-server/src/lib/schoolOversight.ts`.
  Each exported function takes the caller's id first and begins with "does the
  caller manage this teacher's school *now*?". Otherwise it answers **404**, not
  403, so a manager cannot learn that a teacher elsewhere exists.
- It is the only new entry in the `systemDb` allowlist (`systemDbFiles.test.ts`),
  because these reads cross users and would otherwise come back quietly short
  under RLS. Review reads (`material_reviews`, `review_comments`) are scoped the
  same way.
- **Snapshots are sanitised on write**, by a pure function per `source_kind`
  with a test each: drop `shareCode`, `joinCode`, audience/roster lists, attempt
  data and anything carrying a student id.
- New tables are classified in `rlsCoverage.test.ts`; no automatic grant to
  `iqraa_app`.

**Telling teachers**: the join screen lists what the manager will and won't see
before the code is entered; Profile → «مدرستي» repeats it and offers «مغادرة
المدرسة»; «أرسل للمدير» says «ستبقى نسخة لدى المدرسة». Join-screen copy:

> سيرى مدير المدرسة: عدد ما تنشره من امتحانات وواجبات، والمواد التي وصلت لطلابك، وما ترسله له للمراجعة.
> لن يرى: أسماء طلابك أو علاماتهم، ولا مسوداتك.

**Leaving**: when `users.school_id` is cleared (leave, removal, or admin move),
every live read of that teacher stops at once — the check is on current
membership, never cached. Existing reviews remain readable to the school's
managers, read-only, labelled «معلم سابق»; no new comments on them. The teacher
keeps read access to their own reviews. A manager who loses `school_staff`
loses everything immediately.

## 3. The manager's screens (`artifacts/mobile/app/school/`)

1. **`/school`** — band with the school name; «بانتظار المراجعة» (count → inbox);
   «طلبات الانضمام» with approve/reject inline (hidden when none); «المعلمون», a
   row per teacher with a one-line week summary («٢ امتحان · ٣ واجبات · ٤٠ دقيقة»).
2. **`/school/activity`** — period picker (this week / month / semester) and a
   table per teacher: subjects and grades, exams published, homework sent,
   materials shared, teaching plans, minutes. **Sorted by name**; no ranks, no
   red/green. An idle teacher shows a grey «لا نشاط في هذه الفترة».
3. **`/school/teacher/[id]`** — classes (no students), counts, the live list of
   what reached students, and their reviews. Opening a published item shows it
   read-only with «أضف ملاحظة» and «اعتماد», either of which freezes a copy
   (`manager_opened`).
4. **`/school/reviews`** — tabs: pending / with notes / approved.
5. **`/school/reviews/[id]`** — the copy, drawn with the existing viewers (exam
   paper preview, lesson plan, worksheet); the comment thread; «اعتماد». If the
   original changed after the copy: banner «عدّل المعلم هذه المادة بعد هذه النسخة»,
   and an approved item reads «اعتُمدت نسخة سابقة».
6. **`/school-settings`** (built in PR 1; not `/school/settings`, because `/school`
   is the students' and parents' «المدرسة» prefix in `services/routeGating.ts`, so
   anything under it counts as a non-teacher route) — the code (show, share to WhatsApp, regenerate), the
   managers (add/remove), remove a teacher (confirmation says what they lose).

**Entry**: a Today card shown only to managers and only when something waits
(«مدرستي: ٣ بانتظار المراجعة · طلب انضمام»); a Profile row and a desktop
sidebar row for managers. No change for a teacher who is not a manager.

**Notifications** (`await pushWithin`, never after `res.json`): a manager is
pushed for a new review or join request — at most one per school per 10
minutes, silent at night, as `lib/joinRequestNotify.ts`; a teacher is pushed when
a manager comments or approves.

Screens follow the house rules: colours from `useColors()`, `Surface`/`Band`,
icons on the `ICON` scale, a `CONCEPTS` entry for "school review" with its own
drawing if it appears as a tool, RTL first, checked on phone and desktop, light
and dark.

## 4. The teacher's side

- **Joining**: Profile → «مدرستي» → «انضم إلى مدرستك»: the visibility text, then the
  code; then «بانتظار موافقة المدير» with «إلغاء الطلب»; once approved, the school
  name and «مغادرة المدرسة».
- **«أرسل للمدير»**: in `GeneratorResultActions` and on saved materials, published
  exams and teaching plans; shown only to a teacher in a school; optional note;
  confirmation «ستبقى نسخة لدى المدرسة».
- **Feedback**: push on comment/approval; Profile → «مدرستي» → «ملاحظات المدير»
  lists every review with its status, and the teacher can reply; a small
  «معتمد» badge on the teacher's own list rows for approved items (with the
  «نسخة سابقة» wording when the item changed since).
- **«ما الجديد»**: one teacher entry (join a school, send for review) in the
  same PR that ships it, dated the merge day.

## 5. Learning to use it

- **Manager tour**: a step set in `services/tour.ts` for the first visit to
  `/school`: the Today card, the review inbox, follow-up, the school code.
  Targets registered by the owning screens (`tourTargets.test.ts`).
- **Join screen** explains itself in three lines; no tour.
- **«دليل مدير المدرسة»**: a 1–2 page Arabic guide — sharing the code, what you
  can and can't see, reviewing and approving, when a teacher leaves. Linked from
  `/school`, and published as a page that can be sent to principals before a
  school starts.
- **Platform admin**: Admin → المدارس gains «تعيين مديرًا» / «إزالة» per member.

## 6. Delivery and testing

Four PRs, each usable on its own:

1. **Schema and joining** — migrations; school code; join requests; `school_staff`;
   admin «تعيين مديرًا»; teacher join/leave screens; manager settings screen.
2. **Follow-up** — `schoolOversight` (counts, classes, published list);
   `/school`, `/school/activity`, `/school/teacher/[id]`; the Today card; the
   join-request push to managers (moved here from PR 1, so the push and the card
   that shows what waits land together).
3. **Reviews** — «أرسل للمدير», snapshots and sanitisers, inbox, review screen,
   comments, approval, notifications, the teacher's «ملاحظات المدير», «ما الجديد».
4. **Learning** — the manager tour, the guide.

**Tests** (DB tests where data crosses users):

- A manager of school A gets 404 for a teacher of school B, for a teacher who
  left, for a draft, and for a review of another school.
- No manager response contains a student id, name, mark, attempt, or any share
  or join code (assert on the serialised body).
- A pending join request grants nothing (calendar included); approval re-checks
  the requester's role; the last manager cannot be removed.
- A rotated code refuses joins.
- Staleness: edit after approval → «نسخة سابقة»; re-send → new review, old kept.
- Leaving: live reads stop; existing reviews readable to the school, read-only.
- Each sanitiser drops what §2 lists.
- `rlsCoverage`, `systemDbFiles`, `tourTargets`, `whatsNew` updated.
- e2e (PR 3): a teacher joins with the code, a manager approves, the teacher
  sends a lesson plan, the manager approves it, the teacher sees «معتمد».

## Risks

- **Trust.** If teachers feel watched they stop using the app. Mitigated by
  never showing drafts, no rankings, plain disclosure before joining, and
  leaving being one tap.
- **Cross-user reads under RLS fail quietly.** Mitigated by one module, one
  allowlist entry, and tests that assert on rows, not just statuses.
- **Snapshot size.** Exams with many questions copy as jsonb; only reviewed
  items are copied, so volume follows reviews, not activity.
- **The `school_admin` role** remains platform-wide until a separate change
  narrows or removes it; nobody should be given it meanwhile.
