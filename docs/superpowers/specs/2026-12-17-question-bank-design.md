# Question bank — design

Date: 2026-12-17. Status: draft for the owner's review. Nothing here is built.

## Why

At the December 2026 teachers' workshop, two memos asked for «بنك أسئلة لكل مادة» and a third for «أسئلة صفية مناسبة».
Today no teacher can browse, save or reuse a single question:

- `saved_materials` holds a whole worksheet or quiz as one JSON blob.
- `evaluation_questions` holds structured questions, but each belongs to one exam.
- `lib/curriculum/src/bookItems.ts` holds 237 real textbook questions (117 `verified`, 120 `computed`) for 13 maths lessons.
- `GET /bank` (`routes/bank.ts`) is a catalog of source documents, not questions, and no screen uses it.

## Decisions already made with the owner

1. **Both** a ready-made bank (Iqrra supplies) and a personal bank (each teacher builds), in that order of delivery.
2. Where no verified book item exists, the ready-made bank holds **admin-approved AI questions**, labelled by how their key was established. Unreviewed AI is out.
3. A teacher's own questions are **private**. The schema reserves school-level sharing; the API refuses it for now.
4. **Approach A:** one `bank_questions` table, not two, and not a view over existing stores.

## Data model

One new table, `bank_questions`, one migration, nothing destructive.

| Column | Meaning |
| --- | --- |
| `id` | uuid |
| `owner_id` | null for a ready-made (catalog) row; a teacher's user id for their own. FK `users`, cascade |
| `visibility` | `catalog` or `private`. `school` is reserved: the API rejects it |
| `lesson_id` | knowledge-base lesson id. **Never a title** (CLAUDE.md: a title does not identify a lesson). `grade`, `subject`, `unit_id` beside it for filtering |
| `type`, `body`, `expected_answer`, `rubric`, `difficulty`, `marks`, `grading_mode` | the shapes of `evaluation_questions`, so a bank question goes into an evaluation, quiz or worksheet without conversion |
| `objective_id`, `competency_key` | optional here (a saved question may have neither) |
| `key_basis` | `verified`, `computed`, `book-key`, `admin_approved_ai`, `ai_unchecked`, `teacher`. `verified` is set only from a verifier result or a printed key, never from code (CLAUDE.md: «`verified` means the verifier confirmed it») |
| `verification` | the verifier's raw verdict, jsonb |
| `status` | `draft`, `approved`, `retired`. A teacher sees only `approved` catalog rows plus their own |
| `origin`, `origin_ref` | `book` / `ai_batch` / `saved_from_paper` / `typed`, and the book item id or saved paper id. `origin_ref` is unique per `origin` among catalog rows only (owner NULL), so a teacher can save several questions from one paper; a CHECK keeps `book` and `ai_batch` on catalog rows |
| `stem_hash` | `stemHash`: `normalizeStem` of the type's stem text, plus the canonical drawing when there is one (decided in PR 2a; not `questionStemKey`, so the API does not strip a true/false «الإجابة المقترحة» line or work-space tails — 2b strips them before it saves quiz content). Unique on (`owner_id`, `lesson_id`, `stem_hash`): a repeat save returns the existing row |
| `approved_by`, `approved_at`, `created_at`, `updated_at` | |

The 237 book items are copied in by an **idempotent seed script** as approved catalog rows, keeping their `verified` / `computed`
status. `lib/curriculum` stays the source of truth; the seed upserts by `origin_ref`.

**Access.** Row-level security: a teacher reads approved catalog rows and their own rows, and writes only their own private
rows. Catalog writes go through the admin path (`systemDb`, listed in `systemDbFiles.test.ts`). The table is classified in
`rlsCoverage.test.ts` and gets an explicit grant to `iqraa_app` (a new table gets none automatically).

## API

Under `/question-bank`, not `/bank`. Teacher routes are scoped to the prefix and to `TEACHER_ROLES`; `mountOrder.test.ts` gains a
line for it (CLAUDE.md: a router mounted without a prefix sees every request).

- `GET /question-bank/questions?lessonId&type&difficulty&scope=catalog|mine` — approved catalog rows plus the caller's own. No AI, no cost.
- `POST /question-bank/questions` — save a question from a paper the teacher generated or edited. The server rebuilds every field
  (as `parseRemedial` does) and **ignores any client-sent `key_basis`**. For maths it runs the existing verifier: `verified` only if
  it confirms, otherwise `ai_unchecked` (or `teacher` for a typed question). A verifier outage never blocks the save.
