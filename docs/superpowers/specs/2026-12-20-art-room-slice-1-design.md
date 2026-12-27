# The art room («غرفة الفن»), slice 1: Grades 1–3 design elements — design

2026-12-20. **Status: design approved in chat by the owner; this file is for review before a plan is written. No code yet.**

## Why

The `arts` corner exists and holds one room, the music room (`2026-12-04-music-room-design.md` and its slices).
The Ministry's creative-arts books have three units per grade, and unit 1 is visual art («التربية الفنية»).
Nothing in Iqrra practises it, so the corner promises more than it delivers.

Grades 1–3 teach the same thread, a little deeper each year: line, shape and symmetry, near and far,
colour, light. Those are drawable in code, so every question can be checked, which suits a student
practising alone on a phone.

## Decisions taken with the owner

- **Direction:** add the visual-art room (not more music, not drama).
- **Shape:** look-and-answer first (this slice); small «make something» toys (pixel art, symmetry maker,
  colour mixer) come in a later slice.
- **Grades:** 1–3 only.
- **Pictures:** a small figure spec, drawn in code. No bundled images, no recorded art, no model-made content.
- **Progress:** on the device only. No schema, no API route, no migration, no native module.

## Out of scope

- Grades 4–10. Grades 7–10 are art history and technique (Impressionism, Abstraction, Surrealism, Nabataean
  sculpture, mosaic, weaving, Roman and Byzantine art, named Jordanian artists). They need real reproductions
  and accurate facts. **Their content is copied from the Ministry books and reviewed by a person; it is never
  written from memory.** Not in this slice.
- The «make something» toys.
- The craft and culture lessons of Grades 1–3: portrait, weaving, collage, printing, nature scenes, desert
  drawings, folk art.
- The two texture lessons (G1 «الملمس القاسي والليّن», G3 «الملمس الناعم والخشن»): rough and smooth do not
  read as flat vector drawings. They wait for a decision on how to show them.
- Drawing input (the student drawing), teacher visibility of practice, any model-generated content.

## Content: lessons covered

Lesson ids come from `lib/curriculum/src/data/iqra_curriculum_g{1,2,3}_creative_arts.json`, unit 1, in the
knowledge-base form the music room already uses (`kbl-g{n}-arts-s1-nccd-u1_l{m}`). Activities carry a
`lessonId`, never a title. A test checks every id against the real catalog.

| Grade | Lessons (unit 1) | Activity kinds |
| --- | --- | --- |
| G1 | l1 horizontal and vertical line, l2 shapes, l3 near and far, l4 primary colours, l6 dark and light, l7 similar and different (odd one out) | `pick-figure` |
| G2 | l1 curved and zigzag line, l2 symmetrical shapes, l3 near and far, l4 secondary colours, l5 colour gradation, l6 repetition, l7 rhythm in size and shape | `pick-figure`, `colour-mix`, `sort` |
| G3 | l1 thick, thin and dotted lines, l2 symmetrical and asymmetrical shapes, l3 size and depth, l5 warm and cool colours, l6 colour shades | `pick-figure`, `sort` |

That is 18 lessons (6 + 7 + 5), 5 hand-written activities each: 90. (An earlier draft of this spec said 19 and
about 95; the table above adds to 18.) The activities themselves are in the plan.

### Activity kinds

- `pick-figure` — the app asks for a property in words («أيّ الخطّين متعرّج؟»), shows 2–4 figures, the
  student taps one.
- `colour-mix` — two swatches are shown, the student picks the colour they make from 3–4 choices.
- `sort` — items are shown one at a time and the student puts each into one of two groups: warm / cool
  (Grade 3) or primary / secondary (Grade 2). Similar / different (Grade 1) is a `pick-figure` («which one is
  different?»), not a sort.

## Architecture

Three units, each testable under bare `node --test` (no React Native import at module scope):

1. **`lib/curriculum/src/art/`** — types, the figure spec, the rules that derive answers, and the activities.
   Pure, shared, exported as `@workspace/curriculum/art` beside `music`.
2. **`artifacts/mobile/services/art/`** — progress store (stars per activity), star scoring, layout helpers.
   Pure.
3. **`artifacts/mobile/components/art/` and `app/curriculum/arts/art/[lessonId].tsx`** — the figure drawing and
   the three views.

### The figure spec

A figure is a typed value with no pixels in it. It is made of: strokes (`straight`, `curved`, `zigzag`,
`dotted`, with a weight), shapes (circle, square, triangle, …), colour swatches by **named colour** (a fixed
table of names to hex, `art/colours.ts`), an optional mirror axis, and objects with a size and a position on a
ground line.

**Answers are derived, never typed.** A key can only be wrong if a rule is wrong, and the rules are tested:

