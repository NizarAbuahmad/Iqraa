# Plan: Iqrra font + shape (steps 1+2)

Spec: `docs/superpowers/specs/2026-12-08-iqrra-font-and-shape-design.md`.

1. `pnpm --filter ./artifacts/mobile add @expo-google-fonts/ibm-plex-sans-arabic@0.4.2`;
   drop `@expo-google-fonts/almarai` and `readex-pro` only if nothing else imports them.
2. `app/_layout.tsx`: import the four Plex weights, register them under the four legacy keys,
   update the header comment.
3. `constants/theme.ts`: body 16, bodyLg 18; fix the comment.
4. `components/ui/Button.tsx`: `RADIUS.pill`.
5. `components/generator/ChipGroup.tsx`: chips use `RADIUS.pill`.
6. `components/ui/Surface.tsx`: no shadow, hairline `colors.border` in both schemes; update
   the doc comment (the border-width trap no longer applies the same way).
7. Run mobile tests (esp. `typeFloor`, `designScale`, `typeScale`, `fontFamilies`,
   `generatorScreens`, `cornerTheme`), `pnpm run typecheck`, `build:web`, size check.
8. Screenshots before/after with `e2e/screens.mjs` (before: `m3-before`); compare; fix clipping.
9. `WHATS_NEW` entry (visible change) dated today; `docs/status-log.md` entry on top; STATUS.md if a line changed.
10. Commit, push, draft PR, CI, ready, merge.