- `PATCH` / `DELETE /question-bank/questions/:id` — the caller's own rows only; delete retires.
- `POST /evaluations/:id/questions/from-bank` — copies chosen questions into an evaluation **the caller owns** (explicit ownership
  check: `writeTeacherMark` does not do it for you). The copy keeps the bank id in `ai_metadata`.
- Admin: `GET /moderation/question-bank/drafts`, `POST /moderation/question-bank/approve`, `…/retire`, beside the existing
  moderation routes. Approving sets `key_basis = admin_approved_ai`.
- `POST /question-bank/questions/:id/report` — a teacher flags a catalog question; it queues for an admin as artifact reports do.
- A student account has no route here, so a student cannot reach the generation budget.

## Teacher flow

One screen, «بنك الأسئلة»:

1. Pick the lesson with the generators' own lesson picker (`usePickedLesson`), so the lesson id is carried, not re-derived.
2. Filter by type, difficulty, and mine / ready-made. Each card shows a source badge: «من الكتاب · تم التحقق», «محسوبة», «معتمد من
   الإدارة», «لي».
3. Tick questions, then «أضف إلى تقييم», «ورقة اختبار» or «ورقة عمل». The last two reuse the quiz and worksheet export code.

«احفظ في بنكي» appears on each question in the generator results and the evaluation editor. The screen is a card on the Tools tab
(a new concept in `constants/icons.ts` `CONCEPTS`, never a literal colour) and a «من البنك» button inside the quiz, worksheet and
evaluation builders. A «ما الجديد» entry with `toolId` ships with it.

## AI batch and approval

- A batch script reuses the exam-question generator and its key checks. It drops a question the SymPy verifier contradicts, refuses
  to judge Arabic text as maths (CLAUDE.md: SymPy multiplies Arabic), and skips near-duplicates in the lesson (`stemSimilarity` > 0.85).
- Survivors are stored `draft`, `key_basis = ai_unchecked`. Nothing a teacher sees changes until approval.
- An admin screen, modelled on the lesson-explanation approval one, shows each draft, its key and the verifier's verdict. Approve and
  retire are separate from generating, as `pregenerate` is today.
- **Retiring is soft.** A copy already placed in an evaluation or saved paper is unchanged, so a published exam never changes under
  students.
- The batch is capped by `AI_BUDGET_USD`. Browsing costs nothing.

## Failure and safety

- Verifier down: maths drafts stay `draft`; a teacher's save falls back to `ai_unchecked`.
- A duplicate save returns the existing row.
- `QUESTION_BANK_ENABLED` gates the feature, off by default like the other flags.
- A question's key is not trusted because it reads fluently: before any announcement a person reads a sample of generated Arabic
  questions and their keys (CLAUDE.md).

## Tests

- RLS diff: teacher A cannot read or write teacher B's private row; no one writes a catalog row except through the admin path.
- Mount order for `/question-bank`.
- The server ignores a client-sent `key_basis`; `verified` is reachable only from a verifier result or a printed key.
- The seed is idempotent; the stem-hash unique index rejects a repeat; a retired question is invisible.
- `from-bank` checks ownership of the evaluation.
- Screen pins in the style of `generatorScreens.test.ts` (lesson id carried, no `palette`, 44-point targets, concept colour).

## Delivery, three PRs

1. Schema, migration, book-item seed, read API, RLS tests. Flag off.
2. The teacher screen: browse, «احفظ في بنكي», add to evaluation / quiz / worksheet, «ما الجديد».
   Delivered as **2a** (the write API: save, edit, retire, copy into a draft evaluation; it never calls the verifier, because the `check` is not
   stored on evaluation questions, so `verified` is only inherited from a result the paper already holds) and **2b** (the screen, the buttons, the
   concept card, «ما الجديد»). The report endpoint moves to PR 3.
3. The AI batch and the admin approval screen. Until it ships, teachers see book items plus their own saves.

## Out of scope

School or public sharing; importing a teacher's own files; question editing history; student-facing banks.

## Open items to settle while building

- Whether non-maths ready-made questions need a chemistry-specific key check beyond the admin's read. Nothing exists for it today.
- Whether a retired question should also be marked on the copies that came from it. This design says no.
