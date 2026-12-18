# The whole-student report (التقرير الشامل للطالب) — design

2026-12-04. **Status: design approved section by section with the owner; spec awaiting the owner's read.**
Branch: `claude/peaceful-curie-srtvl2`. No code has been written.

## Why

A teacher judges a student on more than a mark. Today Iqraa records marks well and stops there. The owner asked
for evaluation by different methods: marks, depth of understanding, and what a child learned beyond the subject
(communication, leadership and the like), side by side.

What exists today:

| Lens | State |
| --- | --- |
| Marks | Done. `attempt_results` holds a total and a score per competency (المعرفة، الفهم، التطبيق، التفكير الناقد); a level scale turns it into a band and can cap the level when one competency is weak. |
| Understanding | Partly. `GET /classes/:id/mastery` and `/students/:studentId/record` average objective scores over **all** attempts. Nothing says what a student understands *now*, per lesson. |
| Whole learner | Absent. Communication, leadership and teamwork appear only in generated lesson-plan text. Homework ticks, projects, games and practice are stored but never combined into any picture of the student. |

## Decisions taken with the owner

- **One report, three lenses, never merged into one number.** A strong student with weak teamwork must read as
  exactly that. There is no overall score or ranking.
- **Audience: teacher only in phase 1.** Release to parents and the student, with student self-assessment, is
  phase 2 and is not designed here.
- **Only the teacher rates the whole-learner skills, never the AI.** No live model is involved anywhere in this
  feature, so there is no budget or fallback exposure.
- **Five fixed skills, one four-level scale** (below). No teacher-defined skills. Option B or C (teacher-added
  skills) can be opened later once teachers are seen using the fixed list.
- **Understanding is per lesson**, with the four-competency strip on top, judged by the **latest evidence**.
- **Entry: a class grid and the student page, both editing the same rating.** The report prints as a **PDF** in
  phase 1.
- **Semester applies to the marks lens and the ratings only**, not to understanding.
- **Compute on read.** The only new stored data is what is genuinely new: ratings and a note. No snapshot and no
  background job in phase 1.

Rejected: a stored snapshot of the whole report (goes stale when a retake lands; a frozen copy belongs to the
phase 2 release step), and a pre-aggregated understanding table (a job and a second place for the numbers to
drift from the exams, for no benefit at classroom scale).

## The three lenses

### 1. التحصيل — marks

From `attempt_results`, unchanged logic: the total, the level band and the four competency scores. A competency
resting on fewer than two questions shows «غير كافٍ» instead of a percentage, as the results screen already does.

**Semester:** only the marks lens is bucketed by semester. Semester 1 runs 1 September to 31 January, semester 2
1 February to 30 June, on an attempt's `submittedAt`, computed on the **Asia/Amman calendar day** (never UTC, and
never `new Date('YYYY-MM-DD')`; see the homework due-date entry in CLAUDE.md). The two boundaries are one
constant in `lib/student-report`, so a boundary that is a week off in a given year is a one-line change. A
submission at 00:30 on 1 February Amman time is semester 2. Dates outside both ranges (July, August) fall in the
semester that just ended (semester 2).

### 2. الإتقان — understanding, per lesson

One row per lesson the student has evidence for, with the competency strip above the list.

- **Evidence** is the student's marked attempts in this class. A provisional paper is held back, as
  `finishedAttempts` already does for `/mastery`; an archived exam still counts.
- **Latest evidence wins.** Within a lesson, the latest marked attempt that asked about it sets the level. A
  failure in October followed by a mastered retake in November reads as mastered. A lesson is derived from an
  objective's `lessonId` (`getObjectiveById`), never from a title (CLAUDE.md: a title does not identify a lesson).
- **Level** comes from the existing default level scale, so «متمكّن» cannot mean one thing on the results screen
  and another here: `beginner` / `developing` / `proficient` / `advanced` (cutoffs 50 / 70 / 85 in the test
  seed; the production seed and the Arabic labels are read from `level_scales` / `level_bands`, and the spec
  implementation must confirm them before using any wording).
- **Not enough evidence** is its own state, «أدلة غير كافية», when the lesson rests on fewer than two questions.
  It is never shown as a level.
