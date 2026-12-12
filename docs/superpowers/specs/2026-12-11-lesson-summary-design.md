# «ملخص الدرس» — a student revision tool, and a «ملخصات» library shelf

Status: implemented in this PR (see docs/status-log.md).

## Why

Parents said the current books do not talk to students in a smart way, and
asked for ملخصات in the library. The repo already has two things that point at
the answer:

- `library_resources` (staff-uploaded files and links, admin only) has no
  summaries shelf, and a PDF summary would sit in the same book register the
  parents are unhappy with.
- «شرح الدرس» (`app/curriculum/lesson-explanation.tsx`) already gives a student
  an admin-approved, card-by-card explanation of a lesson. It teaches a lesson
  the first time. Nothing helps a student revise it the night before a test.

The six summary PDFs in `g10_sources.json` are `authority: teacher` /
third-party: reference-only, never reproduced verbatim. They are not content we
can hand to students, and this design does not use them.

The decision (2026-12-11): the reader is the **student**, and the summary is a
**revision tool** — read in about two minutes, ends in self-testing, sits next
to the explanation and does not replace the book.

## What it is

A new student screen, `/curriculum/lesson-summary?lessonId=<kbl id>`, reached
from a «لخّص لي الدرس» button beside «اشرح لي الدرس» on the lesson page
(students only, same rule as the existing button). Four card groups, in order:

1. **«ما يجب أن تعرفه»** — each concept's title and its first point, at most 4.
2. **«مثال محلول»** — the problem visible; steps and answer behind a tap.
3. **«أخطاء شائعة»** — the concepts' `misconception` lines. (The student route
   deliberately strips `mistake` («اكتشف الخطأ»), `teacherNote`, `check` and
   `verification` before a student receives the artifact —
   `stripTeacherNotes` in `lib/lessonExplanation.ts` — so none of them can
   appear here.)
4. **«جرّب نفسك»** — up to 3 questions, answers behind a tap, each labelled with
   what it truly is (see *Self-test*).

Groups 1–3 are **derived** from the approved `lesson-teaching` artifact that
«شرح الدرس» already serves. There is no new AI call, no new prompt and no new
approval queue. A group with nothing usable is omitted, never drawn empty.

A **«ملخصات» tile** on the library's front row (`app/curriculum/resources.tsx`,
students only, like the «اختباراتي» tile) opens `/curriculum/summaries`, which
lists the grade's lessons by subject, marks those with an approved explanation,
and shows «قريبًا» on the rest. It is a front-row destination like the corners,
not a shelf fed by `library_resources`, and has no admin upload. (Staff can still upload any file they hold the rights to under
`document`; that path is unchanged.)

## Components

| Piece | Where | Notes |
| --- | --- | --- |
| Card builder | `artifacts/mobile/services/lessonSummaryCards.ts` | Pure, runs under bare `node --test`. Reuses `stripMarker` and `realAnswer` from `lessonExplanationCards.ts` (export them if they are not). |
| Self-test picker | `artifacts/mobile/services/lessonSelfTest.ts` | Pure. Takes the KB lesson, returns 0–3 items. |
| Screen | `artifacts/mobile/app/curriculum/lesson-summary.tsx` + `Stack.Screen` in `_layout.tsx` | Built like `lesson-explanation.tsx`: read-only, cannot start a generation, state keyed by `variantId`. |
| Button | `components/ui/LessonSummaryButton.tsx` | Same states as `LessonExplanationButton` (`checking` / `ready` / `soon`), same fetch (`getLessonExplanation`, cached). |
| Availability route | `artifacts/api-server/src/routes/studentLessonExplanation.ts` | `GET /student/lesson-explanation?lessonIds=a,b,c&language=arabic` → `{ available: string[] }`. Max 100 ids, student role (the existing `router.use("/student/lesson-explanation", …)` guard covers it; it cannot clash with `/:lessonId`, which needs a segment), one query on `ai_artifacts` with the same filters as `readApprovedExplanations` (kind `lesson-teaching`, not retired, `student_approved_at` set). |
| List screen + tile | `app/curriculum/summaries.tsx`, tile in `resources.tsx` | One availability call per 100 lessons; no per-lesson probing. |

## Self-test

The questions must come from a source whose answer is not a model's guess, and
each must say honestly what it is.

