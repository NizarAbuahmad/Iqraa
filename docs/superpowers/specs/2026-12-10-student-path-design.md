# «مسارك» — a student path for Grades 5–10 (step 5)

Date: 2026-12-10. Status: design, approved in chat on 2026-12-10, awaiting review of this
written spec. Roadmap step 5 of 5 (after warm-paper tokens, the class result card and the
first-run checklist). Mockup: the «Student Path» board of the «Iqrra — Teacher Create &
Student Path» design canvas.

## What this is, in one paragraph

A Grade 5–10 student opens «المدرسة» and sees, under homework and exams, a «مسارك» card:
the next lesson to do and how many of the unit's lessons are done. One tap opens a path
screen for their subject: the unit's lessons in order, each marked done, next, locked or open.
Grades 5–9 see rounded nodes, Grade 10 the compact list from the mockup. Tapping a node opens
the existing lesson page.

## What «done» means (the decision this spec rests on)

The app records a student's progress in only two places, and neither measures reading:

1. **A teacher's quiz for the lesson, passed.** `GET /student/progress` returns
   `passedLessonIds`, `awaitingLessonIds` and `quizLessonIds`; the mastery gate and
   `services/lessonLock.ts` already decide locking from them.
2. **A best Math Corner score per maths lesson** (`math_practice_results`). Its schema says
   «Practice never feeds mastery», and that holds here.

Decided with the owner on 2026-12-10:

- A node is **done** only when its lesson is in `passedLessonIds`. Nothing else turns a node
  done and nothing else unlocks anything.
- A practice score is shown as a **separate, lighter marker** on the node
  («تدرّبت · ٨ من ١٠»). It never changes the node's state.
- A lesson with **no teacher quiz** is **open**: it can be entered and practised but is never
  «done», because nothing has checked it. It does not block the lessons after it
  (`lessonLock` already ignores it).
- Reading a lesson is not tracked. No new table, no migration.

## States

`services/studentPath.ts` (pure, no `react-native`, explicit `.ts` imports) turns a unit's
ordered lesson ids, a `MasteryProgress` and the practice scores into one state per lesson:

| State | When |
| --- | --- |
| `done` | `passedLessonIds` has it. |
| `awaiting` | `awaitingLessonIds` has it: handed in, result not released. Not passed, not failed. |
| `next` | The first quiz lesson (`quizLessonIds`) not passed. At most one per unit. |
| `locked` | `lockState(...).locked` has it (everything after the blocking lesson). |
| `open` | Anything else: a lesson with no open quiz. |

`lockState` is used as it is; the path adds no second rule. If `progress.enabled` is false
(gate off, or the request failed — `NO_PROGRESS`) every node is `open`, there is no `next`
and nothing is drawn done: **fails open, like the lock itself.** A unit with no quiz lessons
at all shows a plain list and one line, «لم يضع معلمك اختبارات لهذه الوحدة بعد».

A lesson a teacher let a student through (`masteryOverrides`) is already inside
`passedLessonIds` on the server, so it draws as done, the same as the gate treats it.

Practice scores arrive as `{ lessonId, correct, total }` and only maths lessons have one. The
marker is drawn from `correct`/`total` exactly as stored; nothing is rounded into a percent
and no threshold exists.

## API: one read, nothing else

`GET /student/math-practice` in `artifacts/api-server/src/routes/mathPractice.ts`, behind the
`requireRole("student")` guard the router already applies to `/student/math-practice`
(path-scoped, so no new router-wide middleware):

- `studentAccountsEnabled()` gate, same 403 body as the write route.
- Reads `math_practice_results` for `selfLinkedStudentIds(req.user.id)` only; no rows when
  there are none, so `{ results: [] }`.
- Two linked rows (two teachers' classes) can hold different scores for one lesson; the
  response keeps **the best ratio per lesson**, the same comparison the write uses.
- Response: `{ results: [{ lessonId, correct, total }] }`. No attempts, no dates, no other
  student's data.
- Tests: another student's rows never appear; the best of two linked rows wins; a student with
  no class gets `[]`; a parent or teacher is refused; the route is registered (the
  mount-order suite must keep passing).

The mobile side is one function in `services/studentExam.ts`'s neighbour (a new
`services/studentPractice.ts`), which returns `[]` on any failure: a failed practice read
costs the markers, never the path.

## Mobile

- **`services/studentPath.ts`** and `services/__tests__/studentPath.test.ts` (written first):
  states above; the unit's `done`/`total` count (counted over quiz lessons only, so «٣ من ٨
  دروس» never counts an unchecked lesson as pending); `pathStyle(gradeId)` → `'nodes'` for
  Grades 5–9 and `'list'` for Grade 10; `showsPathCard({ role, gradeIds })`.
- **`hooks/useStudentPath.ts`**: loads `getMyProgress()` and the practice read together, picks
  the unit, and exposes `{ ready, unit, nodes, counts, next }`. A newer load wins over an older
  one (same generation-ref guard as `school.tsx`). Nothing is exposed until both reads have
  answered or failed.
