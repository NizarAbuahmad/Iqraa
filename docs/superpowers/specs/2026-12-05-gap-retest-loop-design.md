# Gap → retest loop — design

2026-12-05. Written from `origin/main` at #1605. **Owner decisions so far:** the audience is the teacher's choice (whole class or
only students below the line), and the group check's removal was a mistake (restored in #1611). **Built:** build-order
step 1's migration and step 2 for the class audience (see the status log, «The re-check loop, part 1»). Everything else
below is still design.

## Problem

After marking, the class results screen says what the class missed (`ClassGaps`, `classInsights.ts`) and
`recommendationsFor` emits a `reassess` recommendation whose comment says why: *"Without this the loop never
closes: the gap gets taught and nothing ever checks whether the teaching worked."*

Nothing acts on it. The teacher gets two buttons, a warm-up (`buildGapWarmupRequest`) and a worksheet
(`/ai-tools/worksheet`); `reassess` is filtered out of both (`results.tsx`, `answers/[studentId].tsx`). So the loop
is teach → *(nothing)*. The teacher never learns whether the reteach worked, and the app never learns either.

**Learning principle:** formative assessment with a corrective loop (re-test after re-teaching) plus retrieval
practice. This is the mastery-learning workload teachers cannot carry by hand and AI can.

## Decisions to make (defaults proposed)

