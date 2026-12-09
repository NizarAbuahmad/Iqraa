# Teacher navigation: Create · Classes · Library · Account

**Date:** 2026-12-08 · **Status:** implemented in the navigation PR (see docs/superpowers/plans/2026-12-08-teacher-navigation.md for the deviations) · **Part of:** adopting the Iqrra design handoff, step 4 (navigation). Steps 1+2 (typeface, shape) shipped in #1640. Step 3 (section tints) and the tablet rail are separate PRs; this is the first of three.

## Why

The handoff's rule 3 says a phone has **3–4 bottom destinations: Create, Classes, Library, Account**, with hub-and-spoke depth underneath. A teacher's bar today has five — Today, Library, Tools, Messages, Account — and **Classes has no tab at all**: it is reached from Account («شُعَبي» row), from a class card on Today, or from `/classes` links. The user chose the handoff's four-tab shape (2026-12-08) over keeping Today as a fifth tab.

## Decisions (made with the user)

1. **Teacher tabs: four.** Create, Classes, Library, Account. Students and parents **keep their current tabs** (library, school, messages, profile); this PR does not touch them except where a shared file forces it.
2. **Today and Tools merge into Create.** Today already carries the lesson band, the readiness board and a row of quick tools (`PhoneToday.tsx` fires `tool_opened` with `source: 'today'`; the desktop workspace has «أدوات سريعة لهذا الدرس»). Create is Today with the full tools grid under the board.
3. **Messages leaves the teacher's tab bar** and is reached from the bell, which every teacher screen already has (`NotificationBell`: header on a phone, the sidebar, Today's band). The bell's panel ends with an «open inbox» row that does `router.push('/notifications')`, so no entry point is lost.

## Names

| Tab | Arabic | English | Route file | Drawing |
| --- | --- | --- | --- | --- |
| Create | «أنشئ» | Create | `(tabs)/index.tsx` (unchanged) | `tools` |
| Classes | «شُعَبي» | Classes | `(tabs)/my-classes.tsx` (new) | `classes` |
| Library | «المكتبة» | Library | `(tabs)/curriculum.tsx` (unchanged) | `library` |
| Account | «حسابي» | Account | `(tabs)/profile.tsx` (unchanged) | `profile` |

- Arabic is a verb for Create, as the handoff's tone rule asks («أنشئ ورقة عمل»); «شُعَبي» is the word the app already uses for classes (`myClasses`).
- **No new drawing.** `tools` and `classes` are existing `Glyph`s. The `today` drawing is then used by nothing but possibly the tour; if no file uses it, `glyphs.test.ts` fails until it is listed in `HELD` with the reason («the Today tab became Create; kept for the student companion»), or removed from `constants/glyphs.ts`. The plan decides which after a grep.

## Create (the merged screen)

