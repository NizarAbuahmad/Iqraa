
# Final fix report

Changes: build.ts no longer offers a row's own alts as letter-find distractors; a row with no distractor (u1_l3) swaps both letter-finds for wordOrPosition() (six activities kept). Tests updated/added in arabic.test.ts and arabicBuild.test.ts. ar.ts whatsNewArabicBody and arabicAskSyllable* reworded. CLAUDE.md corner list now eight, with arabic.

Commands and results:
- cd lib/curriculum && pnpm test -> tests 1033, pass 1033, fail 0
- cd lib/curriculum && pnpm run verify -> 200 file(s), 3369 lessons, 0 error(s)
- cd artifacts/mobile && node --test services/__tests__/{whatsNew,i18n*,cornerTheme*,arabic*}.test.ts -> tests 112, pass 112, fail 0
- pnpm run typecheck -> api-server, scripts, mobile all Done
Not checked: browser/device view (string and data changes only).
