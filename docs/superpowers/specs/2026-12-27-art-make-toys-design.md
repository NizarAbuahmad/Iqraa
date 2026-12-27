# The art room, slice 2: «make» toys (Finish the mirror, Continue the pattern) — design

2026-12-27. **Status: design approved in chat by the owner, section by section; this file is for review before a plan is written. No code yet.**

## Why

Slice 1 (`2026-12-20-art-room-slice-1-design.md`) shipped 90 look-and-answer activities for Grades 1–3. It said the «make
something» toys would follow. A child can now recognise symmetry and pattern but cannot yet *make* either, and the
owner chose «look and answer first, making toys later» (slice 1, decision «C, A then B»).

## Decisions taken with the owner

- **Toys:** *Finish the mirror* («أكمل الانعكاس») and *Continue the pattern* («أكمل النمط»). Mix-to-match and the tone fade
  are not in this slice.
- **Where they live:** a separate «Make» shelf on the art hub, not extra activities inside lessons.
- **How a toy ends:** a **Check** button. A wrong Check rings the cells that are off and the child fixes them; that is
  another attempt, and the existing 3/2/1 rule decides whether the solve was first-try.
- **How many:** **endless.** Each play deals a fresh puzzle from a seed at the picked grade's difficulty. There is no
  fixed list.
- **Progress:** a **solved tally** per toy, on the device only. No stars for toys, so the lesson star line is unchanged.
- **Grades:** 1–3, as slice 1.
- **Pictures:** drawn in code on the same fixed light «paper» panel. No bundled images, no model-made content.
- **No new infrastructure:** no schema, no API route, no migration, no native module, so no `app.json` `version` bump.

## Out of scope

- Mix-to-match, the tone fade, Grades 4–10, the drama room, art history (needs reviewed real reproductions).
- A teacher view of toy progress (device-only, as slice 1).
- A new `Celebrate` moment. The list stays at five; a solve gets a haptic and the check mark.
- Touching `app/curriculum/arts/index.tsx`, which the music session is editing. The shelf lives in `ArtRoom.tsx`.

## Design

### 1. The puzzles (pure, in `lib/curriculum/src/art/make/`)

A puzzle is a pure function of `(toy, grade, seed)`: no stored answers, as in slice 1. A small seeded generator
(`mulberry32`) turns the seed into choices. The view picks the seed (random in the app, fixed in tests); «New puzzle» is
a new seed.

**Finish the mirror.** A `w × h` grid mirrored about its vertical centre line. The left half is given, the child fills the
right half.

| Grade | Grid | Colours |
| --- | --- | --- |
| 1 | 4 × 4 | 1 (a tap toggles a cell) |
| 2 | 5 × 5 | 2 (a colour tray) |
| 3 | 6 × 6 | 3 (a colour tray) |

For an odd width the centre column is its own mirror: it is given, and the child does not fill it. The solution is
`mirrorOf(left)`; the check is "the child's right half equals the solution". The given half is never empty (at least
a third of its cells filled), so there is something to mirror.

**Continue the pattern.** A row of `Token`s (the slice 1 type) with the last 1–6 blank; the child fills the blanks from a
tray of the unit's distinct tokens.

| Grade | Units (period) |
| --- | --- |
| 1 | AB |
| 2 | AB, AAB, ABB, ABC |
| 3 | ABC, ABCD, AABB, ABAC |

The visible part holds at least two full repeats. The generator **rejects a seed** whose visible part is also explained by a
shorter period (so the continuation is unique) and re-rolls. The check is "the filled row equals the unit repeated".
At most 6 blanks and a 6 × 6 grid, so a 6–8-year-old can do it on a phone.

Public surface (`@workspace/curriculum/art`): `mirrorPuzzle(grade, seed)`, `patternPuzzle(grade, seed)`,
`checkMirror(puzzle, filled)` and `checkPattern(puzzle, filled)`, both returning the list of wrong cells (empty means
solved), and the `MakeToy` / `MakePuzzle` types. A grade outside 1–3 is refused, not clamped.

