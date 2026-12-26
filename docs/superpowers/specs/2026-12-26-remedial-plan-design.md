# Remedial plan per exam («خطة العلاج») — design

2026-12-26. **Status: design agreed with the owner in conversation (workshop item 17, «lesson test analysis → remedial plans»). Not built.**

## Why

After an exam is marked, the app already tells a teacher a lot, in scattered places:

- `GET /evaluations/:id/insights` gives per-objective class scores, gaps and rule-based recommendations; the results
  screen draws them in `ClassGaps` (`app/evaluations/[id]/results.tsx`, up to `MAX_CLASS_GAPS = 4` objectives).
- `distractors` (the wrong-answer tally) feeds `remedialFactsFor` → `remedialWorksheetParams`, a worksheet aimed at the
  questions the class missed — but `ClassGaps` builds it **for the worst objective only**, and the warm-up button the
  same.
- The class screen's «مجموعات الدعم» lists, per objective, the students under 60% across **all** the class's papers.

What does not exist: one place that says, **for this test**, "these objectives are weak, these students are under the
line on each, this is what to reteach, and here is the material" — and a printable version of it for the staff room.
Workshop item 17 asks for exactly that: analyse a lesson test and turn it into remedial plans.

Goal: after marking, one tap opens a **remedial plan for the exam**, assembled from what the app already computes.

## Decisions taken with the owner

- **One plan per exam**, not per student (per-student plans are a possible later addition).
- **Contents per weak objective: reteach points + a remedial worksheet + a re-check.** See "Re-check" below for what
  ships now.
- **Assemble only (approach A).** No new AI call, no new generator, no schema change, nothing stored: the plan is
  computed each time the page opens. A new AI-written reteach script is a later upgrade that would not change the screen.
- The re-check button is **PR 2**: the plan ships first with the re-check as a printed step; a follow-up builds the
  group-check creation screen and adds the button.

## Not in scope

Per-student plans; a saved or assignable plan entity (ticks, homework assignment); an AI reteach script; any change to
grading, scoring or the numbers on the results/gaps panels; results CSV export; sending the plan to families; the
group-check creation screen (PR 2).

## Math content rule

The owner's standing rule for maths: results come from the books (goals, definitions, examples, questions, drawings),
with outside material only after the book's is used. This feature **creates no maths content of its own**: the reteach
lines are the existing rule-based recommendation text plus the stems of the exam's own missed questions, and the
worksheet is the existing remedial worksheet generator, which carries its own grounding. The spec therefore inherits
that generator's grounding and must not add free-written maths. Reviewers check this.

## Design

### The screen

`app/evaluations/[id]/plan.tsx`, opened by a «خطة العلاج» button on the results screen (shown only when the exam has at
least one marked paper and at least one weak objective). A phone page built from the shared `Band`, `Surface` and
`Entrance` pieces, RTL-first, with `useLightStatusBar()` if it pays `insets.top`.

For each weak objective — the objectives under the 60% line (`STUDENT_GAP_PERCENT`), weakest first, at most **4** (the
same cap as `ClassGaps`) — one card:

