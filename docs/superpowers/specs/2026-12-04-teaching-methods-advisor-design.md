# «اقترح طريقة تدريس» — the teaching-methods advisor — design

2026-12-04. **Status: design approved by the owner in chat; this spec awaits their review. Not built yet.**

## Why

Iqrra already builds lessons around proven methods (three teaching styles in the lesson plan, five activity
types plus a warm-up, exit tickets, worked examples). But the **teacher picks** the style or type, and nothing
says *why* one fits a lesson better than another, or where the method comes from. A teacher who does not know
jigsaw from think-pair-share has no way to choose well, and never sees the evidence behind a method.

This tool recommends 2–3 methods for a lesson and a session goal, says why, names the source, and opens the
existing generator already set to that method.

## Decisions taken with the owner

- **Source of suggestions:** a fixed library we write and review, chosen by rules. **No model call.** A model
  invents plausible references; a fixed entry cannot. (A model-written "why this lesson" paragraph on top of a
  fixed entry is a possible later step, not this one.)
- **Inputs:** the lesson, a **session goal** and a **session length**. Nothing else (no class size, level or
  place). The goal defaults to «مفهوم جديد», so a teacher can press the button straight away.
- **First library: 6 methods**, expanded only after their sources are checked.
- **Out of scope:** forms of teaching outside the classroom (flipped, field, project-based). They need a new
  activity format, which lives in two places (`activityBlueprints.ts` and `prompts.ts`) and is its own design.

## What the teacher sees

A card «اقترح طريقة تدريس» on the Tools tab under «قبل الحصة» and in the chat "+" menu, opening
`/ai-tools/teaching-methods` on the current lesson (`toolParamsFor`; the lesson travels as `lessonId`, never a
title).

The screen has three controls:

| Control | Options | Component |
| --- | --- | --- |
| Lesson | the existing grade/subject/lesson card | `LessonCard` |
| Goal | مفهوم جديد · تدريب وإتقان · مراجعة واسترجاع · تطبيق وحل مشكلة | `SegmentedControl` |
| Length | 15 · 25 · 45 دقيقة | `SegmentedControl` |

«اقترح» shows 2–3 cards. Each card has: the method's name; 3–4 lines of steps; **«لماذا تناسب هذا الدرس»** — one
line quoting an official outcome (`objectives`) of the chosen lesson, or the lesson's own key concept when it has
no outcomes; **«متى لا تناسب»**; the **source** (author, year); and **«ابنِ الحصة بهذه الطريقة»**.

## The library

One pure file, `artifacts/mobile/services/teachingMethods.ts` (no `react-native` import, so bare `node --test`
loads it). An entry:

```ts
{
  id, nameAr, nameEn,
  stepsKey, whenNotKey,                    // i18n keys: copy lives in i18n.ts like every other string
  fit: { newConcept, practice, review, apply }, // 0–3 each
  minMinutes,                              // 10 | 15 | 20 | 35
  source: { cite, verifiedOn },            // both required
  opens: { tool: 'lesson-plan', teachingStyle } | { tool: 'activity', activityType } | { tool: 'worksheet' },
}
```

The six methods and what each opens:

| Method | minMinutes | Opens |
| --- | --- | --- |
| Direct instruction (Rosenshine's principles) | 20 | lesson plan, `direct` |
| Worked example, then fading | 15 | worksheet |
| Retrieval practice | 10 | worksheet |
| Think-pair-share | 10 | activity, `discussion` |
| Jigsaw | 35 | activity, `group` |
| Guided inquiry | 35 | lesson plan, `inquiry` |

`opens.teachingStyle` and `opens.activityType` are typed from `AIService.ts` and `ACTIVITY_TYPE_IDS`, so a
renamed id fails the typecheck.

### Selection rule

1. Drop methods with `minMinutes` > the chosen length.
2. Rank by `fit[goal]` descending; ties break by the fixed order of the library, so the same input always gives
   the same answer.
3. Keep those with `fit ≥ 2`, up to 3. If that leaves fewer than 2, top up with `fit = 1` entries.

The fits are set so that **every goal × length combination returns 2–3 methods** (15 min: retrieval, worked
example, think-pair-share; 25 min adds direct instruction; 45 min adds jigsaw and guided inquiry). A test
enumerates all 12 combinations.

### Sources — must be verified before they ship

The candidate sources below come from memory and are **not yet checked**. Each is looked up (title, author,
year, what it actually claims) during implementation, and an entry whose source cannot be confirmed is cut, not
kept.

| Method | Candidate source (unverified) |
| --- | --- |
| Direct instruction | Rosenshine, "Principles of Instruction", *American Educator*, 2012 |
| Worked example | Sweller & Cooper, 1985; the worked-example-effect literature |
| Retrieval practice | Dunlosky et al., "Improving Students' Learning With Effective Learning Techniques", 2013 |
| Think-pair-share | Lyman, 1981 |
| Jigsaw | Aronson et al., 1978 |
| Guided inquiry | the guided-versus-minimal-guidance literature (Kirschner, Sweller & Clark, 2006, argues for *guided*) |

Copy says only what the source supports: «توصي به دراسة …», never "proved to raise scores".

## "Build the lesson" button

It opens the existing screen with the style or type preselected and the lesson carried by id: the lesson plan
with `teachingStyle`, the activity with `activityTypeIdx` (the position in `ACTIVITY_TYPE_IDS`, computed from the
id, never hand-typed), the worksheet with the lesson. No new generator format, so there is **no second place to
keep in step** and no API change.

## Files

| File | Change |
| --- | --- |
| `services/teachingMethods.ts` | new: library + `suggestMethods(goal, minutes, lesson)` |
| `app/ai-tools/teaching-methods.tsx` | new screen, built from `components/generator/` |
| `services/toolCatalog.ts` | a `BEFORE_CLASS` entry |
| `constants/icons.ts` | a `CONCEPTS` entry (existing icon and drawing; a new one needs `glyphs.test.ts` handling) |
| `services/i18n.ts` | Arabic and English keys |
| `services/whatsNew.ts` | an entry naming `toolId`, dated the day it merges |
| `services/__tests__/teachingMethods.test.ts` | new |

## Tests

- Every method has a `source.cite` and a `verifiedOn`.
- Every goal × length returns 2–3 methods; a 15-minute session never returns jigsaw or guided inquiry.
- The same input returns the same list.
- Every `opens` names a real teaching style, activity type or worksheet; the activity position is derived from
  `ACTIVITY_TYPE_IDS`.
- The "why" line uses only text from the lesson's own `objectives` or `keyConceptsAr`, never a string made up.
- Existing guards still pass: `generatorScreens`, `iconSystem`, `cornerTheme`, `whatsNew`, `tourTargets`.
- Arabic copy is read by hand before the PR (`arabic-copy-reviewer`), as the repo requires.

## Shipping

Mobile only, no schema, no API: a merge deploys the web bundle and publishes to the `preview` channel; the
`production` channel stays a manual step. Opened as a draft PR from `claude/practical-volta-iivlxz`.

## Known limits

- Six methods cover the common cases, not the whole of pedagogy. A goal's fit scores are our judgement, written
  down and testable, not measured.
- The tool recommends by goal and length only; it does not know the class. Said plainly on the screen.
- Progress, favourites and "which method I used" are not stored.
