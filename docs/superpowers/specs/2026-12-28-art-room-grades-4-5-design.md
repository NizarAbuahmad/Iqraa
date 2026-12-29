# The art room, slice 3: Grades 4–5 design elements — design

2026-12-28. **Status: design approved in chat by the owner, section by section; this file is for review before a plan is written. No code yet.**

## Why

Slice 1 (`2026-12-20-art-room-slice-1-design.md`) shipped 90 look-and-answer activities for Grades 1–3 and slice 2
(`2026-12-27-art-make-toys-design.md`) added the Make shelf. Grades 4 and 5 teach the next layer of the same unit-1
thread: circular symmetry, perspective, monochrome colour, light and shadow, dominance in Grade 4; hatching, positive and
negative space, shadow, complementary colours, colour value and proportion in Grade 5. Nothing in the room covers them, so
the art corner stops at Grade 3.

## Decisions taken with the owner

- **Scope:** all eleven drawable lessons of both grades (below), five activities each, 55 in total.
- **Accuracy rule:** use only facts that hold everywhere. The repo holds each lesson's title, main idea and learning
  outcomes, not the book's pages, so **nothing in a key may depend on wording only the book decides** (the names of hatching
  types, which colours the book calls neutral). Those are not asked. As in slice 1, the status log says the keys are
  «consistent with the figure», not «checked against the book's exercises».
- **Pictures:** drawn in code from a small figure spec on the fixed paper panel, as slices 1–2. No bundled images.
- **Progress:** on the device only, in the existing store, with the existing 3/2/1 star rule. No schema, API, migration or
  native module, so no `app.json` `version` bump.
- **Include** the pattern toy's colour-blind fix from slice 2's follow-ups as the first task.

## Out of scope

- Make toys for Grades 4–5.
- The craft and expression lessons (greeting card, clay, origami, sea textures, space drawing, pixel art, Islamic ornament,
  artwork analysis) and the Grade 4 lesson on the meaning of lines (it needs the book's own claims).
- Grades 6–10 and art history (needs reviewed real reproductions).
- Anything that depends on the book's own wording or on unseen book pages.

## Design

### 1. The lessons and what they ask

Every activity is one of the three existing kinds (`pick-figure`, `colour-mix`, `sort`), names its lesson by KB id
(`kbl-g4-arts-s1-nccd-u1_l<n>`, `kbl-g5-arts-s1-nccd-u1_l<n>`), carries a never-reused id `g<grade>-l<n>-<kind>-<i>`, and
stores **no answer**: the right choice is the one whose figure matches the ask (`answerIndex`), the right bin is `binOf`.

| Lesson (unit 1) | Activities ask | New figure and rule |
| --- | --- | --- |
| G4 L2 circular symmetry | which design repeats evenly around the centre, which does not, which has N repeats | `radial`: one motif repeated around a centre. Symmetric when all copies are equal and the angular gaps are equal. |
| G4 L3 perspective | which picture shows depth, which row is going away, near or far (existing `scene`) | `road`: two lines that converge or stay parallel. A row of at least three of the same shape and colour whose sizes steadily change one way only (all smaller or all bigger from one end to the other, never back) is receding. |
| G4 L4 monochrome | which strip uses one colour in different tones, which does not | `strip`: a row of swatches. Monochrome when every swatch is the same colour in at least two tones. |
| G4 L5 light and shadow | in which picture does the shadow fall on the correct side | `shadow`: a light on one side, an object and its shadow. Correct when the shadow is on the side opposite the light. |
| G4 L6 dominance | in which picture does one object stand out (by colour, size or shape) | no new kind: uses `row`. A row has a dominant object when exactly one token differs from the rest and the rest are equal. |
| G5 L1 hatching | which patch is hatched (one direction), which is cross-hatched (two or more), which is darkest | `hatch`: line directions and spacing. Darker is more line length per area (more directions, tighter spacing). |
| G5 L2 positive and negative space | in which picture is the shape (positive) or the space around it (negative) highlighted | `space`: a silhouette with either the shape or its surround filled. |
| G5 L3 shadow | which picture has the longest or shortest shadow | `shadow` again: a lower light gives a longer shadow. The key is the order of the light heights, not a trigonometric value. |
| G5 L4 complementary colours | which pair is complementary, which colour is the complement of a given one | `pair`: two swatches. Complements: red–green, blue–orange, yellow–purple. Colour names are printed under the swatches. |
| G5 L5 colour value | darkest or lightest, which row grades in order, a light/dark sort | no new kind: existing swatches and ramps, plus the sort rule `value` (tone 0–1 light, 3–4 dark). |
| G5 L6 proportion | which choice is a scaled copy of the shown rectangle | `rect`: width and height. Same proportion by cross-multiplication. The activity shows a `reference` picture above its choices. |

The eight new figure kinds are `radial`, `road`, `strip`, `shadow`, `hatch`, `space`, `pair`, `rect`. They join the
`Figure` union in `lib/curriculum/src/art/figure.ts`; the new asks (radial, radial count, converge, receding, monochrome, shadow side,
shadow length, dominant, hatch type, hatch darkness, space, complementary, complement, proportion) join `Ask` and `matches`
in `rules.ts`; the sort rule `value` joins `SortRule` and `binOf`. Each rule is a pure function with its own unit tests. An
ask that no choice or more than one choice satisfies is a content error and fails the existing one-right-answer test.

The 55 activities are hand-written from what each lesson's outcomes say, in `activities.ts` (or a sibling file if that file
grows past what one reviewer can hold). `L` and `Grade` there widen from 1–3 to 1–5.

