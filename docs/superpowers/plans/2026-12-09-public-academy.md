# «أكاديمية إقرأ» on the website — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Public Academy pages on www.iqrra.com with a scripted screen recording and a clickable walkthrough per lesson, plus a "try it for real" link that carries a teacher through sign-up into the tool.

**Architecture:** Two repositories.

- **Iqraa:**
  - a pure, tested `next` allowlist with a one-time "pending destination" in the app
  - a tour blocker
  - an export of the Academy copy
  - a Playwright recorder in `e2e/academy/` that drives the demo-mode web build against faked API answers. One `tap()` call produces both the video frames and the walkthrough step.
- **Site_Iqra:** a build script that turns `data/academy.json` and the copied media into static pages, a vanilla-JS walkthrough player, and sitemap/`llms.txt` entries.

**Tech Stack:**
- Iqraa: TypeScript (Expo / React Native app, `node --test` with strip-types), Playwright (`@playwright/test` from `e2e/`), ffmpeg (`libx264`, `libwebp`)
- Site_Iqra: plain Node ESM build scripts and static HTML/CSS/JS on Vercel

**Spec:** `docs/superpowers/specs/2026-12-08-public-academy-design.md` (read it first; this plan argues from it).

**One deviation from the spec, decided here:** the recorder lives in **`e2e/academy/`**, not `marketing/academy/`. `e2e/` is the workspace package that already depends on Playwright and holds `screens.mjs`, whose fake session and API answers the recorder reuses. Output goes to `e2e/academy/out/` (gitignored). Everything else is as specified.

## Global Constraints

- Brand: Latin **Iqrra**, Arabic **«إقرأ»** (hamzat qatʿ). The verb is written «اقرَأ» in app strings (`i18nTerminology.test.ts`).
- No equation in any Arabic caption or copy: Arabic-Indic digits next to operators scramble on web.
- **Arabic is rendered by Chrome, never by ffmpeg `drawtext`.**
- Recording viewport: **390×844 CSS px, device scale 2**, `locale: 'ar-JO'`, light colour scheme.
- The demo badge «وضع العرض · محتوى تجريبي» stays visible on camera. **No real data on camera:** every `/api` call is faked.
- Per lesson: `video.mp4` H.264, `+faststart`, no audio, **≤ 3 MB** (aim ~1.5 MB), plus `poster.jpg`, `steps.json` (hotspots in **percent**, 0–100) and `step-N.webp`.
- `next` is accepted **only** if it equals one Academy lesson's try path. Stored under `@iqra_pending_dest_v1`, honoured **once**, ignored after **24 h**, teachers only.
- The tour blocker is named exactly `'pending-destination'`.
- A lesson with no media is **not published**: no page, no sitemap entry and no index card.
- Site styling follows `Site_Iqra/DESIGN.md`:
  - IBM Plex Sans Arabic
  - `primary` `#006D65`, `text` `#0B1B33`, `background` `#F6F5F1`, `border` `#E6E3DB`
  - `accent` `#34D6C6` for the hotspot ring only (never text)
- Pilot lessons: **`quiz`, `lesson-plan`, `mistakes`** (in-app ids).
- Iqraa rules (CLAUDE.md):
  - no `sed -i`/`perl -pi` on source; use the Edit tool
  - `git add` named paths only
  - mobile tests live in `services/__tests__/` and import with explicit `.ts` extensions
  - no «ما الجديد» entry for this change; the PR body says why
- Commits end with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01VikuhaTNxJnw7EgCGDfFmr
  ```

## File map

**Iqraa** (branch `claude/trusting-pascal-5kx9mh`, PR #1649)

| File | Responsibility |
| --- | --- |
| `artifacts/mobile/services/pendingDestination.ts` (new) | Pure: `academyTryPath`, `ACADEMY_TRY_PATHS`, `acceptNext`, `nextFromUrl`, encode/decode, `pendingAction` |
| `artifacts/mobile/services/__tests__/pendingDestination.test.ts` (new) | Its tests |
| `artifacts/mobile/services/tour.ts` (modify) | `pendingDestination` input, `'pending-destination'` blocker |
| `artifacts/mobile/services/__tests__/tour.test.ts` (modify) | Helper default + blocker tests |
| `artifacts/mobile/services/pendingDestinationStore.ts` (new) | AsyncStorage I/O + in-memory value + subscribe |
| `artifacts/mobile/hooks/usePendingDestination.ts` (new) | Captures `next` from the URL; navigates once |
| `artifacts/mobile/app/_layout.tsx` (modify) | Mounts the hook |
| `artifacts/mobile/hooks/useTour.ts` (modify) | Feeds the tour the pending state |
| `artifacts/mobile/services/academyExport.ts` (new) | Pure: the Academy copy as JSON-ready data |
| `artifacts/mobile/services/__tests__/academyExport.test.ts` (new) | Its tests |
| `artifacts/mobile/scripts/exportAcademy.ts` (new) + `package.json` script | Writes the export to a file |
| `e2e/fixtures/demoApi.mjs` (new) | Fake teacher session and API answers, moved out of `screens.mjs` |
| `e2e/screens.mjs` (modify) | Imports them |
| `e2e/academy/recorder.mjs` (new) | Records a lesson: video, timeline, steps |
| `e2e/academy/assemble.mjs` (new) | Captions (Chrome) + ffmpeg → `video.mp4`, `poster.jpg`, `.webp`, `meta.json` |
| `e2e/academy/lessons/{quiz,lesson-plan,mistakes}.mjs` (new) | Scenes per pilot lesson |
| `e2e/academy/record.mjs` (new) | CLI: record + assemble + check |
| `e2e/academy/check.mjs` (new) | Size and hotspot checks on one lesson's output |
| `e2e/academy/check-try.mjs` (new) | Browser check of the `next` path on the web build |
| `e2e/academy/publish.mjs` (new) | Merges export + media into a Site_Iqra checkout |
| `e2e/academy/README.md` (new) | How to run all of it |
| `e2e/.gitignore` (modify) | `academy/out/` |
| `docs/status-log.md`, `STATUS.md` (modify) | Write-up; STATUS line only if one becomes untrue |

**Site_Iqra** (new branch, attached with push access)

| File | Responsibility |
| --- | --- |
| `academy.js` (new) | Walkthrough player: pure core (exported for Node) + DOM mount |
| `academy.css` (new) | Academy page and player styles |
| `tools-build-academy.mjs` (new) | `data/academy.json` → `academy.html` + `academy/<id>.html` |
| `tools-build-curriculum.mjs` (modify) | Sitemap + `llms.txt` include published Academy pages |
| `tools-build-blog.mjs` (modify) | Header link «الأكاديمية» |
| `index.html` (modify) | Header link «الأكاديمية» |
| `tests/academy.test.mjs` (new) | Player core + build invariants |
| `data/academy.json`, `academy/media/<id>/*` (new, generated) | Pilot data and media |
| `README.md` (modify) | "Adding an Academy lesson" section |

---

## Part A — Iqraa

### Task 1: The `next` allowlist and the pending-destination rules (pure)

**Files:**
- Create: `artifacts/mobile/services/pendingDestination.ts`
- Test: `artifacts/mobile/services/__tests__/pendingDestination.test.ts`

**Interfaces:**
- Consumes:
  - `ACADEMY_LESSONS`, `AcademyLesson` (`services/academy.ts`)
  - `BEFORE_CLASS`, `DURING_CLASS`, `AFTER_CLASS` (`services/toolCatalog.ts`)
  - `isHomePath` (`services/tabVisibility.ts`)
  - `needsGuardianApproval`, `needsRosterClaim`, `needsTeacherSetup`, `needsGradeSetup` (`services/routeGating.ts`)
  - `type TourUserLike` (`services/tour.ts`)
- Produces:
  - `academyTryPath(lesson: AcademyLesson): string`
  - `ACADEMY_TRY_PATHS: ReadonlySet<string>`
  - `acceptNext(raw: unknown): string | null`
  - `nextFromUrl(href: string): string | null`
  - `PENDING_DEST_KEY = '@iqra_pending_dest_v1'`, `PENDING_MAX_AGE_MS`
  - `encodePending(path: string, now: number): string`
  - `decodePending(raw: string | null, now: number): string | null`
  - `type PendingAction = { kind: 'none' } | { kind: 'wait' } | { kind: 'discard' } | { kind: 'go'; path: string }`
  - `pendingAction(input: PendingInput): PendingAction`, where `PendingInput = { user: TourUserLike | null | undefined; pathname: string; isLoading: boolean; gradeSetupSkipped: boolean | null; pending: string | null | undefined }`

- [ ] **Step 1: Write the failing test**

```ts
/**
 * "Try it for real" from www.iqrra.com/academy: which `next` the app accepts, and
 * when it opens it. Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §4.
 *
 * Run:
 *   node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test \
 *     services/__tests__/pendingDestination.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMY_LESSONS, academyLesson } from '../academy.ts';
import {
  ACADEMY_TRY_PATHS,
  PENDING_MAX_AGE_MS,
  acceptNext,
  academyTryPath,
  decodePending,
  encodePending,
  nextFromUrl,
  pendingAction,
} from '../pendingDestination.ts';

const NOW = Date.parse('2026-12-09T10:00:00Z');
const teacher = { id: 'u1', role: 'teacher', gradeIds: ['grade-10'], subjectIds: ['mathematics'], createdAt: '2026-12-09T09:00:00Z' };

test('a tool lesson tries its tool route; a screen lesson its screen; route groups are dropped', () => {
  assert.equal(academyTryPath(academyLesson('quiz')!), '/ai-tools/quiz');
  assert.equal(academyTryPath(academyLesson('lesson-plan')!), '/ai-tools/lesson-plan');
  assert.equal(academyTryPath(academyLesson('mistakes')!), '/evaluations');
  assert.equal(academyTryPath(academyLesson('today')!), '/');
});

test('every try path is a plain absolute app path, and home is not in the allowlist', () => {
  for (const lesson of ACADEMY_LESSONS) {
    const p = academyTryPath(lesson);
    assert.match(p, /^\/[a-z0-9/-]*$/, `${lesson.id}: ${p}`);
  }
  assert.equal(ACADEMY_TRY_PATHS.has('/'), false);
  assert.ok(ACADEMY_TRY_PATHS.has('/ai-tools/quiz'));
});

test('acceptNext takes only an exact allowlisted path', () => {
  assert.equal(acceptNext('/ai-tools/quiz'), '/ai-tools/quiz');
  for (const bad of ['https://evil.example/', '//evil.example', '/ai-tools/quiz?x=1', '/ai-tools/quiz/', '/', '/admin', '', 42, null, undefined]) {
    assert.equal(acceptNext(bad), null, String(bad));
  }
});

test('nextFromUrl reads `next` only on the register and login screens', () => {
  assert.equal(nextFromUrl('https://app.iqrra.com/register?next=%2Fai-tools%2Fquiz'), '/ai-tools/quiz');
  assert.equal(nextFromUrl('https://app.iqrra.com/login?next=/evaluations'), '/evaluations');
  assert.equal(nextFromUrl('https://app.iqrra.com/classes?next=/evaluations'), null);
  assert.equal(nextFromUrl('https://app.iqrra.com/register?next=https://evil.example'), null);
  assert.equal(nextFromUrl('https://app.iqrra.com/register'), null);
  assert.equal(nextFromUrl('not a url'), null);
});

test('a stored destination round-trips, expires after a day, and is re-checked on read', () => {
  assert.equal(decodePending(encodePending('/ai-tools/quiz', NOW), NOW + 1000), '/ai-tools/quiz');
  assert.equal(decodePending(encodePending('/ai-tools/quiz', NOW), NOW + PENDING_MAX_AGE_MS + 1), null);
  assert.equal(decodePending(encodePending('/ai-tools/quiz', NOW + 10 * 60_000), NOW), null); // from the future
  assert.equal(decodePending(JSON.stringify({ path: '/admin', at: NOW }), NOW), null);
  assert.equal(decodePending('{not json', NOW), null);
  assert.equal(decodePending(null, NOW), null);
});

test('pendingAction waits for sign-in, setup and the home screen, then goes once', () => {
  const base = { user: teacher, pathname: '/', isLoading: false, gradeSetupSkipped: false, pending: '/ai-tools/quiz' as string | null | undefined };
  assert.deepEqual(pendingAction(base), { kind: 'go', path: '/ai-tools/quiz' });
  assert.deepEqual(pendingAction({ ...base, pending: undefined }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, pending: null }), { kind: 'none' });
  assert.deepEqual(pendingAction({ ...base, isLoading: true }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, user: null }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, pathname: '/register' }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, pathname: '/teacher-profile' }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, user: { ...teacher, gradeIds: [], subjectIds: [] } }), { kind: 'wait' });
  assert.deepEqual(pendingAction({ ...base, user: { ...teacher, role: 'student' } }), { kind: 'discard' });
  assert.deepEqual(pendingAction({ ...base, user: { ...teacher, role: 'parent' } }), { kind: 'discard' });
});
```

- [ ] **Step 2: Run the test and see it fail**

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/pendingDestination.test.ts`
Expected: FAIL, `Cannot find module '../pendingDestination.ts'`.

- [ ] **Step 3: Write the module**

```ts
/**
 * "Try it for real" on www.iqrra.com/academy links to
 * `app.iqrra.com/register?next=<path>`. This decides which `next` the app accepts
 * and when it opens it. Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §4.
 *
 * An allowlist, never a pattern: `next` must equal one Academy lesson's own try
 * path, so the link cannot become an open redirect or a door into another role's
 * screens. Pure, so `node --test` loads it (services/__tests__/pendingDestination.test.ts);
 * the AsyncStorage side is pendingDestinationStore.ts.
 */
