# «اقترح طريقة تدريس» — the teaching-methods advisor — design

2026-12-04. **Status: built on `claude/practical-volta-iivlxz`; reviewed; not yet used by a teacher.**

## Why

Iqrra already builds lessons around proven methods (three teaching styles in the lesson plan, five activity
types plus a warm-up, exit tickets, worked examples). But the **teacher picks** the style or type, and nothing
says *why* one fits a lesson better than another, or where the method comes from. A teacher who does not know
jigsaw from guided inquiry has no way to choose well, and never sees the evidence behind a method.

This tool recommends 1–3 methods for a lesson and a session goal, says why, names the source, and opens the
existing generator already set to that method.

## Decisions taken with the owner

- **Source of suggestions:** a fixed library we write and review, chosen by rules. **No model call.** A model
  invents plausible references; a fixed entry cannot. (A model-written "why this lesson" paragraph on top of a
  fixed entry is a possible later step, not this one.)
- **Inputs:** the lesson, a **session goal** and a **session length**. Nothing else (no class size, level or
  place). The goal defaults to «مفهوم جديد», so a teacher can press the button straight away.
- **First library: 3 methods** (direct instruction, jigsaw, guided inquiry), the three whose sources were
  confirmed on an authoritative page on 2026-12-04. Three more were cut for want of a confirmable source (see
  *Known limits*) and come back only once verified.
- **Out of scope:** forms of teaching outside the classroom (flipped, field, project-based). They need a new
  activity format, which lives in two places (`activityBlueprints.ts` and `prompts.ts`) and is its own design.

## What the teacher sees

A card «اقترح طريقة تدريس» on the Tools tab under «قبل الحصة», and the «ما الجديد» entry, opening
`/ai-tools/teaching-methods`. It is not in the chat "+" menu (`CHAT_MENU_TOOLS` lists five tools only) and
nothing on the lesson bar or Today routes to it. The Tools tab hands over `pickPrefillParams` (`topic`,
`gradeIdx`, `subjectIdx`, no `lessonId`), so the screen takes the lesson id from the stored lesson pick, and only
when that pick's topic is the topic carried (`lessonIdFor`; otherwise no id and no «من نتاجات الدرس» line). A
class context's `classId` is not forwarded.

The screen shows the lesson and has two controls:

| Control | Options | Component |
| --- | --- | --- |
| Lesson | not a picker: it arrives as `topic`/picker-index route params from the Tools tab (and `lessonId` when a caller sends one). The screen shows the title, or a note that these are general suggestions when none was carried | none |
| Goal | مفهوم جديد · تدريب وإتقان · مراجعة واسترجاع · تطبيق وحل مشكلة | `ChipGroup` (`single`; four long labels clipped in a `SegmentedControl` at 390px) |
| Length | 25 · 45 دقيقة | `SegmentedControl` |

«اقترح» shows 1–3 cards (one at 25 minutes, 2–3 at 45). Each card has: the method's name; 3–4 lines of steps; **«من نتاجات الدرس»** — one
line (the same on every card) quoting an official outcome (`objectives`) of the chosen lesson, or the lesson's own key concept when it has
no outcomes; **«متى لا تناسب»**; the **source** (author, year); and **«ابنِ الحصة بهذه الطريقة»**.

## The library

One pure file, `artifacts/mobile/services/teachingMethods.ts` (no `react-native` import, so bare `node --test`
loads it). An entry:

```ts
{
  id,
  nameKey, stepsKey, whenNotKey,           // i18n keys: copy lives in i18n.ts like every other string
  fit: { newConcept, practice, review, apply }, // 0–3 each
  minMinutes,                              // 20 | 35
  source: { cite, verifiedOn },            // both required
  opens: { tool: 'lesson-plan', style } | { tool: 'activity', activityType },
}
```

The three methods and what each opens:

| Method | minMinutes | Opens |
| --- | --- | --- |
| Direct instruction (Rosenshine's principles) | 20 | lesson plan, `direct` |
| Jigsaw | 35 | activity, `group` |
| Guided inquiry | 35 | lesson plan, `inquiry` |

Direct instruction's fit is newConcept 3, practice 1, review 1, apply 1: Rosenshine's principles include guided
and independent practice, so `apply` is 1, not 0. As everywhere in this library, the fit scores are our
judgement, not a measurement.

`opens.activityType` is typed from `ACTIVITY_TYPE_IDS`, so a renamed id fails the typecheck. `opens.style` is
typed from a local `LESSON_STYLE_IDS` that a source-reading test pins to the lesson-plan screen's own list.

### Selection rule

1. Drop methods with `minMinutes` > the chosen length.
2. Rank by `fit[goal]` descending; ties break by the fixed order of the library, so the same input always gives
   the same answer.
3. Keep those with `fit ≥ 2`, up to 3. If that leaves fewer than 2, top up with `fit = 1` entries (as far as
   the length leaves any).

The result is **1–3 methods**: at 25 minutes only direct instruction is long enough, so the tool returns that
one; at 45 minutes every goal returns 2–3 (every fit is at least 1, so the top-up always reaches two). A test
enumerates all 8 goal × length combinations.

### Sources — verified 2026-12-04

Each source below was read on an authoritative page (publisher, ERIC or a library catalogue) on 2026-12-04; the
URL read is recorded. A method whose source could not be confirmed was cut (see *Known limits*).

| Method | Source (verified 2026-12-04) |
| --- | --- |
| Direct instruction | Barak Rosenshine, "Principles of Instruction: Research-Based Strategies That All Teachers Should Know", *American Educator*, Spring 2012. Read: https://www.aft.org/ae/spring2012/rosenshine (publisher page) and the full text at https://www.aft.org/sites/default/files/periodicals/Rosenshine.pdf |
| Jigsaw | Elliot Aronson ... [et al.], *The Jigsaw Classroom*, Sage Publications, 1978 (A SageView edition, 197 pp.). The Open Library catalogue lists the statement of responsibility as "Elliot Aronson ... [et al.]" and does not name the co-authors, so none are named here. Read: https://openlibrary.org/works/OL18422691W/editions.json and https://openlibrary.org/search.json?title=the+jigsaw+classroom |
| Guided inquiry | Paul A. Kirschner, John Sweller & Richard E. Clark, "Why Minimal Guidance during Instruction Does Not Work: An Analysis of the Failure of Constructivist, Discovery, Problem-Based, Experiential, and Inquiry-Based Teaching", *Educational Psychologist*, 2006 (DOI 10.1207/s15326985ep4102_1; ERIC EJ736299). Read: https://eric.ed.gov/?q=%22Why+Minimal+Guidance+During+Instruction+Does+Not+Work%22 |

What each source supports, and the card copy stays inside it:

- **Rosenshine 2012** sets out 10 research-based principles drawn from cognitive science, from studies of master
  teachers and from research on cognitive supports. Those include a short review of previous learning, new
  material in small steps with practice after each, many questions and checking all students, models and worked
  examples, guided practice, and weekly and monthly review; hands-on activities came after, not before, the
  basic material was learned. It does not cover group work or discovery.
- **Aronson et al. 1978** is a catalogue record only: it shows that a book of this title exists, its publisher,
  year and series. It supports naming jigsaw and citing the book; it supports no claim about outcomes.
- **Kirschner, Sweller & Clark 2006** argues *for* guidance: its abstract says the evidence favours guided over
  minimally guided instruction, explained by cognitive architecture, expert–novice differences and cognitive
  load. It supports "guided" inquiry only, never unguided discovery.

Copy says only what the source supports: «توصي به دراسة …», never "proved to raise scores".

## "Build the lesson" button

It opens the existing screen with the style or type preselected and the lesson carried by id: the lesson plan
with `styleIdx`, the activity with `activityTypeIdx` (the position in `ACTIVITY_TYPE_IDS`, computed from the
id, never hand-typed). No method opens a worksheet. No new generator format, so there is **no second place to
keep in step** and no API change.

## Files

| File | Change |
| --- | --- |
| `services/teachingMethods.ts` | new: library + `suggestMethods(goal, minutes)`, `whyLine(lessonId, lang)`, `lessonIdFor(carried, pick, topic)`, `openTarget(method, base)` |
| `app/ai-tools/teaching-methods.tsx` | new screen, built from `components/generator/` |
| `services/toolCatalog.ts` | a `BEFORE_CLASS` entry |
| `app/_layout.tsx` | the `Stack.Screen` for the route |
| `constants/icons.ts` | a `CONCEPTS` entry (existing icon and drawing; a new one needs `glyphs.test.ts` handling) |
| `services/i18n.ts` | Arabic and English keys |
| `services/whatsNew.ts` | an entry naming `toolId`, dated the day it merges |
| `services/__tests__/teachingMethods.test.ts`, `teachingMethodsScreen.test.ts` | new |

## Tests

- Every method has a `source.cite` and a `verifiedOn`.
- Every goal × length (8 combinations) returns 1–3 methods: 25 minutes returns exactly direct instruction and
  never jigsaw or guided inquiry; 45 minutes returns 2–3.
- The same input returns the same list.
- Every `opens` names a real teaching style or activity type; the activity position is derived from
  `ACTIVITY_TYPE_IDS`.
- `lessonIdFor`: a carried id wins; a stored pick is used only for the same topic; otherwise nothing.
- The "why" line uses only text from the lesson's own `objectives` or `keyConceptsAr`, never a string made up.
- Existing guards still pass: `generatorScreens`, `iconSystem`, `cornerTheme`, `whatsNew`, `tourTargets`.
- Arabic copy is read by hand before the PR (`arabic-copy-reviewer`), as the repo requires.

## Shipping

Mobile only, no schema, no API: a merge deploys the web bundle and publishes to the `preview` channel; the
`production` channel stays a manual step. Opened as a draft PR from `claude/practical-volta-iivlxz`.

## Known limits

- Five methods are a narrow library, not the whole of pedagogy. A goal's fit scores are our judgement, written
  down and testable, not measured.
- **Two of the three methods cut on 2026-12-04 were restored on 2026-12-13**, once Crossref (api.crossref.org)
  confirmed their records: worked examples (Sweller & Cooper, 1985, *Cognition and Instruction* 2(1), 59-89,
  DOI 10.1207/s1532690xci0201_3) and retrieval practice, now cited as Roediger & Karpicke (2006), *Psychological
  Science* 17(3), 249-255, DOI 10.1111/j.1467-9280.2006.01693.x (not Dunlosky et al., 2013, which was not
  checked). Only these two hold a 15-minute session, so the length options are 15, 25 and 45 and a 15-minute list
  can be one method long.
- **Think-pair-share (Lyman, 1981) stays cut**: Crossref holds only 2021 and 2023 book chapters by Lyman, not the
  original, and secondary pages disagree on title and year.
- The tool recommends by goal and length only; it does not know the class. Said plainly on the screen.
- Progress, favourites and "which method I used" are not stored.