### 2. The hub, the views and the rest of the app (mobile)

- **Hub.** `ArtRoom.tsx`'s grade chips come from `ART_LESSONS`, so the Grade 4 and 5 lessons add their chips with no hub
  code change. **The Make shelf renders only when the picked grade has toys** (`isMakeGrade`): without that, Grade 4 and 5
  would link to a not-found page. `artGradesNote` is updated to name Grades 1 to 5. `app/curriculum/arts/index.tsx` is not
  touched.
- **Painting.** `services/art/figureLayout.ts` gets one case per new kind; every figure is painted on the fixed paper panel
  by `ArtFigure`, left to right whatever the language. The «wide choices» rule in `PickFigureView` includes `strip`.
  `PickFigureView` gets an optional `reference` picture shown above the choices (used by the proportion lesson only).
  `SortView` and `ColourMixView` are unchanged apart from reading the new bin labels.
- **Words.** `askText` gets a line for each new ask in Arabic and English (child-level wording), `BIN_KEYS` gets the `value`
  rule's two labels, and `artGradesNote` is updated. The existing test that every ask and bin has text in both languages
  covers them. Wrong or right feedback reuses the existing strings.
- **Colour names.** On complementary-pair choices the colour names are printed under the swatches, so the lesson is about
  the wheel and a colour-blind child is not stuck. On other asks names stay off where they would give the answer away
  (slice 1's rule).
- **Progress and route.** Unchanged: the store, the 3/2/1 star rule, `recordArtStars`, the lesson route. A lesson card reads
  «5 activities · 0 of 15 stars».
- **Write-ups.** A «ما الجديد» entry `art-grades-4-5` dated the day it merges, and a status-log section at the top.

### 3. The pattern toy's colour-blind fix (first task)

In slice 2 about a third of Grade 1 seeds drew a pattern whose letters differed by colour alone. Each letter of a unit now
gets its own shape (the four shapes `circle`, `square`, `triangle`, `rectangle`), so shape and colour both distinguish
letters. `rectangle` gets a label string (`artShapeRectangle`, both languages) and the `SHAPE_KEY` mapping in `PatternToy.tsx`
stops folding it into «square». The uniqueness and variety property tests stay; a new one asserts letters differ by shape in
every grade. The seeds deal different puzzles than before, which is fine: nothing stores a puzzle.

### 4. Testing and shipping

- **`lib/curriculum` tests:** a unit test per new rule with true and false cases (radial incl. one unequal gap and one
  different copy; converging vs parallel; monochrome incl. a strip of two colours and a single-tone strip; shadow side;
  shadow length ordering across three light heights; hatch type and darkness; space; complement both ways and a
  non-complement; proportion incl. a stretched copy; dominant incl. two differing tokens). The existing art test (exactly
  one right answer, no stored answers) runs over all 145 activities. Each of the 11 new lessons has exactly five
  activities, activity ids are unique, and every lesson id resolves in the knowledge base.
- **Mobile tests (`services/__tests__/`):** the layout bounds test extends to every new kind; the ask-text test covers the
  new keys in both languages; the route-kinds test keeps checking the views.
- **Browser check:** Playwright plays all 55 new activities (wrong-then-right and first-try) in light and dark, English and
  Arabic, at phone and desktop width, plus one rendering of each new figure kind looked at in every theme. It also checks
  the Make shelf is absent on Grades 4 and 5 and present on Grades 1–3. As before, the real routes are driven with the demo
  teacher planted in `localStorage` and `/api` stubbed.
- **Shipping:** worktree `wt-art-g45` on `claude/art-grades-4-5`; spec and plan under `docs/superpowers/`; built with
  subagent-driven development and the slice 1–2 review rounds; a status-log section at the top of `docs/status-log.md`; a
  **draft PR**. Merging and the production OTA each need the owner's explicit go-ahead.

## Known limits (stated up front)

- Keys are «consistent with the figure», not checked against the book's own exercises or pages (which are not in the repo).
- The Arabic ask strings are my drafts and need a native read before the PR leaves draft.
- Colour lessons depend on hue by nature; only the complementary-pair choices carry colour names.
- Device-only progress, as before.
