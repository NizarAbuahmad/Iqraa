# The 14 px type floor, migration 1: Today and the tabs: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task.

**Goal:** Move the literal font sizes under 14 on Today and the tab screens (and the shared pieces they draw) to the type floor: `TYPE.caption` (14) for text people read, `TYPE.dense` (12) for the dense kinds, and lower the ratchet to match.

**Spec:** `docs/superpowers/specs/2026-12-06-type-floor-design.md` ("Migration PRs", item 1). The foundation shipped in NizarAbuahmad/Iqraa#1630 (`TYPE.caption` 14, `TYPE.dense` 12, `services/__tests__/typeFloor.test.ts`).

## Scope (measured 2026-12-07 on `main` 732c8060: 52 literals under 14)

All paths under `artifacts/mobile/`. Count of `fontSize: N` literals with N < 14:

| File | n |
|---|---|
| `app/(tabs)/index.tsx` (Today, desktop and the phone wrapper) | 10 |
| `app/(tabs)/notifications.tsx` | 6 |
| `app/(tabs)/ai-tools.tsx` (Tools) | 5 |
| `app/(tabs)/profile.tsx` | 5 |
| `app/(tabs)/school.tsx` | 2 |
| `app/(tabs)/_layout.tsx` (tab bar, sidebar) | 1 |
| `app/curriculum/resources.tsx` (Library tab) | 4 |
| `components/ui/NotificationBell.tsx` | 5 |
| `components/ui/LessonPrepBoard.tsx` | 4 |
| `components/ui/CommandPalette.tsx` | 4 |
| `components/ui/GlobalLessonBar.tsx` | 3 |
| `components/ui/AiSourceBadge.tsx` | 1 |
| `components/ui/LoadError.tsx` | 1 |
| `components/ui/WebSidebar.tsx` | 1 |

`components/today/PhoneToday.tsx` already has 0.

**Out of scope, deliberately:** `app/(tabs)/iqra.tsx` (23 literals) and the components only it uses. The chat is off everywhere (`IQRA_CHAT_ENABLED`, features.ts, since 2026-11-22), so nobody can see those screens and they cannot be looked at; they move with the "everything else" PR. Shared `components/ui/*` files that are not in the table are not touched.

## Global Constraints

- The floor is 14 px for text people read; `TYPE.dense` = 12 is the only smaller step, for **badges and pills, chart and map axis labels, counters, table and calendar cells, the periodic table**. When in doubt, `TYPE.caption`: a dense step that spreads defeats the floor.
- Replace the literal with the token (`fontSize: TYPE.caption`), never with another literal. Import `TYPE` from `constants/theme` the way the file's neighbours do if it is not imported yet.
- Line-height ratio test (`typeFloor.test.ts`): ≥ 1.35 below 24 px, ≥ 1.25 from 24 to 47. A `lineHeight` that now falls short is raised to about 1.4× (14 → 20, 12 → 17).
- **Fixed-height rows:** a `height` / `maxHeight` with `numberOfLines` that cannot take the bigger text grows (`minHeight`), the text does not shrink. Look at the container of every edited text before and after.
- No `sed -i` / `perl -pi` on source (CLAUDE.md): Edit tool only. `git diff --numstat | awk '$1=="-"'` must print nothing. `git add` named paths only.
- Commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhcW6UxcP5hVoJaYBMS`.
- No «ما الجديد» entry, no `app.json` version bump (JS and styling only), nothing in `artifacts/api-server` or `lib/`.
- Do not push and do not open a PR in a task: the controller does that.

---

### Task 1: Migrate the 52 literals and lower the ratchet

**Files:** the 14 files in the table; `services/__tests__/typeFloor.test.ts` (ceiling only).

- [ ] **Step 1: List every site.** For each file: `grep -nE 'fontSize: ?([0-9]|1[0-3])\b' <file>` and read the surrounding style. Write a table (file:line, current size, what the text is, chosen token, why) into the report file. A site that is a badge, pill, count or tab-bar label may be `TYPE.dense`; everything a teacher reads as a sentence or a label is `TYPE.caption`.
- [ ] **Step 2: Edit each site** with the Edit tool. Include enough context for a unique match.
- [ ] **Step 3: Fix line heights.** Run `node --test services/__tests__/typeFloor.test.ts`; the line-height test lists any style now under its minimum. Raise each, after looking at its container.
- [ ] **Step 4: Lower the ceiling.** Count what is left with the regex in `typeFloor.test.ts` (`fontSize: ?(\d+)\b`, values < 14, `app/` and `components/` `.tsx`, skipping `dev/`) and set `UNDER_14_CEILING` to exactly that (expected 759 − 52 = 707; if it differs, report why). Do not set it higher than the count.
- [ ] **Step 5: Verify.** From `artifacts/mobile`: `node --test services/__tests__/typeFloor.test.ts services/__tests__/designScale.test.ts services/__tests__/typeScale.test.ts` (fail 0); from the repo root `pnpm run typecheck` (exit 0).
- [ ] **Step 6: Commit** the 14 files + the test, named paths only: `Type floor 1/4: Today and the tabs move to caption 14 / dense 12`.

### Task 2: Verify, look, document

- [ ] **Step 1:** Full mobile suite (`cd artifacts/mobile && pnpm test`, minutes, prints nothing until done) exit 0.
- [ ] **Step 2:** `build:web` (`EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web`) exit 0 and `node scripts/check-web-bundle-size.mjs` ok.
- [ ] **Step 3:** After-screenshots with `e2e/serve.mjs` + `ONLY=today,tools,library,profile OUT=<dir> node e2e/screens.mjs` (Arabic, then again with `UI_LANG=en`), compared with the before-shots the controller took on `main` before any edit. Read the before/after pairs with the Read tool; say exactly which you looked at and which you did not, and compare sha256 of every pair.
- [ ] **Step 4:** Status-log entry at the TOP of `docs/status-log.md`, titled `## The type floor 1/4: Today and the tabs (2026-12-07)`: What, Measured (the new ceiling), Verified, Not verified, What is next (generators, then Classes/exams/homework/marks, then the rest, then iqra.tsx with them). Only what Task 1-2 showed. Commit it.
