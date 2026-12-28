# Values in lesson plans — «القيم والاتجاهات» (workshop item 13)

Status: design approved section by section in chat (2026-12-28), awaiting written-spec review.

## Problem

The teacher workshop asked for values to be present in lessons. Lesson plans today have objectives,
activities, differentiation and homework, but no place for the values a lesson teaches. The national books
print them as «القيم والاتجاهات», loosely and not for every lesson, and the Ministry's lesson-plan form
asks for them. Nothing in the app carries them.

## Scope

- **In:** a «القيم والاتجاهات» section on the **lesson plan**: 1–3 values per lesson, each with one sentence on
  where this lesson can teach it, shown on screen and in every export of the plan.
- **Out:** the quiz, worksheet, activity and slides generators (they ignore values for now); a values toggle;
  a values-specific activity type; any schema, API route or env change.

## Where a lesson's values come from

1. **The book first.** A script reads the extracted teacher guides and student books and keeps the
   «القيم والاتجاهات» lines they print for a unit or a lesson. Each kept line carries its book and page. A value
   is labelled «من الكتاب · ص<page>».
2. **A fixed national list as the fallback.** When a lesson has no book values, it gets one to three values from
   one curated list, labelled «مقترحة». They are never presented as the book's.
3. Nothing is badged verified. «تم التحقق» is not used anywhere in this feature.

Lessons join to values by **lesson id** (unit id for unit-level lines), never by title (CLAUDE.md, «A lesson
title does not identify a lesson»).

### Extraction (`scripts/extract_book_values.py`)

Modelled on `scripts/extract_book_items.py` and tested like `scripts/test_extract_book_items.py`.

- Input: `lib/curriculum/src/data/extracted/*` (teacher guides and student books).
- Output: `lib/curriculum/src/bookValues.ts` (data) and `report.json` (coverage per subject; lessons with no
  values; lines dropped and why).
- A line is kept only if it passes a gate: whole Arabic words, no flattened-layout debris, a book and page
  citation. A garbled line yields **no** values for that lesson, never a guess.
- **Coverage is unmeasured today.** The maths PDFs are not in the repo, so maths coverage depends on the guides
  that are. The first run's `report.json` supplies the real numbers; the design does not depend on them.
  If maths has few, most maths plans use the fallback list. The status-log entry reports the numbers.

### The fixed list (`lib/curriculum/src/valuesList.ts`)

About twelve values. Each has an Arabic name, a one-line classroom prompt and theme keywords. **Drafted by
Claude and reviewed by the product owner before it ships** — it is the one piece of content written rather than
extracted. Matching is deterministic: keywords against the lesson's title and objectives, a stable tie-break,
so two teachers on one lesson get the same suggestions. No keyword match → no values; the list is never padded.

## The plan field

`LessonPlanOutput` (`artifacts/mobile/services/ai/AIService.ts`) gains an optional field:

```ts
values?: Array<{ value: string; how: string; source: 'book' | 'list'; page?: number }>;
```

`value` is the name (e.g. «الأمانة»); `how` is one sentence on where this lesson can teach it («سأطلب …»,
first person, future, as the rest of the plan's teacher text — `teacherVoiceAr`). Optional, so saved plans
still open and print nothing extra.

### Two places, both must move (CLAUDE.md pattern)

- **Offline:** `lessonPlanBlueprints.ts` / `lessonPlanNative.ts` pick the lesson's values by lesson id from
  `bookValues`, else from the list, and write `how` from a blueprint line.
- **Live:** `artifacts/api-server/src/lib/prompts.ts` (lesson plan prompt, both document-grounded and ordinary
  return paths — see the lesson-style note) is given the lesson's book values (kept word for word) or the list
  (choose one to three, write `how`). The server keeps book values as they are and drops any value name outside
  the book's lines for that lesson or the list.
- A test pins the two paths against each other, as `activityBlueprints.test.ts` / `activityPrompts.test.ts`
  do for activity formats.

### On screen

A «القيم والاتجاهات» card on the plan screen, each value with its tag («من الكتاب · ص٤٢» or «مقترحة»). The
teacher can delete a value and edit its `how` line; no free-text values, so the wording cannot drift from the
book or the list. Edits use the existing plan-edit path. Colours from `useColors()`, state via `aria-*`.

### Exports

PDF, Word, the Ministry form (an extra line under the objectives, black and white), plain text and share all
print the section when `values` is present and nothing when it is absent.

## Wording

Banned: «طلاب» (use «طلبة»), exact «اقرأ», "Iqraa". Brand «إقرأ», Latin "Iqrra". The plan's teacher voice test
covers `how`.

## Tests

- `scripts/test_extract_book_values.py`: gate, join keys, garbled input yields nothing.
- `bookValues.test.ts`: every entry joins to a real lesson or unit id, has a page, is free of banned wording.
- `valuesList.test.ts`: deterministic matching, no padding, banned wording.
- Offline ↔ live parity test (the pinned pair); the live prompt test pins that book values are passed verbatim.
- A test that a book value is never relabelled «مقترحة» and a list value never «من الكتاب».
- Export tests (PDF, Word, Ministry form, text) with and without `values`; the voice test on `how`.
- Plan-screen source test: aria-* only, no `palette`, delete and edit present.

## Shipping

No schema, API route, env or flag change. A merge deploys the API (prompt change), the web bundle and the
`preview` OTA; the Android `production` OTA is manual and needs no `app.json` bump (no native change).
A «ما الجديد» entry (`values-in-plans`, teachers, route to the plan screen, no `toolId`: not a new tool), a help
answer («هل أجد القيم في خطة الدرس؟»), and a status-log entry at the top of `docs/status-log.md`.

## Known limits

- Many lessons will carry only suggested values until more books are extracted.
- The fixed list has not been checked by a values specialist.
- The quiz, worksheet and activity tools do not use values.
- Maths coverage depends on the guides readable in the repo.
- A live plan's `how` line is model-written; only the value name is constrained.