- *Symmetrical* = the shape's mirror image about its axis equals itself (computed on the spec).
- *Nearer* = larger and lower on the page than the other object, for pairs built so those two cues agree.
- *Mix* = a lookup in one fixed table (red + yellow → orange, red + blue → purple, blue + yellow → green;
  the primaries are the book's). It is not a computed blend.
- *Warm / cool* = membership in two fixed lists of named colours.
- *Light / dark, gradation order* = a luminance order checked by test, with a minimum gap between adjacent
  steps so two choices are never confusable.

An activity names its figures and its ask; the app renders the figures from the spec and grades the tap
against the derived answer. The music room's `sound-contrast` works the same way.

### The app

- **`ArtFigure`** draws any spec with `react-native-svg` (already in the app; `Glyph` uses it). It always sits
  on a fixed light "paper" panel, so colours read the same in dark mode. Figure colours are lesson content and
  do not come from the theme; everything around the panel uses `useColors()`.
- **Views:** `PickFigureView`, `ColourMixView`, `SortView`. Each reports stars once done; the best is kept and a
  lower score on a retry never replaces it (as `recordStars` does for music). «التالي» appears only after the
  activity is done.
- **Stars:** 3 on a first-try answer, 2 after one wrong try, 1 after more. A wrong choice greys out.
- **Colour names as text.** A colour-mix shows the two colours and each choice with its name, and a sort shows the
  item's name, so those questions do not depend on seeing colour alone. A «touch the red one» or «which is darkest»
  question deliberately has no name labels: a label would hand over the answer. (This is narrower than the
  first draft, which labelled every swatch.)
- **Progress:** `@iqra_art_v1:<accountId>`, a new key, on the device only. A `useArtProgress` hook like
  `useMusicProgress`.
- **Touch targets** are at least 44 points; interactive state uses `aria-*`.

### The corner

- `app/curriculum/arts/index.tsx` stops opening straight into music: a «الموسيقى | الفن» switch sits above the
  grade chips and the lesson list. The art list shows Grades 1–3 only; the music list is unchanged.
- Music routes do not change. Art lessons go to `arts/art/[lessonId].tsx`, so no existing deep link breaks.
- The `arts` row in `constants/corners.ts` (colour, `music` drawing, `♪`) stays; no new glyph is needed.
  Corner text and the library tile say music and art. All colour comes from `useColors()` and
  `CornerThemeProvider`; `cornerTheme.test.ts` keeps passing, and `components/art` is added to its guarded set.
- **Merge risk:** the separate music session also edits `app/curriculum/arts/index.tsx`, `WHATS_NEW` and
  `docs/status-log.md`. Keep those edits small and rebase before the PR.

## Error handling

- A lesson with no activities shows the room's empty message (as music does).
- Progress that cannot be read or parsed falls back to empty, never throws.
- An unknown activity kind renders nothing and is caught by a test that every kind has a view.

## Testing and verification

Tests live inside the existing globs (`lib/curriculum` `src/**/__tests__/`; mobile
`services/__tests__/`; a mobile test outside `services/__tests__/` never runs):

- Every activity has exactly one correct choice, and its choices are distinct (figures differ in the asked
  property and not in a cue that gives it away).
- Every `lessonId` exists in the catalog; ids are unique and stable.
- The symmetry, nearer, mix, warm/cool and luminance rules, each on positive and negative cases.
- Stars and progress (best kept, lower retry ignored, corrupt store).
- Every figure colour name is in the table; every figure stays inside its drawing box; the ink outline reads
  against the paper (≥ 7:1). A swatch's own contrast against the paper is not tested: the outline is what keeps a
  pale colour like yellow visible.
- The `cornerTheme` guard covers `components/art`; i18n has every new string in `ar` and `en`.

Before merge: `pnpm run typecheck`; `lib/curriculum` `test` and `verify`; mobile `test`; api-server is
untouched (`git diff --stat origin/main -- artifacts/api-server` empty). Then, in a real browser
(`pnpm run dev:mobile:web`, Playwright), play every activity to completion on a 390×844 phone and a
1280×800 desktop, **in light and dark, Arabic and English**, and look at screenshots (the music slices left
dark mode unchecked; this one does not).

## Shipping

No schema, API, native module or env key changes: a web deploy plus an OTA, no `app.json` `version` bump.
A «ما الجديد» entry (`art-room`, roles including student and teacher, dated the day it merges, route
`/curriculum/arts`). A write-up at the top of `docs/status-log.md`. Opened as a draft PR. **Merging to main and
any production OTA need the owner's explicit go-ahead.**

## Open questions

- Whether the book's own figures should ever replace the drawn ones (they need rights and a person to
  confirm); not needed for this slice.
- How to show texture (deferred lessons).
- Whether the two routes should later merge into one runner; not needed now.
