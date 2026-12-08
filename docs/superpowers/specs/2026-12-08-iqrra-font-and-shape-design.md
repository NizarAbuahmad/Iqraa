# Iqrra design handoff, steps 1+2: the typeface, body size, and shape

Date: 2026-12-08. Approved in chat after a side-by-side preview (live site vs. throwaway build).

## Why

The type-floor and palette PRs (#1630, #1633, #1635) moved tokens but left the app
looking the same, which is not what adopting `IQRRA-DESIGN.md` was meant to deliver.
Steps 1 and 2 of the handoff are the two changes a user sees first: the typeface and
the shape of controls and cards.

## Changes

1. **Typeface — IBM Plex Sans Arabic** (400 / 500 / 600 / 700) replaces Almarai (body)
   and Readex Pro (every heavier weight) on screen. It comes from
   `@expo-google-fonts/ibm-plex-sans-arabic` (MIT/OFL), the same way the old two did,
   so no binary is committed. The `fontFamily` names used in ~2,650 places
   (`Almarai_400Regular`, `ReadexPro_500Medium|600SemiBold|700Bold`) are **kept as the
   registered keys** and now point at the Plex files; a rename would be a mechanical
   2,650-site diff for no visible gain, and `fontFamilies.test.ts` already guards that
   every literal names a loaded font. The keys are documented as legacy names.
2. **Body size** — `TYPE.body` 15 → 16, `TYPE.bodyLg` 17 → 18. Hard-coded `fontSize: 15`
   literals are not touched in this PR (see Out of scope).
3. **Pill controls** — the shared `Button` and the generator `ChipGroup` chips use
   `RADIUS.pill`.
4. **Surfaces** — `useSurface()` drops the light-mode shadow and draws the card
   colour at radius 16 with a 1px `colors.border` hairline in **both** schemes (dark
   already did). `ELEVATION` stays for sheets and menus, the only places the handoff
   keeps a shadow.

## Out of scope (separate decisions)

- Exports (HTML/PPTX/board image) keep Almarai/Readex: they are teacher documents that
  load their own web font and are pinned by `exportHtml`/`deckSlidesHtml`/`boardImage` tests.
- The Quran font (`UthmanicHafs`) is untouched.
- Migrating the ~418 `fontSize: 15` literals to `TYPE.body`, the 28 px sheet radius,
  section tints and navigation (handoff steps 3 and 4).
- Renaming the legacy font keys.

## Risks and checks

- Plex on low-end Android is untested; fallback is Noto Sans Arabic. Needs a device check
  before the `production` OTA. Fonts ship in the JS bundle's assets, so an OTA carries
  them: no `app.json` `version` bump (no native module is added: `expo-font` already loads
  them).
- 16 px body reflows text: check fixed-height rows for clipping in before/after shots
  (phone + desktop, light + dark).
- The web entry ceiling (23 MiB) — fonts are assets, not in `entry-*.js`; re-run
  `scripts/check-web-bundle-size.mjs`.
