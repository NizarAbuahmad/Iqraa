# Combined teaching styles — design

Status: approved in chat 2026-12-04, spec for review. No code written.

## Problem

The lesson-plan tool lets a teacher pick exactly one teaching style
(`direct` | `inquiry` | `collaborative`). The value is one index in the screen
(`styleIdx`), one string on the request (`teachingStyle`), and one key in the
server prompt (`lessonStyleKey`). Teachers who mix techniques in real lessons
(discover the idea, then practise it) cannot ask for that.

## Goal

A teacher can tick 2–3 styles. The app decides which style owns which phase of
the lesson, so the plan never contradicts itself. One tick behaves exactly as
today.

## Non-goals

A per-phase picker; quizzes, exams or worksheets; changing the content of the
three styles; introduction / closure / homework / objectives / title (they stay
style-blind, as `lessonPlanBlueprints.ts` documents).

## Approach

Compose by phase. Each single style already writes its own `materials`,
`mainActivity`, `guidedPractice`, `independentPractice`, `assessment` and
`differentiation` (`LessonStyleBlueprint`). A combination picks fields from
those existing blueprints through a fixed table. No new offline prose.

Rejected: telling the model to "blend" styles (the offline path cannot, so a
plan would differ by whether live AI was on); named hybrid options (no free
combination).

## Phase table

Lives in one new shared lib (`lib/lesson-style`, modelled on `lib/exam-paper`)
imported by the app and the API. `phaseOwners(styles)` returns the owner of
`main`, `guided` and `independent`; `assessment` follows `independent`.

| Selected | main | guided | independent (+ assessment) |
|---|---|---|---|
| direct + inquiry | inquiry | inquiry (rule named at the end) | direct (worked example, then silent solo) |
| direct + collaborative | direct (I do) | collaborative critique | collaborative individual accountability |
| inquiry + collaborative | inquiry | collaborative critique | inquiry (test the conclusion on a new case) |
| all three | inquiry | collaborative critique | direct (worked example, then silent solo) |

Rules behind it: inquiry opens when selected, because its rule comes last;
collaborative owns the middle when selected; the owner of independent practice
owns assessment. `materials` is the union of the selected styles, deduped.
`differentiation` comes from the `main` owner. A single style owns everything.

**Needs an educator's check before the plan is written.** The direct+inquiry
rows thin out direct's worked example; the all-three row has direct contribute
only independent practice.

## Data

- New `teachingStyles: LessonStyleId[]` on the request: 1–3, deduped, unknown
  values dropped, empty falls back to `teachingStyle`, then `direct`. Keep
  `teachingStyle` for older clients; it equals the first selected style.
- One style: output byte-for-byte identical to today, pinned like
  `llmGeneratorPromptPin.test.ts`, so pooled artifacts stay valid.
- Pool key (`generationKey.ts`, `STRICT_ONLY_FIELDS`): a combination adds a
  canonical, order-independent value; a single style adds nothing new.
- Picker state: `styleIdx` stays (first selected style); a new `styleSet`
  form/route param carries the rest. Positions are appended, never inserted.
- No schema change: `lib/db/src/schema` has no teaching-style column (checked).
  No native change, so no `app.json` `version` bump.

## Both paths move together

- **Live:** `lessonStyleClauseAr/En` (`artifacts/api-server/src/lib/prompts.ts`)
  prints the phase map and each owner's rule for that phase. The rules are one
  block per style today, so they are split per phase. A combined request is a
  new prompt version, bumped by the existing convention.
- **Offline:** a composer in `lessonPlanBlueprints.ts` picks fields from the
  table.
- **Other readers of the style:** the Ministry form's learner-role lines
  (`lesson-plan.tsx`, `ministryLearnerRoles`), `LessonPrepPanel` (second
  picker), `lessonPrep.ts`, `generatorRequests.ts`, `lessonPlanRevision.ts`,
  `chatArtifacts.ts`, `cqv/batch.ts` and `scripts/pregenerate.ts` use the phase
  owner or the set, not a single string.

## UI

`SegmentedControl` becomes a multi-select `ChipGroup` in `lesson-plan.tsx`;
`LessonPrepPanel` gets the same. The last selected chip cannot be cleared;
a fourth cannot be added. Under it, a live line shows the owners, e.g.
«استقصائي ← تعاوني ← تعاوني». Colours and 44-pt targets follow the existing
`ChipGroup`. `summaryLine` and the footer list the selected labels.

## Tests

- `phaseOwners` for all 7 sets; the app and API import the same object (by
  reference, as `paperOrder.test.ts` does for `EXAM_TYPE_ORDER`).
- Offline: all 7 sets × ar/en through the existing style checks
  (`lessonPlanStyle`, `lessonPlanTeacherVoice`): no «المناقشة مؤجّلة» beside
  group work, no bare imperatives.
- Live prompt: clause for each set; single style unchanged (pin).
- API validation and pool key: order-independence, dedupe, cap, fallback.
- `generatorScreens.test.ts` pins `SegmentedControl … onChange={setStyleIdx}`
  (line 617), the `durationIdx, styleIdx, …` list (609) and
  `level: styleLabels[styleIdx]` (755): update them deliberately.
- `whatsNew.test.ts` for the new entry.

## Rollout

A user-visible change, so a «ما الجديد» entry in `WHATS_NEW`
(`services/whatsNew.ts`), dated the day it merges; not a new tool, so no
`toolId`. Merging deploys the API and the web bundle; the OTA goes to `preview`
on its own and to `production` by hand.

## Risks and open items

- The phase table is a pedagogical proposal (see above).
- Pool fragmentation: 7 combinations instead of 3; acceptable.
- Not yet checked: whether the saved plan in the workspace stores the style
  string beyond what the request carries; check before the plan is written.