import { ACADEMY_LESSONS, type AcademyLesson } from './academy.ts';
import { AFTER_CLASS, BEFORE_CLASS, DURING_CLASS } from './toolCatalog.ts';
import { isHomePath } from './tabVisibility.ts';
import { needsGradeSetup, needsGuardianApproval, needsRosterClaim, needsTeacherSetup } from './routeGating.ts';
import type { TourUserLike } from './tour.ts';

/** The path «جرّبها الآن» opens, without route groups: `/(tabs)` is `/`. Same lookup as `academyTryHref`. */
export function academyTryPath(lesson: AcademyLesson): string {
  let route = lesson.route ?? '/';
  if (lesson.toolId) {
    const tool = [...BEFORE_CLASS, ...DURING_CLASS, ...AFTER_CLASS].find(t => t.id === lesson.toolId);
    if (tool?.route) route = tool.route;
  }
  const bare = route.replace(/\/\([^/)]+\)/g, '');
  return bare === '' ? '/' : bare;
}

/** Home is left out: a teacher lands there anyway. */
export const ACADEMY_TRY_PATHS: ReadonlySet<string> = new Set(
  ACADEMY_LESSONS.map(academyTryPath).filter(p => p !== '/'),
);

export function acceptNext(raw: unknown): string | null {
  return typeof raw === 'string' && ACADEMY_TRY_PATHS.has(raw) ? raw : null;
}

const ENTRY_PATHS = new Set(['/register', '/login']);

/** `next` from the address the app was opened on, read only on the sign-up and sign-in screens. */
export function nextFromUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!ENTRY_PATHS.has(url.pathname)) return null;
  return acceptNext(url.searchParams.get('next'));
}

export const PENDING_DEST_KEY = '@iqra_pending_dest_v1';
/** A visitor who abandons sign-up and comes back next week is not teleported into a tool. */
export const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 60 * 1000;

export function encodePending(path: string, now: number): string {
  return JSON.stringify({ path, at: now });
}

/** Re-checks the path against today's allowlist: a stored value is never trusted on its own. */
export function decodePending(raw: string | null, now: number): string | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof v.at !== 'number') return null;
    if (now - v.at > PENDING_MAX_AGE_MS || v.at - now > CLOCK_SKEW_MS) return null;
    return acceptNext(v.path);
  } catch {
    return null;
  }
}

export type PendingAction =
  | { kind: 'none' }
  | { kind: 'wait' }
  | { kind: 'discard' }
  | { kind: 'go'; path: string };

export type PendingInput = {
  user: TourUserLike | null | undefined;
  pathname: string;
  isLoading: boolean;
  gradeSetupSkipped: boolean | null;
  /** `undefined` until the store has been read; `null` when nothing is pending. */
  pending: string | null | undefined;
};

/**
 * Go only once the teacher has reached Today with every gate behind them (email
 * verified, subjects set, profile done), the same gates `tourBlocker` waits on.
 * Any other role discards it: the tools are teacher screens.
 */
export function pendingAction(input: PendingInput): PendingAction {
  const { user, pending } = input;
  if (pending === undefined || input.isLoading) return { kind: 'wait' };
  if (pending === null) return { kind: 'none' };
  if (!user) return { kind: 'wait' };
  if (user.role !== 'teacher') return { kind: 'discard' };
  if (
    needsGuardianApproval(user) ||
    needsRosterClaim(user) ||
    needsTeacherSetup(user) ||
    needsGradeSetup(user, input.gradeSetupSkipped ?? false)
  ) {
    return { kind: 'wait' };
  }
  if (!isHomePath(input.pathname)) return { kind: 'wait' };
  return { kind: 'go', path: pending };
}
```

- [ ] **Step 4: Run the test and see it pass**

Run: the same command as Step 2.
Expected: PASS, 6 tests.
- If the `today` assertion fails, check `ACADEMY_LESSONS`: `today` has `route: '/(tabs)'`.
- If `/ai-tools/quiz` is missing from the allowlist, check that the quiz tool is not `hidden` in `toolCatalog.ts`.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/pendingDestination.ts artifacts/mobile/services/__tests__/pendingDestination.test.ts
git commit -m "Academy try link: the next allowlist and when a pending destination opens"
```
(with the two attribution lines from Global Constraints)

---

### Task 2: The tour waits while a destination is pending

**Files:**
- Modify: `artifacts/mobile/services/tour.ts` (`TourBlocker` union ~line 138, `TourEligibilityInput` ~line 159, `tourBlocker` ~line 182)
- Modify: `artifacts/mobile/services/__tests__/tour.test.ts` (`ok()` helper line 32, plus new tests)

**Interfaces:**
- Produces:
  - `TourEligibilityInput.pendingDestination: boolean | null`
  - `TourBlocker` gains `'pending-destination'`

- [ ] **Step 1: Write the failing test**

In `tour.test.ts`, add `pendingDestination: false,` to the `ok()` defaults, after `suppressed: false,`. Then append:

```ts
test('a pending "try it" destination holds the tour, so it is not used up on the way to the tool', () => {
  assert.equal(tourBlocker(ok({ pendingDestination: true })), 'pending-destination');
  assert.equal(tourBlocker(ok({ pendingDestination: null })), 'unread');
  assert.equal(tourBlocker(ok({ pendingDestination: false })), null);
  // A done tour is still 'done', whatever is pending.
  assert.equal(tourBlocker(ok({ done: true, pendingDestination: true })), 'done');
});
```