| # | Question | Proposed default |
|---|---|---|
| 1 | Retest the whole class or only students below the line? | **The teacher chooses**, per retest (owner's decision, 2026-12-05). Both options show their head-count («كل الصف · 26» / «الطلاب دون الحد · 6»). The preselection follows the rule `classInsights.ts` already states: if at least half the students sat below the line on a gap objective, preselect the class; otherwise preselect the group. A default only, one tap to switch. |
| 2 | How many objectives? | The top gaps, **max 3** (same cap as `MAX_GAP_RECOMMENDATIONS`), teacher can untick. |
| 3 | How many questions? | **6** by default (about 2 per objective), editable on the existing draft screen. |
| 4 | Minimum students sat both papers before a *class* before/after figure is shown | **5.** Below that, show the retest's own result only. Judgment, not measured. Does not apply to a group retest, which is shown per student (see Audience). |
| 5 | Chain limit | A retest can itself be retested, **2 deep**, then the card says "talk to these students" instead of offering a third paper. |
| 6 | Arabic wording of the button and the before/after card | Needs a native speaker. Placeholder: «اختبار قصير للتحقق». |

## What it is

A retest is an **ordinary evaluation** that remembers which one it follows. Everything downstream (publish,
share code, instant feedback, marking, insights, homework link, gate) is the code that exists today.

## Audience: whole class or only students below the line

**Terminology.** The teacher is the only user who sets this up. «Group» in this document, and in the old
«مجموعات الدعم», means *the students who scored under the line on an objective*. It does not mean helpers, peer
tutors or other people supporting them. Those students are the ones who sit the retest. In the app, prefer the plain
label «الطلاب دون الحد» and avoid «مجموعة».

**What already exists (read in the log and code, 2026-12-05).** An evaluation's audience is the set of student-level
rows in `evaluation_assignments`; no rows means the whole class (`modules/assessment/audience.ts`,
`lib/evaluationAudience.ts`). Every student-facing path already honours it through that one rule: the student's
exam list, the share link's roster, claim, teacher entry, the student record and the mastery gate. **Group checks
counted in class mastery like any paper.** A previous feature, «مجموعات الدعم», built exactly this on 2026-10-09
(students under 60% on an objective, a check only they can sit). **Its write side was removed on 2026-10-14**
(`PUT /evaluations/:id/audience` and the app's button), the read side and the table were kept on purpose, and the
log says not to "finish the cleanup".

**What this spec adds.** A *narrow* writer, used only when a retest is created with `audience: "below_line"`. It
does not bring back the removed endpoint, so an audience can never be edited after creation. That is deliberate and
matches the state the log left behind: no endpoint edits or clears these rows.

- **Who is in the group.** Live, non-archived members of the class whose marks on the retested objectives, **in the
  source exam**, are under `STUDENT_GAP_PERCENT` (60). This is the same data and line as the «N students below» figure
  the teacher is looking at when they tap the button. (The older support-groups view uses all marked papers in the
  class; using it instead is a one-line change if the owner prefers.)
- **The teacher can untick** members in the creation sheet. They cannot add students from outside the group, as in
  the earlier feature.
- **The write** happens in the same transaction that creates the draft: one `evaluation_assignments` row per student
  (`student_id` set, `class_group_id` null, `assigned_by` the teacher).
- **Zero students below the line** → the group option is disabled, with the reason. **Everyone below the line** →
  the same paper as "whole class", and the app says so rather than writing rows.
- A group retest is bound to its class (`classChangeAllowed` already refuses moving it elsewhere).
- Students outside the group do not see it anywhere, including the share link, so no classmate gets a «لم يقدّمه» row.

**Results for a group retest** are per student, shown to the teacher by name, as the support-groups card did: «٣ من ٤
فوق الحد الآن», each member's before and after on the retested objectives. No percentage-delta summary, because a
group of three or four is individual conversations, not a statistic. A whole-class retest keeps the class
before/after card and the minimum of decision 4.

## Data

One additive migration (next free number after `0033`):

- `evaluations.retest_of_id uuid NULL REFERENCES evaluations(id) ON DELETE SET NULL`, plus an index on it.

No new table, so no new RLS policy; the column rides the policies `evaluations` already has. Not destructive.

## API (`artifacts/api-server`)

**`POST /evaluations/:id/retest`** — owner only (`ownedEvaluation`).

Body: `{ objectiveIds?: string[], count?: number, audience?: "class" | "below_line", studentIds?: string[] }`.

- `audience` defaults to `"class"`. With `"below_line"`, `studentIds` (optional) is the teacher's unticked subset; the
  server recomputes the group itself and rejects any id outside it (400), so the client cannot widen the audience.
- `below_line` with nobody below the line → 409 `no_students_below`. The audience rows are written in the same
  transaction as the draft.

- Source must be `published` or `closed` and have finished attempts; otherwise 409.
- `objectiveIds` defaults to the class's gaps from `aggregateClass(finishedAttempts(...))`, capped at 3. Any id
  given must be one of the source's own `objectiveIds`. No gaps → 409 `no_gaps` (the app hides the button).
- Creates a **draft** copying `classGroupId`, `bookId`, `gradeId`, `subjectId`, `unitId`, `lessonId`, `language`,
  `levelScaleId`; `retestOfId = source.id`; `difficulty: "standard"`; `instantFeedback: true`.
- Assessment types are narrowed to the **self-marking** ones (multiple choice, true/false, fill in the blank,
  matching; for Grade 1 the same set `evaluationTypesForGrade` already allows). A retest that needs hand marking
  would not close the loop on its own.
- **Idempotent:** if a draft retest of this source with the same objectives **and the same audience** already
  exists, return it. A double tap must not make two papers. A draft with a different audience is a different paper.
- Returns `{ evaluation }`. It does **not** generate. The client then calls the existing
  `POST /evaluations/:id/generate`, because generation can outlast the app's 45 s timeout and the draft should
  survive a failed generation (the teacher retries from the exam screen; `claimGeneration` already guards double
  taps).

**Generation changes (`/evaluations/:id/generate`):** when `retestOfId` is set, the avoid list is the **source
paper's** question stems (`signatureLines`) and book item ids (`previousBookItemIds`), added to whatever the draft
already holds. Today the avoid list only reads the draft's own previous questions, so a fresh retest would
otherwise re-draw the items students just sat. After generation, log `overlapRatio` against the source (the
mechanism `variation.ts` already has) and use `OVERLAP_REJECT_ABOVE` as the existing retry trigger.

**`GET /evaluations/:id/insights`** gains, when the evaluation has a `retestOfId`:

```
retest: {
  sourceId, sourceTitle,
  audience: "class" | "below_line",
  paired: number,                       // students with a finished sitting on both
  objectives: [{ objectiveId, before, after, delta, belowBefore, belowAfter }],
  stillBelow: number,                   // paired students still under STUDENT_GAP_PERCENT on any retested objective
  students: [{ studentId, name, before, after, aboveLineNow }]   // only when audience is "below_line"
}
```

Computed with the same marks-weighted rule as `aggregateClass`, over **finished (non-provisional)** attempts and
only the retested objectives. A pure function, `retestComparison.ts`, next to `classInsights.ts`: no database, so it
runs under `node --test`. For `"class"`, `before`/`after` are omitted below the minimum in decision 4. For
`"below_line"`, `objectives` is omitted and `students` is returned instead (names are the teacher's own roster).

The `reassess` recommendation stays as it is; the app now acts on it.

## App (`artifacts/mobile`)

1. **`ClassGaps` (class results screen):** a primary button beside the warm-up and worksheet. It opens a small
   sheet: the objectives (ticked, max 3), and **who sits it** as two choices with head-counts, «كل الصف» and
   «الطلاب دون الحد», the second listing names with a tick each. Confirming calls `POST /retest`, then `/generate`,
   then opens the draft on the existing exam screen so the teacher reads the questions before publishing. Nothing is
   published or sent automatically.
2. **Order, in one line of helper text:** reteach (warm-up or worksheet) → retest. The existing buttons stay.
3. **Timing nudge:** the draft screen suggests an exam date a few days out (the field exists: `examDate`). A retest
   straight after the reteach measures recall of the last ten minutes, not learning; a short gap is the point.
4. **Publish path:** the existing share code, or «send as homework» (`POST /homework` with `evaluationId`, which
   already switches instant feedback on).
5. **Retest's own results screen:** a before/after card per objective, wording that says *indicative* (different
   questions, not a controlled test). If gaps remain and the chain is under the limit, the same button appears
   again.
6. `WHATS_NEW` entry (no `toolId`; it is not a new tool) and a status-log write-up, per CLAUDE.md.

## What it deliberately does not do

- No spaced re-check at 3/7/21 days and no student-facing queue. Those are the next steps once this proves
  teachers use it.
- No endpoint to edit or clear an audience after the draft exists. Wrong group? Delete the draft and make another.
- No automatic group membership: the group is a snapshot taken when the retest is created.
- No automatic publishing, no automatic notification to students or families.
- No new gate rule. A retest that covers exactly one lesson already counts toward that lesson's pass through
  `passedLessonIds` (best sitting wins); a multi-lesson retest is skipped by the same rule as any term test.
- No change to marking, the SymPy verifier path, or the AI provider routing: the retest uses the same generator,
  so its answer keys get the same checks.

## Risks

- **The before/after is confounded.** Different questions, different difficulty. Mitigation: same competency mix
  (`allocateQuestions`), `standard` difficulty, a minimum paired count, and wording that does not claim cause.
- **A model-written paper with a wrong key.** Same exposure as any generated exam. The teacher reads the draft
  before publishing. As with the drawn-figures work, **read the first live retest by eye**, keys included.
- **Duplicate drafts** from retries: handled by the idempotent create.
- **Small classes:** the minimum-paired rule hides the delta rather than showing noise.
- **Cost:** one extra generation per retest, under the existing `aiLimiter`, budget and per-user quota.
- **This brings back a path the owner removed on 2026-10-14.** The log records *what* was removed and that the
  read side must stay, but the part I read does not say *why* the group check was taken out. Confirm the reason
  before building the group option, in case it was a usability problem rather than tidying. The narrow writer above
  is built to avoid the maintenance cost the log names (rows nobody can manage), but not necessarily the reason.
- **Rows nobody can edit.** A group retest's audience is fixed at creation. If the teacher deletes the draft the
  rows cascade with the evaluation; a published one stays until the evaluation does. The 2026-10-15 decision (never
  delete old audience rows) is unaffected.
- **Naming a small group to the teacher** is fine, but the group list must never reach a student or a parent view;
  the existing exam lists already filter by audience.

## Tests

- `retestComparison.test.ts` (pure): marks-weighted, provisional excluded, unpaired students ignored, below-minimum
  suppression, an objective present on only one paper.
- A DB test for `POST /retest`: owner scope (another teacher gets 404), source not published (409), no gaps (409),
  objective not on the source (400), self-marking types only, idempotent second call, `retestOfId` set.
- Audience: `below_line` writes exactly the computed students; a `studentIds` outside the group is 400; nobody below
  the line is 409; a student outside the group does not see the exam in `/student/exams` or on the `/take/:code`
  roster; a group retest is not counted as "not sat" on a classmate's record; a deleted draft takes its rows with it.
- `retestComparison.test.ts` also covers the per-student shape for `below_line`.
- A generation test that a retest's avoid list contains the source's stems.
- Pin any new file that must use `systemDb` in `systemDbFiles.test.ts` only if one turns out to need it; none is
  expected, since everything here reads the caller's own evaluations.

## Measuring it

Three events, no student identifiers: `retest_created` (with `audience` and the head-count), `retest_published`,
`retest_compared` (with counts of objectives improved and still below). The `audience` split also answers whether
teachers prefer whole-class or group retests. The north-star for the teacher pilot becomes **teacher-weeks that contain a
full loop**: finished exam → retest created → retest finished. Check the existing PostHog helper and the
masking/consent notes in STATUS.md before adding events.

## Checked against `main` (2026-12-05)

- **`publish`** only requires at least one question, total marks above zero, and each question's own body to
  validate (`evaluations.ts`, the blockers list). A generated retest trips nothing else.
- **`previousBookItemIds`** takes any array of questions carrying `aiMetadata`, so it can read the source paper's
  questions with no signature change. `signatureLines` likewise takes plain stems.
- **There is no "self-marking types" constant.** `GENERATABLE_TYPES` only excludes `read_aloud` and `dictation`.
  The retest needs a new list (proposed: `multiple_choice`, `true_false`, `fill_blank`, `matching`, intersected with
  `evaluationTypesForGrade`). Confirm in the deterministic marker that `fill_blank` is marked without the teacher
  before including it.

## To verify before building

Not read when this was written:

- *(Resolved: whole class needs no assignment rows; an exam with no student rows is for its class. See Audience.)*
- That the share link's roster (`GET /take/:code`) and teacher entry really list only the group for a retest made by
  the new writer. The log says so for the old group checks; the test above pins it for the new ones.
- The helper used for PostHog events and its payload rules.
- `liveQuestions` in `evaluations.ts` is module-private; the retest avoid list needs the source's questions, so it
  either takes an evaluation id (it already does) or is called twice. No change expected.

## Build order

1. Migration + `retestComparison.ts` + its tests (pure, fast).
2. `POST /retest` (class audience first) + generation avoid list + DB tests.
2b. The `below_line` audience writer and its tests. Ships after the owner confirms why the group check was removed.
3. Insights `retest` block.
4. App button, before/after card, copy, `WHATS_NEW`, log entry.
5. One live pass on a real class's paper, read by eye, before telling teachers.