- **Which subject (amended 2026-12-10, while planning):** a student's grade picker
  (`setup-grade.tsx`) saves `gradeIds` only, so `subjectIds` is normally empty and cannot be
  the source. The subjects are those of the student's Grade 5–10 that have a visible student
  book (`SUBJECTS` filtered by `grades` and `getBooksForSubjectGrade(id, gradeId, 'student')`),
  in that order with `mathematics` first, plus a switcher when there is more than one. A
  student whose `subjectIds` is not empty sees those first.
- **Which unit:** across all of those subjects' units, the first one that holds a blocking
  lesson (a `next` or an `awaiting` quiz lesson) — so the card leads with what the student's
  teacher is waiting on, even in a subject that is not the first; with none, the first unit of
  the first subject. Switching subject re-applies the same rule inside that subject. Books and
  units come from `getBooksForSubjectGrade` / `getUnitsForBook` / `getLessonsForUnit`,
  honouring `isCurriculumBookVisible`, as `unit.tsx` does.
- **`components/school/PathCard.tsx`**: the card on «المدرسة», only for the `student` role
  with a Grade 5–10 in `gradeIds`. Hidden for parents and below Grade 5. Paints nothing until
  `ready`. `getMyProgress()` never throws: a failed read and a gate that is off both come back
  as `NO_PROGRESS`, and the two cannot be told apart. So a failed read shows the plain list,
  nothing done, no `next`, nothing locked, and the card's line is «افتح الدرس», not an error.
- **`app/student-path.tsx`** (a Stack screen, so it pays `insets.top`; `school.tsx` is a tab
  and does not): header with subject and unit, the nodes or the list, the practice markers, a
  subject switcher. A tap opens `/curriculum/lesson-detail`, including on an `awaiting` lesson (the gate's
  blocking lesson, which stays readable); only a `locked` tap uses the existing
  `masteryLockedBody` / `masteryAwaitingBody` explanation (awaiting when the blocking quiz is
  handed in) and its «اختباراتي» link.
- **Colours and shape.** The student's corner is not one of the six corner themes, so it takes
  `useColors()`; the current node wears the amber `palette.live` — and **amber means *now*,
  nothing else**, so only `next` gets it. Nodes use `RADIUS` tokens, `PressableScale`,
  `Entrance`, `useReduceMotion`; targets are at least 44 pt; state is announced with
  `aria-selected`/`aria-disabled` and an accessible label («منجز», «الدرس التالي», «مقفل»),
  never colour alone. Icons are `Ionicons` or `Glyph`, never an emoji tick.
- **Copy** goes in `services/locales/ar.ts` and `en.ts`. The words follow
  `i18nTerminology.test.ts` («الطلبة», «رمز الربط»; EN "link code"), tanwīn «ًا», the Latin
  product name «Iqrra».
- **«ما الجديد»** entry `student-path`, roles `['student']`, dated the day it merges. A
  student-only change adds no `toolId`.

## Left out, on purpose

- **«٦٨٪ جاهزية الاختبار» and «تحدّي اليوم»** from the mockup. Nothing in the app measures
  either, and the repo's rule is never to draw a number nothing computed.
- **The seed → sapling → tree level.** Dropped by the owner on 2026-12-10.
- **Grades 1–4** (the «Grades 5–10 first» scope), and **parents** (they keep «المدرسة» as it
  is; a parent's per-child view of the path is a later step).
- **Read tracking**, a new table, a streak, points or any ranking between students.
- **Subjects other than the student's own** `subjectIds`.

## Known limits (to be repeated in the PR)

- Where a teacher made no quiz for a unit, nothing is «done» there, and the screen says so.
- Chemistry has no practice marker; practice is maths only.
- A student with no class has no practice scores (they are stored per class roster row), and
  also no teacher quizzes. Such a student (`hasRosterLink === false`) never sees the card:
  «المدرسة» shows `NoClassPrompt` instead of its sections, so nothing here needs to say why.
  The plain list with «افتح الدرس» is for a student who is linked but whose progress read
  failed or whose gate is off.
- Progress is read when the screen is focused; it does not poll.
- With the gate off in an environment, or when the progress read fails, the path is a plain
  list and the student is not told which. Production runs `MASTERY_GATE=true`.

## Testing and verification

1. `studentPath.test.ts` first, watched failing: each state; gate off and `NO_PROGRESS`; a
   unit with no quiz lesson; two quiz lessons (only the first not-passed is `next`, the
   later ones `locked`); a lesson handed in (`awaiting`); a teacher override (done); practice
   marker present or absent never changing state; counts over quiz lessons; `pathStyle`
   boundaries (4, 5, 9, 10); `showsPathCard` for student, parent, teacher, Grade 4.
2. API read tests as above, against the database test setup the other `*.db.test.ts` use.
3. The existing guards: `designScale`, `i18nTerminology`, `ariaState`, `iconSystem`,
   `whatsNew`, the i18n key tests, `mountOrder`, then `pnpm run typecheck`, api-server
   `pnpm build` + `pnpm test`, mobile `pnpm test`.
4. Chromium on the built web bundle with the API stubbed: phone 390 and 360, desktop, light
   and dark, Arabic and English; a student with a next lesson, with everything passed, with no
   quizzes, with the gate off and with a failed progress read (both the plain list), a parent
   (no card), a Grade 4 student (no card), and Grade 10 (the list).
5. Not verifiable here, and to be said as such: the real API with real quizzes, an Android
   device, Safari, screen readers.
