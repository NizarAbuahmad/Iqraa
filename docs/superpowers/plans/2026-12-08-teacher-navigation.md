# Teacher navigation (Create · Classes · Library · Account) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A teacher's bottom bar (and desktop sidebar) shows four destinations — Create, Classes, Library, Account — instead of five, with Today and Tools merged into Create and Messages reached from the bell.

**Architecture:** `(tabs)/index.tsx` stays the landing route and becomes "Create": today's lesson band and readiness board with the full tools grid underneath. The grid is extracted from `(tabs)/ai-tools.tsx` into one shared component, so `/ai-tools` (kept as a hidden route) and Create render the same cards. The class list is extracted from `app/classes/index.tsx` into a component that both the existing stack screen and a new `(tabs)/my-classes.tsx` tab render. Tab visibility stays one pure function (`services/tabVisibility.ts`), which the phone bar, the sidebar and ⌘K all read through `buildTabEntries`.

**Tech Stack:** Expo Router (tabs in the `(tabs)` group), React Native / react-native-web, `node --test` with `--experimental-strip-types` for pure tests and source-guard tests, Playwright for the browser journey.

**Spec:** `docs/superpowers/specs/2026-12-08-teacher-navigation-design.md`. Read it first. Where this plan departs from it, the departure is listed under *Deviations from the spec* below and again in the task that makes it.

## Deviations from the spec

1. **Help breadcrumbs keep «الأدوات».** The spec says ~40 `appHelp` entries switch from `tabTools` to `tabCreate`. The Create screen keeps a section heading «الأدوات» / "Tools" over its grid, so the ~51 Arabic and ~5 English strings that say «من «الأدوات» ← «بعد الحصة» …» stay true. The breadcrumb gains its true first hop instead: `['tabCreate', 'tabTools', …]`, rendered «أنشئ ← الأدوات ← بعد الحصة ← التقييمات». Only strings that say *tab* («تبويب «اليوم»», «تبويب «الأدوات»», "the Today tab", "the Tools tab") are reworded.
2. **Tour order.** On a phone the tools grid sits above the ask card, so the `tools` step comes before `ask` (the tour would otherwise scroll down, then back up).
3. **«أدوات سريعة» row is replaced, not kept.** Both layouts drop the four-card quick row; the full grid under a «الأدوات» heading replaces it (spec: "becomes the grid's first line"). `quickTools` stays returned by `useTodayLesson` (no other consumer; removing it is out of scope).
4. **Compact phone tiles.** `ToolsGrid` takes a `compact` prop (no description line, 48 px icon box) that Create uses on a phone, to keep the screen from getting long. This is the spec's "compact variant" mitigation, decided here instead of at screenshot time; Task 8 still checks the pictures and names the fallback.

## Global Constraints

Copied from the spec and `CLAUDE.md`; every task's requirements include them.