- [ ] **Step 2: Run the test and see it fail**

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/tour.test.ts`
Expected: the new test FAILs, getting `null` instead of `'pending-destination'`.

- [ ] **Step 3: Implement**

In `tour.ts`:
- **`TourBlocker` union:** add `| 'pending-destination'` after `| 'suppressed'`.
- **`TourEligibilityInput`:** add, after `suppressed`:
  ```ts
  /** A "try it" destination from the website is waiting to open (pendingDestination.ts); `null` until read. */
  pendingDestination: boolean | null;
  ```
- **`tourBlocker`:** change the read check and add a line after `if (input.suppressed) return 'suppressed';`:
  ```ts
  if (input.done === null || input.suppressed === null || input.pendingDestination === null) return 'unread';
  if (input.done) return 'done';
  if (input.suppressed) return 'suppressed';
  if (input.pendingDestination) return 'pending-destination';
  ```

- [ ] **Step 4: Run the tests and see them pass**

Run: the same command as Step 2. Expected: PASS, all tests.
Then run `pnpm run typecheck` from the repo root. Expected: one error in `hooks/useTour.ts`, because `pendingDestination` is missing from the object passed to `tourBlocker`. Task 3 fixes it, so commit Tasks 2 and 3 together if you prefer a green typecheck at every commit.

- [ ] **Step 5: Commit** (together with Task 3)

---

### Task 3: The store, the hook, and wiring it into the app

**Files:**
- Create: `artifacts/mobile/services/pendingDestinationStore.ts`
- Create: `artifacts/mobile/hooks/usePendingDestination.ts`
- Modify: `artifacts/mobile/app/_layout.tsx` (inside `RootLayoutNav`, after `useUsageHeartbeat(!!user, pathname);`)
- Modify: `artifacts/mobile/hooks/useTour.ts` (`useTourAutostart`)
- Create: `e2e/academy/check-try.mjs`

**Interfaces:**
- Consumes: Task 1's `PENDING_DEST_KEY`, `encodePending`, `decodePending`, `nextFromUrl`, `pendingAction`.
- Produces:
  - `subscribePending(l: () => void): () => void`
  - `pendingSnapshot(): string | null | undefined`
  - `loadPending(): Promise<void>`
  - `savePending(path: string): Promise<void>`
  - `clearPending(): Promise<void>`
  - `usePendingSnapshot(): string | null | undefined`
  - `usePendingDestination(): void`

- [ ] **Step 1: Write the store**

`artifacts/mobile/services/pendingDestinationStore.ts`:

```ts
/**
 * The device's one pending "try it" destination (pendingDestination.ts holds the
 * rules). Kept in memory for the screens and in AsyncStorage so it survives a
 * reload between sign-up and the verification code.
 *
 * An unreadable store reads as "nothing pending": the worst case is a teacher who
 * lands on Today instead of the tool, never one who is sent somewhere unasked.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PENDING_DEST_KEY, decodePending, encodePending } from './pendingDestination.ts';

let value: string | null | undefined = undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

export function subscribePending(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function pendingSnapshot(): string | null | undefined {
  return value;
}

let loading: Promise<void> | null = null;

export function loadPending(): Promise<void> {
  if (value !== undefined) return Promise.resolve();
  loading ??= AsyncStorage.getItem(PENDING_DEST_KEY)
    .then(raw => decodePending(raw, Date.now()), () => null)
    .then(v => {
      if (value === undefined) {
        value = v;
        emit();
      }
    });
  return loading;
}

export async function savePending(path: string): Promise<void> {
  value = path;
  emit();
  try {
    await AsyncStorage.setItem(PENDING_DEST_KEY, encodePending(path, Date.now()));
  } catch {
    // memory still holds it for this session
  }
}

export async function clearPending(): Promise<void> {
  value = null;
  emit();
  try {
    await AsyncStorage.removeItem(PENDING_DEST_KEY);
  } catch {
    // a stale entry expires after PENDING_MAX_AGE_MS
  }
}
```

- [ ] **Step 2: Write the hook**

`artifacts/mobile/hooks/usePendingDestination.ts`:

```ts
/**
 * Opens the tool a teacher came for from www.iqrra.com/academy, once, after sign-up
 * and setup. Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §4.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { nextFromUrl, pendingAction } from '@/services/pendingDestination';
import {
  clearPending,
  loadPending,
  pendingSnapshot,
  savePending,
  subscribePending,
} from '@/services/pendingDestinationStore';

// Read at module load, before the root gate can replace a signed-in visitor's
// /register with Today and take the query string with it.
const captured =
  Platform.OS === 'web' && typeof window !== 'undefined' ? nextFromUrl(window.location.href) : null;

export function usePendingSnapshot(): string | null | undefined {
  return useSyncExternalStore(subscribePending, pendingSnapshot, pendingSnapshot);
}

export function usePendingDestination(): void {
  const { user, isLoading, gradeSetupSkipped } = useAuth();
  const pathname = usePathname();
  const pending = usePendingSnapshot();

  useEffect(() => {
    if (captured) void savePending(captured);
    else void loadPending();
  }, []);

  const action = pendingAction({ user, pathname, isLoading, gradeSetupSkipped, pending });
  const kind = action.kind;
  const path = action.kind === 'go' ? action.path : null;

  useEffect(() => {
    if (kind === 'discard') void clearPending();
    if (kind === 'go' && path) {
      void clearPending(); // first, so a re-render cannot push twice
      router.push(path as never);
    }
  }, [kind, path]);
}
```

- [ ] **Step 3: Mount it and feed the tour**

In `app/_layout.tsx`:
- add `import { usePendingDestination } from '@/hooks/usePendingDestination';` to the imports
- in `RootLayoutNav`, right after `useUsageHeartbeat(!!user, pathname);`, add:
  ```ts
  // "Try it for real" from www.iqrra.com/academy: open the tool once setup is done.
  usePendingDestination();
  ```

In `hooks/useTour.ts`:
- add `import { usePendingSnapshot } from '@/hooks/usePendingDestination';`
- inside `useTourAutostart`, before the `tourBlocker(...)` call, add:
  ```ts
  const pending = usePendingSnapshot();
  const pendingDestination = pending === undefined ? null : pending !== null;
  ```
- pass `pendingDestination` in the object given to `tourBlocker`: `{ user, pathname, layout, isLoading, gradeSetupSkipped, done, suppressed, pendingDestination, now: Date.now() }`

- [ ] **Step 4: Typecheck and run the unit tests**

From the repo root: `pnpm run typecheck`. Expected: no errors.
From `artifacts/mobile`: `node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/pendingDestination.test.ts services/__tests__/tour.test.ts services/__tests__/tourTargets.test.ts`. Expected: PASS.

- [ ] **Step 5: Write the browser check**

`e2e/academy/check-try.mjs`. It uses the fake session from Task 5. **If Task 5 is not done yet, do Task 5 first and come back here.**

```js
// node academy/check-try.mjs  (from e2e/, with `node serve.mjs` running on :8098)
// A signed-in, set-up teacher who opens /register?next=/ai-tools/quiz ends on the quiz,
// and a next outside the allowlist ends on Today.
import { chromium } from '@playwright/test';
import { installDemoApi, seedDemoSession, launchChromium } from '../fixtures/demoApi.mjs';

const BASE = process.env.BASE ?? 'http://localhost:8098';
const browser = await launchChromium(chromium);
let failed = 0;
for (const [next, want] of [['/ai-tools/quiz', '/ai-tools/quiz'], ['https://evil.example', '/']]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar-JO' });
  await seedDemoSession(ctx, 'ar');
  await installDemoApi(ctx);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/register?next=${encodeURIComponent(next)}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const got = new URL(page.url()).pathname;
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} next=${next} → ${got} (want ${want})`);
  await ctx.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
```

- [ ] **Step 6: Run it against a fresh demo-mode web build**

From `artifacts/mobile`: `EXPO_PUBLIC_API_BASE_URL=http://localhost:8099/api EXPO_PUBLIC_DEMO_MODE=true pnpm run build:web`
Then, from `e2e`: `node serve.mjs &`, then `node academy/check-try.mjs`.
Expected: both lines `ok`, exit 0. If the quiz case ends on `/`, open the page with `DEBUG` logging (`page.on('console')`) and check that `captured` is non-null; `nextFromUrl` must see `/register`.

- [ ] **Step 7: Commit (Tasks 2 and 3)**

```bash
git add artifacts/mobile/services/tour.ts artifacts/mobile/services/__tests__/tour.test.ts \
  artifacts/mobile/services/pendingDestinationStore.ts artifacts/mobile/hooks/usePendingDestination.ts \
  artifacts/mobile/app/_layout.tsx artifacts/mobile/hooks/useTour.ts e2e/academy/check-try.mjs
git commit -m "Academy try link: keep next through sign-up, open the tool once, hold the tour"
```

---

### Task 4: Export the Academy copy

**Files:**
- Create: `artifacts/mobile/services/academyExport.ts`
- Test: `artifacts/mobile/services/__tests__/academyExport.test.ts`
- Create: `artifacts/mobile/scripts/exportAcademy.ts`
- Modify: `artifacts/mobile/package.json` (`scripts`)

**Interfaces:**
- Consumes: `ACADEMY_LESSONS`, `ACADEMY_TRACKS`, `getT`, `academyTryPath`.
- Produces:
  - `type AcademyExportLesson = { id: string; track: AcademyTrackId; minutes: number; title: string; summary: string; steps: string[]; tips: string[]; tryPath: string }`
  - `type AcademyExport = { tracks: { id: AcademyTrackId; title: string }[]; lessons: AcademyExportLesson[] }`
  - `academyExport(lang?: Lang): AcademyExport`
  - the CLI `pnpm --filter @workspace/mobile run export:academy -- <out.json>`

- [ ] **Step 1: Write the failing test**

```ts
/**
 * The website's Academy pages are the app's own copy (spec §2). Run:
 *   node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test \
 *     services/__tests__/academyExport.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMY_LESSONS, ACADEMY_TRACKS } from '../academy.ts';
import { academyExport } from '../academyExport.ts';
import { acceptNext } from '../pendingDestination.ts';

const out = academyExport('ar');

test('every lesson and track is exported, in course order', () => {
  assert.deepEqual(out.lessons.map(l => l.id), ACADEMY_LESSONS.map(l => l.id));
  assert.deepEqual(out.tracks.map(t => t.id), ACADEMY_TRACKS.map(t => t.id));
});

test('no exported text is a bare translation key (a missing Arabic string)', () => {
  const texts = [
    ...out.tracks.map(t => t.title),
    ...out.lessons.flatMap(l => [l.title, l.summary, ...l.steps, ...l.tips]),
  ];
  for (const s of texts) {
    assert.ok(s.trim().length > 0);
    assert.doesNotMatch(s, /^academy[A-Z]\w*$/, s);
  }
});

test('every try path is one the app accepts, or home', () => {
  for (const l of out.lessons) {
    assert.ok(l.tryPath === '/' || acceptNext(l.tryPath) === l.tryPath, `${l.id}: ${l.tryPath}`);
  }
});

test('steps and tips keep their counts', () => {
  for (const l of out.lessons) {
    const src = ACADEMY_LESSONS.find(s => s.id === l.id)!;
    assert.equal(l.steps.length, src.stepKeys.length);
    assert.equal(l.tips.length, src.tipKeys.length);
  }
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/academyExport.test.ts`
Expected: FAIL, the module is not found.

- [ ] **Step 3: Implement**

`services/academyExport.ts`:

```ts
/**
 * «أكاديمية إقرأ» as data for www.iqrra.com/academy: the app's own strings, so the
 * site cannot drift from the app. Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §2.
 * Pure; written to a file by scripts/exportAcademy.ts.
 */
import { ACADEMY_LESSONS, ACADEMY_TRACKS, type AcademyTrackId } from './academy.ts';
import { getT, type Lang } from './i18n.ts';
import { academyTryPath } from './pendingDestination.ts';

export type AcademyExportLesson = {
  id: string;
  track: AcademyTrackId;
  minutes: number;
  title: string;
  summary: string;
  steps: string[];
  tips: string[];
  tryPath: string;
};

export type AcademyExport = {
  tracks: { id: AcademyTrackId; title: string }[];
  lessons: AcademyExportLesson[];
};