- **A `mastery_overrides` row wins** and is flagged «تجاوز المعلّم».
- **Practice and lesson games are shown as supporting counts** («٤ محاولات تدريب») and never change the level.
  They do not record objectives, so a level two kinds of evidence can move would be hard to explain to a parent.
- Each lesson row expands to its objectives and the evidence behind it («٣ أسئلة · آخر محاولة ٢٠ نوفمبر»).

### 3. المهارات — the whole learner

Five skills, each on four levels, rated by the teacher per semester:

| Key | Skill |
| --- | --- |
| `communication` | التواصل |
| `teamwork` | العمل الجماعي |
| `leadership` | القيادة والمبادرة |
| `responsibility` | تحمّل المسؤولية والالتزام |
| `creative_problem_solving` | التفكير الإبداعي وحل المشكلات |

Levels, with one fixed line of description each (wording to be read by a native speaker before any family sees
it): 1 «يحتاج إلى دعم», 2 «في تقدّم», 3 «متمكّن», 4 «متميّز».

- **Unrated is a state, not a level.** No row exists; the screen and the PDF say «لم يُقيَّم بعد». A blank is
  never filled with a default, so it cannot be mistaken for «يحتاج إلى دعم».
- **Responsibility shows an evidence hint** (homework on time out of homework set, projects handed in), computed
  on read from existing tables. It never sets the level.
- **One optional free-text note per semester**, «ملاحظة المعلّم», plain text, at most 600 characters. A rating
  alone is cold, and the note is where the teacher writes the one specific thing they saw.

## Data

Two additive tables (a migration only adds tables, so it needs no `destructive-migration: ok`):

- `student_skill_ratings`: `student_id` (a `students.id` roster row, as `homework_completions` is keyed), `class_group_id`,
  `semester` (1 or 2), `skill`, `level` (1 to 4), `rated_by` (the teacher), `created_at`, `updated_at`.
  Unique on `(student_id, class_group_id, semester, skill)`.
- `student_report_notes`: `student_id`, `class_group_id`, `semester`, `note`, `updated_by`, timestamps. Unique on
  `(student_id, class_group_id, semester)`.

`students.teacherNote` is a general note used elsewhere, so it is not reused. The skills list, the level wording
and the semester constant live in **one shared package, `lib/student-report`**, imported by the API and the app,
following `lib/exam-paper`. A skill or wording change is then a code change, not a data migration.

Both tables are classified in `rlsCoverage.test.ts` and get no automatic grant to `iqraa_app`. Access goes through
the normal RLS-scoped connection with an owner-is-the-teacher policy, plus the explicit checks below. No route
needs `systemDb`, so `systemDbFiles.test.ts` is unchanged.

## API

All routes are on the roster router under `/classes/:id/...`, so every path is scoped; none is a bare
`router.use` (CLAUDE.md, routers mounted without a path prefix).

| Route | Purpose |
| --- | --- |
| `GET /classes/:id/students/:studentId/report?semester=1\|2` | The three lenses and the note in one response. The screen and the PDF both read it. |
| `GET /classes/:id/skill-ratings?semester=` | The grid: every live student by five skills, with the responsibility hints. |
| `PUT /classes/:id/students/:studentId/skill-ratings/:skill` | Body `{ semester, level }`. `level` is 1 to 4, or `null` to return the cell to unrated (deletes the row). Idempotent upsert. |
| `PUT /classes/:id/students/:studentId/report-note` | Body `{ semester, note }`. |

**Authorization on every route, in order:** `findLiveClass(classId, teacherId)`; then the student must be a live
roster member of that class owned by this teacher (the same query `/record` uses); every refusal is the **same
404**, so "exists but not yours" cannot be told apart. Writes validate the skill against the shared list, the
level as an integer 1 to 4 or `null`, and the semester as 1 or 2; anything else is a 400.

**Computation** is pure functions in a new `artifacts/api-server/src/lib/studentReport.ts`, not in `roster.ts`:
`understandingForLessons` (the latest-evidence rule), `marksForSemester`, `responsibilityHint`. The report route
reuses the record route's loading logic through a shared module instead of copying about a hundred lines.

**Not in phase 1:** no student or parent route reads these tables, and no push or message mentions a rating.

## Screens (teacher only)

