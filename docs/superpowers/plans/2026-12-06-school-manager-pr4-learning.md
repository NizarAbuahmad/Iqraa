# School manager, PR 4: the manager tour and the guide — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to work through this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A school manager is walked through `/manage-school` the first time they open it, can replay that walk-through from the same screen, and can read — or be sent — a short Arabic guide, «دليل مدير المدرسة», that works signed out.

**Architecture:** The first-run tour machinery (`services/tour.ts`, `tourStore.ts`, `components/tour/TourHost.tsx`) assumes one tour per role that runs on that role's home screen. PR 4 adds a second *kind* of tour, `manager`, that runs on `/manage-school`: its own step list, its own per-account done flag, its own autostart (called by the manager's overview screen, not by the root), and an end rule that follows the kind (leaving `/manage-school` ends it, as leaving home ends the first). The guide is pure content in `services/managerGuide.ts` drawn by one public route, `app/manager-guide.tsx`, added to `PUBLIC_ROUTES` the way `/legal` is. No API change, no migration.

**Tech Stack:** Expo Router / React Native (`artifacts/mobile`), `node --test`, Playwright (`e2e/`).

**Spec:** `docs/superpowers/specs/2026-12-04-school-manager-design.md` §5 «Learning to use it» and §6 PR 4. Reads with `docs/superpowers/specs/2026-10-26-first-run-tour-design.md` (the machinery being extended). PRs 1–3 are on branch `claude/beautiful-cori-udnqcs` (#1598); this PR stacks on them.

## Open decisions (rulings; the controller does not ask)

1. **The tour runs on `/manage-school`, not `/school`.** The spec says `/school`, which is the students' tab (PR 2's ruling 1). The spec's four stops were «the Today card, the review inbox, follow-up, the school code». The Today card lives on another screen and appears only when something waits, so a tour on `/manage-school` cannot ring it: the **welcome card names it in words** and the four pointing steps are the review row, the teachers' list, «المتابعة» and the settings chip.
2. **The manager tour is independent of the first-run tour.** Its done flag is per account on this device (`@iqra_tour_manager_done_v1:<userId>`), set **when it starts** (as the first-run tour does, so a killed process never shows it twice). The first-run tour's age gate (`TOUR_SINCE`, `TOUR_MAX_AGE_DAYS`) does **not** apply: the trigger is "first time this person opens the manager screen", and a teacher who became a manager a year after signing up should meet it.
3. **The device-wide switch applies.** `@iqra_tour_off_v1 = '1'` suppresses the manager tour's autostart too (the e2e journeys set it). A **replay** ignores both the flag and the switch, as the first-run replay does.
4. **Replay** is a «جولة سريعة» chip on the manager overview, beside the guide link. It is not added to Profile (Profile's row replays the home tour for every role).
5. **A step whose target is not on screen is left out up front** (`beginTour`'s `isAvailable`), so a school with no teachers yet gets three pointing steps, not a hole.
6. **The guide is a public route**, `/manager-guide`, because the spec wants it sendable to a principal before the school starts. It is **not** a `/legal` document (`isLegalDocId` is about two store-required documents) and not under `/manage-school` (which needs a manager). It calls no API and holds nothing private. It is linked from the manager overview and from the tour's last step's card is **not** changed (a tour card has a fixed shape).
7. **The guide's claims are tied to the product.** `managerGuide.test.ts` asserts that every UI label the guide names («أرسل للمدير», «بانتظار المراجعة», «اعتماد», «معلم سابق», «الرمز والمديرون والمعلمون») still appears in the source of the screen that owns it, so renaming a button cannot leave the guide describing one that is gone.
8. **No «ما الجديد» entry.** Only managers see the tour and the guide; PR 3's entry told every teacher about the feature. The PR body says so (CLAUDE.md allows "or says in the PR body why it needs none").
9. **Out of scope:** the `teacherId` filter on the review list, `updatedAt` on list rows, per-kind snapshot viewers, an unread count for «ملاحظات المدير» — the known limits PR 3's status-log entry lists stay open.

## Global Constraints

- **Pure logic goes in files `node --test` can load**: no `react-native` / `expo-*` import at module scope; relative imports carry an explicit `.ts` extension; no TypeScript constructor parameter properties. Mobile tests live only in `artifacts/mobile/services/__tests__/`.
- **A step points at a target id by name, and the name lives in two places** (CLAUDE.md, «first-run tour»). Every manager step's `targetId` must be registered by a literal `useTourTarget('x')` / `<TourTarget id="x">` in `app/` or `components/`; `tourTargets.test.ts` is extended to read the manager steps too.
- **Colours from `useColors()`, never `palette`; text on a primary fill is `colors.primaryForeground`; icons from `ICON`; 44-point targets; `aria-*` state.** Do not add a `KeyboardAvoidingView` (nothing here has an input).
- **Arabic is the product language, RTL-first.** The Arabic brand is «إقرأ» and the Latin name is Iqrra (CI fails «اقرأ» as the brand in these files). Copy for both languages is given below; use it verbatim.
- **Tour copy lives in `services/i18n.ts`** (both the Arabic and the English block, next to the existing `tour*` keys), because a `TourStep` takes `TranslationKey`s. The guide's copy lives in `services/managerGuide.ts` as `{ ar, en }` pairs, like the manager screens' inline strings.
- **No `sed -i` / `perl -pi` on source.** Use the Edit tool. `git add` named paths only; check `git diff --cached --stat`.

## File structure

| File | Create / modify | Responsibility |
| --- | --- | --- |
| `artifacts/mobile/services/tour.ts` | modify | `TourKind`, `managerStepsFor`, `managerTourDoneKey`, `managerTourBlocker`, `TourState.kind` |
| `artifacts/mobile/services/tourStore.ts` | modify | `beginTour` takes a kind; events carry it |
| `artifacts/mobile/services/tourStorage.ts` | modify | the manager done flag's I/O |
| `artifacts/mobile/services/i18n.ts` | modify | the manager tour's copy (ar + en) |
| `artifacts/mobile/hooks/useManagerTour.ts` | create | autostart on the overview, replay |
| `artifacts/mobile/components/tour/TourHost.tsx` | modify | end rule by kind |
| `artifacts/mobile/components/school/ManagerPage.tsx` | modify | a scroll-reveal for targets below the fold |
| `artifacts/mobile/app/manage-school/index.tsx` | modify | register targets, «جولة سريعة», guide link |
| `artifacts/mobile/services/managerGuide.ts` | create | the guide's content |
| `artifacts/mobile/app/manager-guide.tsx` | create | the public guide screen |
| `artifacts/mobile/services/routeGating.ts` | modify | `/manager-guide` public |
| `artifacts/mobile/services/__tests__/*` | modify/create | `tour`, `tourStore`, `tourTargets`, `managerTour`, `managerGuide`, `routeGating` |
| `e2e/tests/school-manager-learning.spec.ts` | create | the guide signed out; the replayed tour |
| `docs/status-log.md` | modify | the entry, at the top |

---

### Task 1: The manager tour in the pure layer

**Files:**
- Modify: `artifacts/mobile/services/tour.ts`, `artifacts/mobile/services/tourStore.ts`, `artifacts/mobile/services/i18n.ts`
- Test: `artifacts/mobile/services/__tests__/tour.test.ts`, `tourStore.test.ts`, `tourTargets.test.ts`

**Interfaces:**
- Produces (used by Tasks 2–3):
  - `export type TourKind = 'home' | 'manager'`
  - `export type TourState = { steps: TourStep[]; index: number; kind?: TourKind }` — `kind` absent means `'home'` (every existing call site and test stays valid).
  - `export const MANAGER_TOUR_ROUTE = '/manage-school'`
  - `export function managerTourDoneKey(userId: string): string` → `` `@iqra_tour_manager_done_v1:${userId}` ``
  - `export function managerStepsFor(): TourStep[]` — layout-free (its targets are on the screen, not in the tab bar or sidebar)
  - `export type ManagerTourBlocker = 'loading' | 'no-user' | 'not-manager' | 'unread' | 'done' | 'suppressed' | 'route'`
  - `export function managerTourBlocker(i: { isLoading: boolean; hasUser: boolean; isManager: boolean; pathname: string; done: boolean | null; suppressed: boolean | null }): ManagerTourBlocker | null`
  - `export function isManagerTourRoute(pathname: string): boolean` — true for exactly `/manage-school`
  - `startTour(steps, kind?)` and `beginTour({ kind?: TourKind, … })`; `beginTour` with `kind: 'manager'` builds `managerStepsFor()` and ignores `role`/`layout` for the steps.

- [ ] **Step 1: Write the failing tests** — in `tour.test.ts` append:

```ts
import {
  MANAGER_TOUR_ROUTE,
  isManagerTourRoute,
  managerStepsFor,
  managerTourBlocker,
  managerTourDoneKey,
} from '../tour.ts';

test('the manager tour has a welcome card and four pointing steps, each with copy in both languages', () => {
  const steps = managerStepsFor();
  assert.deepEqual(steps.map(s => s.id), ['welcome', 'reviews', 'teachers', 'follow-up', 'settings']);
  assert.deepEqual(steps.map(s => s.targetId), [null, 'manage-reviews', 'manage-teachers', 'manage-follow-up', 'manage-settings']);
  for (const s of steps) {
    assert.ok(translations.ar[s.titleKey], `ar ${s.titleKey}`);
    assert.ok(translations.ar[s.bodyKey], `ar ${s.bodyKey}`);
    assert.ok(translations.en[s.titleKey], `en ${s.titleKey}`);
    assert.ok(translations.en[s.bodyKey], `en ${s.bodyKey}`);
  }
});

test('the manager tour keeps its own flag, per account, apart from the first-run tour', () => {
  assert.equal(managerTourDoneKey('u1'), '@iqra_tour_manager_done_v1:u1');
  assert.notEqual(managerTourDoneKey('u1'), tourDoneKey('u1'));
});

test('the manager tour runs on exactly /manage-school', () => {
  assert.equal(MANAGER_TOUR_ROUTE, '/manage-school');
  assert.equal(isManagerTourRoute('/manage-school'), true);
  for (const p of ['/', '/manage-school/activity', '/manage-school/reviews', '/school', '/school-settings']) {
    assert.equal(isManagerTourRoute(p), false, p);
  }
});

test('the manager tour starts only for a manager who has not seen it, on its own screen', () => {
  const ready = { isLoading: false, hasUser: true, isManager: true, pathname: '/manage-school', done: false, suppressed: false };
  assert.equal(managerTourBlocker(ready), null);
  assert.equal(managerTourBlocker({ ...ready, isLoading: true }), 'loading');
  assert.equal(managerTourBlocker({ ...ready, hasUser: false }), 'no-user');
  assert.equal(managerTourBlocker({ ...ready, isManager: false }), 'not-manager');
  assert.equal(managerTourBlocker({ ...ready, done: null }), 'unread');
  assert.equal(managerTourBlocker({ ...ready, suppressed: null }), 'unread');
  assert.equal(managerTourBlocker({ ...ready, done: true }), 'done');
  assert.equal(managerTourBlocker({ ...ready, suppressed: true }), 'suppressed');
  assert.equal(managerTourBlocker({ ...ready, pathname: '/manage-school/reviews' }), 'route');
});

test('the manager tour has no age gate: an old account that becomes a manager still gets it', () => {
  // Nothing in the input says when the account was made, by design.
  const old = { isLoading: false, hasUser: true, isManager: true, pathname: '/manage-school', done: false, suppressed: false };
  assert.equal(managerTourBlocker(old), null);
});
```

In `tourStore.test.ts` append (read the file's existing `setTourTracker` pattern first and copy it):

```ts
test('a manager tour begins with its own steps and reports its kind', () => {
  const events: { e: string; p?: Record<string, unknown> }[] = [];
  setTourTracker((e, p) => events.push({ e, p }));
  beginTour({ kind: 'manager', role: 'teacher', layout: 'phone', source: 'auto' });
  const s = getTourSnapshot();
  assert.equal(s?.kind, 'manager');
  assert.equal(s?.steps[0].id, 'welcome');
  assert.equal(events[0].e, 'tour_started');
  assert.equal(events[0].p?.kind, 'manager');
  skipTour();
});

test('a manager tour with nothing on screen to point at is not started', () => {
  beginTour({ kind: 'manager', role: 'teacher', layout: 'phone', source: 'auto', isAvailable: () => false });
  assert.equal(getTourSnapshot(), null);
});

test('the first-run tour still reports no kind change and starts as before', () => {
  beginTour({ role: 'teacher', layout: 'phone', source: 'auto' });
  assert.notEqual(getTourSnapshot()?.kind, 'manager');
  skipTour();
});
```

In `tourTargets.test.ts`, import `managerStepsFor` and add to the first test, inside the existing loops' sibling:

```ts
  it('every target a manager step names is registered by a screen', () => {
    const registered = literalTargets();
    const missing = managerStepsFor()
      .map(s => s.targetId)
      .filter((id): id is string => id !== null && !registered.has(id));
    assert.deepEqual(missing, []);
  });
```

- [ ] **Step 2: Run to see them fail**

Run: `cd artifacts/mobile && node --test services/__tests__/tour.test.ts services/__tests__/tourStore.test.ts services/__tests__/tourTargets.test.ts`
Expected: FAIL (the new exports do not exist; the targets test fails until Task 3 registers them — that one stays red until then, which is intended; say so in the commit message).

- [ ] **Step 3: Implement.** In `tour.ts` add after `TourState`'s definition (change the type, keep `startTour` returning the same shape):

```ts
export type TourKind = 'home' | 'manager';
export type TourState = { steps: TourStep[]; index: number; kind?: TourKind };

export function startTour(steps: TourStep[], kind: TourKind = 'home'): TourState | null {
  return steps.length === 0 ? null : kind === 'home' ? { steps, index: 0 } : { steps, index: 0, kind };
}
```

(Keep the existing `startTour` tests passing: for `'home'` the object has no `kind` key, so `deepEqual` against `{ steps, index: 0 }` still holds.) Add below the role steps:

```ts
// ─── the manager's tour (PR 4) ──────────────────────────────────────────────

export const MANAGER_TOUR_ROUTE = '/manage-school';

export function isManagerTourRoute(pathname: string): boolean {
  return pathname === MANAGER_TOUR_ROUTE;
}

/** Per account, on this device, apart from the first-run tour's flag. */
export function managerTourDoneKey(userId: string): string {
  return `@iqra_tour_manager_done_v1:${userId}`;
}

/** The manager's overview: a welcome card, then the four things on it worth knowing. The targets are on the screen, not in the tab bar or sidebar. */
export function managerStepsFor(): TourStep[] {
  return [
    step('welcome', null, 'tourManagerWelcomeTitle', 'tourManagerWelcomeBody'),
    step('reviews', 'manage-reviews', 'tourManagerReviewsTitle', 'tourManagerReviewsBody'),
    step('teachers', 'manage-teachers', 'tourManagerTeachersTitle', 'tourManagerTeachersBody'),
    step('follow-up', 'manage-follow-up', 'tourManagerFollowUpTitle', 'tourManagerFollowUpBody'),
    step('settings', 'manage-settings', 'tourManagerSettingsTitle', 'tourManagerSettingsBody'),
  ];
}

export type ManagerTourBlocker = 'loading' | 'no-user' | 'not-manager' | 'unread' | 'done' | 'suppressed' | 'route';

export function managerTourBlocker(i: {
  isLoading: boolean;
  hasUser: boolean;
  isManager: boolean;
  pathname: string;
  /** This account's manager-tour flag, `null` until read. */
  done: boolean | null;
  /** The device-wide switch, `null` until read. */
  suppressed: boolean | null;
}): ManagerTourBlocker | null {
  if (i.isLoading) return 'loading';
  if (!i.hasUser) return 'no-user';
  if (!i.isManager) return 'not-manager';
  if (i.done === null || i.suppressed === null) return 'unread';
  if (i.done) return 'done';
  if (i.suppressed) return 'suppressed';
  if (!isManagerTourRoute(i.pathname)) return 'route';
  return null;
}
```

`tourStore.ts`: import `managerStepsFor` and `type TourKind`; change `beginTour`'s options to `{ kind?: TourKind; role: TourRole; layout: TourLayout; source; isAvailable? }`; `const all = opts.kind === 'manager' ? managerStepsFor() : stepsFor(opts.role, opts.layout);`; `const state = startTour(steps, opts.kind ?? 'home');`; the `track(...)` props become `{ role: opts.role, layout: opts.layout, ...(opts.kind === 'manager' ? { kind: 'manager' } : {}) }` so the first-run events are byte-for-byte what they were.

`i18n.ts`: add to the Arabic block after `tourReplayTitle`'s neighbours, and the English block likewise (the key list below is exact):

```
tourManagerWelcomeTitle: 'أهلًا بك، مدير المدرسة'
tourManagerWelcomeBody: 'هنا ترى ما يصل إلى طلاب مدرستك، وما يرسله إليك معلموك لتراجعه. لا ترى مسودات المعلمين ولا بيانات الطلاب أو علاماتهم. وحين ينتظرك شيء تظهر بطاقة «مدرستي» في الصفحة الرئيسية.'
tourManagerReviewsTitle: 'بانتظار المراجعة'
tourManagerReviewsBody: 'ما أرسله المعلمون إليك. افتح النسخة، واكتب ملاحظتك، ثم اضغط «اعتماد».'
tourManagerTeachersTitle: 'المعلمون'
tourManagerTeachersBody: 'كل معلم وما وصل إلى طلابه هذا الأسبوع. اضغط اسمًا لترى صفوفه وما نشره، وافتح أي عمل منشور لتراجعه.'
tourManagerFollowUpTitle: 'المتابعة'
tourManagerFollowUpBody: 'الأسبوع أو الشهر أو الفصل: أعداد الامتحانات والواجبات والمواد لكل معلم. أعداد فقط، بلا ترتيب ولا مقارنة.'
tourManagerSettingsTitle: 'رمز المدرسة'
tourManagerSettingsBody: 'من هنا ترسل رمز المدرسة إلى المعلمين، وتبدّله، وتضيف مديرًا آخر، وتزيل معلمًا.'
tourManagerReplay: 'جولة سريعة'
```
```
tourManagerWelcomeTitle: 'Welcome, school manager'
tourManagerWelcomeBody: 'Here you see what reaches your school’s students and what your teachers send you to review. You never see teachers’ drafts, or students’ details or marks. When something is waiting for you, a “My school” card appears on the home screen.'
tourManagerReviewsTitle: 'Waiting for review'
tourManagerReviewsBody: 'What teachers sent you. Open the copy, write your note, then tap “Approve”.'
tourManagerTeachersTitle: 'Teachers'
tourManagerTeachersBody: 'Each teacher and what reached their students this week. Tap a name to see their classes and what they published, and open any published work to review it.'
tourManagerFollowUpTitle: 'Follow-up'
tourManagerFollowUpBody: 'The week, the month or the semester: counts of exams, homework and materials per teacher. Counts only, no ranking, no comparison.'
tourManagerSettingsTitle: 'The school code'
tourManagerSettingsBody: 'From here you send the school code to teachers, change it, add another manager and remove a teacher.'
tourManagerReplay: 'Quick tour'
```

(The English words «Approve» and «My school» must match the strings the screens print: check `ReviewThread.tsx` and `my-school.tsx` and use the real ones; the Arabic ones are the real ones already.)

- [ ] **Step 4: Run.** `cd artifacts/mobile && node --test services/__tests__/tour.test.ts services/__tests__/tourStore.test.ts` → PASS. `tourTargets.test.ts` fails only on the four `manage-*` ids; Task 3 fixes that.
- [ ] **Step 5: Typecheck** (`pnpm run typecheck` at the repo root) and commit:

```bash
git add artifacts/mobile/services/tour.ts artifacts/mobile/services/tourStore.ts artifacts/mobile/services/i18n.ts artifacts/mobile/services/__tests__/tour.test.ts artifacts/mobile/services/__tests__/tourStore.test.ts artifacts/mobile/services/__tests__/tourTargets.test.ts
git diff --cached --stat
git commit -m "app: the manager's tour in the pure layer (steps, flag, blocker, kind); targets test red until the screen registers them"
```

---

### Task 2: Storage, the hook, and the overlay's end rule

**Files:**
- Modify: `artifacts/mobile/services/tourStorage.ts`, `artifacts/mobile/components/tour/TourHost.tsx`
- Create: `artifacts/mobile/hooks/useManagerTour.ts`
- Test: none for the hook (it is React); the pure rules were tested in Task 1. Verify in a browser in Task 3.

**Interfaces:**
- Consumes: Task 1's `managerTourBlocker`, `managerTourDoneKey`, `isManagerTourRoute`, `beginTour({ kind: 'manager' })`, `hasTarget` from `services/tourRegistry.ts`, `TOUR_OFF_KEY` via `isTourSuppressed`.
- Produces: `useManagerTour(isManager: boolean): { replay: () => void }` — call it once from the manager overview with `true`. It autostarts once per account per device and exposes the replay used by the chip.

- [ ] **Step 1: `tourStorage.ts`** — add, in the file's existing shape (a failed read means "done", so a broken store never nags):

```ts
import { TOUR_OFF_KEY, managerTourDoneKey, tourDoneKey } from './tour.ts';

export async function hasDoneManagerTour(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(managerTourDoneKey(userId))) === '1';
  } catch {
    return true;
  }
}

export async function markManagerTourDone(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(managerTourDoneKey(userId), '1');
  } catch {
    // best-effort, as markTourDone
  }
}
```

- [ ] **Step 2: `hooks/useManagerTour.ts`**, modelled on `useTourAutostart` (read it, and `STABLE_MS`; export the constant from `useTour.ts` rather than copying it):

```ts
import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { managerTourBlocker } from '@/services/tour';
import { beginTour } from '@/services/tourStore';
import { hasTarget } from '@/services/tourRegistry';
import { hasDoneManagerTour, isTourSuppressed, markManagerTourDone } from '@/services/tourStorage';
import { STABLE_MS, useTourLayout } from '@/hooks/useTour';

/**
 * The manager's tour on /manage-school: starts once per account per device when the
 * screen has held still, and a replay on demand (which ignores the flag and the
 * device switch). Marked done when it STARTS, as the first-run tour is.
 */
export function useManagerTour(isManager: boolean): { replay: () => void } {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();
  const layout = useTourLayout();
  const userId = user?.id;
  const [done, setDone] = useState<boolean | null>(null);
  const [suppressed, setSuppressed] = useState<boolean | null>(null);

  useEffect(() => {
    setDone(null);
    if (!userId) return;
    let alive = true;
    void hasDoneManagerTour(userId).then(v => { if (alive) setDone(v); });
    return () => { alive = false; };
  }, [userId]);
  useEffect(() => {
    let alive = true;
    void isTourSuppressed().then(v => { if (alive) setSuppressed(v); });
    return () => { alive = false; };
  }, []);

  const blocker = managerTourBlocker({ isLoading, hasUser: !!userId, isManager, pathname, done, suppressed });
  useEffect(() => {
    if (blocker !== null || !userId) return;
    const timer = setTimeout(() => {
      setDone(true);
      void markManagerTourDone(userId);
      beginTour({ kind: 'manager', role: 'teacher', layout, source: 'auto', isAvailable: hasTarget });
    }, STABLE_MS);
    return () => clearTimeout(timer);
  }, [blocker, userId, layout]);

  const replay = useCallback(() => {
    beginTour({ kind: 'manager', role: 'teacher', layout, source: 'replay', isAvailable: hasTarget });
  }, [layout]);
  return { replay };
}
```

Export `STABLE_MS` from `hooks/useTour.ts` (it is a module-private `const` today).

- [ ] **Step 2b: the overlay.** In `TourHost.tsx` the effect at ~L209 ends a tour that is not on the home route, and the layout-swap effect below it ends a tour whose steps point at a tab bar or sidebar. Change both to follow the kind:

```ts
// A deep link or a push that navigates away from the tour's own screen ends it.
useEffect(() => {
  const onItsScreen = state.kind === 'manager' ? isManagerTourRoute(pathname) : !!role && isTourHome(role, pathname);
  if (!onItsScreen) skipTour();
}, [role, pathname, state.kind]);
```

Read the layout-swap effect and make it a no-op for `state.kind === 'manager'` (the manager steps point at on-screen elements, not at tab/nav ids, so a breakpoint change must not end the tour). Import `isManagerTourRoute`. Keep every other line.

- [ ] **Step 3: Typecheck and commit.**

```bash
git add artifacts/mobile/services/tourStorage.ts artifacts/mobile/hooks/useManagerTour.ts artifacts/mobile/hooks/useTour.ts artifacts/mobile/components/tour/TourHost.tsx
git diff --cached --stat
git commit -m "app: the manager tour's flag, autostart hook and overlay end rule"
```

---

### Task 3: The overview registers its targets; reveal, replay and the guide link

**Files:**
- Modify: `artifacts/mobile/components/school/ManagerPage.tsx`, `artifacts/mobile/app/manage-school/index.tsx`

**Interfaces:**
- Consumes: Task 2's `useManagerTour`; `useTourTarget` / `TourTarget` (`components/tour/TourTarget.tsx`, `reveal?: RevealFn`); Task 5's `/manager-guide`.
- Produces: the four target ids `manage-reviews`, `manage-teachers`, `manage-follow-up`, `manage-settings` registered literally on the overview; `ManagerPage` provides a scroll-reveal.

- [ ] **Step 1: Reveal.** A target below the fold must be scrolled into view before it is measured. In `ManagerPage`, keep a `ref` to the `ScrollView` and a `ref` to the content `View`, and expose through a small React context `useManagerReveal(): RevealFn`, which for a node calls `node.measureLayout(contentRef.current, (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - SPACE.xl), animated: false }))` and resolves after one frame (`await new Promise(r => setTimeout(r, 60))`). `measureLayout` and `scrollTo` exist on the RN view/ScrollView; on web react-native-web provides both. A node whose `measureLayout` throws or never calls back (not mounted) resolves without scrolling (a 500 ms guard, as `measureInWindow` does). No other screen changes; the context default is a no-op `RevealFn`.

- [ ] **Step 2: Register the four targets** in `Overview` (`app/manage-school/index.tsx`), each with `reveal={useManagerReveal()}` (call the hook once at the top of `Overview`):
  1. `manage-reviews`: wrap the existing «بانتظار المراجعة» `PressableScale` row's `ListCard` content in `<TourTarget id="manage-reviews" reveal={reveal}>`, or give the row `ref={useTourTarget('manage-reviews', reveal)}` — whichever leaves the row's layout and 44-point target untouched (check that `PressableScale` forwards a ref; if not, wrap in a `View`).
  2. `manage-teachers`: the teachers `ListCard` (only mounted when there are teachers; otherwise the step is left out, ruling 5) — wrap it in `<TourTarget id="manage-teachers" …>`.
  3. `manage-follow-up`: the «المتابعة» `Chip` (wrap in `<TourTarget>` with `collapsable={false}`; `TourTarget` already sets it).
  4. `manage-settings`: the final «الرمز والمديرون والمعلمون» `Chip`.
  The literal ids must appear exactly as above (the targets test greps `<TourTarget\s+id="…"` and `useTourTarget('…'`).

- [ ] **Step 3: The two small entries.** Under the review row, a muted row with two chips: «جولة سريعة» (English «Quick tour», i.e. `t('tourManagerReplay')` — use `useLanguage().t`) calling `replay` from `useManagerTour(true)`, and «دليل مدير المدرسة» («School manager’s guide») doing `router.push('/manager-guide' as never)`. Both are `Chip`s with `color={colors.primary}`. `useManagerTour(true)` is called in `Overview` (it renders only for a manager, `ManagerPage` having already judged that).

- [ ] **Step 4: Verify.** `node --test services/__tests__/tourTargets.test.ts` → PASS (the four ids are now registered). Run the mobile web build (`pnpm run dev:mobile:web`, Arabic, phone width and desktop, light and dark) as a school manager (set up as `e2e/tests/school-review.spec.ts` does, or through the admin screen): the tour starts on its own about 0.7 s after the overview holds still, rings each of the four things in turn, skips a step whose target is missing (a school with no teachers), ends on «تم», does **not** start again after a reload, and starts again from «جولة سريعة». Check the last step (the settings chip) is scrolled into view on a phone with many teachers. Note in the report exactly what you did and did not see.

- [ ] **Step 5: Commit.**

```bash
git add artifacts/mobile/components/school/ManagerPage.tsx artifacts/mobile/app/manage-school/index.tsx
git diff --cached --stat
git commit -m "app: the manager overview registers the tour's four targets, with replay and a guide link"
```

---

### Task 4: The guide's content

**Files:**
- Create: `artifacts/mobile/services/managerGuide.ts`
- Test: `artifacts/mobile/services/__tests__/managerGuide.test.ts`

**Interfaces:**
- Produces (used by Task 5): `export type GuideSection = { id: string; title: { ar: string; en: string }; body: { ar: string[]; en: string[] } }` (each array element is one paragraph or one short line), `export const MANAGER_GUIDE_TITLE: { ar: string; en: string }`, `export const MANAGER_GUIDE_INTRO: { ar: string; en: string }`, `export const MANAGER_GUIDE: GuideSection[]`, and `export const GUIDE_LABELS: { label: string; file: string }[]` — every UI label the guide names with the source file that must still contain it (relative to `artifacts/mobile`).

- [ ] **Step 1: Write the failing test.**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDE_LABELS, MANAGER_GUIDE, MANAGER_GUIDE_INTRO, MANAGER_GUIDE_TITLE } from '../managerGuide.ts';

const root = join(import.meta.dirname, '..', '..');

describe('the school manager’s guide', () => {
  it('has the four topics the spec asks for, in Arabic and English, each non-empty', () => {
    assert.deepEqual(MANAGER_GUIDE.map(s => s.id), ['code', 'seeing', 'reviewing', 'leaving']);
    for (const s of MANAGER_GUIDE) {
      for (const l of ['ar', 'en'] as const) {
        assert.ok(s.title[l].trim().length > 0, `${s.id} title ${l}`);
        assert.ok(s.body[l].length > 0 && s.body[l].every(p => p.trim().length > 0), `${s.id} body ${l}`);
      }
      assert.equal(s.body.ar.length, s.body.en.length, `${s.id}: both languages say the same number of things`);
    }
    assert.ok(MANAGER_GUIDE_TITLE.ar && MANAGER_GUIDE_TITLE.en && MANAGER_GUIDE_INTRO.ar && MANAGER_GUIDE_INTRO.en);
  });

  it('every button or screen label it names still exists in the screen that owns it', () => {
    const gone = GUIDE_LABELS.filter(({ label, file }) => !readFileSync(join(root, file), 'utf8').includes(label));
    assert.deepEqual(gone, []);
  });

  it('every label it names is actually used in its Arabic text', () => {
    const all = MANAGER_GUIDE.map(s => s.body.ar.join('\n')).join('\n');
    const unused = GUIDE_LABELS.filter(({ label }) => !all.includes(label));
    assert.deepEqual(unused, []);
  });

  it('uses the brand spelling «إقرأ» and never the retired «اقرأ» as a name', () => {
    const text = JSON.stringify([MANAGER_GUIDE, MANAGER_GUIDE_TITLE, MANAGER_GUIDE_INTRO]);
    assert.ok(!text.includes('«اقرأ»'));
    assert.ok(!/\bIqraa?\b/.test(text.replace(/Iqrra/g, '')));
  });

  it('promises nothing the product does not do: no ranking, no scores, no students', () => {
    const en = MANAGER_GUIDE.map(s => s.body.en.join(' ')).join(' ').toLowerCase();
    for (const bad of ['rank', 'leaderboard', 'score each teacher', 'student names']) {
      // The guide may say it does NOT do these; a bare mention in a negative sentence is fine.
      if (en.includes(bad)) assert.match(en, new RegExp(`(never|no|not|cannot|can't)[^.]*${bad}`), bad);
    }
  });
});
```

- [ ] **Step 2: Run** → FAIL (module missing).
- [ ] **Step 3: Write `managerGuide.ts`.** Content (use verbatim; a section's `body` is a list of short paragraphs). It must be true of what PRs 1–3 built; if while writing you find a sentence the product does not support, change the sentence, not the product, and say so in the report.

```ts
/**
 * «دليل مدير المدرسة» — the one-to-two-page guide (spec 2026-12-04-school-manager-design.md §5).
 * Pure content, so it can be tested and drawn by app/manager-guide.tsx, a public page a
 * principal can be sent before the school starts. GUIDE_LABELS ties the guide to the
 * screens: a renamed button fails managerGuide.test.ts instead of leaving the guide wrong.
 */
export type GuideSection = { id: string; title: { ar: string; en: string }; body: { ar: string[]; en: string[] } };

export const MANAGER_GUIDE_TITLE = { ar: 'دليل مدير المدرسة', en: 'School manager’s guide' };

export const MANAGER_GUIDE_INTRO = {
  ar: 'يتيح لك «إقرأ» أن تتابع ما يصل إلى طلاب مدرستك، وأن تراجع ما يرسله إليك معلموك. لا يرى المدير مسودات المعلمين ولا بيانات الطلاب ولا علاماتهم، ولا يقارن بين المعلمين.',
  en: 'Iqrra lets you follow what reaches your school’s students and review what your teachers send you. A manager never sees teachers’ drafts, or students’ details or marks, and nothing ranks one teacher against another.',
};

export const MANAGER_GUIDE: GuideSection[] = [
  {
    id: 'code',
    title: { ar: 'رمز المدرسة والمعلمون', en: 'The school code and your teachers' },
    body: {
      ar: [
        'لكل مدرسة رمز انضمام. افتح «الرمز والمديرون والمعلمون» وأرسل الرمز إلى معلميك.',
        'يدخل المعلم الرمز في «مدرستي» من ملفه الشخصي، فيصلك طلب انضمام في «طلبات الانضمام». لا ينضم أحد قبل موافقتك.',
        'يمكنك تبديل الرمز في أي وقت، فلا يقبل الرمز القديم. ومن الصفحة نفسها تضيف مديرًا آخر وتزيل معلمًا.',
      ],
      en: [
        'Every school has a join code. Open “Code, managers and teachers” and send the code to your teachers.',
        'A teacher enters the code under “My school” in their profile, and you get a request under “Requests to join”. Nobody joins before you approve.',
        'You can change the code at any time, and the old one stops working. From the same page you add another manager and remove a teacher.',
      ],
    },
  },
  {
    id: 'seeing',
    title: { ar: 'ماذا ترى وماذا لا ترى', en: 'What you can and cannot see' },
    body: {
      ar: [
        'ترى لكل معلم، في أسبوع أو شهر أو فصل، أعداد ما وصل إلى طلابه: امتحانات نُشرت، وواجبات أُرسلت، ومواد شاركها، وخطط تدريس، ودقائق في التطبيق.',
        'ترى كذلك قائمة بما وصل إلى الطلاب، وتفتح أي عمل منشور لتقرأ نسخة منه.',
        'لا ترى مسودات المعلم ولا موادّه الخاصة، ولا خطط التدريس إلا ما أرسله إليك، ولا أي بيانات عن الطلاب أو علاماتهم.',
      ],
      en: [
        'For each teacher, over a week, a month or a semester, you see counts of what reached their students: exams published, homework sent, materials shared, teaching plans, and minutes in the app.',
        'You also see a list of what reached students, and you can open any published work to read a copy of it.',
        'You never see a teacher’s drafts or private materials, and no teaching plan unless the teacher sent it to you, and you never see any student data or marks.',
      ],
    },
  },
  {
    id: 'reviewing',
    title: { ar: 'المراجعة والاعتماد', en: 'Reviewing and approving' },
    body: {
      ar: [
        'حين يضغط المعلم «أرسل للمدير» على مادة أو امتحان أو خطة، تجدها في «بانتظار المراجعة» وتصلك إشعارًا.',
        'تقرأ نسخة ثابتة من العمل، وتكتب ملاحظاتك، ويصل كل رد إلى المعلم. وحين ترضى عنه اضغط «اعتماد» فيظهر عند المعلم أنه «معتمد».',
        'إن عدّل المعلم العمل بعد الاعتماد يُكتب أن المعتمَد نسخة سابقة. ولا تعتمد عملك أنت، فيعتمده مدير آخر.',
      ],
      en: [
        'When a teacher taps “Send to the manager” on a material, an exam or a plan, you find it under “Waiting for review” and get a notification.',
        'You read a fixed copy of the work and write your notes; each reply reaches the teacher. When you are satisfied, tap “Approve” and the teacher sees it as “Approved”.',
        'If the teacher changes the work after you approved it, the page says the approved copy is an earlier version. You cannot approve your own work; another manager does.',
      ],
    },
  },
  {
    id: 'leaving',
    title: { ar: 'حين يغادر معلم', en: 'When a teacher leaves' },
    body: {
      ar: [
        'حين يغادر المعلم المدرسة أو تزيله، تتوقف رؤيتك لعمله الحالي.',
        'تبقى المراجعات التي أرسلها لدى المدرسة للقراءة فقط، ويُكتب عليها «معلم سابق»، ولا تقبل ملاحظات جديدة.',
      ],
      en: [
        'When a teacher leaves the school, or you remove them, you stop seeing their current work.',
        'The reviews they sent stay with the school, read-only, marked “Former teacher”, and take no new notes.',
      ],
    },
  },
];

/** Every label the Arabic guide names, and the file that must still print it (relative to artifacts/mobile). */
export const GUIDE_LABELS: { label: string; file: string }[] = [
  { label: 'الرمز والمديرون والمعلمون', file: 'app/manage-school/index.tsx' },
  { label: 'طلبات الانضمام', file: 'app/manage-school/index.tsx' },
  { label: 'بانتظار المراجعة', file: 'app/manage-school/index.tsx' },
  { label: 'أرسل للمدير', file: 'components/school/SendToManager.tsx' },
  { label: 'اعتماد', file: 'components/school/ReviewThread.tsx' },
  { label: 'معتمد', file: 'components/school/ReviewBadge.tsx' },
  { label: 'معلم سابق', file: 'components/school/ReviewThread.tsx' },
  { label: 'مدرستي', file: 'app/my-school.tsx' },
];
```

Before committing, check each `GUIDE_LABELS` row against the real file (the paths and the exact Arabic strings above are the author's best reading of PR 3; if a label sits in a different file or is spelled differently, fix the row, not the screen) and re-read each guide sentence against what the screens do. In particular confirm: the old code stops working after a rotation (`school-settings`), a manager can add another manager and remove a teacher there, a leaving teacher's reviews carry «معلم سابق» and take no comment, and the `Approve`/`Approved`/`Waiting for review`/`Code, managers and teachers`/`Requests to join`/`Former teacher` English strings match the screens' English (the English test is by eye; correct the English text if a screen differs).

- [ ] **Step 4: Run** `node --test services/__tests__/managerGuide.test.ts` → PASS. Commit:

```bash
git add artifacts/mobile/services/managerGuide.ts artifacts/mobile/services/__tests__/managerGuide.test.ts
git diff --cached --stat
git commit -m "app: the school manager's guide, as content tied to the labels it names"
```

---

### Task 5: The public guide screen

**Files:**
- Create: `artifacts/mobile/app/manager-guide.tsx`
- Modify: `artifacts/mobile/services/routeGating.ts`, `artifacts/mobile/services/__tests__/routeGating.test.ts`

**Interfaces:**
- Consumes: Task 4's `MANAGER_GUIDE*`.
- Produces: the route `/manager-guide`, reachable signed out.

- [ ] **Step 1: Failing test** in `routeGating.test.ts`, shaped like the `/guardian` block at ~L415 (read it and copy its imports):

```ts
describe('/manager-guide is a public route', () => {
  it('is public, and a route that merely starts with the same letters is not', () => {
    assert.equal(isPublicRoute('/manager-guide'), true);
    assert.equal(isPublicRoute('/manager-guide/'), true);
    assert.equal(isPublicRoute('/manager-guidebook'), false);
    assert.equal(isPublicRoute('/manage-school'), false);
  });
});
```

(use whatever the existing block calls the helper; do not invent a new export). Run → FAIL.

- [ ] **Step 2: Implement.** Add `'/manager-guide'` to `PUBLIC_ROUTES` in `routeGating.ts` with a comment in the file's style: it is sent to principals before a school starts, opened cold like `/legal`, calls no API, and holds nothing private. Run → PASS.

- [ ] **Step 3: The screen.** `app/manager-guide.tsx`, modelled on `app/legal/[doc].tsx`: header with a back button when `router.canGoBack()` (signed out and cold there is no history, so the back button is optional), the title, `MANAGER_GUIDE_INTRO`, then each section as a heading (`ReadexPro_600SemiBold`) and its paragraphs, language from `useLanguage()`, RTL alignment, `ScrollView`, content width capped by `CONTENT_MAX_WIDTH`, colours from `useColors()`, no `palette`, safe-area top padding as the legal screen does. A signed-out reader needs a language switch? No — it follows the device's stored language like `/legal` does. Add `accessibilityRole="header"` to the title and section headings. It must not import anything that calls the API or needs a signed-in user.

- [ ] **Step 4: Verify in a browser** (`pnpm run dev:mobile:web`): open `/manager-guide` in a fresh profile with no session — the page renders and does not redirect to sign-in; Arabic RTL, phone and desktop, light and dark; the manager overview's «دليل مدير المدرسة» chip opens it and Back returns. Report what you saw and did not.

- [ ] **Step 5: Commit.**

```bash
git add artifacts/mobile/app/manager-guide.tsx artifacts/mobile/services/routeGating.ts artifacts/mobile/services/__tests__/routeGating.test.ts
git diff --cached --stat
git commit -m "app: /manager-guide, a public page a principal can be sent"
```

---

### Task 6: The end-to-end journey

**Files:**
- Create: `e2e/tests/school-manager-learning.spec.ts`
- Modify: `e2e/helpers/db.ts` only if a helper is missing (`insertSchoolWithManager` exists from PR 3)

The e2e sets `@iqra_tour_off_v1`, which suppresses the autostart (ruling 3), so the journey drives the **replay**, which ignores the switch.

- [ ] **Step 1: Read** `e2e/tests/school-review.spec.ts`, `e2e/tests/tour.spec.ts` and `e2e/helpers/{journey,db}.ts`; reuse `signUpAndVerify`, `pinLocale`, `resetRateLimits`, `insertSchoolWithManager`.
- [ ] **Step 2: Write the journey**, each part a `test.step`, asserting "did it arrive", never copy beyond a title:
  1. **The guide opens signed out.** A fresh browser context with no session opens `/manager-guide` and sees the English title «School manager’s guide» and does not land on a sign-in screen (`expect(page).toHaveURL(/manager-guide/)`).
  2. **The manager's tour.** A teacher signs up, verifies, is made the manager of a new school (as in `school-review.spec.ts`), opens `/manage-school`, taps «Quick tour» and sees the first card (its title «Welcome, school manager»); taps Next through to the end («Done»); sees the card gone. Then reloads and does **not** see the tour start on its own (the autostart is also suppressed by the device switch, so this step asserts only that nothing appears within 2 s; say in a comment that it proves the switch, and that the done-flag rule is pinned by `tour.test.ts`).
  3. **The link.** From the overview, tap «School manager’s guide» and arrive at `/manager-guide`.
  Use the real selectors (read `TourCard.tsx` for the Next/Done/Skip labels and roles).
- [ ] **Step 3: Run it** following the CLAUDE.md «Browser smoke test» recipe on a **throwaway** database (create a fresh database on the local Postgres; never the shared `postgres` one; never read a `.env`). The committed Playwright config names a Chrome this container may not have: use a temporary, uncommitted config that points at the installed Chromium (`/opt/pw-browsers/chromium*`, `--no-sandbox`, `retries: 0`) and delete it afterwards. Also run `tour.spec.ts` and `school-review.spec.ts` once: both must still pass.
- [ ] **Step 4: Commit.**

```bash
git add e2e/tests/school-manager-learning.spec.ts
git diff --cached --stat
git commit -m "e2e: the guide opens signed out; the manager replays the tour and reaches the guide"
```

---

### Task 7: The status log and the full verification

**Files:**
- Modify: `docs/status-log.md` (the entry goes at the **top**), `STATUS.md` only if a line in it stopped being true

- [ ] **Step 1: Run what CI runs**, on a freshly migrated throwaway database where a database is needed:

```bash
pnpm run typecheck
cd artifacts/mobile && pnpm test
cd ../api-server && pnpm build && TEST_DATABASE_URL=postgresql://tester:tester@localhost:5432/postgres pnpm test
cd ../../lib/curriculum && pnpm test
```

(`lib/db` and the math verifier are untouched by this PR; say so rather than run them. If the container lacks `sympy` the verifier cannot run here regardless.) Report the counts honestly: passed, skipped, failed, per suite.

- [ ] **Step 2: Write the entry** above «School managers, part 3», titled «School managers, part 4: the manager tour and the guide — <the day it is written>», with the headings the part 3 entry uses: what was built, what was verified and how, what was not verified, known limits. Record at least: the tour runs on `/manage-school` not `/school` and why (ruling 1); the Today card is named in the welcome card, not rung; the manager tour has no age gate and its own flag; the device switch suppresses the autostart but not a replay; no «ما الجديد» entry and why (ruling 8); the guide is public and where the web build serves it; what was not checked in a browser (Android, English/LTR, desktop-sidebar layouts, a very long teacher list); and the PR 3 known limits that stay open (point at the part 3 entry, do not copy it).
- [ ] **Step 3: Final whole-branch review** (the SDD skill's last step) on the most capable model against `git merge-base origin/main HEAD`'s PR 4 commits only (base = the last PR 3 commit), then one fix pass and a scoped re-review.
- [ ] **Step 4: Commit and push; update the PR.**

```bash
git add docs/status-log.md
git commit -m "Status log: school managers, part 4"
```

PR #1598 already carries parts 1–3 and is not merged: PR 4 lands on the same branch, so **update its title and body** to say parts 1–4 (keep the part sections, add «Part 4 — learning»), list the rulings that deviate from the spec (1, 2, 6, 8), state **no migration, no API change, no new `systemDb` entry**, and keep the «ما الجديد» section honest (parts 1, 2 and 4: none, by ruling; part 3: `school-review`). If #1598 has merged by then, open a new draft PR for this branch instead, using the repo's PR template headings.

---

## Self-review

**Spec coverage** (§ → task):

| Spec | Task |
| --- | --- |
| §5 Manager tour: Today card, review inbox, follow-up, school code | 1–3 (Today card is named in the welcome card, ruling 1) |
| §5 Targets registered by the owning screens, `tourTargets.test.ts` | 1 (test), 3 (registration) |
| §5 Join screen explains itself; no tour | already PR 1; unchanged |
| §5 «دليل مدير المدرسة»: code, what you can/can't see, reviewing, a teacher leaving | 4 |
| §5 Linked from the manager's screen; published as a page for principals | 3 (link), 5 (public route) |
| §5 Platform admin «تعيين مديرًا» / «إزالة» | already PR 1 (`app/admin/schools.tsx`); unchanged |
| §6 PR 4 "the manager tour, the guide" | 1–7 |
| «ما الجديد» | ruling 8: none, stated in the PR body |

**Placeholder scan.** Tasks 3 and 5 name their UI anchors by what to find rather than by line number because `app/manage-school/index.tsx` and `app/legal/[doc].tsx` are read, not quoted, here; each says what to find and what to pass. The pure tasks (1, 4) carry their tests and code in full.

**Type consistency.** `TourState.kind?` is optional so every existing `TourState` literal in `tour.test.ts` and `tourStore.test.ts` stays valid; `startTour(steps)` with no kind returns the object it did before (no `kind` key). `managerStepsFor()` ids (`welcome, reviews, teachers, follow-up, settings`) and target ids (`manage-reviews`, `manage-teachers`, `manage-follow-up`, `manage-settings`) are the same strings in Task 1's tests, Task 1's code and Task 3's registration. `useManagerTour(isManager)` returns `{ replay }`, used by the chip in Task 3. The i18n key names in Task 1's step definitions match the key list given for both language blocks.

**Known soft spots for the reviewer:** the reveal in Task 3 (`measureLayout` against the content view) is the one genuinely new mechanism and is only checkable in a browser; the guide's sentences are claims about PRs 1–3 and `GUIDE_LABELS` pins only the labels, not the behaviour, so the author must re-read them against the screens (Task 4's last paragraph); the e2e cannot see the autostart (the device switch suppresses it), so the done-flag rule rests on `tour.test.ts`.
