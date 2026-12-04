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

- New `teachingStyles: LessonStyleId[]` on the request: one style, or one of the
  two supported pairs, in either order. The blend is identified by the pair, not
  by click order. An unsupported pair or three styles is a 400: the UI never
  sends it, so silently falling back would hide a bug. An empty or absent value
  falls back to `teachingStyle`, then `direct`.
- `teachingStyle` stays for older clients and equals the first style of the
  blend's sequence (inquiry, or direct). An older server therefore serves the
  single style, not a broken plan.
- One style: output byte-for-byte identical to today, pinned like
  `llmGeneratorPromptPin.test.ts`, so pooled artifacts stay valid.
- Pool key (`generationKey.ts`, `STRICT_ONLY_FIELDS`): a blend adds one
  canonical value; a single style adds nothing.
- Picker state: `styleIdx` stays; a new `styleSet` form/route param carries the
  second style. Positions are appended, never inserted.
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
`LessonPrepPanel` gets the same. At least one chip stays selected; a chip that
would make an unsupported pair is not selectable and says why. Under the chips,
a line shows the actual sequence, e.g. «استقصائي ← مباشر», so the teacher sees
what the lesson will be. `summaryLine` and the footer list the selected labels.
The plan must confirm the existing `ChipGroup` supports a disabled chip; if it
does not, that is a small addition to the component, not a new one.

## Tests

- `blendKey` and the supported pairs; app and API import the same object.
- Offline: both blends × ar/en through the existing style checks
  (`lessonPlanStyle`, `lessonPlanTeacherVoice`), plus the dependency guard.
- Live prompt: clause for each blend; single style unchanged (pin).
- API validation: unsupported pair and three styles are 400; fallback chain.
- Pool key: a blend never hits a single-style artifact; order-independent.
- `generatorScreens.test.ts` pins `SegmentedControl … onChange={setStyleIdx}`
  (line 617), the `durationIdx, styleIdx, …` list (609) and
  `level: styleLabels[styleIdx]` (755): update them deliberately.
- `whatsNew.test.ts` for the new entry.

## Rollout and measuring

A user-visible change, so a «ما الجديد» entry in `WHATS_NEW`
(`services/whatsNew.ts`), dated the day it merges; not a new tool, so no
`toolId`. Merging deploys the API and the web bundle; the OTA goes to `preview`
on its own and to `production` by hand.

Add the blend key to the existing generation analytics so blend use, and
regenerate or «بلّغ عن مشكلة» rates per blend, can be read. That is the signal
for whether to build inquiry + collaborative later. The plan must name the event
it extends.

## Risks and open items

- Jordanian periods are typically about 45 minutes and both blends are
  time-heavy. Check which durations the picker offers; consider a hint on the
  shortest.
- The blends' Arabic wording needs review before merge (the repo has an
  Arabic copy reviewer skill).
- Single styles have a second wording variant (`lessonPlanVariantsAr/En`); the
  plan must decide whether blends ship with one variant or two.
- Pool fragmentation: 5 keys instead of 3; acceptable.
- Not yet checked: whether the saved plan in the workspace stores the style
  string beyond what the request carries.
