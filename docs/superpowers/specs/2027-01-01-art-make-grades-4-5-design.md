# The art room, slice 4: Make toys for Grades 4–5 — design

2027-01-01. **Status: design approved in chat by the owner (both toys, both grades); this file is for review before a plan is
written. No code yet.**

## Why

Slice 2 (`2026-12-27-art-make-toys-design.md`) gave Grades 1–3 a Make shelf of two toys, Mirror and Pattern, where a child
builds an answer instead of picking one. Slice 3 (`2026-12-28-art-room-grades-4-5-design.md`) opened Grades 4–5 for
look-and-answer activities only and left their Make shelf out of scope. So a Grade 4 or 5 child has no hands-on toy.

## Decisions taken with the owner

- **Two new toys, both open to both grades** (difficulty scales by grade). One toy per grade would leave each shelf with a
  single toy.
  - **«Spin it»** (`spin`), the practice of Grade 4's «التماثل الدائري».
  - **«Shade it»** (`shade`), the practice of Grade 5's «القيمة اللونية».
- **The Grade 4–5 shelf shows only these two toys.** Mirror and Pattern keep their Grade 1–3 sizes and stay on the Grade 1–3
  shelf; they are not stretched to Grades 4–5.
- **Same rules as slice 2.** Endless seeded puzzles, a «تحقق» (Check) button, the per-device solved tally, answers derived
  from the puzzle and never stored.
- **Accuracy rule (as slice 3).** Use only facts that hold everywhere: a circular design repeats one motif at equal turns;
  a lighter tone is nearer white and a darker one nearer black. Nothing depends on wording only the book decides.
- **Progress:** the existing device store, no schema, API, migration or native module, so no `app.json` `version` bump.

## Out of scope

- Stars or lesson links inside a toy; the toys are endless and carry a tally only, as Mirror and Pattern do.
- Make toys for Grades 6–10.
- Changing Mirror or Pattern.

## Design

### 1. «Spin it» (`spin`)

A round design divided into `n` equal wedges around a centre. Each wedge has two cells, an inner one and an outer one.
Wedge 0 is fully painted; some cells of the other wedges are given; the rest are empty. The child paints the empty cells so
that **every wedge is a copy of wedge 0**. That is exactly the slice-3 rule for circular symmetry (one motif repeated at
equal turns around a centre).

| Grade | Wedges | Colours | Given beyond wedge 0 |
| --- | --- | --- | --- |
| 4 | 4 | 2 | about a third of the other cells |
| 5 | 6 | 3 | about a third of the other cells |

- **Dealing.** Seeded (`seeded(seed)` from `make/rng.ts`). Wedge 0's inner and outer cells differ, so painting every cell one
  colour is never right. Every given cell already equals wedge 0's cell in the same ring. At least one empty cell remains in
  every other wedge, so no puzzle starts solved. Every dealt puzzle has exactly one right fill, because the answer is the
  copy.
- **Answer.** `spinSolution(p)` returns the full grid; `checkSpin(p, filled)` returns the cells of the child's fill that
  differ from it. Empty means solved. Neither reads a stored answer.
- **Colour-blind safety.** Each colour in a puzzle also has its own shape, drawn in the cell (the fix Pattern got in slice
  2), so the match is never by colour alone.
- **Drawing.** `react-native-svg` wedges on the fixed light paper panel (`PAPER`, `INK`). The wheel is about 300 pt wide.
  Every cell is at least 44 pt across at the smallest ring and wedge count (Grade 5's inner ring), checked in the browser.
  Each cell is a pressable with `role="button"` and an accessible name such as «الشريحة 2، الحلقة الخارجية، فارغة».
  Tapping a colour in the palette, then a cell, paints it; a tapped painted cell can be repainted.

### 2. «Shade it» (`shade`)

A row of swatches of **one colour in different tones**, shuffled. The child taps one swatch and then another to swap them,
until the row runs lightest to darkest, left to right. The palette's `Tone` is 0..4, where 0 is nearest white and 4 nearest
black (`toneHex` in `colours.ts`).

| Grade | Swatches | Tones used |
| --- | --- | --- |
| 4 | 3 | three of the five, always in different steps |
| 5 | 5 | all five |

- **Dealing.** Seeded; one colour chosen per puzzle; the dealt order is never already sorted.
- **Answer.** `shadeSolution(p)` is the tones sorted ascending; `checkShade(p, order)` returns the positions that are not in
  place. Lightness is derived from the tone, never stored. A test pins that, for every colour in `COLOUR_NAMES`, the
  relative luminance of `toneHex(c, t)` strictly falls as `t` rises, so the derived order is also the visible one.
- **Accessibility.** The swatches differ in lightness, not hue, so colour-blindness does not matter. Each swatch is a
  button named «اللون 3 من 5» (its place in the row), with the selected swap source announced and marked with a ring, not by
  colour alone.

### 3. Where they appear

- `MAKE_TOYS` becomes `['mirror', 'pattern', 'spin', 'shade']` (append, never insert: the order is the shelf's and the
  store's key).
- `make/mirror.ts`'s `isMakeGrade` stays for Mirror and Pattern (Grades 1–3). A new `toysForGrade(grade)` returns
  `['mirror', 'pattern']` for Grades 1–3, `['spin', 'shade']` for Grades 4–5 and `[]` otherwise. `MakeShelf` and the route
  `app/curriculum/arts/make/[toy].tsx` read it; a toy named for a grade it does not serve is a 404-style «not found», as now.
- `ArtRoom.tsx` shows the shelf when `toysForGrade(grade)` is non-empty (today: `isMakeGrade`); its existing gate test
  (`artRouteKinds.test.ts`) is updated to the new predicate.
- The new toy names come with a one-line lesson label on their shelf card, using the lesson's book title from the lesson
  record (`lessonAbout`) where possible, otherwise a fixed string in both locales.

### 4. Progress

`made` gains `spin` and `shade` tallies through `MAKE_TOYS`. `parseArtProgress` already fills a missing toy with zeros
(`emptyMade()`), so an existing device store keeps loading. A test pins loading a store written before this change.

### 5. Testing and verification

- Curriculum (`src/art/make/__tests__/`): for many seeds and both grades, every puzzle of each toy is dealt, is not
  already solved, and the right fill passes `check*`; a one-cell change fails it; the tone-luminance test above.
- Mobile (`services/__tests__/`): strings exist in both locales, the shelf gate, and the old-store load.
- Browser (Playwright, as slices 2–3): both toys, wrong first then right, in 390 light English, 390 dark Arabic, 1280 light
  Arabic; target sizes; console errors; the wheel at 320 px.
- «ما الجديد» entry, status-log section, PR checklist item for a native Arabic read of the new strings.

## Risks and what is not claimed

- These toys practise the lesson's idea. They are not book exercises, and the status log says so, as for slice 2.
- SVG pressables on web: the wedge cells must be real focusable buttons, not only hit areas. The plan's first task proves
  this in the browser before the toy is built on it; if it fails, the wheel is drawn with positioned buttons over the SVG.
- Not verified before merge: a real phone and a screen reader (labels are read from the DOM only).