export function academyExport(lang: Lang = 'ar'): AcademyExport {
  const t = getT(lang);
  return {
    tracks: ACADEMY_TRACKS.map(tr => ({ id: tr.id, title: t(tr.titleKey) })),
    lessons: ACADEMY_LESSONS.map(l => ({
      id: l.id,
      track: l.track,
      minutes: l.minutes,
      title: t(l.titleKey),
      summary: t(l.summaryKey),
      steps: l.stepKeys.map(k => t(k)),
      tips: l.tipKeys.map(k => t(k)),
      tryPath: academyTryPath(l),
    })),
  };
}
```

`scripts/exportAcademy.ts`:

```ts
/**
 * Writes the Academy copy for the website.
 *   pnpm --filter @workspace/mobile run export:academy -- ../../e2e/academy/out/academy.base.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { academyExport } from '../services/academyExport.ts';

const out = process.argv[2];
if (!out) {
  console.error('usage: exportAcademy.ts <out.json>');
  process.exit(1);
}
const file = resolve(out);
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(academyExport('ar'), null, 2) + '\n', 'utf8');
console.log(`wrote ${file}`);
```

In `package.json` `scripts`, add:
`"export:academy": "node --import ./scripts/registerTestAlias.mjs --experimental-strip-types scripts/exportAcademy.ts"`

- [ ] **Step 4: Run the tests and the script**

Run the test from Step 2. Expected: PASS, 4 tests.
Run: `pnpm --filter @workspace/mobile run export:academy -- ../../e2e/academy/out/academy.base.json`. Expected: `wrote …/e2e/academy/out/academy.base.json`. Open it and check that it has 16 lessons with Arabic titles.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/academyExport.ts artifacts/mobile/services/__tests__/academyExport.test.ts \
  artifacts/mobile/scripts/exportAcademy.ts artifacts/mobile/package.json
git commit -m "Academy: export the course copy for the website"
```

---

### Task 5: Move the fake teacher and API answers out of `screens.mjs`

**Files:**
- Create: `e2e/fixtures/demoApi.mjs`
- Modify: `e2e/screens.mjs`
- Modify: `e2e/.gitignore`

**Interfaces:**
- Produces:
  - `DEMO_TEACHER` (the `teacher` object), `INSIGHTS`, `EV1`, `EV_TITLE_AR`
  - `richStub(path: string, method: string): unknown | undefined` (moved unchanged)
  - `bareStub(path: string): unknown`: the fallback body `screens.mjs` builds inline today, from `SHAPED` and the `/s$/` rule
  - `seedDemoSession(ctx, lang: 'ar' | 'en'): Promise<void>`: the `addInitScript` that writes language, intro-seen, tour-off and the fake tokens and user snapshot
  - `installDemoApi(ctx, opts?: { rich?: boolean; overrides?: (path: string, method: string) => unknown | undefined }): Promise<void>`. Answer order: `overrides`, then `richStub` when `rich`, then `bareStub`.
  - `launchChromium(chromium): Promise<Browser>`: the try/catch launch with the `/opt/pw-browsers/chromium` fallback

- [ ] **Step 1: Move the code**

Create `e2e/fixtures/demoApi.mjs`:
- **Move unchanged** from `screens.mjs`:
  - the data block, from `const teacher = {` through `const EVALUABLE = {…};`, together with the helpers it uses (`inDays`, `ammanDay`, `PEOPLE`, and so on)
  - `richStub`
- **Export** `DEMO_TEACHER` (rename `teacher` and update its uses), `INSIGHTS`, `EV1`, `EV_TITLE_AR`, `CLASSES` and `richStub`.
- **Add** the new functions:

```js
export function bareStub(p) {
  // A few endpoints wrap their list; the rest are bare lists (/…s, /library) or objects.
  const SHAPED = { '/auth/me': DEMO_TEACHER, '/schedule': { periods: [], slots: [] }, '/classes': { classes: CLASSES }, '/evaluations': { evaluations: [] }, '/teaching-plans': { plans: [] } };
  return p in SHAPED ? SHAPED[p] : (/s$/.test(p) || p === '/library') ? [] : {};
}

export async function seedDemoSession(ctx, lang = 'ar') {
  await ctx.addInitScript(([who, l]) => {
    localStorage.setItem('@iqra_language', l);
    localStorage.setItem('@iqra_intro_seen_v1', '1');
    localStorage.setItem('@iqra_tour_off_v1', '1'); // the first-run tour would dim every frame
    localStorage.setItem('iqra_access_token', 'fake');
    localStorage.setItem('iqra_refresh_token', 'fake');
    localStorage.setItem('@iqra_user_snapshot_v1', JSON.stringify(who));
  }, [DEMO_TEACHER, lang]);
}

export async function installDemoApi(ctx, { rich = false, overrides } = {}) {
  await ctx.route('**/api/**', (route) => {
    const method = route.request().method();
    const p = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    let body = overrides ? overrides(p, method) : undefined;
    if (body === undefined && rich) body = richStub(p, method);
    if (body === undefined) body = bareStub(p);
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
}

export async function launchChromium(chromium) {
  try { return await chromium.launch(); }
  catch { return await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); }
}
```

**Before replacing the inline handler, read `screens.mjs` lines ~410–425.** If the inline handler answers anything beyond `SHAPED` and the `/s$/` rule, move that logic into `bareStub` too, so `screens.mjs` behaves exactly as before.

In `screens.mjs`:
- import from `./fixtures/demoApi.mjs`
- replace the inline `addInitScript` with `await seedDemoSession(ctx, UI_LANG);`
- replace the inline `ctx.route(...)` with `await installDemoApi(ctx, { rich: !!opts.rich });`
- replace the launch with `browser = await launchChromium(chromium);`
- keep `ROUTES`, `VIEWPORTS` and the loop where they are

Add `academy/out/` to `e2e/.gitignore`.

- [ ] **Step 2: Check `screens.mjs` still shoots the same screens**

With the web build from Task 3 served (`node serve.mjs &` in `e2e`), run: `OUT=/tmp/claude-0/-home-user-Iqraa/6d906f3a-80dd-5b15-ad99-b42684f9b0ad/scratchpad/shots ONLY=today,exam-results node screens.mjs`
Expected:
- four lines (light and dark × phone and desktop for each route) with no `FAILED`
- Read `light-phone-exam-results.png`: it shows «تفاصيل الأخطاء» opened with the bars, as before

- [ ] **Step 3: Commit**

```bash
git add e2e/fixtures/demoApi.mjs e2e/screens.mjs e2e/.gitignore
git commit -m "e2e: share the fake teacher and API answers between screens.mjs and the Academy recorder"
```

---

### Task 6: The recorder, and the video-quality check (spike)

**Files:**
- Create: `e2e/academy/recorder.mjs`

**Interfaces:**
- Consumes: Task 5's `seedDemoSession`, `installDemoApi`, `launchChromium`.
- Produces:
  - `VIEWPORT = { width: 390, height: 844 }`, `SCALE = 2`
  - `recordLesson(lesson: Lesson, opts: { base: string; outDir: string }): Promise<void>`, where `Lesson = { id: string; startPath: string; overrides?: (p, method) => unknown; scenes: Scene[] }` and `Scene = { caption: string; hold?: number; run: (rec: Rec) => Promise<void> }`
  - `Rec` methods:
    - `tap(textOrLocator)`: ring, step with hotspot, click
    - `show()`: a step with no hotspot
    - `type(textOrLocator, text)`
    - `scrollTo(text)`
    - `waitFor(text, timeoutMs?)`
    - `wait(ms)`
    - `page`
  - Files in `outDir`:
    - `raw/*.webm`
    - `timeline.json` `{ raw: string, startMs: number, endMs: number, scenes: { caption: string, at: number }[] }`
    - `steps.json` `{ image: string, caption: string, hotspot: { x, y, w, h } | null }[]`
    - `step-N.png`

- [ ] **Step 1: Write the recorder**

```js
// e2e/academy/recorder.mjs — drives the demo-mode web build for one Academy lesson.
// One tap() is one walkthrough step AND a ringed tap in the video, so the two never disagree.
// Spec: docs/superpowers/specs/2026-12-08-public-academy-design.md §1.
import { chromium } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { installDemoApi, launchChromium, seedDemoSession } from '../fixtures/demoApi.mjs';

export const VIEWPORT = { width: 390, height: 844 };
export const SCALE = 2;
const FIND_MS = 8000;

const round1 = (n) => Math.round(n * 10) / 10;
const pct = (box) => ({
  x: round1((box.x / VIEWPORT.width) * 100),
  y: round1((box.y / VIEWPORT.height) * 100),
  w: round1((box.width / VIEWPORT.width) * 100),
  h: round1((box.height / VIEWPORT.height) * 100),
});

async function waitForSplash(page) {
  // AppSplash: >= 800ms visible, 280ms fade (see screens.mjs).
  const splash = page.locator('[role="progressbar"][aria-label="Iqrra"]');
  await splash.waitFor({ state: 'attached', timeout: 3000 }).catch(() => {});
  await splash.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);
}

async function showRing(page, box) {
  await page.evaluate(({ x, y }) => {
    const ring = document.createElement('div');
    ring.setAttribute('data-academy-ring', '');
    Object.assign(ring.style, {
      position: 'fixed', left: `${x - 28}px`, top: `${y - 28}px`, width: '56px', height: '56px',
      borderRadius: '50%', border: '4px solid #34D6C6', boxShadow: '0 0 0 6px rgba(52,214,198,0.25)',
      pointerEvents: 'none', zIndex: '2147483647', transition: 'transform 450ms ease, opacity 450ms ease',
      transform: 'scale(1.6)', opacity: '0',
    });
    document.body.appendChild(ring);
    requestAnimationFrame(() => { ring.style.transform = 'scale(1)'; ring.style.opacity = '1'; });
    setTimeout(() => ring.remove(), 1400);
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await page.waitForTimeout(650);
}

function makeRec(page, lessonId, outDir, steps) {
  const rec = {
    page,
    caption: '',
    find(target) {
      return typeof target === 'string' ? page.getByText(target, { exact: true }).first() : target;
    },
    async visible(target) {
      const loc = rec.find(target);
      try {
        await loc.waitFor({ state: 'visible', timeout: FIND_MS });
      } catch {
        throw new Error(`[${lessonId}] not on screen: ${String(target)} (scene: «${rec.caption}»)`);
      }
      await loc.scrollIntoViewIfNeeded();
      return loc;
    },
    async snap(hotspot) {
      const n = steps.length + 1;
      await page.screenshot({ path: `${outDir}/step-${n}.png` });
      steps.push({ image: `step-${n}.webp`, caption: rec.caption, hotspot });
    },
    async tap(target) {
      const loc = await rec.visible(target);
      const box = await loc.boundingBox();
      if (!box) throw new Error(`[${lessonId}] no box for ${String(target)}`);
      await rec.snap(pct(box));
      await showRing(page, box);
      await loc.click();
      await page.waitForTimeout(500);
    },
    async show() {
      await rec.snap(null);
    },
    async type(target, text) {
      const loc = await rec.visible(target);
      await loc.click();
      await loc.pressSequentially(text, { delay: 60 });
    },
    async scrollTo(text) {
      await rec.visible(page.getByText(text).first());
      await page.waitForTimeout(600);
    },
    async waitFor(text, timeout = 15000) {
      try {
        await page.getByText(text).first().waitFor({ state: 'visible', timeout });
      } catch {
        throw new Error(`[${lessonId}] never appeared: ${text} (scene: «${rec.caption}»)`);
      }
    },
    wait: (ms) => page.waitForTimeout(ms),
  };
  return rec;
}

export async function recordLesson(lesson, { base, outDir }) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(`${outDir}/raw`, { recursive: true });
  const browser = await launchChromium(chromium);
  const ctx = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true,
    locale: 'ar-JO', colorScheme: 'light',
    recordVideo: { dir: `${outDir}/raw`, size: { width: VIEWPORT.width * SCALE, height: VIEWPORT.height * SCALE } },
  });
  await seedDemoSession(ctx, 'ar');
  await installDemoApi(ctx, { rich: true, overrides: lesson.overrides });
  const page = await ctx.newPage();
  const t0 = Date.now();
  const steps = [];
  const timeline = [];
  try {
    await page.goto(base + lesson.startPath, { waitUntil: 'networkidle', timeout: 30000 });
    await waitForSplash(page);
    const startMs = Date.now() - t0;
    const rec = makeRec(page, lesson.id, outDir, steps);
    for (const scene of lesson.scenes) {
      rec.caption = scene.caption;
      timeline.push({ caption: scene.caption, at: Date.now() - t0 });
      await scene.run(rec);
      await page.waitForTimeout(scene.hold ?? 1800);
    }
    const endMs = Date.now() - t0;
    const video = page.video();
    await ctx.close();
    writeFileSync(`${outDir}/timeline.json`, JSON.stringify({ raw: await video.path(), startMs, endMs, scenes: timeline }, null, 2));
    writeFileSync(`${outDir}/steps.json`, JSON.stringify(steps, null, 2));
  } finally {
    await browser.close();
  }
}
```

- [ ] **Step 2: Spike: record a two-scene throwaway lesson and compare quality**

Create `/tmp/claude-0/-home-user-Iqraa/6d906f3a-80dd-5b15-ad99-b42684f9b0ad/scratchpad/spike.mjs`. It lives outside the repo, so its import must be absolute:

```js
import { recordLesson } from '/home/user/Iqraa/e2e/academy/recorder.mjs';
await recordLesson({
  id: 'spike', startPath: '/evaluations/ev1/results',
  scenes: [
    { caption: 'a', run: async (rec) => { await rec.show(); } },
    { caption: 'b', run: async (rec) => { await rec.tap('تفاصيل الأخطاء'); } },
  ],
}, { base: 'http://localhost:8098', outDir: '/tmp/claude-0/-home-user-Iqraa/6d906f3a-80dd-5b15-ad99-b42684f9b0ad/scratchpad/spike' });
```

Run it from `e2e`, so `@playwright/test` resolves through `recorder.mjs`'s own location: `node /tmp/claude-0/-home-user-Iqraa/6d906f3a-80dd-5b15-ad99-b42684f9b0ad/scratchpad/spike.mjs`.

Then extract a frame:
```bash
ffmpeg -y -ss 2.5 -i <raw webm from timeline.json> -frames:v 1 /tmp/claude-0/-home-user-Iqraa/6d906f3a-80dd-5b15-ad99-b42684f9b0ad/scratchpad/spike/frame.png
```

Read `frame.png` and `step-1.png` side by side, and zoom into the Arabic text of a gap row. **Decision rule:**
- If the frame's Arabic letters show visible block artefacts or blurred dots that `step-1.png` does not, switch to Step 3.
- Otherwise keep `recordVideo` and skip Step 3.

Record the decision and both images' paths in the PR body.

- [ ] **Step 3 (only if Step 2 failed): Replace `recordVideo` with a DevTools screencast**

In `recordLesson`:
- drop `recordVideo` from `newContext`
- right after `newPage()`, start the screencast:

```js
const cdp = await ctx.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const file = `${outDir}/raw/f${String(frames.length).padStart(5, '0')}.jpg`;
  writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ file, t: metadata.timestamp });
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: VIEWPORT.width * SCALE, maxHeight: VIEWPORT.height * SCALE });
```

Before `ctx.close()`, stop it and write an ffmpeg concat list, so the frames become a constant-rate video with each frame shown for as long as it stayed on screen:

```js
await cdp.send('Page.stopScreencast');
const lines = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1]?.t ?? f.t + 0.04) - f.t).toFixed(3)}`);
writeFileSync(`${outDir}/raw/frames.txt`, lines.join('\n') + `\nfile '${frames.at(-1).file}'\n`);
execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', `${outDir}/raw/frames.txt`, '-vsync', 'cfr', '-r', '30', '-c:v', 'libx264', '-crf', '12', `${outDir}/raw/screencast.mp4`]);
```

- Import `execFileSync` from `node:child_process`.
- Write `raw: \`${outDir}/raw/screencast.mp4\`` into `timeline.json`.
- Screencast timestamps are wall-clock seconds: keep `t0` as the time of the first frame (`frames[0].t * 1000`) and compute `startMs`/`at` against that.

Re-run Step 2 and compare again.

- [ ] **Step 4: Commit**

```bash
git add e2e/academy/recorder.mjs
git commit -m "Academy recorder: a lesson's video, its taps as walkthrough steps, and the scene timeline"
```

---

### Task 7: Captions and the final files

**Files:**
- Create: `e2e/academy/assemble.mjs`
- Create: `e2e/academy/check.mjs`

**Interfaces:**
- Consumes: Task 6's `timeline.json`, `steps.json`, `step-N.png` and the `VIEWPORT`/`SCALE` constants.
- Produces:
  - `assemble(outDir: string): Promise<Meta>`, writing `video.mp4`, `poster.jpg`, `step-N.webp` and `meta.json`, where `Meta = { duration: string /* ISO 8601, e.g. PT48S */; steps: number; bytes: number; recordedAt: string /* YYYY-MM-DD */ }`
  - `checkLesson(outDir: string): string[]`, a list of problems that is empty when fine

- [ ] **Step 1: Write `assemble.mjs`**

```js
// e2e/academy/assemble.mjs — burns Chrome-rendered Arabic captions under the recording.
// ffmpeg never draws Arabic (drawtext does no shaping or bidi: marketing/tutorial/README.md).
// The caption band sits BELOW the app frame, so it never covers a button.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync, unlinkSync, readdirSync } from 'node:fs';
import { launchChromium } from '../fixtures/demoApi.mjs';
import { SCALE, VIEWPORT } from './recorder.mjs';