### 2. The shelf and the screens (mobile)

- **Shelf.** `components/art/ArtRoom.tsx` gets a «Make» row under the lesson list: two cards, one per toy, following the
  grade chip already picked. Each shows the tally (§3). No new chip, no change to `app/curriculum/arts/index.tsx`.
- **Route.** `app/curriculum/arts/make/[toy].tsx` takes `toy` (`mirror` | `pattern`) and `grade`. It deals a seed on open
  and on «New puzzle», and keys the view by seed so state resets, as slice 1 keys by `activity.id`. An unknown `toy` or
  `grade` shows the route's not-found state, not a default puzzle.
- **Views.** `MirrorToy.tsx` and `PatternToy.tsx` in `components/art/`, on the fixed paper panel, colours from `useColors()`
  and the `COLOURS` table (never `palette`). The grid and the token row keep a fixed left-to-right layout in Arabic: the
  picture is not mirrored by language. Every cell is a ≥ 44-point target with an `aria-label` (row, column, colour); the
  given half is marked locked. After a wrong Check the cells that are off are ringed; a right Check shows `SolvedMark`
  and «New puzzle». Dark mode, reduced motion and the `TYPE`/`SPACE`/`RADIUS` tokens follow slice 1; `cornerTheme`,
  `designScale`, `typeFloor` and `iconSystem` stay green.
- **Copy.** Arabic and English strings in `services/locales/{ar,en}.ts`; the Arabic is read by a person before the PR is marked ready.

### 3. The solved tally and storage

The device store `@iqra_art_v1:<accountId>` gains `made: { mirror: { solved, firstTry }, pattern: { solved, firstTry } }`,
counted per toy across grades. `parseArtProgress` treats a store with no `made` as zeros (nothing earned is lost), drops
a malformed entry, and keeps `unreadable` meaning «show nothing, write nothing». `recordMade(progress, toy, firstTry)`
increments. A solve counts **once per seed** (a ref guard), so a double tap on Check cannot count twice. First-try means
no wrong Check on that puzzle. The card reads «ما حللته: 4» («solved 4») and, once there is one, «3 من أول محاولة»
(Latin digits like the rest of the art room, and wording that does not depend on the child's gender); before any solve
it shows the toy's one-line hint. `artLessonStars` and the hub's star line do not change.

### 4. Testing and shipping

- **`lib/curriculum` tests** (the properties that matter), over hundreds of seeds per toy and grade: same seed → same
  puzzle; distinct seeds → varied puzzles. Mirror: the solution passes; changing any single cell fails; the given half is
  non-empty; size and colour caps hold. Pattern: the continuation is unique (no shorter period fits the visible part); at
  least two repeats show; blanks ≤ 6; the solution passes; changing any single token fails. A grade outside 1–3 throws.
- **Mobile tests** (`services/__tests__/`): the store's backward compatibility, the tally and first-try rule, the
  double-count guard; the route-kinds test extended for the new route and its bad params.
- **Browser check:** Playwright in real Chromium plays both toys at Grades 1–3, wrong-then-right and first-try, in light and
  dark, English and Arabic, at 390 px and desktop width, with a console-error check.
- **Shipping:** worktree `wt-art-make` on `claude/art-make-toys`; spec and plan under `docs/superpowers/`; built with
  subagent-driven development and the slice 1 review rounds; a status-log section at the top of `docs/status-log.md`; a
  «ما الجديد» entry (`art-make`) dated the day it merges; a **draft PR**. Merging and the production OTA each need the
  owner's explicit go-ahead.

## Known limits (stated up front)

- The tally is per device and per account; it does not follow a child to another phone, as slice 1.
- The Arabic strings are mine and need a native read.
- A seeded generator can only be shown correct by its checks and by property tests over many seeds; it is not proved for
  every seed.
