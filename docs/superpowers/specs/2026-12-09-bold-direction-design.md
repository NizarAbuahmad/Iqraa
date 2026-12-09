# Bolder direction — design spec (2026-12-09)

Approved by the owner on 2026-12-09 ("use the whole direction") after the throwaway
throwaway preview canvas (not kept; three phone screens: Create, Classes, Library). This replaces the quiet hairline-card language of the
2026-12 design handoff for the three section screens and the tab bar. Same four
tabs, same content, same routes.

## What changes

1. **One saturated colour per tool, as a solid block.** Tools are colour-blocked
   tiles with white text (not a white card with a tinted icon). The Create tools grid
   is a bento: the quiz is a tall tile (two rows, left), worksheet and lesson plan
   beside it, slides spans two columns, activity and homework below.
2. **A full-bleed hero for today's lesson** on Create: deep teal `#0B4A45`, bottom
   corners 36, an oversized lesson title (46/1.15, 700), a faded oversized period
   numeral behind it, the amber «الآن» pill (amber means *now*, nothing else), a
   white pill primary button «ابدأ الحصة» and an outlined secondary «تغيير الدرس» (as built: it opens the lesson picker; the preview's «افتح الدرس» label was not used).
3. **Oversized Arabic screen titles**: Create's «أنشئ» section heading 32, «شُعَبي»
   and «المكتبة» screen titles 44/1.1, 700.
4. **A floating dark tab bar**: 68 high, radius 34, inset 16 from the sides and 18
   from the bottom, ground `#10201F`; the selected tab is a filled pill (page colour
   on dark) with icon over label; idle tabs `#C9D6D3`. Four tabs as shipped.
5. **Classes**: each class is a deep colour-blocked card (radius 28): a 52 px bold
   section name («١٠ أ»), subject · student count, a progress bar, status chips; the
   class meeting today carries the amber pill «اليوم ١٠:٣٠». Ground follows the
   scheme. The card colours are the same in light and dark mode.
6. **Library**: a pill search field (56) and a 2-column grid of full-colour subject
   tiles (176 high, radius 28) with a large watermark glyph at 16 % white (x², H₂O,
   ض, Aa, ق, ٪), plus a dark «تابع من حيث توقفت» strip.

## Palette (white text on every fill ≥ 4.5:1 — measured by the tests)

| Role | Hex |
| --- | --- |
| hero / quran / create | `#0B4A45` |
| quiz | `#2455B8` |
| worksheet | `#B3470B` |
| lesson plan | `#1B6E3F` |
| slides | `#6A3FB5` |
| activity | `#B02A64` |
| homework | `#0E6E8C` |
| now (amber, hero pill + today's class) | `#F5B301` on `#1A1200` |
| tab bar / dark ink | `#10201F` |
| page ground (light) | `#F6F3EC` |

**As built (slice A):** the guarded tests refused two of the table's hexes, so the
worksheet is `#C2410C` (`#B3470B` was within ΔE 3 of the guarded amber) and the lesson
plan `#127D32` (`#1B6E3F` was ΔE 3.2 from the games hub's accent). Evaluations
(`#6B1E5A`), games (`#18776F`) and prompt-slides (`#143AB8`) were nudged to clear
near-twins. The green and magenta space is now full: a further colour change collides.

**As built (slice C, Library):** the preview's «تابع من حيث توقفت» strip is **not built**:
the app records no last-opened lesson (`continueTeaching` resumes a teacher's last saved
material, the home lesson is today's pick), so there is nothing true to show; slice D should
not look for it. The tiles are the screen's own **eight entries** (curriculum, book images,
English, lab, math, Quran, skills for teachers, exams for students and parents), not the
preview's six subjects (there is no Arabic-language corner), and each corner's tile is that
corner's own band colour (`CORNERS[id].light.hero`, the same in dark), not the preview's
per-subject colours. The three that are no corner: curriculum `#0B4A45`, book images
`#0C6580` (a darkening of homework's `#0E6E8C`: white under the 16 % watermark fell to 4.20:1
on it), exams `#B02A64`. **No lesson counts** on tiles: the screen holds none, and a tile's
second line is the description it always had. A tile keeps a small icon the preview does not
draw, and it grows with its content (176 is a minimum). The 44 title is `TYPE.screenTitle`
(`constants/theme.ts`), shared with the Classes title.

Class card fills (both schemes): `#12302D` teal, `#1D2A52` indigo, `#3A1F4A` plum;
their progress fills `#5FD3C2`, `#8FB0FF`, `#D9A6F5`.

Type stays what the app loads today: IBM Plex Sans Arabic (400/500/600/700, `app/_layout.tsx`, since the 2026-12-08 design-handoff entry in `docs/status-log.md`). It is registered under the four legacy keys `Almarai_400Regular` and `ReadexPro_500Medium`/`600SemiBold`/`700Bold`, so code that says `ReadexPro_*` still draws Plex. Radii: tiles 28, hero 36 (bottom),
buttons and chips pill. Arabic-Indic digits are display-time only.

## Rulings (the preview left these open)

- **Light/dark.** The preview drew Classes dark. The app keeps both schemes: the
  page ground follows the scheme (`colors.background`); only the *cards* are deep
  colour-blocks in both. A hero and a tool tile are the same colour in both schemes.
- **Concept colours move.** `CONCEPTS` (constants/icons.ts) takes the table above for
  the six tools in the grid, so the quiz is one blue everywhere (Tools tab, chat menu,
  generator header). Concepts not in the preview keep their hue family but are nudged
  where `iconSystem.test.ts` finds a near twin (activity vs evaluations is the known one).
- **Corner themes are untouched.** `CornerThemeProvider` / `corners.ts` keep their
  own colours; this change is the three section screens, the tab bar and the shared
  tool tile.
- **No new native module.** Gradients are not used; every fill is solid (the preview
  has none), so no `app.json` version bump.
- **Desktop and tablet** keep their current sidebar; the bold tiles/hero apply inside
  their content column. The tab-bar redesign is phone-only (the sidebar is not a bar).

## Slices (each its own draft PR, each green before the next starts)

- **A. Foundation + Create** — the six concept colours, `ToolTile`, the tools grid
  (`ToolsGrid`), the hero (`PhoneToday` + desktop `index.tsx`), the floating tab bar.
- **B. Classes** — `my-classes` header and `ClassesList` cards.
- **C. Library** — `/curriculum/resources` tab: header, search, subject tiles, strip.
- **D. Cleanup** — leftovers found by the tests and by looking: tour targets, e2e
  screenshots routes, `whatsNew` entry, CLAUDE.md sentences, status-log.

A «ما الجديد» entry ships once, with slice A (a teacher sees a new look). Each slice adds
its status-log entry at the top of `docs/status-log.md`.