- `(tabs)/index.tsx` keeps being the landing route (`/`), so `isHomePath`, `tourBlocker`, `routeGating` and every `router.replace('/')` are unchanged.
- **Phone:** `PhoneToday` as today (band, lesson card, readiness board) and, below the board, the tools grid. **Desktop:** the two-column workspace as today, with the tools grid under the board in the left column (the «أدوات سريعة» row becomes the grid's first line, not a second copy).
- The grid is extracted from `(tabs)/ai-tools.tsx` into `components/tools/ToolsGrid.tsx` (the cards, `runToolAction`, the «جديد» badge from `useNewTools`, class-scoped params). `ai-tools.tsx` renders the same component, so one grid exists.
- **`/ai-tools` stays registered as a hidden tab route** (`href: null`, the way `iqra` is), so every existing `router.push('/ai-tools')` and `/(tabs)/ai-tools` (2 uses) still lands, and a class-scoped link (`classToolParamsFromRoute`) keeps working. Its `tool_opened` source stays `tools_tab`; Create's grid reports `source: 'create'`.
- If the long Create screen reads badly on a phone in the screenshots, a «الأدوات» shortcut row goes near the top. That is a plan-time call with pictures, not decided here.

## Classes (new tab)

- `app/classes/index.tsx` (554 lines) is split: its body becomes `components/classes/ClassesList.tsx`; the stack screen keeps its back arrow and renders it, and the new tab file `(tabs)/my-classes.tsx` renders it without one.
- **Why `my-classes`, not `classes`:** `(tabs)` is a route group, so `(tabs)/classes.tsx` would serve `/classes` and collide with `app/classes/index.tsx`. The tab's URL is `/my-classes`; `/classes` and `/classes/[id]` stay stack screens above the tabs, so a class detail opened from the tab goes back to the tab.
- **What is in it:** the class list, as today, and one shortcut under the title, «الاختبارات» → `/evaluations` (the only global list; exams already live there). Homework, marks and skills are **per class**, not global: they are the tabs inside `/classes/[id]` (`students · materials · exams · homework · skills`, and `?tab=homework|skills` deep-links). So the Classes tab is the door to them through each class card; no global homework or marks screen is invented.
- Every `router.push('/classes')` (Account row, teaching-plans, Today) keeps working unchanged.

## Messages

- `notifications` stays a registered tab route, hidden for teachers (`tabVisible('notifications')` returns false when `isTeacher`), visible for students and parents as today. All `/(tabs)/notifications` and `pathname: '/notifications'` pushes (5) still land.
- The unread count that was the tab badge is already the bell's badge (`useUnreadMessages`). Nothing new to build; the plan verifies the bell shows on Create, Classes, Library and Account on phone and desktop.

## Visibility matrix (`services/tabVisibility.ts`)

`TabName` gains `'my-classes'`. After this PR:

| Tab | Teacher phone | Teacher desktop | Student / parent |
| --- | --- | --- | --- |
| `index` (Create) | yes | yes | no (forwards, as now) |
| `my-classes` | yes | yes | no |
| `curriculum` | yes | yes | yes |
| `profile` | yes | yes | yes |
| `ai-tools` | hidden | hidden | no |
| `notifications` | hidden | hidden | yes |
| `school` | no | no | yes |
| `iqra` | no | hidden unless `IQRA_CHAT_ENABLED` (off) | no |

"Hidden" means registered with `href: null`, so pushes land but no bar or sidebar entry shows. `tabHref('my-classes')` is `/my-classes`; `tabRoute.test.ts` gains that case.

## The tour (`services/tour.ts`)

Names live on both sides, and `tourTargets.test.ts` reads both. The teacher's steps become:
`welcome` → `lesson` (`today-lesson`) → `prep` (`today-prep`) → `ask` (only while the chat is on) → **`tools`** → **`classes`** (`nav(layout, 'my-classes')`) → `profile` (`nav(layout, 'profile')`).

- `tools` no longer points at the removed `tab-ai-tools` / `nav-ai-tools`; it rings the grid itself through a new target `create-tools` (`<TourTarget id="create-tools">` around the grid). Tour copy for it is reworded in i18n («أدوات إنشاء المواد…»).
- `classes` is a new step with new i18n keys `tourClassesTitle` / `tourClassesBody`.
- `tour.test.ts` and `tourTargets.test.ts` are updated; the e2e `tour.spec.ts` asserts the text «Today», so it becomes «Create». The tour is marked done when it starts, so a bug here costs a teacher their one automatic tour: the e2e journey is the check.

## Other places that name the old tabs

- `services/appHelp.ts`: ~40 how-to entries use `pathKeys: ['tabTools', …]` for the breadcrumb «الأدوات ← …». They switch to the new `tabCreate` key; exam and marks entries gain the Classes tab as their path where the Classes tab is the nearer door.
- `app/calendar/index.tsx:163` shows `t('tabToday')` on a back chip → `tabCreate`.
- `i18n.ts`: new `tabCreate` (ar/en) and `tabClasses` (ar/en), plus the two tour keys. `tabToday` and `tabTools` stay while anything uses them; the plan greps and removes any that end up unused (`typeFloor`/i18n tests catch an orphan).
- `CommandPalette` builds its nav list from `tabEntries`, so ⌘K follows automatically.
- Academy lessons (`services/academy.ts`) name tabs in their copy; the plan greps «تبويب الأدوات / تبويب اليوم» and fixes each.

## What does not change

Students' and parents' tabs; the `index` route; the lesson bar rule (`showLessonBar`: not on Create, since `index` still carries the lesson card); `useTodayLesson`; the tab bar's style (it only gains the fourth item); the bottom bar's hide-on-keyboard behaviour; the Quran font and corners.

## Out of scope (next PRs)

- **Section tints** (create/classes/library) and the route-to-section map: PR 2. In this PR nothing reads a section, so the map is not built here. (An earlier outline put it here; it moves, because nothing uses it yet.)
- **Rail at 600–899 px** and the desktop side sheet: PR 3. The desktop breakpoint stays 900; the "side sheet" is the generators' existing docked preview.
- Chips as quick actions, 28 px sheets, remaining non-pill buttons, student theming.

## Risks and checks

- **The tour is the sharpest edge** (above): rename drift silently drops a step. Pinned by `tourTargets.test.ts`; verified end to end by `e2e/tests/tour.spec.ts`.
- **Class detail "back"**: from the Classes tab, a class opened at `/classes/[id]` must go back to the tab, and from Today's class card to Create. Checked by hand on web and in the e2e journey (teacher makes a class, opens it, goes back).
- **Hidden tabs**: `href: null` routes must not appear in the bar, the sidebar or ⌘K; `tabVisibility.test.ts` pins the matrix above for both layouts and all three roles.
- **Create gets long.** Screenshots at phone (360, 390), tablet and desktop, light and dark, RTL; a «الأدوات» shortcut row is the fallback.
- **Native tab bar** with four items (down from five) is unverified on a device; no native module changes, so no `app.json` `version` bump.
- **«ما الجديد»** entry for teachers describing the new bar, dated the merge day.
- Everything ships over the web deploy and the `preview` OTA; the `production` OTA stays manual.

## Verification the plan must run

`pnpm run typecheck`; mobile tests (`tabVisibility`, `tabRoute`, `tour`, `tourTargets`, `glyphs`, `whatsNew`, `fontFamilies`, `typeFloor`, `designScale`); `build:web` + `check-web-bundle-size`; the Playwright smoke and tour specs; `screens.mjs` before/after for Create, Classes (tab), Library, Account on phone and desktop in both schemes.
