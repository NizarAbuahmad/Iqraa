# Combined teaching styles — design

Status: revised 2026-12-04 after an educator review of the first draft. Spec
for review. No code written.

## Problem

The lesson-plan tool lets a teacher pick exactly one teaching style
(`direct` | `inquiry` | `collaborative`). The value is one index in the screen
(`styleIdx`), one string on the request (`teachingStyle`), and one key in the
server prompt (`lessonStyleKey`). Teachers who mix techniques in real lessons
(discover the idea, then consolidate it) cannot ask for that.

## Goal

A teacher can combine two styles in the two ways that are coherent as a single
lesson. One style behaves exactly as today.

## Non-goals

A per-phase picker; free combination of any styles; three styles at once;
quizzes, exams or worksheets; changing the content of the three single styles;
introduction / closure / homework / objectives / title (style-blind, as
`lessonPlanBlueprints.ts` documents).

## What the first draft got wrong

The first draft assigned each lesson phase to one style and built a combined
plan by picking fields from the three existing blueprints. That does not work:
the fields of one style depend on each other.

- Collaborative's guided phase says groups swap boards, and its independent
  phase covers «all four cards». Both need the boards and the four task cards
  that only its own main activity creates.
- Inquiry's guided phase presses on «the conjectures» and its independent phase
  asks «did our rule hold?»: both need its own main activity.
- Direct's worked example lives in its `mainActivity`; its `independentPractice`
  is solo work only.

A plan composed field by field would read coherently and be impossible to run.
So a combination is a hand-written **blend**, not a composition of fields.

## Approach

Two named blends, chosen because they follow the best-supported sequences. The
evidence claims below come from the educator review and were not re-checked
here:

- Guided discovery beats both unassisted discovery and pure explicit
  instruction (Alfieri et al., 2011 meta-analysis); students attempting a
  problem before being taught helps transfer when the teacher then consolidates
  (Kapur, productive failure).
- Cooperative learning works with positive interdependence plus individual
  accountability (Slavin; Johnson & Johnson). Brand-new material worked in
  groups with no prior teaching tends to overload working memory (Kirschner,
  Sweller & Clark), so collaboration goes after a teaching or exploring phase.

| Blend | Teacher selects | main | guided | independent (+ assessment) |
|---|---|---|---|---|
| Discover → consolidate | inquiry + direct | inquiry main, unchanged | **new**: the teacher names the rule from the groups' conjectures, then a shared example with students directing each step (direct's «we do») | direct's «you do», unchanged |
| Teach → collaborate | direct + collaborative | direct's I-do main, unchanged | **new**: groups take four different task cards on the topic just taught, then swap boards for critique (the collaborative card builder and critique wording are reused) | collaborative's individual accountability sheet, unchanged |

`materials` is the union of the two styles, deduped; `differentiation` comes
from the style that owns the independent phase. A single style owns everything,
as today.

Not offered, and why: inquiry + collaborative (no demand shown, and it is the
pair whose fields would need the most new prose); all three (no coherent phase
assignment inside one period, each style would get a thin slice).

New offline prose is the two blended guided phases, in Arabic and English. The
other fields are reused unchanged. A **dependency guard test** pins that: for
each blend, no reused field may mention something the blend never creates
(boards, the four cards, conjectures, «our rule»).

## Data

- **A blend is a new value of the existing `teachingStyle` string**:
  `discover-consolidate` (inquiry, then direct) and `teach-collaborate` (direct,
  then collaborative). There is no `teachingStyles` array. `teachingStyle` is
  already in the pool's strict key, already carried by every caller, and already
  falls back to `direct` wherever it is unknown, so a blend needs no new field.
  The cost: an older server or app serves `direct` for a blend it does not know,
  and there is no 400 for an unsupported pair (the UI cannot send one, and an
  unknown style falling back to `direct` is the repo's existing, pinned
  behaviour).
- One style: output byte-for-byte identical to today, pinned like
  `llmGeneratorPromptPin.test.ts`, so pooled artifacts stay valid.
- Pool key (`generationKey.ts`, `STRICT_ONLY_FIELDS`): nothing to add; a blend
  id is a distinct `teachingStyle` value, and a test pins that no blend shares a
  key with a single style.
- Picker state: `styleIdx` stays (for a blend, the first style's index, so every
  old route URL and saved plan opens as before); a new `styleBlend` form/route
  param carries the blend id.
- No schema change: `lib/db/src/schema` has no teaching-style column (checked).
  No native change, so no `app.json` `version` bump.

A small shared lib (`lib/lesson-style`, modelled on `lib/exam-paper`) holds the
ids, the two supported blends and `blendKey()`, so the app and the API cannot
drift; tests assert by reference that both import the same object.