1. **A fifth class tab, «التقويم الشامل»**, as its own component (like `HomeworkTab`), because
   `classes/[id]/index.tsx` is already about 2,260 lines. Students are rows, the five skills are columns, with a
   semester switcher. Tapping a cell cycles unrated, 1, 2, 3, 4, unrated, and saves at once. A «قيّم مهارة واحدة»
   mode shows one wide column. The responsibility column carries its hint. Cells take colours from `useColors()`,
   are 44 points, carry `aria-*` state, and none is amber (amber means *now*).
2. **The student page** (`/classes/[id]/student/[studentId]`, 271 lines today) gains the three sections: التحصيل
   with the competency strip, الإتقان as expandable lesson rows, المهارات as editable rows plus the note, and a
   «تصدير PDF» button.
3. **A «ما الجديد» entry** in `services/whatsNew.ts`, dated the day it merges, because teachers will see it.

## The PDF

`buildStudentReportHTML`, a pure string builder in `services/exportHtml.ts`, using the existing `exportAsPDF`.
A4, brand lockup, student name and semester, the three lenses in the same order, the teacher's note.

- An unrated skill prints «لم يُقيَّم بعد»; the row is never dropped, so a parent can tell "not rated" from
  "left out".
- The teacher's note and every name go through `esc`; a note containing `<script>` must not become markup.
- RTL rules from `exportHtml.ts` apply: no `row-reverse` inside the already-RTL document; Arabic digits next to
  operators go through the LTR helpers in `services/mathCalc.ts`.

## Phasing

Three PRs, each shippable and each a draft:

1. `lib/student-report`, the two migrations, `lib/studentReport.ts`, the four routes. Nothing visible yet.
2. The tab, the student-page sections and the «ما الجديد» entry.
3. The PDF builder and the export button. Separate because it is the riskiest to get visually right.

## Tests

In the globs CLAUDE.md requires: api-server `src/**/__tests__/**/*.test.ts`; mobile `services/__tests__/**`.

- **Latest evidence:** failure then mastered retake reads mastered; one question gives «أدلة غير كافية»; an override
  wins and is flagged; a provisional paper is held back; an archived exam still counts.
- **Semester:** 31 Jan 23:59 and 1 Feb 00:01 Amman time fall in different semesters.
- **Ratings (`*.db.test.ts`):** a double upsert leaves one row; `level: null` deletes; a bad skill, level or
  semester is a 400; another teacher's class, an archived class, a student of another class and an archived
  student each give the identical 404.
- **RLS:** both tables classified in `rlsCoverage.test.ts`; `rlsDiff` rerun to confirm no existing path changes.
- **Constants:** a test pins that the API and the app import the package's own arrays, as `paperOrder.test.ts`
  does for `EXAM_TYPE_ORDER`.
- **Mobile pure tests:** the cell-cycling function; the PDF builder (no `row-reverse`, the unrated line present,
  the note escaped, LTR helpers on numbers); `whatsNew.test.ts` for the new entry.
- **By eye, not by test:** the grid and the student page in `pnpm run dev:mobile:web` on phone and desktop, light
  and dark, RTL (use Playwright, not the desktop Browser pane, for any modal behaviour); a generated PDF opened
  and read; the four level descriptions read by a native speaker before phase 2.

## Known risks and limits

- The Arabic level labels and descriptions have not been read by a native speaker. Teacher-only in phase 1, so
  it does not block shipping; it blocks phase 2.
- A rating is a teacher's judgment. Nothing here turns it into a number, an average or a ranking, and the design
  must not drift that way.
- The semester boundary is a constant, and a year whose terms fall differently needs a one-line change.
- The understanding lens depends on objectives having a `lessonId`. An objective without one is listed under
  «دروس أخرى» and never dropped.

## Left for phase 2 (not designed here)

- Releasing a report to parents and to the student, working like the existing results release, with a frozen
  snapshot taken at release time.
- The student's self-assessment, «مراجعة الذات», beside the teacher's rating.
- A privacy policy update (`LEGAL_VERSION`): teachers' ratings of minors become something families can see. The
  current policy text was model-written and has not been reviewed by a lawyer (STATUS.md), and this change
  should not be released to families before it is.
