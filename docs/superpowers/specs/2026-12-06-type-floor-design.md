# The 14 px type floor

**Date:** 2026-12-06 · **Status:** design, awaiting review · **Part of:** adopting the Iqrra design handoff (colours shipped in #1625; this is the type piece, one of six).

## Why

The handoff says nothing the app draws is smaller than 14 px, and Arabic body text sits on a 1.6 line height. The app today reads most of its captions at 13 px and a long tail at 9–12 px. Arabic in Almarai / Readex Pro at 11–13 px is the hardest text to read on a classroom projector or a cheap phone, and it is where a teacher looks for the thing they need (counts, due dates, helper lines).

## Measured (2026-12-06, over `app/` and `components/` `.tsx`)

- **800** literal `fontSize` values under 14 in **158 of 273** files: 13 px ×502, 12 px ×149, 11 px ×124, 10 px ×22, 9 px ×3.
- **239** more through tokens: `TYPE.caption` (13) ×216, `TYPE.micro` (11) ×23.
- **692** style objects (the innermost `{ … }`) set both a `fontSize` and a `lineHeight` literal. Under the banded rule below, **10** fall short once `caption` is 14 and `micro` is `dense` 12: 6 because of the token change (a 14 px caption on an 18 px line, a 12 px note on 16) and 4 that already did (`app/(tabs)/school.tsx:591` 20 on 26, `components/generator/DockedAction.tsx:144-145` 17 on 22 and 14 on 18, `components/lab/LabVectorAddition.tsx:167` 24 on 28). None of the 10 sits in a fixed-height container. So line heights are mostly generous already; the risk is the moment a 13 becomes a 14 under an 18 px line.
- **The committed ratchet counts 759** literal sizes under 14, not 800: it counts `.tsx` in `app/` and `components/` with the same pattern as `designScale.test.ts` (`fontSize: ?\d+`, skipping `dev/`); the 800 above is a looser grep.
- `designScale.test.ts` already ratchets font sizes *off the `TYPE` scale* (ceiling 324, exactly today's count). Dropping 11 and 13 from `TYPE` would turn 626 literals "off-scale" at once (about 825 by a similar count), so the scale test names 11 and 13 as legacy sizes. With 12 now a step, its count falls from 324 to **191**, and the ceiling is lowered to match.

These numbers come from throwaway scripts, not a committed tool; the committed ratchet test (below) re-derives them.

## Decisions

1. **The floor is 14 px for text people read** (body, captions, labels, list rows, helper lines, buttons). One named small step, **`TYPE.dense` = 12**, remains for text that is not read as prose: badges and pills, chart and map axis labels, counters, table and calendar cells, the periodic table. Decided by the user 2026-12-06 over a hard 14 and over leaving 13.
2. **Approach A:** one foundation PR (tokens, scale test, ratchet tests), then migration PRs by area, each with before/after screenshots. Not one codemod (unreviewable, overflows dense screens unseen); not tokens alone (13 px literals beside 14 px tokens look like a bug and the floor is not met).
3. **No `lineHeightFor` helper.** The existing literals are fine; a test guards the ratio instead. A helper would add an API for 2 problem cases.

## Foundation PR

- `constants/theme.ts`: `TYPE.caption` 13 → **14**; `TYPE.micro` (11) is replaced by **`TYPE.dense` (12)** and its 23 uses renamed. `TYPE.label` stays 14, so caption and label share a size and differ by weight and colour, as `bodySm` and `labelLg` do in the handoff.
- `designScale.test.ts`: `LEGACY_SIZES = {11, 13}` counted as on-scale so the existing ceiling (324) does not move.
- New `services/__tests__/typeFloor.test.ts`:
  - **Floor ratchet:** the number of literal `fontSize` under 14 in `app/` and `components/` `.tsx` may only fall. The ceiling starts at 759 and each migration PR lowers it. It fails with the files that hold them.
  - **Line-height ratio:** for every style object with a `fontSize` and a `lineHeight` literal (resolving `TYPE.*` to its value), `lineHeight / fontSize` is at least **1.35** below 24 px, **1.25** from 24 to 47 px and **1.2** from 48 px up. The bands follow the handoff, which sets headings near 1.3 and body at 1.6; a flat 1.35 would have forced the 32 px calculator display (40 px line) to move. The 10 sites above are raised to about 1.4× (caption and label 20, `dense` 17, title 28, bodyLg 24, the 24 px label 32).
  - `TYPE` has no step under 12, `TYPE.dense` is 12, `TYPE.caption` is 14 and there is no `TYPE.micro`.
- **The rename reaches more than text.** `TYPE.micro` also sizes SVG axis labels (`FigureView`, `PlaneGrid`) and feeds layout math (`PlaneGrid`'s tick threshold, `SolutionBlock`'s minimum font), and `planeGrid.test.ts` pins the name. They move to `dense` (12) with the rename; that is the one place the floor touches diagram labels, and they are the "axis" kind Decision 1 already exempts.
- **What the foundation PR changes on screen:** the 239 token sites each move up by 1 px (`caption` 13 → 14, `micro` 11 → `dense` 12). That is small but real: it gets before/after screenshots of Today, a generator, Classes and the chat, light and dark, and an overflow look at any fixed-height row among them.

## Migration PRs (one per area, in this order)

1. **Today and the tabs**: the phone and desktop Today, Tools, Library, Messages, Profile.
2. **Generator screens**: quiz, worksheet / homework, lesson plan, activity, slides (`components/generator/` plus the screens).
3. **Classes, exams, homework, marks.**
4. **Everything else** (admin, settings, curriculum corners, whiteboard chrome).

Per PR, for the area's files only:
- Literal 9–13 → `TYPE.caption` for text people read, `TYPE.dense` for the dense kinds in Decision 1. When in doubt, caption; a dense step that spreads defeats the floor.
- A paired `lineHeight` that now falls under 1.35× is raised (the ratio test catches it).
- Fixed-height rows (`height`, `minHeight` with `numberOfLines`) are checked by eye in Arabic and in English. Where a row cannot take the larger text, the row grows; the text does not shrink.
- The floor ratchet's ceiling is lowered to the new count in the same PR.
- Before/after screenshots, phone and desktop, light and dark, via `e2e/screens.mjs`; and the PR says which screens were not seen.

## Not in this design

- The font family (IBM Plex Sans Arabic needs a low-end Android test first) and the *sizes above 14*: the handoff's body is 16 and bodyLg 18, the app's are 15 and 17. Left alone until someone decides they should move; this design only sets the floor.
- Shape, touch targets, section colours and motion: their own pieces.
- Text inside images and exported documents (worksheet PDFs, slides), and SVG diagrams other than the axis labels that already use `TYPE.micro`: they have their own sizing and are not the app's chrome.
- «ما الجديد»: none, for any of these PRs; a larger caption is not something a teacher needs to learn. No `app.json` version bump: JS and styling only.

## Risks

- **Overflow in fixed-height rows** and single-line chips and tabs, mostly in Classes, the calendar and the marks tables. Mitigation: area-by-area PRs, the screenshot pass, and the rule that the row grows.
- **Android system font scale** compounds with larger text. The app does not cap `allowFontScaling` today; this design does not change that, and a real-device look is not part of it.
- **Web vs native:** only the web build can be screenshotted here. A native-only wrap or clip would not be seen.
- **The ratchet can be gamed** by writing sizes through a variable (`fontSize: size`). It counts literals, as `designScale` does, and says so; it is a guard against drift, not a proof.

## Testing

`typeFloor.test.ts` (above); `designScale.test.ts` and `typeScale.test.ts` (whole-number sizes, Readex Pro headings) keep passing; full typecheck and mobile suite; web bundle size check; screenshots per PR.