- **Teacher tabs are exactly four:** Create «أنشئ» (`index`), Classes «شُعَبي» (`my-classes`, URL `/my-classes`), Library «المكتبة» (`curriculum`), Account «حسابي» (`profile`). Students and parents keep `school · curriculum · notifications · profile`; do not change them.
- **Names:** Arabic «أنشئ» / English "Create"; «شُعَبي» / "Classes". The Latin product name is **Iqrra** (two r's) in copy; the Arabic brand «إقرأ».
- **`(tabs)/classes.tsx` must not exist** (route group collides with `app/classes/`): the tab file is `my-classes.tsx`.
- **Hidden tabs stay registered** with `HIDDEN` (`tabBarButton: () => null`), so every `router.push('/ai-tools')`, `/(tabs)/ai-tools` and `/notifications` still lands.
- **No new drawing** for a tab: Create draws `tools`, Classes draws `classes`. The `today` drawing goes to `HELD` in `glyphs.test.ts` with its reason.
- **Do not add `insets.top` on a tab screen** — the lesson bar above already pays it. A tab-embedded screen clears the absolute tab bar through `useBottomTabBarHeight()`.
- **Tour:** a step names its target in two places; `tourTargets.test.ts` reads both. The tour is marked done when it starts: the e2e tour spec is the check.
- **A visible change adds a «ما الجديد» entry** (`services/whatsNew.ts`), dated the merge day; never edit a shipped `id`.
- **Fonts/scales:** font sizes come from `TYPE`, spacing from `SPACE`, radii from `RADIUS` (`designScale.test.ts` ratchets; ceiling 99 / 336 / 1369 must not rise). Text on a concept colour goes through `readableOn`. No `palette` import in files under `components/{math,lab,quran,corners,englishHub,publicGames,skills}` (not touched here).
- **No `sed -i` / `perl -pi` on source** (UTF-8 Arabic). Use the Edit tool, or a Node script that builds strings from code and then read the `git diff`. A `git diff --stat` line reading `Bin N -> M bytes` for a text file means corruption.
- **No native module changes** → no `app.json` `version` bump. Ships through the web deploy and the `preview` OTA; the `production` OTA stays manual.
- Run from `artifacts/mobile` unless a step says otherwise. One test file: `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<name>.test.ts`. The whole suite is `pnpm test` (prints nothing until it finishes — minutes, not a hang).
- Commit with `git add <named paths>` only (never `-A`/`.`); check `git diff --cached --stat` first.

## File Structure

| File | Change | Responsibility |
| --- | --- | --- |
| `services/i18n.ts` | modify | `tabCreate`, `tabClasses`, tour + «ما الجديد» keys; reworded strings that say *tab* |
| `services/toolLaunch.ts` | create | Pure: the params a tool opens with (class scope / today's lesson / saved pick) |
| `services/__tests__/toolLaunch.test.ts` | create | Pins `toolLaunchParams` |
| `components/tools/ToolsGrid.tsx` | create | The tools grid: cards, launch, «جديد» badge. One copy. |
| `app/(tabs)/ai-tools.tsx` | rewrite | Header + `ToolsGrid` (stays a hidden route) |
| `components/classes/ClassesList.tsx` | create (git mv) | The class list, its «new class» sheet; `embedded` + `bottomInset` for the tab |
| `app/classes/index.tsx` | rewrite | Stack screen: back arrow + `ClassesList` |
| `app/(tabs)/my-classes.tsx` | create | The Classes tab |
| `components/today/PhoneToday.tsx`, `app/(tabs)/index.tsx` | modify | Create: tools grid under the board |
| `services/tabVisibility.ts`, `services/tabRoute.ts` | modify | `'my-classes'`, the new matrix |
| `app/(tabs)/_layout.tsx` | modify | Entries, icons, titles |
| `services/tour.ts` | modify | Steps: `create-tools`, `classes` |
| `services/appHelp.ts` | modify | Breadcrumb first hop, labels |
| `app/calendar/index.tsx` | modify | Back chip says Create |
| `services/whatsNew.ts` | modify | Teacher entry |
| tests | modify/create | `tabVisibility`, `tabRoute`, `tour`, `tourTargets`, `glyphs`, `appHelp`, new `toolsGrid`, `classesTab`; `e2e/tests/tour.spec.ts` |
| `docs/status-log.md`, `STATUS.md` | modify | Write-up at the top of the log; STATUS.md only if a line stops being true |

---

### Task 1: Copy keys (additive)

Add every new string first, so later tasks only reference keys that exist. Nothing reads them yet.

**Files:**
- Modify: `artifacts/mobile/services/i18n.ts` (ar block ~lines 101–4269, en block ~4270–8293)

**Interfaces:**
- Produces: `tabCreate`, `tabClasses`, `tourClassesTitle`, `tourClassesBody`, `whatsNewNewNavTitle`, `whatsNewNewNavBody` (ar + en); reworded `tourToolsTitle`, `tourToolsBody`.

- [ ] **Step 1: Add the tab names**

Edit (ar), old → new:

```
    tabToday: 'اليوم',
```
→
```
    tabToday: 'اليوم',
    tabCreate: 'أنشئ',
    tabClasses: 'شُعَبي',
```

Edit (en):

```
    tabToday: 'Today',
```
→
```
    tabToday: 'Today',
    tabCreate: 'Create',
    tabClasses: 'Classes',
```

(Each old string occurs once; if the Edit tool says it does not, grep `tabToday:` and include the following line.)

- [ ] **Step 2: Reword the tools tour step and add the classes step**

Edit (ar):

```
    tourToolsTitle: 'الأدوات',
    tourToolsBody: 'كل أدوات التحضير في مكان واحد: الاختبارات وأوراق العمل والشرائح والأنشطة والتحديات.',
```
→
```
    tourToolsTitle: 'الأدوات',
    tourToolsBody: 'من هنا تنشئ الاختبارات وأوراق العمل والشرائح والأنشطة والتحديات، وكلها تفتح على درسك.',
    tourClassesTitle: 'شُعَبي',
    tourClassesBody: 'شُعَبك وطلبتك وواجباتهم وعلاماتهم، وهنا أيضًا الاختبارات. افتح أي شعبة لترى كل شيء عنها.',
```

Edit (en):

```
    tourToolsTitle: 'Tools',
    tourToolsBody: 'All your preparation tools in one place: quizzes, worksheets, slides, activities and challenges.',
```
→
```
    tourToolsTitle: 'Tools',
    tourToolsBody: 'Make quizzes, worksheets, slides, activities and challenges from here. Each one opens on your lesson.',
    tourClassesTitle: 'Classes',
    tourClassesBody: 'Your classes, students, homework and marks, and your exams too. Open a class to see everything about it.',
```

- [ ] **Step 3: Add the «ما الجديد» strings**

Find the existing `whatsNewNewLookBody:` line in each block (`grep -n "whatsNewNewLookBody" services/i18n.ts`) and add directly after it, ar block:

```
    whatsNewNewNavTitle: 'شريط تنقّل أبسط',
    whatsNewNewNavBody: 'صار في الأسفل أربعة تبويبات: «أنشئ» (اليوم والأدوات معًا) و«شُعَبي» و«المكتبة» و«حسابي». والرسائل صارت من جرس الإشعارات في الأعلى.',
```

en block:

```
    whatsNewNewNavTitle: 'A simpler bar',
    whatsNewNewNavBody: 'The bar now has four tabs: Create (Today and Tools together), Classes, Library and Profile. Messages are one tap away from the bell at the top.',
```

- [ ] **Step 4: Verify**

Run (from `artifacts/mobile`): `pnpm run typecheck`
Expected: no errors (`TranslationKey` is derived from the en block; the ar block must have the same keys — a missing one fails here).

Then: `ls services/__tests__ | grep -i i18n` and run each test file it lists with the single-file command from Global Constraints.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/i18n.ts
git commit -m "i18n: Create and Classes tab names, tour and what's-new copy for the four-tab bar"
```

---

### Task 2: `toolLaunchParams` and `ToolsGrid`

Extract the tools grid so one component serves `/ai-tools` and Create. The params logic goes in a pure function so it can be pinned.

**Files:**
- Create: `artifacts/mobile/services/toolLaunch.ts`
- Create: `artifacts/mobile/services/__tests__/toolLaunch.test.ts`
- Create: `artifacts/mobile/components/tools/ToolsGrid.tsx`
- Rewrite: `artifacts/mobile/app/(tabs)/ai-tools.tsx`
- Create: `artifacts/mobile/services/__tests__/toolsGrid.test.ts`

**Interfaces:**
- Produces: `toolLaunchParams(args: { routeParams?: Record<string, string>; forClass: ClassToolParams | null; lessonParams: Record<string, string> | null; pickParams: Record<string, string> }): Record<string, string>`
- Produces: `ToolsGrid(props: { source: 'tools_tab' | 'create'; forClass?: ClassToolParams | null; lessonParams?: Record<string, string> | null; compact?: boolean })`
- Consumes: `TAB_TOOLS`, `ToolDef` (`services/toolCatalog`); `pickPrefillParams` (`services/lessonPrep`); `loadLessonPick` (`services/lessonContext`); `classToolParamsFromRoute`, `ClassToolParams` (`services/classToolParams`); `toolBadgeKey` (`services/whatsNew`); `useNewTools` (`hooks/useWhatsNew`).

- [ ] **Step 1: Write the failing test for the params rule**

Create `artifacts/mobile/services/__tests__/toolLaunch.test.ts`:

```ts
// The params a tool opens with. Three sources, one rule: a class decides the
// scope when the teacher came from one; otherwise the lesson Create is showing;
// otherwise the saved pick. An explicit `routeParams.topic` wins whole — the
// lesson's grade must not ride along with someone else's topic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toolLaunchParams } from '../toolLaunch.ts';

const pick = { topic: 'Pick', gradeIdx: '0', subjectIdx: '0' };
const today = { topic: 'Today', gradeIdx: '0', subjectIdx: '1' };

test('a class decides the scope, and the lesson is not read at all', () => {
  const out = toolLaunchParams({
    forClass: { classId: 'c1', gradeIdx: '2', subjectIdx: '1' },
    lessonParams: today,
    pickParams: pick,
  });
  assert.deepEqual(out, { classId: 'c1', gradeIdx: '2', subjectIdx: '1' });
});

test('with no class, the lesson Create is showing wins over the saved pick', () => {
  assert.deepEqual(toolLaunchParams({ forClass: null, lessonParams: today, pickParams: pick }), today);
});

test('with neither, the saved pick is used', () => {
  assert.deepEqual(toolLaunchParams({ forClass: null, lessonParams: null, pickParams: pick }), pick);
});

test('explicit route params win over the lesson, key by key', () => {
  const out = toolLaunchParams({ routeParams: { mode: 'x', subjectIdx: '9' }, forClass: null, lessonParams: today, pickParams: pick });
  assert.deepEqual(out, { topic: 'Today', gradeIdx: '0', subjectIdx: '9', mode: 'x' });
});

test('an explicit topic carries no lesson with it', () => {
  const out = toolLaunchParams({ routeParams: { topic: 'Mine' }, forClass: null, lessonParams: today, pickParams: pick });
  assert.deepEqual(out, { topic: 'Mine' });
});

test('explicit route params still win over a class', () => {
  const out = toolLaunchParams({ routeParams: { subjectIdx: '5' }, forClass: { classId: 'c1', subjectIdx: '1' }, lessonParams: null, pickParams: {} });
  assert.deepEqual(out, { classId: 'c1', subjectIdx: '5' });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/toolLaunch.test.ts`
Expected: FAIL — cannot find module `../toolLaunch.ts`.

- [ ] **Step 3: Implement it**

Create `artifacts/mobile/services/toolLaunch.ts`:

```ts
/**
 * The params a tool opens with — pure, so `node --test` can pin it
 * (services/__tests__/toolLaunch.test.ts). Used by components/tools/ToolsGrid.tsx.
 *
 * Arrived from a class: the class decides the scope, so no lesson is read — the
 * saved pick can belong to another subject, and a topic from one subject under
 * another's indices is refused as a conflict. Otherwise the lesson the caller
 * is showing (Create passes Today's), else the saved pick. An explicit
 * `routeParams.topic` wins whole: the lesson's grade must not ride along with
 * somebody else's topic. Explicit route params always win, key by key.
 */
import type { ClassToolParams } from './classToolParams.ts';

export function toolLaunchParams(args: {
  routeParams?: Record<string, string>;
  forClass: ClassToolParams | null;
  lessonParams: Record<string, string> | null;
  pickParams: Record<string, string>;
}): Record<string, string> {
  const { routeParams, forClass, lessonParams, pickParams } = args;
  if (forClass) return { ...forClass, ...routeParams } as Record<string, string>;
  const lesson = routeParams?.topic ? {} : (lessonParams ?? pickParams);
  return { ...lesson, ...routeParams };
}
```

- [ ] **Step 4: Run it to verify it passes**

Run the same command. Expected: 6 tests PASS.

- [ ] **Step 5: Create `ToolsGrid`**

Create `artifacts/mobile/components/tools/ToolsGrid.tsx` (the card markup is the old `ToolCard` from `ai-tools.tsx`, moved; `compact` and `source` are new):

```tsx
/**
 * The tools grid — every tool on one flat list. One copy: the Tools route
 * (`/ai-tools`, a hidden tab now) and the Create tab both render it, so a card
 * cannot differ between them.
 *
 * `source` is what `tool_opened` reports, so the two doors stay separable in
 * analytics. `lessonParams` is the lesson the caller shows (Create passes
 * Today's, so a card opens on the lesson its band names, not on a saved pick that
 * can disagree); without it the saved pick prefills, as the Tools tab always did.
 * `compact` drops the description line and shrinks the icon box — Create uses it
 * on a phone, where the screen is already long.
 */
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ConceptIcon } from '@/components/ui/Glyph';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useViewportWidth } from '@/hooks/useViewportWidth';
import { useNewTools } from '@/hooks/useWhatsNew';
import { DESKTOP_BREAKPOINT } from '@/constants/layout';
import { SPACE, TYPE } from '@/constants/theme';
import { trackEvent } from '@/services/analytics';
import { openGeogebraGraphing } from '@/services/geogebra';
import { pickPrefillParams } from '@/services/lessonPrep';
import { loadLessonPick } from '@/services/lessonContext';
import type { ClassToolParams } from '@/services/classToolParams';
import { readableOn } from '@/services/readableColor';
import { toolBadgeKey } from '@/services/whatsNew';
import { toolLaunchParams } from '@/services/toolLaunch';
import { TAB_TOOLS, type ToolDef } from '@/services/toolCatalog';

export type ToolsGridProps = {
  source: 'tools_tab' | 'create';
  /** Set when the teacher came from a class's الموارد tab. */
  forClass?: ClassToolParams | null;
  lessonParams?: Record<string, string> | null;
  compact?: boolean;
};

async function launch(
  tool: ToolDef,
  lang: 'ar' | 'en',
  source: ToolsGridProps['source'],
  forClass: ClassToolParams | null,
  lessonParams: Record<string, string> | null,
) {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  trackEvent('tool_opened', { toolId: tool.id, source });
  if (tool.externalAction === 'geogebra-graphing') {
    await openGeogebraGraphing();
    return;
  }
  if (!tool.route) return;
  // The saved pick is read only when nothing above it decides the scope.
  const pickParams = forClass || lessonParams ? {} : (pickPrefillParams(await loadLessonPick(), lang) as Record<string, string>);
  router.push({
    pathname: tool.route as any,
    params: toolLaunchParams({ routeParams: tool.routeParams, forClass, lessonParams, pickParams }),
  });
}

function ToolCard({
  tool, source, forClass, lessonParams, compact, phone, badgeKey,
}: {
  tool: ToolDef;
  source: ToolsGridProps['source'];
  forClass: ClassToolParams | null;
  lessonParams: Record<string, string> | null;
  compact: boolean;
  /** Two to a row on a phone; the desktop grid sizes its own columns. */
  phone: boolean;
  /** The card's label: a fixed one, or «جديد» while the tool is new (`toolBadgeKey`). */
  badgeKey?: string;
}) {
  const colors = useColors();
  const { t, isRTL, lang } = useLanguage();
  const surface = useSurface();
  const isExternal = !!tool.externalAction;

  // The icon on top, centred, the way a launcher tile reads.
  return (
    <PressableScale
      onPress={() => { void launch(tool, lang as 'ar' | 'en', source, forClass, lessonParams); }}
      style={[styles.gridCard, phone && styles.gridCardPhone, compact && styles.gridCardCompact, surface]}
    >
      <View style={[styles.gridIconWrap, compact && styles.gridIconWrapCompact, { backgroundColor: tool.color + '1A', borderRadius: 16 }]}>
        <ConceptIcon icon={tool.icon} glyph={tool.glyph} size={compact ? 24 : 32} color={readableOn(tool.color, colors.card, 3)} />
      </View>
      <View style={[styles.gridTitleRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Text style={[styles.cardTitle, { color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', textAlign: 'center' }]}>
          {t((tool.tabTitleKey ?? tool.titleKey) as any)}
        </Text>
        {badgeKey && (
          <View style={[styles.badge, { backgroundColor: tool.color + '22' }]}>
            <Text style={[styles.badgeText, { color: readableOn(tool.color, colors.card), fontFamily: 'ReadexPro_600SemiBold' }]}>
              {t(badgeKey as any)}
            </Text>
          </View>
        )}
      </View>
      {!compact && (
        <Text
          style={[styles.cardDesc, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: 'center' }]}
          numberOfLines={2}
        >
          {t((tool.tabDescKey ?? tool.descKey) as any)}
        </Text>
      )}
      {isExternal && <Ionicons name="open-outline" size={14} color={colors.mutedForeground} />}
    </PressableScale>
  );
}

export function ToolsGrid({ source, forClass = null, lessonParams = null, compact = false }: ToolsGridProps) {
  const { isRTL } = useLanguage();
  const viewportW = useViewportWidth();
  const isDesktop = Platform.OS === 'web' && viewportW >= DESKTOP_BREAKPOINT;
  const newTools = useNewTools();

  return (
    <View style={[styles.list, isDesktop ? styles.listGrid : styles.listGridPhone, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
      {TAB_TOOLS.map(tool => (
        <ToolCard
          key={tool.id}
          tool={tool}
          source={source}
          forClass={forClass}
          lessonParams={lessonParams}
          compact={compact && !isDesktop}
          phone={!isDesktop}
          badgeKey={toolBadgeKey(tool, newTools)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10, paddingBottom: 8 },
  listGrid: { flexWrap: 'wrap', gap: 14 },
  listGridPhone: { flexWrap: 'wrap', gap: SPACE.md },
  gridCard: {
    flexBasis: '31%',
    flexGrow: 1,
    minWidth: 220,
    alignItems: 'center',
    padding: 20,
    gap: 8,
  },
  // Two to a row: the desktop tile's 220px floor would leave one column on a phone.
  gridCardPhone: { flexBasis: '46%', minWidth: 0, padding: SPACE.lg },
  gridCardCompact: { padding: SPACE.md, gap: SPACE.xs },
  gridIconWrap: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  gridIconWrapCompact: { width: 48, height: 48, marginBottom: 0 },
  gridTitleRow: { alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
  cardTitle: { fontSize: TYPE.body },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: TYPE.dense },
  cardDesc: { fontSize: TYPE.caption, lineHeight: 20 },
});
```

If `tool.routeParams` is not typed `Record<string, string> | undefined`, the typechecker will say so in Step 8; widen the `routeParams` parameter of `toolLaunchParams` to `ToolDef['routeParams']` rather than casting at the call site.

- [ ] **Step 6: Rewrite `ai-tools.tsx` to use it**

Overwrite `artifacts/mobile/app/(tabs)/ai-tools.tsx` (hidden tab route; same header and demo note as before):

```tsx
/**
 * The Tools route. Since the four-tab bar (2026-12-08) it is not a tab any more:
 * the same grid lives on Create. The route stays registered, hidden, so every
 * `router.push('/ai-tools')` and a class's «أنشئ مادة جديدة» (which passes
 * `classId`/`gradeIdx`/`subjectIdx`) still lands here.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { CONTENT_MAX_WIDTH } from '@/constants/layout';
import { DEMO_MODE } from '@/services/ai/demoMode';
import { AiSourceBadge } from '@/components/ui/AiSourceBadge';
import { ToolsGrid } from '@/components/tools/ToolsGrid';
import { TYPE } from '@/constants/theme';
import { classToolParamsFromRoute } from '@/services/classToolParams';

export default function AIToolsScreen() {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  // Not insets.top: the tab layout's lesson bar sits above this screen and
  // already pays for the status bar.
  const topPad = 16;
  // Set only when the teacher tapped «أنشئ مادة جديدة» inside a class.
  const routeParams = useLocalSearchParams<{ classId?: string; gradeIdx?: string; subjectIdx?: string }>();
  const forClass = classToolParamsFromRoute(routeParams);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: 120, width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.foreground, fontFamily: 'ReadexPro_700Bold', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('aiTools')}
        </Text>
        {DEMO_MODE ? (
          <AiSourceBadge isRTL={isRTL} />
        ) : (
          <View style={[styles.aiBadge, { backgroundColor: colors.primary + '18', borderRadius: 20, alignSelf: isRTL ? 'flex-end' : 'flex-start', flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Ionicons name="sparkles-outline" size={14} color={colors.primary} />
            <Text style={[styles.aiBadgeText, { color: colors.primary, fontFamily: 'ReadexPro_600SemiBold' }]}>
              {t('poweredByAI')}
            </Text>
          </View>
        )}
        <Text style={[styles.subtitle, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
          {t('aiToolsSubtitle')}
        </Text>
      </View>

      {/* One flat grid of tools. WORKFLOW still orders the list, and still groups the home screen and command palette. */}
      <View style={styles.section}>
        <ToolsGrid source="tools_tab" forClass={forClass} />
      </View>

      {DEMO_MODE && (
        <View style={[styles.note, { backgroundColor: colors.muted, borderRadius: colors.radius, marginHorizontal: 20, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Ionicons name="information-circle" size={16} color={colors.mutedForeground} />
          <Text style={[styles.noteText, { color: colors.mutedForeground, fontFamily: 'Almarai_400Regular', textAlign: isRTL ? 'right' : 'left' }]}>
            {t('aiToolsNote')}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 20, borderBottomWidth: 1 },
  title: { fontSize: 28, marginBottom: 8 },
  aiBadge: { alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 10 },
  aiBadgeText: { fontSize: TYPE.dense },
  subtitle: { fontSize: TYPE.body, lineHeight: 23 },
  section: { paddingTop: 16, paddingHorizontal: 20 },
  note: { alignItems: 'flex-start', gap: 8, padding: 14, marginBottom: 20 },
  noteText: { flex: 1, fontSize: TYPE.caption, lineHeight: 20 },
});
```

- [ ] **Step 7: Write the source-guard test**

Create `artifacts/mobile/services/__tests__/toolsGrid.test.ts`:

```ts
// One tools grid, two doors. The Tools route and Create both render ToolsGrid;
// this fails if a copy of the cards comes back, or if the two stop reporting
// separate analytics sources.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

test('the Tools route renders the shared grid and defines no card of its own', () => {
  const src = read('app', '(tabs)', 'ai-tools.tsx');
  assert.match(src, /<ToolsGrid\b[^>]*source="tools_tab"/);
  assert.doesNotMatch(src, /function ToolCard|TAB_TOOLS/);
});

test('the grid reports the source it was given, not a literal', () => {
  const src = read('components', 'tools', 'ToolsGrid.tsx');
  assert.match(src, /trackEvent\('tool_opened', \{ toolId: tool\.id, source \}\)/);
  assert.doesNotMatch(src, /source: 'tools_tab'/);
});
```

- [ ] **Step 8: Verify**

Run: `pnpm run typecheck` — expected: no errors.
Run: `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/toolLaunch.test.ts services/__tests__/toolsGrid.test.ts services/__tests__/designScale.test.ts services/__tests__/typeFloor.test.ts` — expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add artifacts/mobile/services/toolLaunch.ts artifacts/mobile/services/__tests__/toolLaunch.test.ts artifacts/mobile/services/__tests__/toolsGrid.test.ts artifacts/mobile/components/tools/ToolsGrid.tsx "artifacts/mobile/app/(tabs)/ai-tools.tsx"
git diff --cached --stat
git commit -m "Extract the tools grid into one component shared by the Tools route and Create"
```

---

### Task 3: `ClassesList` component

Move the class list out of the stack screen so a tab can render it. No tab is registered yet, so nothing changes for users.

**Files:**
- Move: `artifacts/mobile/app/classes/index.tsx` → `artifacts/mobile/components/classes/ClassesList.tsx` (`git mv`)
- Create: `artifacts/mobile/app/classes/index.tsx`
- Create: `artifacts/mobile/services/__tests__/classesTab.test.ts`

**Interfaces:**
- Produces: `ClassesList(props: { embedded?: boolean; bottomInset?: number })` — `embedded` hides the back arrow and the stack-screen top inset and shows the «الاختبارات» shortcut; `bottomInset` is the tab-bar height the list and the «شعبة جديدة» button clear.

- [ ] **Step 1: Write the failing guard test**

Create `artifacts/mobile/services/__tests__/classesTab.test.ts`:

```ts
// The class list is one component rendered by two screens: the stack screen
// (/classes, with a back arrow) and the Classes tab (/my-classes, inside the
// bar). The tab's URL is /my-classes because `(tabs)` is a route group:
// `(tabs)/classes.tsx` would serve /classes and collide with app/classes/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');

test('the stack screen only wraps the shared list', () => {
  const src = read('app', 'classes', 'index.tsx');
  assert.match(src, /<ClassesList\s*\/>/);
  assert.doesNotMatch(src, /FlatList/, 'the list moved to components/classes/ClassesList.tsx');
});

test('the shared list can run embedded in a tab', () => {
  const src = read('components', 'classes', 'ClassesList.tsx');
  assert.match(src, /export function ClassesList\(\{[^}]*embedded[^}]*bottomInset/);
  assert.match(src, /embedded \? 12 : insets\.top \+ 12/, 'an embedded list must not pay the status bar again');
  assert.match(src, /\{embedded \? null : <BackButton/);
});

test('no tab file may be named classes.tsx', () => {
  assert.equal(existsSync(join(root, 'app', '(tabs)', 'classes.tsx')), false);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/classesTab.test.ts`
Expected: FAIL (the stack screen still holds `FlatList`; `components/classes/ClassesList.tsx` does not exist).

- [ ] **Step 3: Move the file and rewrite the stack screen**

```bash
mkdir -p components/classes
git mv app/classes/index.tsx components/classes/ClassesList.tsx
```

Create `artifacts/mobile/app/classes/index.tsx`:

```tsx
/**
 * Classes list, as a stack screen (back arrow). The list itself is
 * components/classes/ClassesList.tsx, which the Classes tab (`/my-classes`)
 * renders too.
 */
import React from 'react';
import { ClassesList } from '@/components/classes/ClassesList';

export default function ClassesScreen() {
  return <ClassesList />;
}
```

- [ ] **Step 4: Edit `ClassesList.tsx`**

Apply these edits with the Edit tool.

(a) The entry points. Old:

```tsx
export default function ClassesScreen() {
  return (
    <RosterConsentGate>
      <ClassesList />
    </RosterConsentGate>
  );
}

function ClassesList() {
  const colors = useColors();
```
New:

```tsx
export function ClassesList({ embedded = false, bottomInset = 0 }: { embedded?: boolean; bottomInset?: number }) {
  return (
    <RosterConsentGate>
      <ClassesListBody embedded={embedded} bottomInset={bottomInset} />
    </RosterConsentGate>
  );
}

/** The one global list a teacher has next to their classes: exams live in /evaluations, not under a class. */
function EvaluationsShortcut() {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  const surface = useSurface();
  return (
    <Pressable
      onPress={() => router.push('/evaluations')}
      accessibilityRole="button"
      accessibilityLabel={t('evaluations')}
      style={[styles.shortcut, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <Ionicons name="document-text-outline" size={20} color={colors.primary} />
      <Text style={{ flex: 1, color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}>
        {t('evaluations')}
      </Text>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </Pressable>
  );
}

function ClassesListBody({ embedded, bottomInset }: { embedded: boolean; bottomInset: number }) {
  const colors = useColors();
```

(b) Imports — add next to the existing `IconTile` import:

```tsx
import { useSurface } from '@/components/ui/Surface';
```

(c) Hero: it sits under the lesson bar in the tab, which already pays the status bar. Old:

```tsx
      <View style={[styles.hero, { backgroundColor: ACCENT_FILL, paddingTop: insets.top + 12 }]}>
```
New:

```tsx
      <View style={[styles.hero, { backgroundColor: ACCENT_FILL, paddingTop: embedded ? 12 : insets.top + 12 }]}>
```

(d) Back arrow. Old:

```tsx
          <BackButton color="#fff" />
```
New:

```tsx
          {embedded ? null : <BackButton color="#fff" />}
```

(e) List padding and header. Old:

```tsx
          contentContainerStyle={[{ padding: 20, paddingBottom: 100, gap: 12 }, centered]}
```
New:

```tsx
          contentContainerStyle={[{ padding: 20, paddingBottom: 100 + (embedded ? bottomInset : 0), gap: 12 }, centered]}
```

Old:

```tsx
          ListHeaderComponent={
            displayError ? (
              <LoadError message={displayError} onRetry={() => { setError(''); void refetch(); }} />
            ) : null
          }
```
New:

```tsx
          ListHeaderComponent={
            <>
              {embedded ? <EvaluationsShortcut /> : null}
              {displayError ? (
                <LoadError message={displayError} onRetry={() => { setError(''); void refetch(); }} />
              ) : null}
            </>
          }
```

(f) The «شعبة جديدة» button clears the tab bar. Old:

```tsx
        style={[styles.fab, { backgroundColor: ACCENT_FILL, bottom: insets.bottom + 24, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
```
New:

```tsx
        style={[styles.fab, { backgroundColor: ACCENT_FILL, bottom: (embedded ? bottomInset : insets.bottom) + 24, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
```

(g) Style. Add inside `StyleSheet.create({ … })` after `center:`:

```tsx
  shortcut: { alignItems: 'center', gap: SPACE.md, padding: SPACE.lg },
```
and extend the theme import: `import { TYPE } from '@/constants/theme';` → `import { SPACE, TYPE } from '@/constants/theme';`.

(`useBottomTabBarHeight` already includes the bottom safe-area inset, which is why the tab uses `bottomInset` instead of `insets.bottom + …`.)

- [ ] **Step 5: Verify**

Run: `pnpm run typecheck` — expected: no errors.
Run: `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/classesTab.test.ts services/__tests__/designScale.test.ts services/__tests__/typeFloor.test.ts services/__tests__/cornerTheme.test.ts` — expected: PASS.

Run `grep -rn "app/classes/index" --include=*.ts --include=*.tsx --include=*.md .. | grep -v node_modules | head` and fix any test or doc that reads the moved file by its old path (the `typeFloor`/`designScale` tests scan directories, so they follow the move).

- [ ] **Step 6: Commit**

```bash
git add components/classes/ClassesList.tsx app/classes/index.tsx services/__tests__/classesTab.test.ts
git diff --cached --stat
git commit -m "Extract the class list so a tab can render it"
```

---

### Task 4: Create — the tools grid under the board

`(tabs)/index.tsx` stays the landing; both layouts get the full grid in place of the four-card quick row.

**Files:**
- Modify: `artifacts/mobile/components/today/PhoneToday.tsx` (quick tools block ~lines 277–300; destructure line 64)
- Modify: `artifacts/mobile/app/(tabs)/index.tsx` (quick tools block ~lines 285–310; destructure line 96)
- Modify: `artifacts/mobile/services/__tests__/toolsGrid.test.ts` (add Create guards)

**Interfaces:**
- Consumes: `ToolsGrid` (Task 2); `toolParams: Record<string, string>` from `useTodayLesson`.
- Produces: tour target id `create-tools` (registered by `<TourTarget id="create-tools">` in both layouts).

- [ ] **Step 1: Add the failing guards**

Append to `artifacts/mobile/services/__tests__/toolsGrid.test.ts`:

```ts
test('Create renders the grid on both layouts, on the lesson its band shows, and registers the tour target', () => {
  for (const file of [['components', 'today', 'PhoneToday.tsx'], ['app', '(tabs)', 'index.tsx']]) {
    const src = read(...file);
    assert.match(src, /<ToolsGrid\b[^>]*source="create"[^>]*lessonParams=\{toolParams\}/, file.join('/'));
    assert.match(src, /<TourTarget id="create-tools"/, file.join('/'));
    assert.doesNotMatch(src, /source: 'today'/, `${file.join('/')} still reports the old quick-tools source`);
  }
});
```

Run `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/toolsGrid.test.ts` — expected: FAIL on the new test.

- [ ] **Step 2: Phone**

In `components/today/PhoneToday.tsx`:

Old:

```tsx
          <Entrance index={section++}>
            <View style={s.group}>
              <Text style={[s.sectionTitle, { color: colors.foreground, textAlign: align }]}>{t('homeQuickTools')}</Text>
              <View style={[s.toolsRow, { flexDirection: rowDir }]}>
                {quickTools.map(tool => (
                  <PressableScale
                    key={tool.id}
                    onPress={() => {
                      trackEvent('tool_opened', { toolId: tool.id, source: 'today' });
                      router.push({ pathname: tool.route as never, params: toolParams as never });
                    }}
                    style={[s.tool, surface]}
                  >
                    <View style={[s.toolIcon, { backgroundColor: tool.color + '1A' }]}>
                      <ConceptIcon icon={tool.icon} glyph={tool.glyph} size={20} color={readableOn(tool.color, colors.card, 3)} />
                    </View>
                    <Text numberOfLines={2} style={[s.toolText, { color: colors.foreground }]}>
                      {t(tool.titleKey as never)}
                    </Text>
                  </PressableScale>
                ))}
              </View>
            </View>
          </Entrance>
```
New:

```tsx
          {/* The whole catalog, on this lesson: Create is Today with the tools under the board. */}
          <Entrance index={section++}>
            <View style={s.group}>
              <Text style={[s.sectionTitle, { color: colors.foreground, textAlign: align }]}>{t('tabTools')}</Text>
              <TourTarget id="create-tools" reveal={revealInScroll}>
                <ToolsGrid source="create" lessonParams={toolParams} compact />
              </TourTarget>
            </View>
          </Entrance>
```

Add the import beside the other component imports: `import { ToolsGrid } from '@/components/tools/ToolsGrid';`. Remove `quickTools` from the destructure on line 64. Then for each of `ConceptIcon`, `readableOn`, `PressableScale`, `trackEvent`, `surface` and the styles `toolsRow`, `tool`, `toolIcon`, `toolText`: run `grep -c "<name>" components/today/PhoneToday.tsx`; where the only hit left is the import (or the style definition), delete it. (Do not remove one still used elsewhere in the file — the typechecker will not flag an unused import, so check by grep.)

- [ ] **Step 3: Desktop**

In `app/(tabs)/index.tsx`:

Old:

```tsx
          {/* Quick tools */}
          <Text style={[s.sectionTitle, { color: colors.foreground, textAlign: align }]}>{t('homeQuickTools')}</Text>
          <View style={[{ flexDirection: rowDir, gap: 12 }]}>
            {quickTools.map(tool => (
              <PressableScale
                key={tool.id}
                onPress={() => {
                  trackEvent('tool_opened', { toolId: tool.id, source: 'today' });
                  router.push({ pathname: tool.route as never, params: toolParams as never });
                }}
                style={[s.tool, surface]}
                accessibilityLabel={t(tool.titleKey as never)}
              >
                <View style={[s.toolIcon, { backgroundColor: tool.color + '1F' }]}>
                  <ConceptIcon icon={tool.icon} glyph={tool.glyph} size={24} color={readableOn(tool.color, colors.card, 3)} />
                </View>
                <Text numberOfLines={1} style={[s.toolText, { color: colors.foreground }]}>
                  {t(tool.titleKey as never)}
                </Text>
              </PressableScale>
            ))}
          </View>
```
New:

```tsx
          {/* Tools: the whole catalog, on this lesson */}
          <Text style={[s.sectionTitle, { color: colors.foreground, textAlign: align }]}>{t('tabTools')}</Text>
          <TourTarget id="create-tools">
            <ToolsGrid source="create" lessonParams={toolParams} />
          </TourTarget>
```

Add `import { ToolsGrid } from '@/components/tools/ToolsGrid';`, remove `quickTools` from the destructure on line 96, and prune imports/styles that grep shows are now unused (`readableOn` and `ConceptIcon` are probably still used elsewhere in this file — check, do not assume).

- [ ] **Step 4: Verify**

Run: `pnpm run typecheck` — expected: no errors.
Run the single-file command for `toolsGrid`, `designScale`, `typeFloor` — expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/today/PhoneToday.tsx "app/(tabs)/index.tsx" services/__tests__/toolsGrid.test.ts
git diff --cached --stat
git commit -m "Create: the full tools grid under the readiness board, on both layouts"
```

---

### Task 5: The four-tab bar — visibility, route, layout, Classes tab, tour (atomic)

One commit, because the suite is only green when the matrix, the layout, the tour and the tests move together (`tourTargets.test.ts` fails the moment `ai-tools` is hidden while a step still points at it).

**Files:**
- Modify: `artifacts/mobile/services/tabVisibility.ts`, `artifacts/mobile/services/tabRoute.ts` (comment only)
- Modify: `artifacts/mobile/services/__tests__/tabVisibility.test.ts`, `tabRoute.test.ts`, `tour.test.ts`, `tourTargets.test.ts`, `glyphs.test.ts`
- Modify: `artifacts/mobile/app/(tabs)/_layout.tsx`
- Create: `artifacts/mobile/app/(tabs)/my-classes.tsx`
- Modify: `artifacts/mobile/services/tour.ts`
- Modify: `e2e/tests/tour.spec.ts`

**Interfaces:**
- Produces: `TabName` includes `'my-classes'`; `tabHref('my-classes') === '/my-classes'`; teacher steps `tools → create-tools`, `classes → nav(layout, 'my-classes')`.
- Consumes: `ClassesList` (Task 3), `create-tools` target (Task 4), keys from Task 1.

- [ ] **Step 1: Update the tests first (red)**

`services/__tests__/tabVisibility.test.ts`:

Old: `const ALL: TabName[] = ['index', 'iqra', 'school', 'curriculum', 'ai-tools', 'notifications', 'profile'];`
New: `const ALL: TabName[] = ['index', 'iqra', 'school', 'my-classes', 'curriculum', 'ai-tools', 'notifications', 'profile'];`

Old:

```ts
test('a teacher on a phone: Today, Library, Tools, Messages, Profile — the chat leaves the bar', () => {
  assert.deepEqual(shown({ isTeacher: true, isDesktop: false }), ['index', 'curriculum', 'ai-tools', 'notifications', 'profile']);
});

test('a teacher on desktop keeps the chat in the sidebar beside Today', () => {
  assert.deepEqual(shown({ isTeacher: true, isDesktop: true, chatEnabled: true }), ['index', 'iqra', 'curriculum', 'ai-tools', 'notifications', 'profile']);
});
```
New:

```ts
test('a teacher on a phone: Create, Classes, Library, Profile — Tools and Messages leave the bar', () => {
  assert.deepEqual(shown({ isTeacher: true, isDesktop: false }), ['index', 'my-classes', 'curriculum', 'profile']);
});

test('a teacher on desktop keeps the chat in the sidebar beside Create', () => {
  assert.deepEqual(shown({ isTeacher: true, isDesktop: true, chatEnabled: true }), ['index', 'iqra', 'my-classes', 'curriculum', 'profile']);
});

test('Tools is never a tab and Messages is a student/parent tab only, but both routes stay registered', () => {
  for (const isDesktop of [false, true]) {
    for (const isTeacher of [false, true]) assert.equal(tabVisible('ai-tools', { isTeacher, isDesktop }), false);
    assert.equal(tabVisible('notifications', { isTeacher: true, isDesktop }), false);
    assert.equal(tabVisible('notifications', { isTeacher: false, isDesktop }), true);
    assert.equal(tabVisible('my-classes', { isTeacher: false, isDesktop }), false);
  }
  const layout = read('app', '(tabs)', '_layout.tsx');
  assert.match(layout, /name: 'ai-tools'/, 'the hidden Tools route must stay registered');
  assert.match(layout, /name: 'notifications'/, 'the hidden Messages route must stay registered');
});
```

(`read` is defined further down the same file; move the two `const root`/`const read` lines above the first test, or place the new test after them. Keep `ALL`-based tests where they are.)

Add to the lesson-bar test: after `assert.equal(showLessonBar('/ai-tools', teacher), true);` insert `assert.equal(showLessonBar('/my-classes', teacher), true);`.

Replace the `index.tsx` test's name/comment: `'a teacher on a phone is shown Today, not forwarded to the chat'` → `'a teacher on a phone is shown Create (Today's band and board), not forwarded to the chat'`. Assertions unchanged.

`services/__tests__/tabRoute.test.ts` — append:

```ts
test('the Classes tab lives at /my-classes, never /classes (that is the stack screen)', () => {
  assert.equal(tabHref('my-classes'), '/my-classes');
  assert.equal(isTabActive('/my-classes', 'my-classes'), true);
  assert.equal(isTabActive('/classes/abc', 'my-classes'), false);
  assert.equal(isTabActive('/my-classes-x', 'my-classes'), false);
});
```

`services/__tests__/tour.test.ts` — replace the four teacher assertions (tools before ask; classes added):

Old line 84: `  assert.deepEqual(ids('teacher', 'phone'), [null, 'today-lesson', 'today-prep', 'today-ask', 'tab-ai-tools', 'tab-profile']);`
New: `  assert.deepEqual(ids('teacher', 'phone'), [null, 'today-lesson', 'today-prep', 'create-tools', 'today-ask', 'tab-my-classes', 'tab-profile']);`

Old line 88: `  assert.deepEqual(ids('teacher', 'desktop'), [null, 'today-lesson', 'today-prep', 'nav-iqra', 'nav-ai-tools', 'nav-profile']);`
New: `  assert.deepEqual(ids('teacher', 'desktop'), [null, 'today-lesson', 'today-prep', 'create-tools', 'nav-iqra', 'nav-my-classes', 'nav-profile']);`

Old line 92: `  assert.deepEqual(ids('teacher', 'phone', false), [null, 'today-lesson', 'today-prep', 'tab-ai-tools', 'tab-profile']);`
New: `  assert.deepEqual(ids('teacher', 'phone', false), [null, 'today-lesson', 'today-prep', 'create-tools', 'tab-my-classes', 'tab-profile']);`

Old line 93: `  assert.deepEqual(ids('teacher', 'desktop', false), [null, 'today-lesson', 'today-prep', 'nav-ai-tools', 'nav-profile']);`
New: `  assert.deepEqual(ids('teacher', 'desktop', false), [null, 'today-lesson', 'today-prep', 'create-tools', 'nav-my-classes', 'nav-profile']);`

Also grep `services/__tests__/tour.test.ts` for the word "tools" in test titles/comments and adjust any that describe the old step.

`services/__tests__/tourTargets.test.ts`: old `const TABS: TabName[] = ['index', 'iqra', 'school', 'curriculum', 'ai-tools', 'notifications', 'profile'];` → `const TABS: TabName[] = ['index', 'iqra', 'school', 'my-classes', 'curriculum', 'ai-tools', 'notifications', 'profile'];`

`services/__tests__/glyphs.test.ts`: old `const HELD: Partial<Record<GlyphId, string>> = {};` → 

```ts
const HELD: Partial<Record<GlyphId, string>> = {
  today: 'the Today tab became Create, which draws `tools`; unused until a tab or card needs it',
};
```

Run: `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/tabVisibility.test.ts services/__tests__/tabRoute.test.ts services/__tests__/tour.test.ts services/__tests__/tourTargets.test.ts services/__tests__/glyphs.test.ts`
Expected: FAIL (type errors on `'my-classes'` are not enforced by strip-types, so expect assertion failures on the matrix, the steps and the HELD entry).

- [ ] **Step 2: `tabVisibility.ts`**

Old:

```ts
export type TabName = 'index' | 'iqra' | 'school' | 'curriculum' | 'ai-tools' | 'notifications' | 'profile';
```
New:

```ts
export type TabName = 'index' | 'iqra' | 'school' | 'my-classes' | 'curriculum' | 'ai-tools' | 'notifications' | 'profile';
```

Old:

```ts
  switch (name) {
    case 'index': return isTeacher;
    case 'iqra': return isTeacher && isDesktop && chatEnabled;
    case 'school': return !isTeacher;
    case 'ai-tools': return isTeacher;
    case 'curriculum':
    case 'notifications':
    case 'profile':
      return true;
  }
```
New:

```ts
  switch (name) {
    case 'index': return isTeacher;
    case 'iqra': return isTeacher && isDesktop && chatEnabled;
    case 'school': return !isTeacher;
    case 'my-classes': return isTeacher;
    // Never a tab since 2026-12-08: the grid lives on Create. The route stays registered (hidden).
    case 'ai-tools': return false;
    // A teacher reaches Messages from the bell; students and parents keep the tab.
    case 'notifications': return !isTeacher;
    case 'curriculum':
    case 'profile':
      return true;
  }
```

Prepend to the header comment (after the first paragraph):

```
 * Since 2026-12-08 a teacher has four tabs — Create (the old Today with the
 * tools under it), Classes (`my-classes`, because `(tabs)/classes` would
 * collide with the `/classes` stack screens), Library, Profile. Tools and
 * Messages leave their bar but stay registered, hidden, so every push to them
 * still lands (Messages is one tap from the bell).
```

In `services/tabRoute.ts` add one line to the header comment: ` * `my-classes` is `/my-classes` (the tab) — `/classes` and `/classes/[id]` are stack screens above the tabs.`

- [ ] **Step 3: The Classes tab file**

Create `artifacts/mobile/app/(tabs)/my-classes.tsx`:

```tsx
/**
 * The Classes tab (`/my-classes`). Named `my-classes`, not `classes`: `(tabs)`
 * is a route group, so `(tabs)/classes.tsx` would serve `/classes` and collide
 * with the stack screens in app/classes/. `/classes` and `/classes/[id]` stay
 * above the tabs, so a class opened from here goes back here.
 */
import React from 'react';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { ClassesList } from '@/components/classes/ClassesList';

export default function MyClassesTab() {
  const bottomInset = useBottomTabBarHeight();
  return <ClassesList embedded bottomInset={bottomInset} />;
}
```

- [ ] **Step 4: The layout**

In `app/(tabs)/_layout.tsx`:

`iconNameFor`: old `case 'index': return 'grid-outline';` → `case 'index': return 'sparkles-outline';` and add `case 'my-classes': return 'people-outline';` after `case 'school'`. (`'ai-tools'` keeps its case.)

`buildTabEntries`: replace the `index` entry's comment, title and icon. Old:

```tsx
      /*
        The teacher's landing on both sizes: the lesson and what is still
        missing from it — the two-column workspace on desktop, PhoneToday on a
        phone (see index.tsx). A parent or student never sees it; index.tsx
        forwards them.
      */
      name: 'index',
      titleKey: 'tabToday',
      visible: tabVisible('index', { isTeacher, isDesktop }),
      icon: tabIcon('today'),
```
New:

```tsx
      /*
        Create — the teacher's landing on both sizes: the lesson, what is still
        missing from it, and the tools to make it (the two-column workspace on
        desktop, PhoneToday on a phone; see index.tsx). It was «اليوم» until
        2026-12-08, when Today and Tools merged. A parent or student never sees
        it; index.tsx forwards them.
      */
      name: 'index',
      titleKey: 'tabCreate',
      visible: tabVisible('index', { isTeacher, isDesktop }),
      icon: tabIcon('tools'),
```

Insert after the `iqra` entry (before `school`):

```tsx
    {
      // The class list inside the bar. The URL is /my-classes — see my-classes.tsx.
      name: 'my-classes',
      titleKey: 'tabClasses',
      visible: tabVisible('my-classes', { isTeacher, isDesktop }),
      icon: tabIcon('classes'),
    },
```

Replace the `ai-tools` entry comment so the next reader knows why it is hidden: old `name: 'ai-tools',` block → add above `name:` the line `// Hidden: the grid is on Create. Registered so /ai-tools (and a class's «أنشئ مادة جديدة») still lands.` The entry's other fields stay.

In the `Tabs` comment block above `tabEntries.map`, replace «it is Today («اليوم»)» with «it is Create («أنشئ»)». In the `!isDesktop` branch comment, replace «(on Today it sits in the band instead)» with «(on Create it sits in the band instead)».

- [ ] **Step 5: The tour**

In `services/tour.ts`, teacher steps. Old:

```ts
        // Phone: the ask card sits on Today, below the fold. Desktop: it is the sidebar's chat.
        // Neither exists while the chat is off (`IQRA_CHAT_ENABLED`).
        ...(chatEnabled
          ? [step('ask', layout === 'phone' ? 'today-ask' : 'nav-iqra', 'tourAskTitle', 'tourAskBody')]
          : []),
        step('tools', nav(layout, 'ai-tools'), 'tourToolsTitle', 'tourToolsBody'),
        step('profile', nav(layout, 'profile'), 'tourProfileTitle', 'tourProfileBody'),
```
New:

```ts
        // The tools grid sits on Create under the board, above the ask card on a phone, so it is walked first.
        step('tools', 'create-tools', 'tourToolsTitle', 'tourToolsBody'),
        // Phone: the ask card sits on Create, below the grid. Desktop: it is the sidebar's chat.
        // Neither exists while the chat is off (`IQRA_CHAT_ENABLED`).
        ...(chatEnabled
          ? [step('ask', layout === 'phone' ? 'today-ask' : 'nav-iqra', 'tourAskTitle', 'tourAskBody')]
          : []),
        step('classes', nav(layout, 'my-classes'), 'tourClassesTitle', 'tourClassesBody'),
        step('profile', nav(layout, 'profile'), 'tourProfileTitle', 'tourProfileBody'),
```

Also in that file's doc comment for `homeRouteFor`: «Today for a teacher» → «Create for a teacher».

- [ ] **Step 6: The e2e tour spec**

In `e2e/tests/tour.spec.ts`:

Old: `    // Bounded: a teacher's tour is five steps; ten means Next never reaches Done.`
New: `    // Bounded: a teacher's tour is six steps; ten means Next never reaches Done.`

Old:

```
    // The last step is "Step 5 of 5" — a window this size shows the sidebar flavour,
    // five steps (six while the AI chat is on: `IQRA_CHAT_ENABLED` adds its ask step).
```
New:

```
    // The last step is "Step 6 of 6" — a window this size shows the sidebar flavour,
    // six steps (seven while the AI chat is on: `IQRA_CHAT_ENABLED` adds its ask step).
```

Old: `    await expect(tour.getByText("Step 5 of 5", { exact: true })).toBeVisible();`
New: `    await expect(tour.getByText("Step 6 of 6", { exact: true })).toBeVisible();`

Old: `    await expect(page.getByText("Today", { exact: true }).first()).toBeVisible();`
New: `    await expect(page.getByText("Create", { exact: true }).first()).toBeVisible();`

Also update the file's opening comment and test title: "land on Today" → "land on Create", "walked through Today once" → "walked through Create once" (the `test("…")` title is only a label).

- [ ] **Step 7: Verify**

Run: `pnpm run typecheck` — expected: no errors (a `switch` over `TabName` without a case fails here).
Run the five test files from Step 1 — expected: PASS.
Run: `pnpm test` (whole mobile suite) — expected: all PASS. If `appHelp.test.ts` or `whatsNew.test.ts` fail for a reason that belongs to a later task, note it and continue; any other failure is this task's to fix.

- [ ] **Step 8: Commit**

```bash
git add services/tabVisibility.ts services/tabRoute.ts services/tour.ts services/__tests__/tabVisibility.test.ts services/__tests__/tabRoute.test.ts services/__tests__/tour.test.ts services/__tests__/tourTargets.test.ts services/__tests__/glyphs.test.ts "app/(tabs)/_layout.tsx" "app/(tabs)/my-classes.tsx" ../../e2e/tests/tour.spec.ts
git diff --cached --stat
git commit -m "Teacher navigation: Create, Classes, Library, Account — Tools and Messages leave the bar"
```

---

### Task 6: Copy that names the old tabs

Make every string and screen that says *tab* true again. Per *Deviations* #1, «من «الأدوات» ← …» strings stay.

**Files:**
- Modify: `artifacts/mobile/services/appHelp.ts`
- Modify: `artifacts/mobile/services/__tests__/appHelp.test.ts`
- Modify: `artifacts/mobile/app/calendar/index.tsx:163`
- Modify: `artifacts/mobile/services/i18n.ts`

- [ ] **Step 1: Update the help test (red)**

In `services/__tests__/appHelp.test.ts`, old: `    assert.match(a.text, /<tabTools> ← <toolsAfterClass> ← <evaluations>/);`
New: `    assert.match(a.text, /<tabCreate> ← <tabTools> ← <toolsAfterClass> ← <evaluations>/);`

Run `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/appHelp.test.ts` — expected: FAIL.

- [ ] **Step 2: Breadcrumbs in `appHelp.ts`**

62 entries start `pathKeys: ['tabTools',` and the tool-section places at ~line 430 use `pathKeys: ['tabTools', section.titleKey]`. Both gain `'tabCreate'` as first hop. Do it with a script that builds the strings (no `sed`), then read the diff. Save as `/tmp/claude-0/s/863651709402/scratchpad/appHelpPath.mjs`:

```js
import { readFileSync, writeFileSync } from 'node:fs';
const file = process.argv[2];
const src = readFileSync(file, 'utf8');
const from = "pathKeys: ['tabTools',";
const to = "pathKeys: ['tabCreate', 'tabTools',";
const n = src.split(from).length - 1;
writeFileSync(file, src.split(from).join(to));
console.log(`replaced ${n}`);
```

Run: `node /tmp/claude-0/s/863651709402/scratchpad/appHelpPath.mjs services/appHelp.ts`
Expected: `replaced 63` (62 entries + the section places). Then `git diff --stat services/appHelp.ts` must show a plain text diff, 63 lines changed, no `Bin`.

Then three single-line edits in the same file:

- `id: 'today-screen', route: '/(tabs)', labelKey: 'tabToday',` → `labelKey: 'tabCreate',`
- `id: 'lesson-prep', route: '/(tabs)', labelKey: 'tabToday',` → `labelKey: 'tabCreate',`
- `id: 'tools', route: '/ai-tools', labelKey: 'tabTools', pathKeys: [],` → `pathKeys: ['tabCreate'],`

- [ ] **Step 3: Calendar back chip**

`app/calendar/index.tsx:163`: old `{t('tabToday')}</Text>` → `{t('tabCreate')}</Text>`.

- [ ] **Step 4: Strings that say *tab*** (Edit tool; ar then en)

`howTodayScreen` (ar): old begins `'تبويب «اليوم» (لحساب المعلم) هو أول ما يفتح: يعرض الحصة الآن أو القادمة من «جدول الحصص» ودرسها، وزر «ابدأ الحصة الآن» و«تغيير الدرس»، ثم «جاهزية الدرس» (ما يحتاجه الدرس من مواد وما أُنشئ منها)، و«أدوات سريعة لهذا الدرس»، و«شُعَبي». ولتظهر حصتك فيه أضف جدولك الأسبوعي.'`
New: `'تبويب «أنشئ» (لحساب المعلم) هو أول ما يفتح: يعرض الحصة الآن أو القادمة من «جدول الحصص» ودرسها، وزر «ابدأ الحصة الآن» و«تغيير الدرس»، ثم «جاهزية الدرس» (ما يحتاجه الدرس من مواد وما أُنشئ منها)، ثم «الأدوات» لإنشاء أي مادة لهذا الدرس. ولتظهر حصتك فيه أضف جدولك الأسبوعي.'`

(The «شُعَبي» list is now its own tab; the sentence no longer lists it.)

`howTodayScreen` (en): old `'The Today tab (on a teacher account) is what opens first: it shows the current or next period from your Weekly schedule and its lesson, "Start class now" and "Change lesson", then "Lesson readiness" (the materials the lesson needs and which exist), "Quick tools for this lesson" and "My classes". Add your weekly schedule so your class shows there.'`
New: `'The Create tab (on a teacher account) is what opens first: it shows the current or next period from your Weekly schedule and its lesson, "Start class now" and "Change lesson", then "Lesson readiness" (the materials the lesson needs and which exist), then "Tools" to make any material for this lesson. Add your weekly schedule so your class shows there.'`

`howLessonPrep` (ar): replace the opening `في تبويب «اليوم» تعرض` with `في تبويب «أنشئ» تعرض`; (en) `On the Today tab "Lesson readiness"` → `On the Create tab "Lesson readiness"`.

`faqA3` (ar): `كلها في تبويب «الأدوات»، وبعضها` → `كلها في تبويب «أنشئ» تحت «الأدوات»، وبعضها`; (en) `all in the Tools tab, and some` → `all under Tools on the Create tab, and some`.

Academy (ar): 
- `academyTodayTitle: 'تبويب «اليوم»: من أين تبدأ'` → `'تبويب «أنشئ»: من أين تبدأ'`
- `academyTodaySummary: '«اليوم» أول ما يفتح في حسابك: درس حصتك، وما بقي من تحضيره، وأدوات سريعة له.'` → `'«أنشئ» أول ما يفتح في حسابك: درس حصتك، وما بقي من تحضيره، وأدوات إنشاء موادّه.'`
- `academyTodayStep1: 'في أعلى «اليوم» بطاقة الدرس.` → `'في أعلى «أنشئ» بطاقة الدرس.` (rest of the string unchanged)
- `academyTodayTip1: 'كل أداة تفتحها من «اليوم» تفتح` → `'كل أداة تفتحها من «أنشئ» تفتح`
- `academyTodayTip2: 'أضف «جدول الحصص» من «حسابي»، فيعرض «اليوم» درس` → `…فيعرض «أنشئ» درس`

Academy (en):
- `academyTodayTitle: 'Today: where to start'` → `'Create: where to start'`
- `academyTodaySummary: 'Today is the first screen you see: your lesson, what is left to prepare for it, and quick tools for it.'` → `'Create is the first screen you see: your lesson, what is left to prepare for it, and the tools to make it.'`
- `academyTodayStep1: 'The lesson card sits at the top of Today.` → `'The lesson card sits at the top of Create.`
- `academyTodayTip1: 'Every tool you open from Today opens` → `'Every tool you open from Create opens`
- `academyTodayTip2: '…and Today shows your next period\'s lesson` → `…and Create shows your next period\'s lesson`

Leave shipped «ما الجديد» texts (`whatsNewBoardRedoBody`, `whatsNewWhiteboardBody`) alone: they describe a release as it was.

Then list what is left and decide each by reading it: `grep -n "تبويب «الأدوات»\|تبويب الأدوات\|تبويب «اليوم»\|the Tools tab\|the Today tab" services/i18n.ts` — expected: no output. Also `grep -n "Quick tools\|أدوات سريعة" services/i18n.ts` — each remaining hit is either the `homeQuickTools` key itself (leave: unused strings are harmless; remove the key only if `grep -rn homeQuickTools app components` shows no user and the i18n parity test still passes) or a historical «ما الجديد» body.

- [ ] **Step 5: Verify**

Run: `pnpm run typecheck`, the `appHelp` test file, and `pnpm test` — expected: PASS (the `appHelp` tests include checks that every `pathKeys`/`labelKey` is a real translation key).

- [ ] **Step 6: Commit**

```bash
git add services/appHelp.ts services/__tests__/appHelp.test.ts app/calendar/index.tsx services/i18n.ts
git diff --cached --stat
git commit -m "Copy: help paths, calendar chip and Academy name the Create tab"
```

---

### Task 7: «ما الجديد», status log, status page

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`
- Modify: `docs/status-log.md` (top)
- Modify: `STATUS.md` (only a line that stops being true)
- Modify: `docs/superpowers/specs/2026-12-08-teacher-navigation-design.md` (status line)

- [ ] **Step 1: The entry**

In `services/whatsNew.ts`, add above the `iqrra-new-look` entry (newest first). Use the day the PR merges as `date` (today is 2026-12-08; if the merge slips, change it, or it stays hidden until it comes):

```ts
  {
    id: 'four-tab-bar',
    date: '2026-12-08',
    roles: ['teacher'],
    titleKey: 'whatsNewNewNavTitle',
    bodyKey: 'whatsNewNewNavBody',
    route: '/my-classes',
  },
```

Run `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/whatsNew.test.ts`. If the "entry's route is a real screen" test cannot resolve `/my-classes` (a route inside the `(tabs)` group), delete the `route:` line and re-run; a plain entry is fine.

- [ ] **Step 2: The log entry**

`head -30 docs/status-log.md` and copy the heading format of the top entry. Add above it a «Teacher navigation: Create · Classes · Library · Account» entry: what changed (four tabs; Create = Today + tools grid; `/my-classes`; Tools and Messages hidden routes; tour gains `create-tools` and `classes`, six steps); the deviations listed at the top of this plan; what was verified (copy the real command results from Task 8, not an expectation); what was not (a device's native bar with four items; a real teacher's tour on a phone).

- [ ] **Step 3: STATUS.md and the spec**

`grep -n "Today\|Tools tab\|tab bar\|five tabs" STATUS.md` — edit only a line that is no longer true (a line stating the teacher's tabs). In the spec, change `**Status:** design, awaiting review` to `**Status:** implemented in the navigation PR (see docs/superpowers/plans/2026-12-08-teacher-navigation.md for the deviations)`.

- [ ] **Step 4: Verify and commit**

Run `pnpm test`; expected: PASS.

```bash
git add services/whatsNew.ts ../../docs/status-log.md ../../STATUS.md ../../docs/superpowers/specs/2026-12-08-teacher-navigation-design.md
git diff --cached --stat
git commit -m "What's new, status log: the four-tab teacher bar"
```

(Omit `STATUS.md` from `git add` if you did not change it.)

---

### Task 8: Verify end to end, then ship

**Files:** none new; this task produces evidence and the PR.

- [ ] **Step 1: Everything CI runs**

From the repo root: `pnpm run typecheck` — expected: no errors.
From `artifacts/mobile`: `pnpm test` — expected: PASS.
From `artifacts/api-server`: only needed if a file there changed (none should have): skip, and say so in the PR.

- [ ] **Step 2: Build the web bundle and check its size**

```bash
EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web
node scripts/check-web-bundle-size.mjs
```
Expected: the build finishes and the size check passes (entry under the 23 MiB ceiling).

- [ ] **Step 3: Playwright smoke and tour**

Follow *Browser smoke test* in `CLAUDE.md` (throwaway database, migrate, seed, build API, build web, `cd e2e && E2E_DATABASE_URL=<throwaway> pnpm test`). Expected: every spec PASS, in particular `tour.spec.ts` (six steps) and the teacher-to-student journey. If the journey fails on a click that named «Today» or «Tools», fix that locator, and say so in the PR.

- [ ] **Step 4: Pictures**

Serve the build (`node e2e/serve.mjs`, port 8098) and run `e2e/screens.mjs` with `ONLY=` set to the teacher screens for Create, Classes (add `my-classes` to the harness by copying how `curriculum` is declared in `e2e/screens.mjs`), Library and Account, at phone (360 and 390 wide) and desktop, light and dark, Arabic. Compare with the baseline set in the scratchpad (`m3-before/`). Check and write down in the PR:

1. The phone bar shows four items and the fourth is not clipped; every label fits on one line.
2. Create on a phone: board, then «الأدوات» with compact two-per-row tiles; the bottom is not hidden by the bar. **If it reads as too long or as a repeat of the board's rows, the named fallback is a «الأدوات» shortcut row near the top (a follow-up, not this PR).**
3. Classes tab: no doubled status-bar gap under the lesson bar; the «شعبة جديدة» button sits above the bar; the «الاختبارات» shortcut opens `/evaluations`; opening a class and pressing back returns to Classes.
4. Desktop: sidebar rows are Create, Classes, Library, Account (+ chat only if enabled); the bell shows in the sidebar; ⌘K lists the same four.
5. A student account's bar is unchanged (library, school, messages, profile).

- [ ] **Step 5: Push and the PR**

```bash
git push -u origin claude/friendly-archimedes-dlp04o
```
PR #1645 (docs-only draft) is on this branch: retitle it «Teacher navigation: Create · Classes · Library · Account», replace its body with the sections *What changed*, *Deviations from the spec*, *Verified*, *Not verified* (native bar on a device; a phone-sized tour by a real teacher), «ما الجديد» entry added (yes), and the screenshots, and keep it a **draft** until the user says to mark it ready. Do not merge. After the user merges: the web bundle deploys and the `preview` OTA publishes on their own; `production` stays manual.

---

## Self-Review

**Spec coverage** (spec section → task):

- Decisions 1–3 (four tabs; Today+Tools → Create; Messages → bell) → Tasks 4, 5.
- Names table, no new drawing, `today` glyph HELD → Tasks 1, 5 (HELD entry in `glyphs.test.ts`).
- Create: landing unchanged; phone and desktop composition; grid extracted; `/ai-tools` stays hidden with `source` split; shortcut-row fallback → Tasks 2, 4, 8 (picture check names the fallback).
- Classes: split `app/classes/index.tsx`; `my-classes`; shortcut «الاختبارات»; `/classes` pushes keep working → Tasks 3, 5.
- Messages: hidden for teachers, bell already links `/notifications` → Task 5 (matrix + registered-route guard); the bell on all four screens → Task 8, picture check 4.
- Visibility matrix and `tabHref('my-classes')` → Task 5 tests.
- Tour: `create-tools`, `classes`, i18n keys, `tour.test`/`tourTargets.test`, e2e «Today»→«Create» → Tasks 1, 4, 5.
- Other places naming old tabs: `appHelp` (deviation #1), calendar chip, i18n `tabCreate`/`tabClasses`, CommandPalette (follows `tabEntries`, no edit), Academy copy → Tasks 1, 6.
- What does not change; out of scope (tints, rail) → untouched. The spec's note that `tabToday`/`tabTools` stay while used holds: `tabTools` is the grid heading and a breadcrumb hop; `tabToday` now has no reader after Task 6 — leave it (an unused string is harmless; removing it is a separate cleanup).
- Risks: tour drift (Task 5 tests + Task 8 e2e), class-detail back (Task 8 picture check 3), hidden tabs (Task 5 tests), Create length (deviation #4 + Task 8), native bar (stated as not verified), «ما الجديد» (Task 7).

**Placeholder scan:** no TBD/TODO; every code step has code; the two conditionals (whatsNew `route`, unused-import pruning) state the rule and the check.

**Type consistency:** `toolLaunchParams` args and `ToolsGridProps` match their uses in `launch`, `ToolCard`, `ai-tools.tsx`, `PhoneToday`, `index.tsx`; `ClassesList({ embedded, bottomInset })` matches `my-classes.tsx` and the guard test's regexp; `TabName` `'my-classes'` matches the layout entry, `tabHref`, the tour step (`nav(layout, 'my-classes')` → `tab-my-classes` / `nav-my-classes`, registered by `TourTabButton` / `SidebarRow` from `entry.name`), and the test lists; `create-tools` is the id in `tour.ts`, both layouts and both tests; i18n keys `tabCreate`, `tabClasses`, `tourClassesTitle`, `tourClassesBody`, `whatsNewNewNavTitle`, `whatsNewNewNavBody` match their users.