1. **The gap** — objective title, lesson title, the class percent, and «n من N دون الخط».
2. **Who** — the names of the students under the line on that objective **in this exam**, weakest first, each with their
   percent. (The support groups on the class page span all the class's papers; the plan describes this test.)
3. **Reteach** — two or three short lines: the objective's rule-based recommendation text (`recommend.ts`), plus, when the
   exam has 8 or more finished papers, up to two wrong-answer lines from the tally («اختار معظمهم … والصحيح …») built by
   the same helper the worksheet uses. Under 8 papers there are no pattern lines and the card says nothing about patterns.
4. **Two buttons now:**
   - **ورقة علاجية** — `remedialWorksheetParams(objectiveId, remedialFactsFor(…), lang)` for **that** objective, falling back to
     the plain lesson worksheet (`worksheetAction`) when there are no facts, as `ClassGaps` does today.
   - **تهيئة** — the warm-up for that objective (`buildGapWarmupRequest`). The warm-up logic moves out of `ClassGaps` into a
     shared pure helper both screens call; `ClassGaps` keeps its single button, unchanged in behaviour.
5. **Re-check (text only in PR 1):** the printed plan and the card carry a fixed line «تحقق بعد التدريس: ثلاثة أسئلة قصيرة
   للمجموعة نفسها». PR 2 turns it into a button.

No weak objective: the page says the class is above the line and shows no buttons. An exam whose questions carry no
objective ids cannot produce a plan; the results-screen button is hidden.

### Export

Print (three print styles, black and white), Word, and plain text, built like the assessment-sheet exports:
`buildPlanHTML` inside `services/exportHtml.ts` (print CSS stays in one place), `services/planDocx.ts` (the `docx` module
passed in as an argument, ComplexScript size/bold on every Arabic run, `visuallyRightToLeft`), `formatPlanText`
(`services/planExport.ts` re-exports the HTML builder). Each objective is a block: title and percent, the names, the reteach
lines, the re-check line, and a bordered empty «تم» cell. Names appear on the teacher's own printout only.

### API

`GET /evaluations/:id/remedial-plan` in `routes/evaluations.ts`, under the existing evaluation guard: teacher roles, owner
check (404 for another teacher's exam, as `/insights`).

Pure core `modules/assessment/remedialPlan.ts` (rows in, plan out; the route only fetches plain rows, the same split as
`supportGroups.ts`):

- Input: the exam's objective list, its marked papers (`attemptResults.objectiveScores`, provisional counted, drafts
  excluded — the student record's rule), the students' display names.
- Class percent per objective via `aggregateClass` (marks-weighted); an objective is **weak** when its class percent is
  below 60 (the results screen's `weak` flag), so the plan's list agrees with the gaps panel. A student is **under the line** when their own marks-weighted
  percent on that objective in this exam is below 60 (`STUDENT_GAP_PERCENT`).
- Output: `{ evaluationId, paperCount, objectives: [{ objectiveId, titleAr, title, lessonId, lessonTitleAr, classPercent,
  studentsBelowGap, studentCount, students: [{ studentId, displayName, percent }] }] }`, weakest first, capped at 4.
- Zero marked papers → `objectives: []`.
- Student names are returned only to the exam's teacher. Only students on the exam's roster/class appear; an archived or
  removed roster member is excluded as everywhere else.

The reteach text is **not** returned by this endpoint: the app already holds the recommendations and the tally, so the
assembler joins them client-side (no duplicated rule logic on the server).

### App assembly

`services/remedialPlan.ts` — pure, no react-native import (loads under bare `node --test`; extensionful relative
imports). Input: the endpoint's response, the insights `recommendations`, the `distractors`, `lang`. Output: one card model
per objective (title, percent line, names, reteach lines, the two button targets, the re-check line). This is the only
place the buttons' parameters are decided; the screen and the exports only draw it.

### Registration

A «ما الجديد» entry (dated the day it merges; `toolId` omitted — it is a screen on the results flow, not a Tools-grid
tool); locale keys in `ar.ts` and `en.ts`; help keywords in `services/appHelp.ts` (pins that «خطة علاج» resolves to the
plan and that quiz/evaluations queries are not stolen); route in `app/_layout.tsx`; `mountOrder.test.ts` 401 list gets
`GET /evaluations/:id/remedial-plan`; the status-log entry. No `app.json` version bump (no native change); no schema
change; no env var; no flag (teacher-only screen behind an exam with marked papers).

### Errors and limits

- Fewer than 8 papers: reteach lines are the rule-based text only; the worksheet falls back to the lesson worksheet.
- Class archived or exam shared by link without a class: names come from the exam's attempts; the plan still works.
- The endpoint failing: the page shows the existing error pattern with a retry; the results screen is unaffected.
- Provisional marks count (as in the student record) and the page says so in one line when any paper is provisional.
- Not verified until built: a live model has never written a remedial paper (existing limit, unchanged).

### Testing

- Pure server module: empty exam, one weak objective, several, the 4 cap and ordering, ties by `objectiveId`, a student exactly
  at 60, provisional papers, a student with no marks on an objective, archived roster member.
- Route: source scan (routes cannot be imported under `node --test`) + 401 in `mountOrder.test.ts`.
- App assembler: the 8-paper boundary (pattern lines appear at 8, not at 7), fallback to the lesson worksheet, no-weak page,
  button targets per objective, English and Arabic.
- Exports: escaping of names and titles, RTL, Word table cell counts and ComplexScript sizes, ink/large print.
- Screen source-scan test in the style of the other generator/result screens; the shared `ClassGaps` warm-up refactor keeps
  its existing tests green.
- Browser check as for the assessment tool: phone and desktop, Arabic and English, light and dark, print HTML.

## PR 2 (not part of this plan's first PR)

The group-check creation screen: from a plan card (and the class page's support group), pick the objective and the named
students, generate a three-question check, call `PUT /evaluations/:id/audience`, open the review screen. The server half
(`audience.ts`, the audience rule, outcomes on the support-group cards) already exists; the `/evaluations/mini` screen the
2026-10-09 support-groups design describes is **not** on `main`. The plan page's re-check line becomes a button then.