## Both paths move together

- **Live:** `lessonStyleClauseAr/En` (`artifacts/api-server/src/lib/prompts.ts`)
  prints, for a blend, the whole sequence as one hand-written clause per blend
  (not assembled from the per-style rules), with the same contradiction guards.
  A blend is a new prompt version by the existing convention.
- **Offline:** the two blended blueprints in `lessonPlanBlueprints.ts`, wired
  through the same lookup as the single styles.
- **Other readers of the style:** the Ministry form's learner-role lines
  (`lesson-plan.tsx`, `ministryLearnerRoles`), `LessonPrepPanel` (second
  picker), `lessonPrep.ts`, `generatorRequests.ts`, `lessonPlanRevision.ts`,
  `chatArtifacts.ts`, `cqv/batch.ts` and `scripts/pregenerate.ts` take the blend
  (or the single style) instead of one string. The plan must check how each
  reads the style, including the Ministry form's per-style learner lines.

## UI

`SegmentedControl` becomes a multi-select `ChipGroup` in `lesson-plan.tsx`;
`LessonPrepPanel` gets the same. At least one chip stays selected. A chip that
pairs with the single ticked one joins it; **a chip that does not pair replaces
the selection**. (Disabling it would be a dead end: with only «استقصائي»
ticked, which cannot be cleared, «تعاوني» would be unreachable.) One ticked chip
shows a hint naming the two pairs that combine. With two ticked, a line shows
the actual sequence, e.g. «استقصائي ← مباشر», so the teacher sees what the
lesson will be. `summaryLine` and the footer list the selected labels. The
tapping rules live in the shared lib (`toggleChip`) and a small helper the two
screens share, so they cannot drift.

## Tests

- The supported pairs and the chip-tapping rules (`teachingStyleOf`,
  `toggleChip`); app and API import the same lib.
- Offline: both blends × ar/en through the existing style checks
  (`lessonPlanStyle`, `lessonPlanTeacherVoice`), plus the dependency guard.
- Live prompt: clause for each blend; single style unchanged (pin).
- An unknown style still falls back to `direct` (the existing test stays).
- Pool key: a blend never shares a key with a single style.
- `generatorScreens.test.ts` pins `SegmentedControl … onChange={setStyleIdx}`
  (line 617), the `durationIdx, styleIdx, …` list (609) and
  `level: styleLabels[styleIdx]` (755): update them deliberately.
- `whatsNew.test.ts` for the new entry.

## Rollout and measuring

A user-visible change, so a «ما الجديد» entry in `WHATS_NEW`
(`services/whatsNew.ts`), dated the day it merges; not a new tool, so no
`toolId`. Merging deploys the API and the web bundle; the OTA goes to `preview`
on its own and to `production` by hand.

Measuring blend use (and regenerate or «بلّغ عن مشكلة» rates per blend) would be
the signal for whether to build inquiry + collaborative later. There is no
existing lesson-plan generation analytics event to extend (searched
`services/` and `app/`), so this is a separate follow-up that needs an event
named; it is not part of this change.

## Risks and open items

- Jordanian periods are typically about 45 minutes and both blends are
  time-heavy. Check which durations the picker offers; consider a hint on the
  shortest.
- The blends' Arabic wording needs review before merge (the repo has an
  Arabic copy reviewer skill).
- Single styles have a second wording variant (`lessonPlanVariantsAr/En`).
  Collaborative's variant 1 is «one rich task, fixed roles», with no four cards
  for a blend to rely on, so **a blend always builds from variant 0**: a
  regenerate redraws only the style-blind sections.
- Grade 1–3 plans (`firstGradePlan`) and wide-scope revision plans
  (`lessonPlanRevision.ts`) have their own per-style prose and know no blend:
  they use the blend's **first** style. A known limit, recorded not fixed.
- Pool fragmentation: 5 keys instead of 3; acceptable.
- Saved plans: the workspace's reopen path spreads the saved `formState` into
  the route params, so `styleBlend` round-trips; an old saved plan has no
  `styleBlend` and opens as its single style (checked in the task review).
- Built, not as first drawn: `LessonPrepPanel` carries the same chips and
  tapping rules (shared helper) but not the hint / sequence line, which only the
  lesson-plan screen shows. A blend's «materials» is the union of the two styles'
  lists deduped by exact text, so near-duplicates («الكتاب المدرسي» and
  «الكتاب المدرسي (يُفتح بعد الاستكشاف…)») can both appear. The live clauses and
  the offline blueprints are written separately for the same two sequences and
  must be changed together.