1. **Book items first** (`takeBookItem`, Grade 10 maths only today; kind
   `exercise` only. The end-of-unit test, `unit-test` and `unit-test-mcq`, is
   never drawn: its answers are printed in the teacher's guide alone, and a
   student's app does not hand them out). Cited with
   `bookCitation`. `bookStatusLabel` is the only status text: it gives a caveat
   for `computed` («الحل محسوب من نص السؤال») and for `book-key`, and nothing for
   `verified`. No screen text says «تم التحقق».
2. **Then the lesson's bank items** — through the mobile wrappers
   `takeConcreteMath` / `takeConcreteChem` (`services/ai/mathPractice.ts`,
   `chemPractice.ts`), which resolve the lesson's own subject. Labelled
   «تمرين مولَّد». **Never** labelled verified: nothing has checked them
   (CLAUDE.md, *Things that have bitten before*).
3. Fewer than 3 available → show what exists; none → omit the group.

Two traps from CLAUDE.md apply directly and the picker must not repeat them:

- **Carry the KB lesson id; never re-derive a lesson from its title.** The
  picker takes the `kbl-…` id from the route and reads the lesson record.
- **Generators branch on the subject name.** The bank is keyed by *family*
  detected from the lesson's own text. The picker passes the KB lesson itself, so
  the wrappers resolve its real subject. Maths: `takeConcreteMath` returns null
  for a lesson the bank has nothing about, and the picker then adds nothing.
  Chemistry: `takeConcreteChem` falls back to `general_chem` for any lesson, so
  the picker refuses to draw when `detectChemFamily(lessonTextBlob(…))` is
  `general_chem`.

## Data flow

```
lesson page ──▶ LessonSummaryButton ──▶ getLessonExplanation (cached, existing route)
                                         │ ok → ready · not_available → «قريبًا» · other error → ready (screen retries)
tap ──▶ lesson-summary screen ──▶ getLessonExplanation ──▶ buildSummaryCards(content)
                              └─▶ pickSelfTest(kbLesson)  ──▶ cards
library «ملخصات» tile ──▶ summaries screen ──▶ GET /student/lesson-explanation?lessonIds=… ──▶ list rows
```

## Errors

- No approved explanation: «قريبًا», same as the existing button. Not an error.
- Network failure: a retry control, same as `lesson-explanation.tsx`.
- Every group empty: say so in words; never a blank page.
- The existing «بلّغ عن مشكلة» report (`reportLessonExplanation(variantId)`)
  stays on this screen, since the content is the same artifact.

## Tests

- `lessonSummaryCards.test.ts` (inside `services/__tests__/`, or it never runs):
  each group from a real-shaped `LessonTeachingOutput`; placeholder answers
  dropped (`realAnswer`); list markers stripped without touching `-3 + 5`; a
  group with nothing usable omitted; at most 4 concepts.
- `lessonSelfTest.test.ts`: book item cites its page; a `computed` book item and
  every bank item carry no verified label; a lesson whose family is undetected
  gets no bank items; a chemistry lesson never draws maths items; same input,
  same output given a seeded `rng`.
- API: route test for the availability route (student only, ≥ 101 ids refused,
  returns only approved + non-retired rows, per-language); `mountOrder.test.ts`
  still passes; the route is scoped to its own path.
- Mobile: locale keys in both languages (`localeParity`-style existing tests);
  `generatorScreens`-style rules that apply to a new screen (no `palette`, 44-pt
  targets, `aria-*` state); `tourTargets`/`routeGating` untouched.
- Look at it in `pnpm run dev:mobile:web`: phone and desktop, light and dark,
  RTL, Arabic digits next to operators (`forceLtr` / `displayLtr`).

## Ships with

- A «ما الجديد» entry in `WHATS_NEW` (a student-visible change), dated the day it
  merges.
- A write-up at the top of `docs/status-log.md`; a `STATUS.md` line only if
  something in it stops being true.
- No schema change, so no migration. The mobile side deploys as web + OTA; the
  API route deploys with the API job.

## Limits, said plainly

- **Coverage is the ceiling.** A lesson with no approved explanation gets no
  summary. How many have one is a fact in the production database that this
  design could not read. If it is thin, filling and approving explanations
  (`pregenerate.ts`, then the moderation approve route) comes first.
- **The voice is the explanation's voice.** If parents hear «شرح الدرس» as too
  bookish, the fix is the `lesson-teaching` prompt
  (`artifacts/api-server/src/lib/lessonTeachingPrompt.ts`), and it improves both
  screens. This spec does not change that prompt.
- **Chemistry's self-test is small** (a handful of bank items per lesson) and
  Grade 10 maths is the only subject with book items.
- Evidence behind the format (self-testing, guided rather than answer-giving
  tutoring) is mixed and partly from vendor sources; it is the direction, not a
  proof. The pilot with parents is the real test.

## Out of scope

Chat or Socratic tutoring, flashcards, spaced review, a new summary prompt or
artifact kind, third-party summary PDFs, a `library_resources` category, and any
change to who may approve explanations.

## Pilot

Grade 10 maths and chemistry, five lessons that already have an approved
explanation. Put it in front of the parents who raised this, and ask what is
still wrong before widening.