const W = VIEWPORT.width * SCALE;   // 780
const H = VIEWPORT.height * SCALE;  // 1688
const BAND = 240;                   // caption band height, px
const NAVY = '0B1B33';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const captionHtml = (text) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@600&display=swap" rel="stylesheet">
<style>html,body{margin:0;width:${W}px;height:${BAND}px;background:#${NAVY}}
body{display:flex;align-items:center;justify-content:center;padding:0 40px;box-sizing:border-box}
p{margin:0;color:#E8F4F2;font:600 34px/1.6 'IBM Plex Sans Arabic',sans-serif;text-align:center}</style>
</head><body><p>${esc(text)}</p></body></html>`;

async function renderCaptions(outDir, scenes) {
  const browser = await launchChromium(chromium);
  const page = await browser.newPage({ viewport: { width: W, height: BAND } });
  const files = [];
  for (const [i, s] of scenes.entries()) {
    await page.setContent(captionHtml(s.caption), { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const file = `${outDir}/cap-${i + 1}.png`;
    await page.screenshot({ path: file });
    files.push(file);
  }
  await browser.close();
  return files;
}

const iso = (sec) => `PT${Math.round(sec)}S`;

export async function assemble(outDir) {
  const tl = JSON.parse(readFileSync(`${outDir}/timeline.json`, 'utf8'));
  const steps = JSON.parse(readFileSync(`${outDir}/steps.json`, 'utf8'));
  const caps = await renderCaptions(outDir, tl.scenes);
  const start = tl.startMs / 1000;
  const dur = (tl.endMs - tl.startMs) / 1000;
  const at = (ms) => Math.max(0, (ms - tl.startMs) / 1000);

  const inputs = ['-ss', start.toFixed(2), '-t', dur.toFixed(2), '-i', tl.raw];
  for (const c of caps) inputs.push('-loop', '1', '-i', c);
  let graph = `[0:v]scale=${W}:${H},pad=${W}:${H + BAND}:0:0:color=0x${NAVY}[v0]`;
  tl.scenes.forEach((s, i) => {
    const a = at(s.at).toFixed(2);
    const b = (i + 1 < tl.scenes.length ? at(tl.scenes[i + 1].at) : dur).toFixed(2);
    graph += `;[v${i}][${i + 1}:v]overlay=0:${H}:enable='between(t,${a},${b})'[v${i + 1}]`;
  });
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...inputs,
    '-filter_complex', graph, '-map', `[v${tl.scenes.length}]`, '-t', dur.toFixed(2),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an',
    `${outDir}/video.mp4`]);
  execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-ss', '0.5', '-i', `${outDir}/video.mp4`,
    '-frames:v', '1', '-q:v', '4', `${outDir}/poster.jpg`]);
  for (const s of steps) {
    const png = `${outDir}/${s.image.replace(/\.webp$/, '.png')}`;
    execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', '80', `${outDir}/${s.image}`]);
  }
  for (const f of readdirSync(outDir)) if (/^cap-\d+\.png$/.test(f)) unlinkSync(`${outDir}/${f}`);
  const meta = {
    duration: iso(dur), steps: steps.length, bytes: statSync(`${outDir}/video.mp4`).size,
    recordedAt: new Date().toISOString().slice(0, 10),
  };
  writeFileSync(`${outDir}/meta.json`, JSON.stringify(meta, null, 2));
  return meta;
}
```

- [ ] **Step 2: Write `check.mjs`**

```js
// e2e/academy/check.mjs — what must hold before a lesson's media is published.
import { existsSync, readFileSync } from 'node:fs';

export const MAX_VIDEO_BYTES = 3 * 1024 * 1024;

export function checkLesson(outDir) {
  const problems = [];
  for (const f of ['video.mp4', 'poster.jpg', 'steps.json', 'meta.json']) {
    if (!existsSync(`${outDir}/${f}`)) problems.push(`missing ${f}`);
  }
  if (problems.length) return problems;
  const steps = JSON.parse(readFileSync(`${outDir}/steps.json`, 'utf8'));
  const meta = JSON.parse(readFileSync(`${outDir}/meta.json`, 'utf8'));
  if (steps.length < 1) problems.push('no walkthrough steps');
  if (meta.bytes > MAX_VIDEO_BYTES) problems.push(`video is ${meta.bytes} bytes, over ${MAX_VIDEO_BYTES}`);
  if (!/^PT\d+S$/.test(meta.duration)) problems.push(`bad duration ${meta.duration}`);
  steps.forEach((s, i) => {
    if (!existsSync(`${outDir}/${s.image}`)) problems.push(`step ${i + 1}: missing ${s.image}`);
    if (!s.caption || !s.caption.trim()) problems.push(`step ${i + 1}: no caption`);
    if (s.hotspot) {
      const { x, y, w, h } = s.hotspot;
      if (![x, y, w, h].every((n) => Number.isFinite(n) && n >= 0 && n <= 100) || x + w > 100.5 || y + h > 100.5) {
        problems.push(`step ${i + 1}: hotspot outside the screen ${JSON.stringify(s.hotspot)}`);
      }
    }
  });
  return problems;
}
```

- [ ] **Step 3: Assemble the spike and look at it**

From `e2e`:
```bash
node -e "import('./academy/assemble.mjs').then(m=>m.assemble('/tmp/claude-0/-home-user-Iqraa/6d906f3a-80dd-5b15-ad99-b42684f9b0ad/scratchpad/spike')).then(console.log)"
```
Expected: a `meta` object with `steps: 2`.

Then check the result:
```bash
ffmpeg -y -ss 3 -i /tmp/claude-0/-home-user-Iqraa/6d906f3a-80dd-5b15-ad99-b42684f9b0ad/scratchpad/spike/video.mp4 -frames:v 1 /tmp/claude-0/-home-user-Iqraa/6d906f3a-80dd-5b15-ad99-b42684f9b0ad/scratchpad/spike/check.png
```
Read `check.png`. Expected: the app on top and a navy band at the bottom with the caption «b», shaped and right-to-left.

If the caption is in a fallback font, the caption page could not reach Google Fonts. Point `<link>` at a local copy of IBM Plex Sans Arabic, copied from the Site_Iqra checkout or `artifacts/mobile/assets/fonts` if it is there, and re-run.

- [ ] **Step 4: Commit**

```bash
git add e2e/academy/assemble.mjs e2e/academy/check.mjs
git commit -m "Academy recorder: Chrome-rendered captions under the video, poster, webp steps, checks"
```

---

### Task 8: The three pilot lessons

**Files:**
- Create: `e2e/academy/lessons/quiz.mjs`, `e2e/academy/lessons/lesson-plan.mjs`, `e2e/academy/lessons/mistakes.mjs`
- Create: `e2e/academy/record.mjs`

**Interfaces:**
- Consumes:
  - `recordLesson`, `assemble`, `checkLesson`
  - `INSIGHTS`, `EV_TITLE_AR` from the fixtures
  - `getT` from `artifacts/mobile/services/i18n.ts`
  - `toolParamsFor`, `resolveLessonPrepContext` from `artifacts/mobile/services/lessonPrep.ts`
- Produces: `default export: Lesson` per lesson file, and the CLI `node --import ../artifacts/mobile/scripts/registerTestAlias.mjs --experimental-strip-types academy/record.mjs <id|all>`.

Labels come from the app's own strings (`getT('ar')`), so a renamed button changes the caption and the locator together. A string the app no longer has comes back as its bare key, and the recorder fails loudly on it. Tools open the way «جرّبها الآن» opens them: on a pinned lesson, Grade 10 maths `kbl-math-s1-nccd-u1_l1`, via `toolParamsFor`.

- [ ] **Step 1: Write the lessons**

`e2e/academy/lessons/quiz.mjs`:

```js
import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { resolveLessonPrepContext, toolParamsFor } from '../../../artifacts/mobile/services/lessonPrep.ts';

const t = getT('ar');
const LESSON = 'kbl-math-s1-nccd-u1_l1';
const ctx = resolveLessonPrepContext(LESSON, 'ar');
const q = new URLSearchParams(toolParamsFor({ topic: ctx.topic, lessonId: LESSON }, 'ar'));

export default {
  id: 'quiz',
  startPath: `/ai-tools/quiz?${q}`,
  scenes: [
    { caption: 'يفتح الاختبار على درسك، ويمكنك تغيير الصف والمادة والدرس من البطاقة', run: async (rec) => { await rec.show(); } },
    { caption: `اختر عدد الأسئلة وأنواعها، ثم اضغط «${t('generateQuizBtn')}»`, hold: 4000, run: async (rec) => { await rec.tap(t('generateQuizBtn')); } },
    { caption: 'يصلك اختبار جاهز للطباعة، أسئلته مرتّبة في أقسام حسب نوعها', run: async (rec) => { await rec.show(); } },
    { caption: 'راجع كل سؤال ومفتاح إجابته قبل أن تطبعه أو تشاركه', run: async (rec) => {
      await rec.page.mouse.move(195, 500);
      await rec.page.mouse.wheel(0, 700);
      await rec.wait(800);
      await rec.show();
    } },
  ],
};
```

`e2e/academy/lessons/lesson-plan.mjs`: the same shape, with `id: 'lesson-plan'`, `startPath: \`/ai-tools/lesson-plan?${q}\`` and these scenes:
1. `'تفتح خطة الدرس على درسك، ومعها مدة الحصة وأسلوب التدريس'`: `rec.show()`
2. `` `اضغط «${t('generateLessonPlanBtn')}»` ``, `hold: 4000`: `rec.tap(t('generateLessonPlanBtn'))`
3. `'تأتيك الخطة بمراحلها، من التمهيد إلى التقويم والختام'`: `rec.show()`
4. `'عدّل ما تريد فيها، ثم احفظها أو صدّرها'`: wheel down 700 as above, then `rec.show()`

`e2e/academy/lessons/mistakes.mjs`:

```js
import { getT } from '../../../artifacts/mobile/services/i18n.ts';
import { EV_TITLE_AR, INSIGHTS } from '../../fixtures/demoApi.mjs';

const t = getT('ar');
// A class big enough for a pattern: 8 marked papers (spec 2026-12-04-answer-diagnosis).
const BIG_CLASS = { ...INSIGHTS, distractors: { ...INSIGHTS.distractors, classPapers: 8, classBigEnough: true } };

export default {
  id: 'mistakes',
  startPath: '/evaluations',
  overrides: (p) => (/^\/evaluations\/[^/]+\/insights$/.test(p) ? BIG_CLASS : undefined),
  scenes: [
    { caption: 'افتح الاختبار الذي صحّحته من قائمة اختباراتك', run: async (rec) => { await rec.tap(rec.page.getByText(EV_TITLE_AR).first()); } },
    { caption: `اضغط «${t('resultsDashboardBtn')}»`, run: async (rec) => { await rec.tap(t('resultsDashboardBtn')); } },
    { caption: `تحت «${t('classGapsTitle')}» ترى الأهداف التي فاتت الشعبة`, run: async (rec) => { await rec.scrollTo(t('classGapsTitle')); await rec.show(); } },
    { caption: `اضغط «${t('diagTitle')}» لترى الخيار الخاطئ الذي اختاره أكثر الطلاب`, hold: 2500, run: async (rec) => { await rec.tap(t('diagTitle')); } },
    { caption: 'هذه الأعداد يحسبها التطبيق من إجابات طلابك، وليست تخمينًا من الذكاء الاصطناعي', run: async (rec) => { await rec.show(); } },
  ],
};
```

- [ ] **Step 2: Write the CLI**

`e2e/academy/record.mjs`:

```js
// Run from e2e/, with `node serve.mjs` serving a demo-mode web build on :8098:
//   node --import ../artifacts/mobile/scripts/registerTestAlias.mjs --experimental-strip-types academy/record.mjs quiz
//   … academy/record.mjs all
import { recordLesson } from './recorder.mjs';
import { assemble } from './assemble.mjs';
import { checkLesson } from './check.mjs';

const LESSONS = ['quiz', 'lesson-plan', 'mistakes'];
const BASE = process.env.BASE ?? 'http://localhost:8098';
const arg = process.argv[2];
const ids = arg === 'all' ? LESSONS : [arg];
if (!arg || ids.some((id) => !LESSONS.includes(id))) {
  console.error(`usage: record.mjs <${LESSONS.join('|')}|all>`);
  process.exit(1);
}
let failed = 0;
for (const id of ids) {
  const lesson = (await import(`./lessons/${id}.mjs`)).default;
  const outDir = new URL(`./out/${id}`, import.meta.url).pathname;
  try {
    for (const s of lesson.scenes) {
      if (/«[a-z][A-Za-z]+»/.test(s.caption)) throw new Error(`caption quotes a missing string: ${s.caption}`);
    }
    await recordLesson(lesson, { base: BASE, outDir });
    const meta = await assemble(outDir);
    const problems = checkLesson(outDir);
    if (problems.length) throw new Error(problems.join('; '));
    console.log(`ok   ${id}: ${meta.duration}, ${meta.steps} steps, ${(meta.bytes / 1024 / 1024).toFixed(2)} MB`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${id}: ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
```

- [ ] **Step 3: Record all three**

With the demo-mode web build served (Task 3 Step 6), from `e2e`:
```bash
node --import ../artifacts/mobile/scripts/registerTestAlias.mjs --experimental-strip-types academy/record.mjs all
```
Expected: three `ok` lines, each 30–90 s, 3–5 steps, ≤ 3 MB.

If a lesson `FAIL`s with `not on screen: X`, the real screen differs from the scene. Open the screen file and find what is actually rendered:
- `app/ai-tools/quiz.tsx`, `app/ai-tools/lesson-plan.tsx`
- `app/evaluations/index.tsx`, `app/evaluations/[id]/index.tsx`, `app/evaluations/[id]/results.tsx`

Change only the locator or the scene order, and keep the caption true to what is on screen. A generator that needs longer than the `hold` to render gets a larger `hold`, never a skipped scene.

- [ ] **Step 4: Watch each video**

For each lesson, extract frames at 25%, 50% and 75% of its duration with ffmpeg, as in Task 7 Step 3, and Read them. Check that:
- **the ring is visible** at each tap
- **the caption is true** for what is on screen, and is never one scene late
- **the demo badge is visible**
- **no error text is on screen**: «حدث خطأ», an empty result or a stuck spinner

A caption that runs late usually means the previous scene's `hold` is too short for the screen to change. Fix it and re-record that one lesson.

- [ ] **Step 5: Commit**

```bash
git add e2e/academy/lessons e2e/academy/record.mjs
git commit -m "Academy: the quiz, lesson plan and class-mistakes lessons, recorded by script"
```

---

### Task 9: Publish into a Site_Iqra checkout, README, write-up

**Files:**
- Create: `e2e/academy/publish.mjs`
- Create: `e2e/academy/README.md`
- Modify: `docs/status-log.md` (new entry at the top), `STATUS.md` (only if a line becomes untrue)

**Interfaces:**
- Consumes:
  - `e2e/academy/out/academy.base.json` (Task 4)
  - `e2e/academy/out/<id>/{video.mp4,poster.jpg,steps.json,meta.json,step-N.webp}` (Tasks 7–8)
- Produces, in the site checkout:
  - `<site>/data/academy.json` = `{ generatedAt: 'YYYY-MM-DD', tracks, lessons: [...AcademyExportLesson & { media: null | { video: string; poster: string; steps: Step[]; duration: string; recordedAt: string } }] }`
  - `<site>/academy/media/<id>/...`

  Media paths are site-absolute, e.g. `/academy/media/quiz/video.mp4`, and `Step.image` is rewritten to a site-absolute path.

- [ ] **Step 1: Write `publish.mjs`**

```js
// node academy/publish.mjs <path to a Site_Iqra checkout>   (from e2e/)
// Copies each recorded lesson's media and writes data/academy.json. Lessons with no
// recording get media: null, and the site build does not publish them.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { checkLesson } from './check.mjs';

const site = process.argv[2];
if (!site || !existsSync(`${site}/DESIGN.md`)) {
  console.error('usage: publish.mjs <Site_Iqra checkout>');
  process.exit(1);
}
const out = new URL('./out/', import.meta.url).pathname;
const base = JSON.parse(readFileSync(`${out}academy.base.json`, 'utf8'));

const lessons = base.lessons.map((l) => {
  const dir = `${out}${l.id}`;
  if (!existsSync(`${dir}/meta.json`)) return { ...l, media: null };
  const problems = checkLesson(dir);
  if (problems.length) throw new Error(`${l.id}: ${problems.join('; ')}`);
  const meta = JSON.parse(readFileSync(`${dir}/meta.json`, 'utf8'));
  const steps = JSON.parse(readFileSync(`${dir}/steps.json`, 'utf8'));
  const dest = `${site}/academy/media/${l.id}`;
  mkdirSync(dest, { recursive: true });
  for (const f of ['video.mp4', 'poster.jpg', ...steps.map((s) => s.image)]) copyFileSync(`${dir}/${f}`, `${dest}/${f}`);
  const web = `/academy/media/${l.id}`;
  return {
    ...l,
    media: {
      video: `${web}/video.mp4`, poster: `${web}/poster.jpg`, duration: meta.duration, recordedAt: meta.recordedAt,
      steps: steps.map((s) => ({ ...s, image: `${web}/${s.image}` })),
    },
  };
});

writeFileSync(`${site}/data/academy.json`, JSON.stringify({
  generatedAt: new Date().toISOString().slice(0, 10), tracks: base.tracks, lessons,
}, null, 2) + '\n', 'utf8');
console.log(`wrote ${site}/data/academy.json — ${lessons.filter((l) => l.media).length} of ${lessons.length} lessons with media`);
```

- [ ] **Step 2: Write `e2e/academy/README.md`**

It covers the full order of commands, each in its own `bash` block:
1. the web build
2. `node serve.mjs &`
3. `export:academy`
4. `record.mjs all`
5. `publish.mjs <site>`

It also covers:
- **Rules:** Chrome renders captions, never ffmpeg; no equations in captions; scenes use `t('key')` labels; the demo badge stays; video ≤ 3 MB.
- **Adding a lesson:** a file in `lessons/` plus an entry in `LESSONS` in `record.mjs`.
- **When a screen changes:** re-run `record.mjs <id>` and `publish.mjs`, then rebuild the site.
- **The spike decision** from Task 6: `recordVideo` or screencast.

- [ ] **Step 3: Status log and STATUS.md**

Add an entry at the top of `docs/status-log.md`, titled «أكاديمية إقرأ» on the website: the recorder, three pilot lessons, the try link — 2026-12-09. It must say:
- **What was built:** Tasks 1–8.
- **What was verified:** the tests, `check-try.mjs`, the frames you read.
- **What was not:** the live site, a real sign-up end to end on production, a native read of the captions.
- **Limits:** only three lessons are recorded; `next` works on web only. Android links open the website, not the app.

Edit `STATUS.md` only if a line in it stops being true.

- [ ] **Step 4: Run what CI runs**

```bash
pnpm run typecheck
```
```bash
cd artifacts/mobile && pnpm test
```
Expected: 0 failures. The mobile suite prints nothing for minutes; that is not a hang.

- [ ] **Step 5: Commit and push; update the PR**

```bash
git add e2e/academy/publish.mjs e2e/academy/README.md docs/status-log.md
git commit -m "Academy: publish recorded lessons into the website checkout; README and status log"
git push -u origin claude/trusting-pascal-5kx9mh
```

Update PR #1649's title and body: the spec + plan + implementation. The body states:
- **no «ما الجديد» entry**, because nothing changes for an existing account
- **the spike decision**
- **what was and was not verified**

Leave the PR a draft until the owner has reviewed the pilot (spec §5, step 3).

---

## Part B — Site_Iqra

Attach the repository first: `add_repo` NizarAbuahmad/Site_Iqra with `access: "push"`. Clone it to the path the tool names, and create the branch `claude/academy-pages` from `main`. Read the repo's `CLAUDE.md` and `DESIGN.md` before writing any CSS.

### Task 10: The walkthrough player

**Files:**
- Create: `academy.js`, `academy.css`
- Test: `tests/academy.test.mjs`

**Interfaces:**
- Produces:
  - **Node export (core):**
    - `clampIndex(i: number, n: number): number`
    - `hotspotStyle(h: {x,y,w,h}): string`
    - `stepLabel(i: number, n: number): string`
    - `toArabicDigits(n: number | string): string`
  - **DOM contract:**
    - a `<section data-walkthrough>` holding `<ol class="walk-steps">` of `<li class="walk-step" data-x data-y data-w data-h>` (attributes absent when the step has no hotspot), each with `<figure><img><figcaption>`
    - an optional `<a class="try-link">` anywhere on the page

- [ ] **Step 1: Write the failing test**

```js
// node --test tests/academy.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import core from '../academy.js';

test('clampIndex keeps the step inside the walkthrough', () => {
  assert.equal(core.clampIndex(-1, 4), 0);
  assert.equal(core.clampIndex(2, 4), 2);
  assert.equal(core.clampIndex(9, 4), 3);
});

test('hotspotStyle places the ring by physical left/top, in percent (the screenshot is not mirrored in RTL)', () => {
  assert.equal(core.hotspotStyle({ x: 10, y: 80.5, w: 30, h: 6 }), 'left:10%;top:80.5%;width:30%;height:6%');
});

test('stepLabel speaks Arabic digits', () => {
  assert.equal(core.toArabicDigits(12), '١٢');
  assert.equal(core.stepLabel(0, 4), 'الخطوة ١ من ٤');
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `node --test tests/academy.test.mjs`. Expected: FAIL, the module is not found.

- [ ] **Step 3: Write `academy.js`**

```js
/* The Academy walkthrough: the steps are in the HTML as a list (what a crawler and a
 * no-JS visitor see); this turns the list into a one-step-at-a-time player.
 * Classic script; the pure core is exported for node --test (tests/academy.test.mjs). */
(function () {
  'use strict';
  var DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var core = {
    toArabicDigits: function (n) { return String(n).replace(/\d/g, function (d) { return DIGITS[+d]; }); },
    clampIndex: function (i, n) { return Math.max(0, Math.min(n - 1, i)); },
    hotspotStyle: function (h) { return 'left:' + h.x + '%;top:' + h.y + '%;width:' + h.w + '%;height:' + h.h + '%'; },
    stepLabel: function (i, n) { return 'الخطوة ' + core.toArabicDigits(i + 1) + ' من ' + core.toArabicDigits(n); },
  };
  if (typeof module === 'object' && module.exports) { module.exports = core; return; }

  function mount(root) {
    var items = Array.prototype.slice.call(root.querySelectorAll('.walk-step'));
    if (!items.length) return;
    var steps = items.map(function (li) {
      var img = li.querySelector('img');
      var hasHot = li.hasAttribute('data-x');
      return {
        src: img.getAttribute('src'), alt: img.getAttribute('alt') || '',
        caption: li.querySelector('figcaption').textContent,
        hot: hasHot ? { x: +li.dataset.x, y: +li.dataset.y, w: +li.dataset.w, h: +li.dataset.h } : null,
      };
    });
    var tryLink = document.querySelector('.try-link');
    var i = 0;

    var player = document.createElement('div');
    player.className = 'walk-player';
    player.innerHTML =
      '<p class="walk-count" aria-hidden="true"></p>' +
      '<div class="walk-frame"><img class="walk-img" width="780" height="1688" alt=""><button type="button" class="walk-hot"></button></div>' +
      '<p class="walk-caption" aria-live="polite"></p>' +
      '<div class="walk-controls">' +
      '<button type="button" class="walk-next btn-sm btn-sm-primary">التالي</button>' +
      '<button type="button" class="walk-prev btn-sm">السابق</button>' +
      '<button type="button" class="walk-restart btn-sm">من البداية</button>' +
      '</div>';
    var img = player.querySelector('.walk-img');
    var hot = player.querySelector('.walk-hot');
    var cap = player.querySelector('.walk-caption');
    var count = player.querySelector('.walk-count');
    var next = player.querySelector('.walk-next');
    var prev = player.querySelector('.walk-prev');
    var restart = player.querySelector('.walk-restart');

    function render() {
      var s = steps[i];
      img.src = s.src;
      img.alt = s.alt;
      cap.textContent = s.caption;
      count.textContent = core.stepLabel(i, steps.length);
      hot.hidden = !s.hot;
      if (s.hot) {
        hot.setAttribute('style', core.hotspotStyle(s.hot));
        hot.setAttribute('aria-label', s.caption + ' — اضغط للمتابعة');
      }
      var last = i === steps.length - 1;
      prev.disabled = i === 0;
      next.hidden = !!s.hot && !last;
      next.textContent = last ? (tryLink ? 'جرّبها الآن' : 'انتهت الخطوات') : 'التالي';
    }
    function go(n) { i = core.clampIndex(n, steps.length); render(); }
    hot.addEventListener('click', function () { go(i + 1); });
    next.addEventListener('click', function () {
      if (i === steps.length - 1) { if (tryLink) window.location.href = tryLink.href; return; }
      go(i + 1);
    });
    prev.addEventListener('click', function () { go(i - 1); });
    restart.addEventListener('click', function () { go(0); });

    root.querySelector('.walk-steps').hidden = true;
    root.appendChild(player);
    render();
  }

  var roots = document.querySelectorAll('[data-walkthrough]');
  for (var k = 0; k < roots.length; k++) mount(roots[k]);
})();
```

- [ ] **Step 4: Write `academy.css`**

Use DESIGN.md tokens only:

```css
/* «أكاديمية إقرأ» — lesson pages and the walkthrough player. Tokens: DESIGN.md. */
.academy-hero { padding: 32px 0 8px; }
.academy-hero h1 { font-size: clamp(28px, 4.4vw, 42px); line-height: 1.35; margin: 0 0 12px; color: #0B1B33; }
.academy-hero .lede { font-size: clamp(16px, 1.8vw, 18px); color: #5C6675; margin: 0; }
.academy-meta { font-size: 13.5px; color: #5C6675; }
.academy-video { display: block; width: 100%; max-width: 360px; margin: 24px auto; border-radius: 18px; border: 1px solid #E6E3DB; background: #0B1B33; }
.academy-section { margin: 40px 0; }
.academy-section h2 { font-size: clamp(21px, 3vw, 28px); color: #0B1B33; }
.academy-tips li { background: #E3F2EF; border-radius: 12px; padding: 12px 16px; margin: 8px 0; list-style: none; }
.academy-try { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin: 32px 0; }
.academy-nav { display: flex; justify-content: space-between; gap: 12px; margin: 40px 0; font-size: 15px; }
.academy-track { margin: 32px 0; }
.academy-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; padding: 0; }
.academy-card { list-style: none; background: #fff; border: 1px solid #E6E3DB; border-radius: 14px; overflow: hidden; }
.academy-card a { display: block; color: #0B1B33; text-decoration: none; }
.academy-card img { display: block; width: 100%; aspect-ratio: 780 / 1000; object-fit: cover; object-position: top; }
.academy-card span { display: block; padding: 12px 14px; font-weight: 600; }

.walk-steps { padding: 0; }
.walk-step { list-style: none; margin: 16px 0; }
.walk-step img { width: 100%; max-width: 300px; height: auto; border-radius: 14px; border: 1px solid #E6E3DB; }
.walk-player { max-width: 360px; margin: 0 auto; text-align: center; }
.walk-count { font-size: 13.5px; color: #5C6675; margin: 0 0 8px; }
.walk-frame { position: relative; border-radius: 22px; border: 8px solid #0B1B33; overflow: hidden; background: #fff; }
.walk-img { display: block; width: 100%; height: auto; }
.walk-hot { position: absolute; padding: 0; border: 3px solid #34D6C6; border-radius: 12px; background: rgba(52, 214, 198, 0.12); cursor: pointer; animation: walk-pulse 1.4s ease-in-out infinite; }
.walk-hot:focus-visible { outline: 3px solid #006D65; outline-offset: 3px; }
.walk-caption { min-height: 3.5em; font-size: 17px; line-height: 1.75; color: #0B1B33; margin: 14px 0; }
.walk-controls { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; }
@keyframes walk-pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(52, 214, 198, 0.55); } 50% { box-shadow: 0 0 0 10px rgba(52, 214, 198, 0); } }
@media (prefers-reduced-motion: reduce) { .walk-hot { animation: none; } }
```

**Before committing, check the CSS against `DESIGN.md`.** If it defines spacing, radius or button classes that differ from these values, use DESIGN.md's values and the existing `btn-sm` / `btn-sm-primary` classes from `manhaj.css` / `blog.css`.

- [ ] **Step 5: Run the test and see it pass**

Run: `node --test tests/academy.test.mjs`. Expected: PASS, 3 tests.

- [ ] **Step 6: Commit**

```bash
git add academy.js academy.css tests/academy.test.mjs
git commit -m "Academy: the walkthrough player"
```

---

### Task 11: Build the pages, the sitemap, the header link

**Files:**
- Create: `tools-build-academy.mjs`
- Modify:
  - `tools-build-curriculum.mjs` (`urls` ~line 564, `llms.txt` Links ~line 627)
  - `tools-build-blog.mjs` (`head` → `.head-cta`)
  - `index.html` (header `.head-cta` / nav near line 574)
  - `tests/academy.test.mjs` (build invariants)
  - `README.md`

**Interfaces:**
- Consumes: `data/academy.json` (Task 9's shape).
- Produces: `academy.html` (served at `/academy`), `academy/<id>.html` (at `/academy/<id>`).

- [ ] **Step 1: Write the failing invariant tests**

Append to `tests/academy.test.mjs`:

```js
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const data = existsSync(new URL('data/academy.json', root)) ? JSON.parse(read('data/academy.json')) : { lessons: [] };
const published = data.lessons.filter((l) => l.media);

test('every published lesson has its page, video, poster and step images', () => {
  for (const l of published) {
    assert.ok(existsSync(new URL(`academy/${l.id}.html`, root)), `academy/${l.id}.html`);
    for (const p of [l.media.video, l.media.poster, ...l.media.steps.map((s) => s.image)]) {
      assert.ok(existsSync(new URL(`.${p}`, root)), p);
    }
  }
});

test('an unpublished lesson has no page and is linked from nowhere', () => {
  const index = existsSync(new URL('academy.html', root)) ? read('academy.html') : '';
  for (const l of data.lessons.filter((x) => !x.media)) {
    assert.equal(existsSync(new URL(`academy/${l.id}.html`, root)), false, l.id);
    assert.equal(index.includes(`/academy/${l.id}"`), false, l.id);
  }
});

test('each lesson page carries a parseable VideoObject', () => {
  for (const l of published) {
    const html = read(`academy/${l.id}.html`);
    const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    assert.ok(m, l.id);
    const ld = JSON.parse(m[1]);
    const video = ld['@graph'].find((n) => n['@type'] === 'VideoObject');
    assert.equal(video.duration, l.media.duration);
    assert.ok(video.thumbnailUrl[0].endsWith(l.media.poster));
  }
});

test('the sitemap lists exactly the published Academy pages', () => {
  const sitemap = read('sitemap.xml');
  const listed = [...sitemap.matchAll(/<loc>https:\/\/www\.iqrra\.com(\/academy[^<]*)<\/loc>/g)].map((m) => m[1]).sort();
  const want = published.length ? ['/academy', ...published.map((l) => `/academy/${l.id}`)].sort() : [];
  assert.deepEqual(listed, want);
});

test('"try it" links go to sign-up with an encoded next', () => {
  for (const l of published) {
    const html = read(`academy/${l.id}.html`);
    const href = l.tryPath === '/' ? 'https://app.iqrra.com/register"' : `https://app.iqrra.com/register?next=${encodeURIComponent(l.tryPath)}"`;
    assert.ok(html.includes(href), `${l.id}: ${href}`);
  }
});
```

Run: `node --test tests/academy.test.mjs`. Expected: PASS trivially while `data/academy.json` is absent (no published lessons). The sitemap test passes too, since `want` is empty. That is correct for a site with no Academy yet.

- [ ] **Step 2: Write `tools-build-academy.mjs`**

```js
/**
 * Builds /academy and its lesson pages from data/academy.json (written by Iqraa's
 * e2e/academy/publish.mjs). Same contract as tools-build-blog.mjs: run by hand, commit
 * what it writes, no build on deploy. A lesson with `media: null` is not published.
 *
 *   node tools-build-academy.mjs && node tools-build-curriculum.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync } from 'node:fs';

const root = new URL('./', import.meta.url);
const SITE = 'https://www.iqrra.com';
const APP = 'https://app.iqrra.com';
const data = JSON.parse(readFileSync(new URL('./data/academy.json', root), 'utf8'));
const published = data.lessons.filter((l) => l.media);
const trackTitle = new Map(data.tracks.map((t) => [t.id, t.title]));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const arabicNum = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const tryHref = (l) => (l.tryPath === '/' ? `${APP}/register` : `${APP}/register?next=${encodeURIComponent(l.tryPath)}`);
const ld = (obj) => `\n<script type="application/ld+json">${JSON.stringify(obj)}</script>`;

const head = (title, description, path, jsonld, image) => `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-MVPZSS5S');</script>
<!-- End Google Tag Manager -->
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:locale" content="ar_JO">
<meta property="og:site_name" content="إقرأ">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}${image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#00A99D">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/manhaj.css">
<link rel="stylesheet" href="/blog.css">
<link rel="stylesheet" href="/academy.css">
<script src="/ph.js" defer></script>${jsonld}
</head>
<body>
<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-MVPZSS5S"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->

<header>
  <div class="wrap">
    <a class="brand" href="/">
      <img src="/logo-lockup.svg" width="90" height="40" alt="إقرأ">
    </a>
    <div class="head-cta">
      <a class="btn-sm btn-sm-primary" href="${APP}">ابدأ الآن</a>
      <a class="btn-sm" href="/academy">الأكاديمية</a>
      <a class="btn-sm" href="/manhaj">المناهج</a>
    </div>
  </div>
</header>
`;

const footer = (script) => `
<footer>
  <div class="wrap">
    <p><a href="/">إقرأ</a> · مساعد المعلم العربي · الأردن ٢٠٢٦</p>
    <p><a href="/academy">الأكاديمية</a> · <a href="/blog">المدونة</a> · <a href="/manhaj">المناهج</a> · <a href="/privacy">سياسة الخصوصية</a></p>
  </div>
</footer>
${script ? '<script src="/academy.js" defer></script>\n' : ''}</body>
</html>
`;

const crumbs = (trail) => ({
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })),
});

const INDEX_TITLE = 'أكاديمية إقرأ: تعلّم استخدام إقرأ في دقائق';
const INDEX_DESC = 'دروس قصيرة بالفيديو وخطوات تفاعلية تشرح كيف يحضّر المعلم درسه واختباره ويقرأ نتائج طلابه في إقرأ.';

function lessonPage(l, i) {
  const m = l.media;
  const prev = published[i - 1];
  const next = published[i + 1];
  const path = `/academy/${l.id}`;
  const graph = ld({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'VideoObject', name: l.title, description: l.summary, inLanguage: 'ar',
        thumbnailUrl: [SITE + m.poster], uploadDate: m.recordedAt, duration: m.duration, contentUrl: SITE + m.video,
      },
      crumbs([['إقرأ', '/'], ['الأكاديمية', '/academy'], [l.title, path]]),
    ],
  });
  const steps = m.steps.map((s, k) => {
    const hot = s.hotspot ? ` data-x="${s.hotspot.x}" data-y="${s.hotspot.y}" data-w="${s.hotspot.w}" data-h="${s.hotspot.h}"` : '';
    return `<li class="walk-step"${hot}><figure><img src="${esc(s.image)}" width="780" height="1688" alt="${esc(s.caption)}" loading="${k ? 'lazy' : 'eager'}"><figcaption>${esc(s.caption)}</figcaption></figure></li>`;
  }).join('\n');
  return `${head(`${l.title} | أكاديمية إقرأ`, l.summary, path, graph, m.poster)}
<main class="wrap">
<section class="academy-hero">
  <p class="academy-meta"><a href="/academy">الأكاديمية</a> · ${esc(trackTitle.get(l.track) ?? '')} · ${arabicNum(l.minutes)} دقائق</p>
  <h1>${esc(l.title)}</h1>
  <p class="lede">${esc(l.summary)}</p>
</section>
<video class="academy-video" controls playsinline preload="none" poster="${esc(m.poster)}" width="780" height="1928">
  <source src="${esc(m.video)}" type="video/mp4">
</video>
<section class="academy-section" data-walkthrough>
  <h2>جرّبها بنفسك خطوة بخطوة</h2>
  <ol class="walk-steps">
${steps}
  </ol>
</section>
<section class="academy-section">
  <h2>الخطوات</h2>
  <ol>
${l.steps.map((s) => `    <li>${esc(s)}</li>`).join('\n')}
  </ol>
</section>
<section class="academy-section">
  <h2>نصائح</h2>
  <ul class="academy-tips">
${l.tips.map((s) => `    <li>${esc(s)}</li>`).join('\n')}
  </ul>
</section>
<div class="academy-try">
  <a class="btn btn-primary try-link" href="${tryHref(l)}">جرّبها الآن</a>
  <span class="academy-meta">مجانًا، وتحتاج إلى حساب معلم.</span>
</div>
<nav class="academy-nav">
  ${prev ? `<a href="/academy/${prev.id}">← ${esc(prev.title)}</a>` : '<span></span>'}
  ${next ? `<a href="/academy/${next.id}">${esc(next.title)} →</a>` : '<span></span>'}
</nav>
</main>
${footer(true)}`;
}

function indexPage() {
  const graph = ld({ '@context': 'https://schema.org', '@graph': [crumbs([['إقرأ', '/'], ['الأكاديمية', '/academy']])] });
  const tracks = data.tracks.map((t) => {
    const ls = published.filter((l) => l.track === t.id);
    if (!ls.length) return '';
    return `<section class="academy-track">
  <h2>${esc(t.title)}</h2>
  <ul class="academy-cards">
${ls.map((l) => `    <li class="academy-card"><a href="/academy/${l.id}"><img src="${esc(l.media.poster)}" width="780" height="1000" alt="" loading="lazy"><span>${esc(l.title)}</span></a></li>`).join('\n')}
  </ul>
</section>`;
  }).join('\n');
  return `${head(INDEX_TITLE, INDEX_DESC, '/academy', graph, published[0]?.media.poster ?? '/img/og.jpg')}
<main class="wrap">
<section class="academy-hero">
  <h1>أكاديمية إقرأ</h1>
  <p class="lede">${esc(INDEX_DESC)}</p>
</section>
${tracks}
</main>
${footer(false)}`;
}

mkdirSync(new URL('./academy/', root), { recursive: true });
// A lesson that lost its media must lose its page too.
for (const f of readdirSync(new URL('./academy/', root))) {
  if (f.endsWith('.html') && !published.some((l) => `${l.id}.html` === f)) unlinkSync(new URL(`./academy/${f}`, root));
}
if (published.length) {
  writeFileSync(new URL('./academy.html', root), indexPage(), 'utf8');
  published.forEach((l, i) => writeFileSync(new URL(`./academy/${l.id}.html`, root), lessonPage(l, i), 'utf8'));
} else if (existsSync(new URL('./academy.html', root))) {
  unlinkSync(new URL('./academy.html', root));
}
console.log(`wrote academy: ${published.length} of ${data.lessons.length} lessons published`);
```

- [ ] **Step 3: Sitemap and `llms.txt`**

In `tools-build-curriculum.mjs`:
- After the `blogPosts` read, add:
  ```js
  const academyFile = new URL('./data/academy.json', root);
  const academy = existsSync(academyFile) ? JSON.parse(readFileSync(academyFile, 'utf8')).lessons.filter((l) => l.media) : [];
  ```
  Add `existsSync` to the `node:fs` import.
- In `lastmod`, add:
  ```js
  ...academy.map((l) => [`/academy/${l.id}`, l.media.recordedAt]),
  ...(academy.length ? [['/academy', academy.map((l) => l.media.recordedAt).sort().at(-1)]] : []),
  ```
- In `urls`, after `...blogPosts.map(...)`, add:
  ```js
  ...(academy.length ? ['/academy', ...academy.map((l) => `/academy/${l.id}`)] : []),
  ```
- In the `llms.txt` "## Links" block, after the blog lines, add:
  ```js
  ${academy.length ? `- [أكاديمية إقرأ](${SITE}/academy): short video lessons and click-through walkthroughs of the app.\n${academy.map((l) => `- [${l.title}](${SITE}/academy/${l.id}): ${l.summary}`).join('\n')}` : ''}
  ```

- [ ] **Step 4: Header link on the existing pages**

Add `<a class="btn-sm" href="/academy">الأكاديمية</a>`:
- in `tools-build-blog.mjs`, in `head`, after the «ابدأ الآن» button
- in `index.html`, in the header next to its first «ابدأ الآن» link (line ~574), matching that element's classes

Then run `node tools-build-blog.mjs`, so every blog page carries the link.

**Do not add the header link to the curriculum builder's header in this task** unless it shares the same `.head-cta` markup. If it does, add it the same way and run `node tools-build-curriculum.mjs`.

- [ ] **Step 5: README**

Add a section "Adding an Academy lesson" to `README.md`. It says:
- lessons are recorded in the Iqraa repo, `e2e/academy/README.md`
- `publish.mjs` writes `data/academy.json` and `academy/media/`
- then run `node tools-build-academy.mjs && node tools-build-curriculum.mjs` and commit what they write
- a lesson with no recording is not published

- [ ] **Step 6: Run the tests**

Run: `node --test tests/`. Expected: PASS, including `ask.test.mjs` and `waitlist.test.mjs`, which are unchanged.

- [ ] **Step 7: Commit**

```bash
git add tools-build-academy.mjs tools-build-curriculum.mjs tools-build-blog.mjs index.html blog.html blog README.md tests/academy.test.mjs
git commit -m "Academy: build the lesson pages, list them in the sitemap and llms.txt, link from the header"
```
Check `git status` first: add only files these builders wrote.

---

### Task 12: The three pilot lessons on the site, checked in a browser

**Files:**
- Create (generated): `data/academy.json`, `academy/media/{quiz,lesson-plan,mistakes}/*`, `academy.html`, `academy/{quiz,lesson-plan,mistakes}.html`
- Modify (generated): `sitemap.xml`, `llms.txt`

- [ ] **Step 1: Publish and build**

From Iqraa `e2e/`: `node academy/publish.mjs <site checkout path>`. Expected: `3 of 16 lessons with media`.

From the site checkout: `node tools-build-academy.mjs && node tools-build-curriculum.mjs`. Expected: `wrote academy: 3 of 16 lessons published`, then the curriculum line.

- [ ] **Step 2: Run the tests**

Run: `node --test tests/`. Expected: PASS. All five build-invariant tests now check real pages.

- [ ] **Step 3: Look at it in a browser**

Serve the checkout with `npx serve -l 5055 .`, or `python3 -m http.server 5055`. With the Python server, `cleanUrls` does not apply, so open `/academy.html` and `/academy/quiz.html`.

With Playwright, at 390×844 and at 1366×860:
- **The index** shows three cards under their tracks.
- **The quiz page:**
  - the video plays, with the caption band under the app
  - the walkthrough shows step 1 with the ring on the right button
  - clicking the ring advances; Enter on the focused ring advances
  - the last step's button reads «جرّبها الآن» and points at `https://app.iqrra.com/register?next=%2Fai-tools%2Fquiz`
- **Reduced motion:** with `reducedMotion: 'reduce'` the ring does not pulse.
- **No JavaScript:** with `javaScriptEnabled: false` the steps show as a list of images with captions.

Take screenshots at device scale 2 and send the quiz page's phone and desktop shots to the owner (SendUserFile).

- [ ] **Step 4: Commit, push, open the PR**

```bash
git add data/academy.json academy academy.html sitemap.xml llms.txt
git commit -m "Academy: the quiz, lesson plan and class-mistakes lessons"
git push -u origin claude/academy-pages
```

Open a **draft** PR on NizarAbuahmad/Site_Iqra. The body says:
- **Merging deploys.** A merge to `main` deploys the site.
- **The site works before the app change ships:** the app ignores `next` until Iqraa #1649 is merged.
- **What was checked in the browser**, with the screenshots.
- **What was not:** a native read of the captions.

Subscribe to it. Do not merge either PR until the owner asks (spec §5, step 3).

---

## Self-review against the spec

**Spec section → task(s):**
- §1 Recording pipeline: Tasks 5, 6, 7, 8.
  - the location deviation is stated at the top
  - the risk spike is Task 6, Steps 2–3
- §2 One source for the lesson text: Task 4, and Task 9 `publish.mjs` for the media merge. `media: null` is not published: Tasks 9 and 11, with tests.
- §3 Website:
  - pages: Task 11
  - player: Task 10
  - SEO and sitemap: Task 11, Steps 2–3
  - header link: Task 11, Step 4
  - DESIGN.md: Task 10, Step 4
- §4 Try it for real:
  - allowlist: Task 1
  - survives sign-up: Task 3
  - tour waits: Task 2
  - tested: Tasks 1, 2 and `check-try.mjs`
  - no «ما الجديد» entry: Task 9's PR body
- §5 Rollout:
  - Iqraa PR: Task 9
  - Site PR: Task 12
  - owner reviews the pilot: Task 12, Step 4
  - the other thirteen lessons: follow-up PRs, out of this plan
- Testing and verification: each task's run steps, Task 8 Step 4 (reading frames), Task 12 Step 3 (browser).
