# Music room, slice 1 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the first slice of the music room in a new `arts` corner: a runtime sound engine, deterministic tap scoring, and rhythm / meter activities for the Grade 4 and Grade 5 music lessons.

**Architecture:** A pure sound engine renders each phrase to ONE 16-bit WAV (`services/music/synth.ts`) that `expo-audio` (native) or an `Audio` element (web) plays. Rhythm arithmetic and the hand-written activities live in `lib/curriculum/src/music/` (shared, validated against the real catalogs). Scoring, phrases and progress are pure files under `artifacts/mobile/services/music/` that `node --test` can load; only `playClip.ts` and the AsyncStorage wrapper touch native modules. The corner (`arts`) follows the existing five: one `CORNERS` row, one layout with `CornerThemeProvider`, one hub screen.

**Tech Stack:** TypeScript, Expo / React Native (+ web), `expo-audio` (already a dependency), `expo-file-system` v19 `File`/`Paths` (already a dependency), `react-native-svg`, `node:test` with `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-04-music-room-design.md`

## Global Constraints

Copied from the spec and `CLAUDE.md`; every task's requirements include these.

- **No native module, no `app.json` `version` bump.** `expo-audio` and `expo-file-system` are already in the binary. If a task seems to need anything else native, stop: that is a different plan.
- **No schema, API or migration change.** Progress is on the device (AsyncStorage). Do not add a `usageAreas` entry: `/curriculum/arts` reports as `curriculum` (a new area needs the API's `usageAreas.ts` in step, which would deploy the API).
- **Grade 6 has no music unit.** Do not invent lessons for it. Slice 1 covers grades 4 and 5 only; the hub says so in `musicGradesNote`.
- **Activities carry a `lessonId`, never a title** (the lesson-title trap in `CLAUDE.md`). Format: `kbl-g4-arts-s1-nccd-u2_l<n>` / `kbl-g5-arts-s1-nccd-u2_l<n>`.
- **A key here means "consistent with the activity", not "checked against the book".** Nothing in this slice is labelled «تم التحقق».
- **Corner code takes colours from `useColors()`, never `palette`** (`cornerTheme.test.ts` fails otherwise). Text on a `colors.primary` fill is `colors.primaryForeground`, never `'#fff'`.
- **Music notation is never mirrored:** a bar reads left to right in an RTL screen.
- **Every sound has a visual twin** (beat dots, highlighted notation); tap targets are at least 44 points; nothing scales with motion (`useReduceMotion` needs no case because only colour changes).
- **Playing goes through `claimAudio('music')`** (`services/audioExclusive.ts`); a clip that cannot play is silent plus a message, never a thrown error.
- **Mobile tests live in `artifacts/mobile/services/__tests__/`** (the only mobile glob that runs). Anything loaded by `node --test` needs explicit `.ts` extensions on relative imports and must not import `react-native` or `expo-*` at module scope.
- **No `sed -i` / `perl -pi` on source.** Use the Edit tool. Check `git diff --stat` for `Bin N -> M bytes` after editing Arabic-bearing files (`i18n.ts`).
- **`git add` named paths only**, never `-A` or `.`; check `git diff --cached --stat` for files you did not touch before each commit. End every commit message with the attribution trailer the session specifies. Never put a model name in a commit, PR title or code comment.
- **Latin product name is "Iqrra"; Arabic brand «إقرأ».** Neither appears in this slice's copy except through existing keys.
- **«ما الجديد» entry** is required for this user-visible change, dated the day it merges.

## Where the work happens

Develop on branch `claude/gracious-planck-ycr5qu` (the spec's draft PR, NizarAbuahmad/Iqraa#1590, is on it). Before Task 1: `git fetch origin main && git merge --no-edit origin/main` (the branch is behind `main`; merge, never rebase). If #1590 has already merged, restart the branch from `origin/main` as the session rules say and open a new draft PR.

Typecheck and the mobile suite need a full install: `pnpm install` at the repo root, then `pnpm exec tsc --build` from the root, or the typecheck prints dozens of phantom `TS6305` errors.

## File Structure

| File | Responsibility | Task |
| --- | --- | --- |
| `lib/curriculum/src/music/rhythm.ts` (new) | Note values, bars, time signatures, bar arithmetic, `soundKey` | 1 |
| `lib/curriculum/src/music/activities.ts` (new) | The `MusicActivity` types, the Grade 4–5 activities, `MUSIC_LESSONS` | 1 |
| `lib/curriculum/src/music/index.ts` (new) | Re-exports both | 1 |
| `lib/curriculum/package.json` | `"./music"` export | 1 |
| `lib/curriculum/src/__tests__/musicRhythm.test.ts`, `music.test.ts` (new) | Arithmetic + the content validator | 1 |
| `artifacts/mobile/services/music/synth.ts` (new) | Events → one WAV; base64 | 2 |
| `artifacts/mobile/services/music/phrases.ts` (new) | Notation → events and onset times | 2 |
| `artifacts/mobile/services/music/taps.ts` (new) | `scoreTaps`, tolerance, stars, calibration offset | 3 |
| `artifacts/mobile/services/music/progress.ts` (new) | Progress shape, parse, best-stars rule | 3 |
| `artifacts/mobile/services/music/playClip.ts` (new) | The only file that plays sound | 4 |
| `artifacts/mobile/app/dev/music-spike.tsx` (new, **deleted in Task 10**) | Throwaway audio check | 4 |
| `artifacts/mobile/constants/corners.ts`, `glyphs.ts`, `components/corners/CornerMotif.tsx` | The `arts` corner row, the music drawing, the staff motif | 5 |
| `artifacts/mobile/app/curriculum/arts/_layout.tsx` (new) | `CornerThemeProvider corner="arts"` | 5 |
| `artifacts/mobile/services/i18n.ts` | Music strings (ar + en), «ما الجديد» strings | 6 |
| `artifacts/mobile/services/musicProgressStorage.ts`, `hooks/useMusicProgress.ts` (new) | AsyncStorage I/O and the hook | 6 |
| `artifacts/mobile/hooks/useBeatPulse.ts` (new) | Which beat is sounding | 6 |
| `artifacts/mobile/components/music/*.tsx` (new) | `BarNotation`, `BeatDots`, `TapPad`, `ActionButton`, `CalibrateView`, `MeterIdView`, `RhythmReadView`, `RhythmEchoView` | 7 |
| `artifacts/mobile/app/curriculum/arts/index.tsx`, `[lessonId].tsx` (new) | The hub and the activity runner | 8 |
| `artifacts/mobile/app/curriculum/resources.tsx`, `services/whatsNew.ts` | Library tile, «ما الجديد» entry | 8 |
| `CLAUDE.md`, `docs/status-log.md` | "all six corners"; the PR's write-up | 10 |

**Decisions this plan makes where the spec left a question open:**
- **Tempo and tolerance:** quarter note 66–84 bpm in the content; tolerance is `min(150 ms, 0.45 × the shortest gap between onsets)`. These are a first guess, to be tuned on a real phone in Task 9's checklist.
- **`staff-read`:** not in slice 1. It ships with slice 3.
- **Time-signature numerals** are SVG text inside an SVG that is positioned in absolute coordinates, so the web bidi trap for Arabic-Indic digits (`CLAUDE.md`, `forceLtr`) does not apply; they are Latin digits, the notation convention. Confirm against the book in Task 9 Step 2.
- **Corner colour and motif:** fuchsia (the catalog's own creative-arts colour, `#A21CAF`), staff-lines motif. Every pair was measured with the repo's `contrast()` and passes 4.5:1 (lowest: light muted caption on the selected chip, 4.70).

---

### Task 1: Rhythm arithmetic, the Grade 4–5 activities and the content validator

**Files:**
- Create: `lib/curriculum/src/music/rhythm.ts`, `lib/curriculum/src/music/activities.ts`, `lib/curriculum/src/music/index.ts`
- Create: `lib/curriculum/src/__tests__/musicRhythm.test.ts`, `lib/curriculum/src/__tests__/music.test.ts`
- Modify: `lib/curriculum/package.json` (the `exports` map)

**Interfaces:**
- Consumes: `findG4CreativeArtsLessonByKbId`, `findG5CreativeArtsLessonByKbId` from `lib/curriculum/src/catalogs/` (tests only).
- Produces (everything exported from `@workspace/curriculum/music`):
  - `type NoteValue = 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth'`; `type RhythmEvent = { readonly value: NoteValue; readonly rest?: true }`; `type Bar = readonly RhythmEvent[]`; `type TimeSig = { readonly beats: number; readonly unit: 4 | 8 }`
  - `UNITS: Record<NoteValue, number>`; `durationUnits(e)`, `barUnits(bar)`, `sigUnits(sig)`, `barFits(bar, sig)`, `sounded(bar): {start, length}[]`, `soundKey(bar): string`
  - `type RhythmEchoActivity`, `RhythmReadActivity`, `MeterIdActivity`, `MusicActivity`, `MusicActivityKind`, `MusicLesson`
  - `MUSIC_ACTIVITIES: readonly MusicActivity[]`, `activitiesForLesson(lessonId)`, `activityById(id)`, `MUSIC_LESSONS: readonly MusicLesson[]`

- [ ] **Step 1: Write the failing tests**

`lib/curriculum/src/__tests__/musicRhythm.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barFits, barUnits, sigUnits, soundKey, sounded } from '../music/rhythm.ts';

const q = { value: 'quarter' } as const;
const h = { value: 'half' } as const;
const e8 = { value: 'eighth' } as const;
const qr = { value: 'quarter', rest: true } as const;

test('bar arithmetic', () => {
  assert.equal(sigUnits({ beats: 4, unit: 4 }), 16);
  assert.equal(sigUnits({ beats: 3, unit: 4 }), 12);
  assert.equal(sigUnits({ beats: 3, unit: 8 }), 6);
  assert.ok(barFits([q, q, h], { beats: 4, unit: 4 }));
  assert.ok(!barFits([q, q, q], { beats: 4, unit: 4 }));
  assert.equal(barUnits([e8, e8, q, h]), 16);
  assert.deepEqual(sounded([q, qr, h]), [{ start: 0, length: 4 }, { start: 8, length: 8 }]);
});

test('a half note and a quarter + rest do not sound alike; two quarters and a half do not either', () => {
  assert.notEqual(soundKey([h, h]), soundKey([q, qr, h]));
  assert.notEqual(soundKey([q, q, h]), soundKey([h, h]));
  assert.equal(soundKey([q, qr, q, qr]), soundKey([q, { value: 'quarter', rest: true }, q, qr]));
});
```

`lib/curriculum/src/__tests__/music.test.ts`:

```ts
// Pins the music room's content: every activity names a real music lesson of the
// right grade, every bar adds up to its time signature, and a listen-and-pick
// question never has two choices that sound the same. Computed checks only:
// they say the key is consistent with the activity, not that it matches the book.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSIC_ACTIVITIES, MUSIC_LESSONS, barFits, soundKey, sounded, activitiesForLesson } from '../music/index.ts';
import { findG4CreativeArtsLessonByKbId } from '../catalogs/g4CreativeArts.ts';
import { findG5CreativeArtsLessonByKbId } from '../catalogs/g5CreativeArts.ts';

const FIND = { 'grade-4': findG4CreativeArtsLessonByKbId, 'grade-5': findG5CreativeArtsLessonByKbId } as const;

test('activity ids are unique and carry their grade and lesson', () => {
  const seen = new Set<string>();
  for (const a of MUSIC_ACTIVITIES) {
    assert.ok(!seen.has(a.id), `duplicate id ${a.id}`);
    seen.add(a.id);
    const m = /^kbl-g(\d+)-arts-s1-nccd-u2_l(\d+)$/.exec(a.lessonId);
    assert.ok(m, `${a.id}: lessonId ${a.lessonId} is not a creative-arts music lesson id`);
    assert.ok(a.id.startsWith(`g${m[1]}-l${m[2]}-`), `${a.id} does not say it is for ${a.lessonId}`);
  }
});

test('every lessonId is a real lesson in the music unit of its grade', () => {
  for (const lesson of MUSIC_LESSONS) {
    const hit = FIND[lesson.gradeId](lesson.lessonId);
    assert.ok(hit, `${lesson.lessonId} is not in the ${lesson.gradeId} creative-arts book`);
    assert.match(hit.id, /^u2_l/, `${lesson.lessonId} is outside unit 2 (music)`);
  }
});

test('every lesson with activities has at least two', () => {
  for (const lesson of MUSIC_LESSONS) assert.ok(lesson.activityIds.length >= 2, `${lesson.lessonId} has ${lesson.activityIds.length}`);
  assert.deepEqual(MUSIC_LESSONS.flatMap(l => l.activityIds), MUSIC_ACTIVITIES.map(a => a.id), 'lessons must be contiguous in the list');
});

test('tempo is slow enough for a child to tap', () => {
  for (const a of MUSIC_ACTIVITIES) assert.ok(a.tempo >= 60 && a.tempo <= 100, `${a.id}: tempo ${a.tempo}`);
});

test('every written bar adds up to its time signature', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind === 'rhythm-echo') {
      assert.ok(barFits(a.bar, a.sig), `${a.id}: bar does not fill ${a.sig.beats}/${a.sig.unit}`);
      assert.ok(sounded(a.bar).length >= 1, `${a.id}: nothing to tap`);
    }
    if (a.kind === 'rhythm-read') {
      a.choices.forEach((c, i) => assert.ok(barFits(c, a.sig), `${a.id}: choice ${i} does not fill ${a.sig.beats}/${a.sig.unit}`));
    }
  }
});

test('a rhythm-read has three or four choices that all sound different, and a valid answer', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'rhythm-read') continue;
    assert.ok(a.choices.length === 3 || a.choices.length === 4, `${a.id}: ${a.choices.length} choices`);
    assert.ok(Number.isInteger(a.answer) && a.answer >= 0 && a.answer < a.choices.length, `${a.id}: answer ${a.answer}`);
    const keys = a.choices.map(soundKey);
    assert.equal(new Set(keys).size, keys.length, `${a.id}: two choices sound the same`);
  }
});

test('a meter-id is for two, three or four beats', () => {
  for (const a of MUSIC_ACTIVITIES) if (a.kind === 'meter-id') assert.ok([2, 3, 4].includes(a.beats), `${a.id}`);
});

test('activitiesForLesson returns a lesson in list order', () => {
  const lesson = MUSIC_LESSONS[1]!;
  assert.deepEqual(activitiesForLesson(lesson.lessonId).map(a => a.id), lesson.activityIds);
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd lib/curriculum && node --experimental-strip-types --test "src/__tests__/music*.test.ts"`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../music/rhythm.ts` / `../music/index.ts`.

- [ ] **Step 3: Write the implementation**

`lib/curriculum/src/music/rhythm.ts`:

```ts
/**
 * Rhythm arithmetic for the music room, in sixteenth-note units. Pure: shared
 * by the app (which plays and draws a bar) and the content tests (which check
 * that every bar adds up to its time signature).
 */
export type NoteValue = 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth';

/** One written symbol: a note, or the silence of that length when `rest` is set. */
export type RhythmEvent = { readonly value: NoteValue; readonly rest?: true };
export type Bar = readonly RhythmEvent[];
/** `beats` over `unit`: 3/4 is `{ beats: 3, unit: 4 }`, 6/8 is `{ beats: 6, unit: 8 }`. */
export type TimeSig = { readonly beats: number; readonly unit: 4 | 8 };

/** A sixteenth is one unit, so a quarter is four. */
export const UNITS: Record<NoteValue, number> = { whole: 16, half: 8, quarter: 4, eighth: 2, sixteenth: 1 };

export const durationUnits = (e: RhythmEvent): number => UNITS[e.value];

export const barUnits = (bar: Bar): number => bar.reduce((sum, e) => sum + durationUnits(e), 0);

/** What a bar in this time signature must add up to: 4/4 is 16, 3/4 is 12, 2/4 is 8, 3/8 is 6. */
export const sigUnits = (sig: TimeSig): number => sig.beats * (16 / sig.unit);

export const barFits = (bar: Bar, sig: TimeSig): boolean => barUnits(bar) === sigUnits(sig);

export type Sounded = { readonly start: number; readonly length: number };

/** Where each sounding (non-rest) symbol starts and how long it lasts, in units. */
export function sounded(bar: Bar): Sounded[] {
  const out: Sounded[] = [];
  let at = 0;
  for (const e of bar) {
    const length = durationUnits(e);
    if (!e.rest) out.push({ start: at, length });
    at += length;
  }
  return out;
}

/** Two bars sound the same when their sounding symbols start and last the same. */
export const soundKey = (bar: Bar): string => JSON.stringify(sounded(bar).map(s => [s.start, s.length]));
```

`lib/curriculum/src/music/activities.ts`:

```ts
/**
 * The music room's activities (docs/superpowers/specs/2026-12-04-music-room-design.md).
 *
 * Every activity names the lesson it practises by its knowledge-base id, never
 * by title. The ids are written out here and checked against the real catalogs
 * by `__tests__/music.test.ts`, so this file does not import the books (which
 * would put them in the app's bundle).
 *
 * These are hand-written from the notation each lesson teaches. A key here
 * means "consistent with the activity" (the bars add up, the choices sound
 * different), not "checked against the book's own exercises".
 */
import type { Bar, RhythmEvent, TimeSig } from './rhythm.ts';

type Base = {
  /** Never reused: progress is stored under it. `<grade>-<lesson>-<kind>-<n>`. */
  id: string;
  lessonId: string;
  /** Quarter notes per minute. */
  tempo: number;
};

/** Hear a count-in, then tap this bar back. */
export type RhythmEchoActivity = Base & { kind: 'rhythm-echo'; sig: TimeSig; bar: Bar };
/** Hear a bar, then pick which notation is the one played. */
export type RhythmReadActivity = Base & { kind: 'rhythm-read'; sig: TimeSig; choices: readonly Bar[]; answer: number };
/** Hear accented beats, then say how many beats are in a bar. */
export type MeterIdActivity = Base & { kind: 'meter-id'; beats: 2 | 3 | 4 };

export type MusicActivity = RhythmEchoActivity | RhythmReadActivity | MeterIdActivity;
export type MusicActivityKind = MusicActivity['kind'];

const note = (value: RhythmEvent['value']): RhythmEvent => ({ value });
const rest = (value: RhythmEvent['value']): RhythmEvent => ({ value, rest: true });
const w = note('whole');
const h = note('half');
const q = note('quarter');
const e = note('eighth');
const s = note('sixteenth');
const hr = rest('half');

const S44: TimeSig = { beats: 4, unit: 4 };
const S34: TimeSig = { beats: 3, unit: 4 };
const S24: TimeSig = { beats: 2, unit: 4 };

const G4 = (n: number) => `kbl-g4-arts-s1-nccd-u2_l${n}`;
const G5 = (n: number) => `kbl-g5-arts-s1-nccd-u2_l${n}`;

const echo = (id: string, lessonId: string, tempo: number, sig: TimeSig, bar: Bar): RhythmEchoActivity =>
  ({ kind: 'rhythm-echo', id, lessonId, tempo, sig, bar });
const read = (id: string, lessonId: string, tempo: number, sig: TimeSig, choices: readonly Bar[], answer: number): RhythmReadActivity =>
  ({ kind: 'rhythm-read', id, lessonId, tempo, sig, choices, answer });
const meter = (id: string, lessonId: string, tempo: number, beats: 2 | 3 | 4): MeterIdActivity =>
  ({ kind: 'meter-id', id, lessonId, tempo, beats });

/** In the order a student meets them: grade, then lesson. */
export const MUSIC_ACTIVITIES: readonly MusicActivity[] = [
  // Grade 4 — «الأشكال الإيقاعية: شكل السوداء» (quarter note)
  echo('g4-l1-echo-1', G4(1), 76, S44, [q, q, q, q]),
  echo('g4-l1-echo-2', G4(1), 76, S34, [q, q, q]),
  // «شكل البيضاء» (half note)
  echo('g4-l2-echo-1', G4(2), 76, S44, [h, h]),
  echo('g4-l2-echo-2', G4(2), 76, S44, [q, q, h]),
  read('g4-l2-read-1', G4(2), 76, S44, [[q, q, q, q], [q, q, h], [h, q, q], [h, h]], 1),
  read('g4-l2-read-2', G4(2), 76, S34, [[q, q, q], [h, q], [q, h]], 1),
  // «شكل ذات السن» (eighth note)
  echo('g4-l3-echo-1', G4(3), 72, S44, [e, e, q, h]),
  echo('g4-l3-echo-2', G4(3), 72, S44, [q, e, e, q, q]),
  read('g4-l3-read-1', G4(3), 72, S44, [[q, q, h], [q, e, e, h], [e, e, e, e, h], [e, e, q, h]], 1),
  // «شكل ذات السنين» (sixteenth note)
  echo('g4-l4-echo-1', G4(4), 66, S44, [s, s, s, s, q, h]),
  echo('g4-l4-echo-2', G4(4), 66, S44, [q, s, s, e, h]),
  read('g4-l4-read-1', G4(4), 66, S44, [[e, e, q, h], [s, s, s, s, q, h], [q, s, s, e, h], [e, e, e, e, h]], 1),
  // «الحقول والمقاييس: الثنائي والثلاثي والرباعي» (2, 3 and 4 beats)
  meter('g4-l6-meter-1', G4(6), 84, 2),
  meter('g4-l6-meter-2', G4(6), 84, 3),
  meter('g4-l6-meter-3', G4(6), 84, 4),
  // Grade 5 — «علامة صمت البيضاء» (half rest)
  echo('g5-l1-echo-1', G5(1), 76, S44, [q, q, hr]),
  echo('g5-l1-echo-2', G5(1), 76, S44, [h, hr]),
  read('g5-l1-read-1', G5(1), 76, S44, [[q, q, h], [q, q, hr], [hr, q, q], [q, hr, q]], 1),
  // «شكل المستديرة» (whole note)
  echo('g5-l2-echo-1', G5(2), 76, S44, [w]),
  echo('g5-l2-echo-2', G5(2), 76, S44, [h, q, q]),
  read('g5-l2-read-1', G5(2), 76, S44, [[w], [h, h], [q, q, q, q], [h, q, q]], 0),
];

export const activitiesForLesson = (lessonId: string): MusicActivity[] =>
  MUSIC_ACTIVITIES.filter(a => a.lessonId === lessonId);

export const activityById = (id: string): MusicActivity | undefined => MUSIC_ACTIVITIES.find(a => a.id === id);

export type MusicLesson = { lessonId: string; gradeId: 'grade-4' | 'grade-5'; activityIds: string[] };

/** The lessons that have activities, in book order, each with its activity ids. */
export const MUSIC_LESSONS: readonly MusicLesson[] = (() => {
  const order: string[] = [];
  for (const a of MUSIC_ACTIVITIES) if (!order.includes(a.lessonId)) order.push(a.lessonId);
  return order.map(lessonId => ({
    lessonId,
    gradeId: lessonId.startsWith('kbl-g5-') ? 'grade-5' : 'grade-4',
    activityIds: MUSIC_ACTIVITIES.filter(a => a.lessonId === lessonId).map(a => a.id),
  }));
})();
```

`lib/curriculum/src/music/index.ts`:

```ts
export * from './rhythm.ts';
export * from './activities.ts';
```

In `lib/curriculum/package.json`, add one line to `exports`, directly under `"./lab": "./src/lab.ts",`:

```json
    "./music": "./src/music/index.ts",
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd lib/curriculum && node --experimental-strip-types --test "src/__tests__/music*.test.ts"`
Expected: PASS, 10 tests (2 + 8).

- [ ] **Step 5: Prove the validator can fail**

A validator that cannot fail proves nothing. Temporarily change `echo('g4-l2-echo-1', G4(2), 76, S44, [h, h])` to `[h, q]` and `read('g4-l2-read-2', …, [[q, q, q], [h, q], [q, h]], 1)` to `[[q, q, q], [h, q], [h, q]]`, and re-run the Step 4 command.
Expected: FAIL in "every written bar adds up" and "all sound different". Revert both edits (use the Edit tool; do not `git checkout` the file) and re-run: PASS again.

- [ ] **Step 6: Typecheck and commit**

Run: `cd lib/curriculum && pnpm run typecheck` — Expected: no errors.

```bash
git add lib/curriculum/src/music lib/curriculum/src/__tests__/musicRhythm.test.ts lib/curriculum/src/__tests__/music.test.ts lib/curriculum/package.json
git diff --cached --stat
git commit -m "feat(music): rhythm arithmetic and the Grade 4-5 activities, with a content validator"
```

---

### Task 2: The sound engine and phrases

**Files:**
- Create: `artifacts/mobile/services/music/synth.ts`, `artifacts/mobile/services/music/phrases.ts`
- Test: `artifacts/mobile/services/__tests__/musicSynth.test.ts`, `artifacts/mobile/services/__tests__/musicPhrases.test.ts`

**Interfaces:**
- Consumes: `UNITS`, `sounded`, `Bar` from `@workspace/curriculum/music` (Task 1).
- Produces:
  - `synth.ts`: `SAMPLE_RATE = 22050`; `type SynthEvent = { at: number; dur: number; kind: 'note' | 'hit'; hz?: number; gain: number }` (ms); `renderPhrase(events, rate?) → Int16Array`; `encodeWav(samples, rate?) → Uint8Array`; `renderWav(events, rate?) → Uint8Array`; `toBase64(bytes) → string`
  - `phrases.ts`: `type Phrase = { events: SynthEvent[]; onsetsMs: number[]; totalMs: number }`; `msPerUnit(tempo)`, `beatMs(tempo)`; `rhythmPhrase(bar, tempo, hz?)`, `clickPhrase(count, tempo)`, `meterPhrase(beatsPerBar, bars, tempo)`, `sequence(first, second)`

- [ ] **Step 1: Write the failing tests**

`artifacts/mobile/services/__tests__/musicSynth.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_RATE, encodeWav, renderPhrase, renderWav, toBase64 } from '../music/synth.ts';
import { rhythmPhrase } from '../music/phrases.ts';

test('renderPhrase is deterministic and sized by its last event', () => {
  const ev = [
    { at: 0, dur: 200, kind: 'note', hz: 440, gain: 0.9 },
    { at: 500, dur: 100, kind: 'hit', gain: 1 },
  ] as const;
  const a = renderPhrase(ev);
  const b = renderPhrase(ev);
  assert.deepEqual(a, b);
  // The last event is a hit: 500 + 110 ms, plus the 40 ms tail.
  assert.equal(a.length, Math.round((650 / 1000) * SAMPLE_RATE));
  const peak = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(peak > 3000 && peak <= 32767, `peak ${peak}`);
});

test('silence between events is exactly zero', () => {
  const ev = [
    { at: 0, dur: 100, kind: 'note', hz: 440, gain: 1 },
    { at: 600, dur: 100, kind: 'note', hz: 440, gain: 1 },
  ] as const;
  const s = renderPhrase(ev);
  const from = Math.round(0.2 * SAMPLE_RATE);
  const to = Math.round(0.58 * SAMPLE_RATE);
  for (let i = from; i < to; i++) assert.equal(s[i], 0, `sample ${i}`);
});

test('two equal quarter notes leave a gap, so they are two attacks and not one half', () => {
  const phrase = rhythmPhrase([{ value: 'quarter' }, { value: 'quarter' }], 120);
  const s = renderPhrase(phrase.events);
  // The first note lasts 500 ms but sounds for 92% of it.
  const gapStart = Math.round(((500 * 0.92) / 1000) * SAMPLE_RATE) + 5;
  assert.equal(s[gapStart], 0);
});

test('the WAV has a canonical header', () => {
  const samples = new Int16Array([0, 1000, -1000, 32767]);
  const wav = encodeWav(samples);
  const view = new DataView(wav.buffer);
  const tag = (at: number) => String.fromCharCode(...wav.slice(at, at + 4));
  assert.equal(tag(0), 'RIFF');
  assert.equal(tag(8), 'WAVE');
  assert.equal(tag(12), 'fmt ');
  assert.equal(tag(36), 'data');
  assert.equal(view.getUint32(4, true), 36 + 8);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), SAMPLE_RATE);
  assert.equal(view.getUint32(40, true), 8);
  assert.equal(view.getInt16(44 + 4, true), -1000);
  assert.equal(wav.length, 44 + 8);
  assert.ok(renderWav([{ at: 0, dur: 50, kind: 'note', gain: 1 }]).length > 44);
});

test('toBase64 matches the platform for every remainder length', () => {
  for (const n of [0, 1, 2, 3, 4, 5, 100]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);
    assert.equal(toBase64(bytes), Buffer.from(bytes).toString('base64'));
  }
});
```

`artifacts/mobile/services/__tests__/musicPhrases.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clickPhrase, meterPhrase, msPerUnit, rhythmPhrase, sequence } from '../music/phrases.ts';

const q = { value: 'quarter' } as const;
const e8 = { value: 'eighth' } as const;
const h = { value: 'half' } as const;

test('onsets follow the tempo; the count-in accents beat one', () => {
  assert.equal(msPerUnit(120), 125);
  const p = rhythmPhrase([q, e8, e8, h], 120);
  assert.deepEqual(p.onsetsMs, [0, 500, 750, 1000]);
  assert.equal(p.totalMs, 2000);
  const c = clickPhrase(4, 120);
  assert.equal(c.totalMs, 2000);
  assert.ok(c.events[0]!.gain > c.events[1]!.gain);
});

test('a rest moves the next onset without sounding', () => {
  const p = rhythmPhrase([q, q, { value: 'half', rest: true }], 120);
  assert.deepEqual(p.onsetsMs, [0, 500]);
  assert.equal(p.totalMs, 2000);
});

test('a meter phrase accents the first beat of every bar', () => {
  const m = meterPhrase(3, 2, 120);
  assert.equal(m.events.length, 6);
  assert.deepEqual(m.events.map(e => e.gain > 0.9), [true, false, false, true, false, false]);
});

test('sequence plays the second phrase after the first one ends', () => {
  const both = sequence(clickPhrase(4, 120), rhythmPhrase([q, e8, e8, h], 120));
  assert.deepEqual(both.onsetsMs.slice(4), [2000, 2500, 2750, 3000]);
  assert.equal(both.totalMs, 4000);
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/musicSynth.test.ts services/__tests__/musicPhrases.test.ts`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../music/synth.ts`.

- [ ] **Step 3: Write the implementation**

`artifacts/mobile/services/music/synth.ts`:

```ts
/**
 * The music room's sound engine: a list of timed events becomes ONE 16-bit mono
 * WAV, so every note of a phrase is a sample in the same buffer and none can
 * drift against another (a clip per note starts each play() separately).
 * Pure and deterministic — no react-native / expo import — so `node --test`
 * can load it. Playing the bytes is `playClip.ts`'s job.
 */
export const SAMPLE_RATE = 22050;

export type SynthEvent = {
  /** Start, in milliseconds from the start of the clip. */
  at: number;
  /** Length in milliseconds. A `hit` is always short whatever this says. */
  dur: number;
  kind: 'note' | 'hit';
  /** Pitch of a note; the body tone of a hit (default 160). */
  hz?: number;
  /** 0..1 */
  gain: number;
};

const ATTACK_MS = 8;
const RELEASE_MS = 20;
const HIT_MS = 110;
const TAIL_MS = 40;
/** A note sounds for 92% of its written length, so two equal notes in a row are two attacks. */
const NOTE_FILL = 0.92;

const ms = (n: number, rate: number): number => Math.round((n / 1000) * rate);

/** Deterministic noise: the same input must give the same bytes. */
function lcg(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x80000000 - 1; // -1..1
  };
}

export function renderPhrase(events: readonly SynthEvent[], rate: number = SAMPLE_RATE): Int16Array {
  let endMs = 0;
  for (const e of events) endMs = Math.max(endMs, e.at + (e.kind === 'hit' ? HIT_MS : e.dur));
  const total = ms(endMs + TAIL_MS, rate);
  const mix = new Float32Array(total);

  events.forEach((e, index) => {
    const start = ms(e.at, rate);
    if (e.kind === 'note') {
      const len = Math.max(1, Math.floor(ms(e.dur, rate) * NOTE_FILL));
      const f = e.hz ?? 440;
      const attack = Math.max(1, ms(ATTACK_MS, rate));
      const release = Math.max(1, Math.min(ms(RELEASE_MS, rate), len));
      for (let i = 0; i < len && start + i < total; i++) {
        const t = i / rate;
        const env = Math.min(1, i / attack) * Math.min(1, (len - i) / release);
        const wave = Math.sin(2 * Math.PI * f * t) * 0.75 + Math.sin(2 * Math.PI * 2 * f * t) * 0.2;
        mix[start + i] += wave * env * e.gain * 0.6;
      }
    } else {
      const len = ms(HIT_MS, rate);
      const f = e.hz ?? 160;
      const noise = lcg(index + 1);
      for (let i = 0; i < len && start + i < total; i++) {
        const t = i / rate;
        const body = Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.04);
        const snap = noise() * Math.exp(-t / 0.018);
        mix[start + i] += (body * 0.7 + snap * 0.5) * e.gain * 0.8;
      }
    }
  });

  const out = new Int16Array(total);
  for (let i = 0; i < total; i++) out[i] = Math.round(Math.max(-1, Math.min(1, mix[i]!)) * 32767);
  return out;
}

/** A canonical 44-byte-header PCM WAV: mono, 16-bit, little-endian. */
export function encodeWav(samples: Int16Array, rate: number = SAMPLE_RATE): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits
  ascii(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i]!, true);
  return bytes;
}

export const renderWav = (events: readonly SynthEvent[], rate: number = SAMPLE_RATE): Uint8Array =>
  encodeWav(renderPhrase(events, rate), rate);

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 by hand: Hermes may lack `btoa`, and a data URI needs it. */
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!, b = bytes[i + 1], c = bytes[i + 2];
    out += B64[a >> 2]! + B64[((a & 3) << 4) | ((b ?? 0) >> 4)]!;
    out += b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)]!;
    out += c === undefined ? '=' : B64[c & 63]!;
  }
  return out;
}
```

`artifacts/mobile/services/music/phrases.ts`:

```ts
/**
 * Turns the room's notation into the sound engine's events, and into the onset
 * times the scorer expects. Pure. `tempo` is quarter notes per minute, and the
 * time signatures of slice 1 are all over 4.
 */
import { UNITS, sounded, type Bar } from '@workspace/curriculum/music';
import type { SynthEvent } from './synth.ts';

export type Phrase = {
  events: SynthEvent[];
  /** When each sounding symbol starts, in ms from the start of the phrase. */
  onsetsMs: number[];
  /** Where the phrase ends: the end of its last bar, not of its last sound. */
  totalMs: number;
};

/** One sixteenth, in milliseconds. */
export const msPerUnit = (tempo: number): number => 60000 / (tempo * 4);
export const beatMs = (tempo: number): number => 60000 / tempo;

export function rhythmPhrase(bar: Bar, tempo: number, hz = 440): Phrase {
  const unit = msPerUnit(tempo);
  const notes = sounded(bar);
  const length = bar.reduce((n, e) => n + UNITS[e.value], 0);
  return {
    events: notes.map(n => ({ at: n.start * unit, dur: n.length * unit, kind: 'note', hz, gain: 0.9 })),
    onsetsMs: notes.map(n => n.start * unit),
    totalMs: length * unit,
  };
}

/** `count` clicks one beat apart; the first is higher and louder. */
export function clickPhrase(count: number, tempo: number): Phrase {
  const beat = beatMs(tempo);
  const events: SynthEvent[] = [];
  for (let i = 0; i < count; i++) events.push({ at: i * beat, dur: 100, kind: 'hit', hz: i === 0 ? 320 : 220, gain: i === 0 ? 1 : 0.7 });
  return { events, onsetsMs: events.map(e => e.at), totalMs: count * beat };
}

/** `bars` bars of `beatsPerBar` beats; the first beat of each bar is accented. */
export function meterPhrase(beatsPerBar: number, bars: number, tempo: number): Phrase {
  const beat = beatMs(tempo);
  const events: SynthEvent[] = [];
  for (let i = 0; i < beatsPerBar * bars; i++) {
    const strong = i % beatsPerBar === 0;
    events.push({ at: i * beat, dur: 100, kind: 'hit', hz: strong ? 320 : 220, gain: strong ? 1 : 0.55 });
  }
  return { events, onsetsMs: events.map(e => e.at), totalMs: beatsPerBar * bars * beat };
}

/** A phrase that plays `first` and then `second`, the second starting after the first's last bar. */
export function sequence(first: Phrase, second: Phrase): Phrase {
  return {
    events: [...first.events, ...second.events.map(e => ({ ...e, at: e.at + first.totalMs }))],
    onsetsMs: [...first.onsetsMs, ...second.onsetsMs.map(t => t + first.totalMs)],
    totalMs: first.totalMs + second.totalMs,
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run the Step 2 command. Expected: PASS, 9 tests (5 synth + 4 phrases).

- [ ] **Step 5: Decode one clip with an independent decoder**

A header test cannot say a player will accept the file. Render a clip and read it back with Python's `wave` module (not our encoder):

```bash
cat > /tmp/render-check.ts <<'EOF'
import { writeFileSync } from 'node:fs';
import { renderWav } from '/ABSOLUTE/PATH/TO/artifacts/mobile/services/music/synth.ts';
import { clickPhrase, rhythmPhrase, sequence } from '/ABSOLUTE/PATH/TO/artifacts/mobile/services/music/phrases.ts';
const p = sequence(clickPhrase(4, 76), rhythmPhrase([{ value: 'quarter' }, { value: 'eighth' }, { value: 'eighth' }, { value: 'half' }], 76));
writeFileSync('/tmp/music-check.wav', renderWav(p.events));
EOF
cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types /tmp/render-check.ts
python3 -I -c "import wave; w=wave.open('/tmp/music-check.wav'); print(w.getnchannels(), w.getsampwidth(), w.getframerate(), round(w.getnframes()/w.getframerate(), 2))"
```
Replace `/ABSOLUTE/PATH/TO` with the checkout's absolute path. Expected output: `1 2 22050 6.36`.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/music/synth.ts artifacts/mobile/services/music/phrases.ts artifacts/mobile/services/__tests__/musicSynth.test.ts artifacts/mobile/services/__tests__/musicPhrases.test.ts
git diff --cached --stat
git commit -m "feat(music): render each phrase to one WAV, and turn notation into phrases"
```

---

### Task 3: Tap scoring and progress

**Files:**
- Create: `artifacts/mobile/services/music/taps.ts`, `artifacts/mobile/services/music/progress.ts`
- Test: `artifacts/mobile/services/__tests__/musicTaps.test.ts`, `artifacts/mobile/services/__tests__/musicProgress.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  - `taps.ts`: `type TapScore = { total; hits; misses; extras; meanAbsErrorMs }`; `type Stars = 0 | 1 | 2 | 3`; `toleranceFor(expectedMs)`, `scoreTaps(expectedMs, tapsMs, toleranceMs) → TapScore`, `starsFor(score, toleranceMs) → Stars`, `starsForAttempts(attempts) → Stars`, `calibrationOffset(clicksMs, tapsMs) → number | null`
  - `progress.ts`: `type MusicProgress = { stars: Record<string, Stars>; latencyMs?: number }`; `EMPTY_PROGRESS`; `musicProgressKey(accountId)`, `parseProgress(raw) → MusicProgress | 'unreadable'`, `recordStars(p, activityId, stars)`, `withLatency(p, ms)`, `lessonStars(p, activityIds) → { earned, possible }`

- [ ] **Step 1: Write the failing tests**

`artifacts/mobile/services/__tests__/musicTaps.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calibrationOffset, scoreTaps, starsFor, starsForAttempts, toleranceFor } from '../music/taps.ts';

test('scoreTaps: exact, early, late, extra and missed', () => {
  const expected = [0, 500, 1000, 1500];
  assert.deepEqual(scoreTaps(expected, [0, 500, 1000, 1500], 100), { total: 4, hits: 4, misses: 0, extras: 0, meanAbsErrorMs: 0 });
  const off = scoreTaps(expected, [30, 470, 1000, 1700], 100);
  assert.equal(off.hits, 3);
  assert.equal(off.misses, 1);
  assert.equal(off.extras, 1);
  assert.equal(off.meanAbsErrorMs, 20);
  assert.deepEqual(scoreTaps(expected, [], 100), { total: 4, hits: 0, misses: 4, extras: 0, meanAbsErrorMs: 0 });
});

test('scoreTaps: the tolerance is inclusive, and a tap is used once', () => {
  assert.equal(scoreTaps([500], [600], 100).hits, 1);
  assert.equal(scoreTaps([500], [601], 100).hits, 0);
  const two = scoreTaps([500, 560], [530], 100);
  assert.equal(two.hits, 1);
  assert.equal(two.misses, 1);
});

test('toleranceFor never lets two windows overlap and never exceeds 150 ms', () => {
  assert.equal(toleranceFor([0, 500, 1000]), 150);
  assert.equal(toleranceFor([0, 150, 300]), 67);
  assert.equal(toleranceFor([0]), 150);
  assert.ok(2 * toleranceFor([0, 150]) < 150);
});

test('stars', () => {
  const tol = 100;
  assert.equal(starsFor({ total: 4, hits: 4, misses: 0, extras: 0, meanAbsErrorMs: 30 }, tol), 3);
  assert.equal(starsFor({ total: 4, hits: 4, misses: 0, extras: 0, meanAbsErrorMs: 70 }, tol), 2);
  assert.equal(starsFor({ total: 4, hits: 4, misses: 0, extras: 4, meanAbsErrorMs: 10 }, tol), 1);
  assert.equal(starsFor({ total: 4, hits: 1, misses: 3, extras: 0, meanAbsErrorMs: 10 }, tol), 0);
  assert.equal(starsFor({ total: 0, hits: 0, misses: 0, extras: 0, meanAbsErrorMs: 0 }, tol), 0);
  assert.deepEqual([1, 2, 3, 9].map(starsForAttempts), [3, 2, 1, 1]);
});

test('calibrationOffset is the median lateness, and null when too few taps land', () => {
  // Lateness 90, 110, 100, 90: the median of the two middle values is 95.
  assert.equal(calibrationOffset([0, 500, 1000, 1500], [90, 610, 1100, 1590]), 95);
  assert.equal(calibrationOffset([0, 500, 1000, 1500], [90, 610]), null);
  assert.equal(calibrationOffset([0, 500, 1000, 1500], [900, 1900, 2900, 3900]), null);
});
```

`artifacts/mobile/services/__tests__/musicProgress.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_PROGRESS, lessonStars, musicProgressKey, parseProgress, recordStars, withLatency } from '../music/progress.ts';

test('a broken store is unreadable, never done', () => {
  assert.deepEqual(parseProgress(null), EMPTY_PROGRESS);
  assert.equal(parseProgress('not json'), 'unreadable');
  assert.equal(parseProgress('3'), 'unreadable');
  assert.deepEqual(parseProgress('{"stars":{"a":3,"b":9,"c":"x"},"latencyMs":80}'), { stars: { a: 3 }, latencyMs: 80 });
});

test('a lower score never replaces a higher one', () => {
  let p = recordStars(EMPTY_PROGRESS, 'a', 2);
  p = recordStars(p, 'a', 1);
  assert.equal(p.stars.a, 2);
  p = recordStars(p, 'a', 3);
  assert.equal(p.stars.a, 3);
});

test('latency and lesson totals', () => {
  const p = recordStars(EMPTY_PROGRESS, 'a', 3);
  assert.equal(withLatency(p, 120).latencyMs, 120);
  assert.deepEqual(lessonStars(p, ['a', 'b']), { earned: 3, possible: 6 });
  assert.equal(musicProgressKey('u1'), '@iqra_music_v1:u1');
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/musicTaps.test.ts services/__tests__/musicProgress.test.ts`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../music/taps.ts`.

- [ ] **Step 3: Write the implementation**

`artifacts/mobile/services/music/taps.ts`:

```ts
/**
 * Scoring a student's taps against a rhythm. Times are milliseconds from the
 * moment playback was requested — never from an audio-position callback, whose
 * latency differs by phone and output. `calibrationOffset` measures that
 * latency once, in the same frame, so it can be subtracted.
 */
export type TapScore = {
  total: number;
  hits: number;
  misses: number;
  extras: number;
  /** Mean |tap − onset| over the hits; 0 when nothing hit. */
  meanAbsErrorMs: number;
};

/** Half the gap to the nearest neighbour, never more than 150 ms: two windows never overlap. */
export function toleranceFor(expectedMs: readonly number[]): number {
  const sorted = [...expectedMs].sort((a, b) => a - b);
  let gap = Infinity;
  for (let i = 1; i < sorted.length; i++) gap = Math.min(gap, sorted[i]! - sorted[i - 1]!);
  return Math.min(150, Number.isFinite(gap) ? Math.floor(gap * 0.45) : 150);
}

export function scoreTaps(expectedMs: readonly number[], tapsMs: readonly number[], toleranceMs: number): TapScore {
  const taps = [...tapsMs].sort((a, b) => a - b);
  const used = new Array<boolean>(taps.length).fill(false);
  let hits = 0;
  let errSum = 0;
  for (const e of [...expectedMs].sort((a, b) => a - b)) {
    let best = -1;
    let bestErr = Infinity;
    for (let i = 0; i < taps.length; i++) {
      if (used[i]) continue;
      const err = Math.abs(taps[i]! - e);
      if (err <= toleranceMs && err < bestErr) { best = i; bestErr = err; }
    }
    if (best >= 0) { used[best] = true; hits++; errSum += bestErr; }
  }
  return {
    total: expectedMs.length,
    hits,
    misses: expectedMs.length - hits,
    extras: taps.length - hits,
    meanAbsErrorMs: hits === 0 ? 0 : errSum / hits,
  };
}

export type Stars = 0 | 1 | 2 | 3;

/** Stars from accuracy alone (extras count against it) and, for three, how tight the hits were. */
export function starsFor(score: TapScore, toleranceMs: number): Stars {
  if (score.total === 0) return 0;
  const accuracy = score.hits / (score.total + score.extras);
  if (accuracy >= 0.9 && score.meanAbsErrorMs <= toleranceMs * 0.5) return 3;
  if (accuracy >= 0.75) return 2;
  if (accuracy >= 0.5) return 1;
  return 0;
}

/** First try 3 stars, second 2, any later 1: a listen-and-choose question has no timing. */
export const starsForAttempts = (attempts: number): Stars => (attempts <= 1 ? 3 : attempts === 2 ? 2 : 1);

/**
 * The median of (tap − click) over a calibration: how late this phone and this
 * person tap against audio requested at the same instant. Null when too few
 * taps landed near a click to say.
 */
export function calibrationOffset(clicksMs: readonly number[], tapsMs: readonly number[]): number | null {
  const diffs: number[] = [];
  const free = [...tapsMs].sort((a, b) => a - b);
  for (const c of clicksMs) {
    let best = -1;
    let bestErr = Infinity;
    free.forEach((t, i) => { const err = Math.abs(t - c); if (err < bestErr) { best = i; bestErr = err; } });
    if (best >= 0 && bestErr <= 400) { diffs.push(free[best]! - c); free.splice(best, 1); }
  }
  if (diffs.length < 3) return null;
  diffs.sort((a, b) => a - b);
  const mid = Math.floor(diffs.length / 2);
  return diffs.length % 2 ? diffs[mid]! : (diffs[mid - 1]! + diffs[mid]!) / 2;
}
```

`artifacts/mobile/services/music/progress.ts`:

```ts
/**
 * What the music room remembers per account on this device: the best stars per
 * activity and this phone's measured tap latency. Pure (the AsyncStorage I/O is
 * `musicProgressStorage.ts`). A store that cannot be read is not «done»: the
 * parse says `unreadable`, and the caller shows no stars and writes nothing.
 */
import type { Stars } from './taps.ts';

export type MusicProgress = {
  /** Best stars per activity id. */
  stars: Record<string, Stars>;
  /** How late this phone taps against audio, in ms; absent until calibrated. */
  latencyMs?: number;
};

export const EMPTY_PROGRESS: MusicProgress = { stars: {} };

export const musicProgressKey = (accountId: string): string => `@iqra_music_v1:${accountId}`;

const isStars = (v: unknown): v is Stars => v === 0 || v === 1 || v === 2 || v === 3;

export function parseProgress(raw: string | null): MusicProgress | 'unreadable' {
  if (raw === null) return EMPTY_PROGRESS;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return 'unreadable';
    const v = value as { stars?: unknown; latencyMs?: unknown };
    const stars: Record<string, Stars> = {};
    if (v.stars && typeof v.stars === 'object') {
      for (const [id, s] of Object.entries(v.stars)) if (isStars(s)) stars[id] = s;
    }
    const latencyMs = typeof v.latencyMs === 'number' && Number.isFinite(v.latencyMs) ? v.latencyMs : undefined;
    return latencyMs === undefined ? { stars } : { stars, latencyMs };
  } catch {
    return 'unreadable';
  }
}

/** A lower score never replaces a better one. */
export function recordStars(p: MusicProgress, activityId: string, stars: Stars): MusicProgress {
  const best = Math.max(p.stars[activityId] ?? 0, stars) as Stars;
  return { ...p, stars: { ...p.stars, [activityId]: best } };
}

export const withLatency = (p: MusicProgress, latencyMs: number): MusicProgress => ({ ...p, latencyMs });

/** Stars earned out of three per activity, over the lesson's activities. */
export function lessonStars(p: MusicProgress, activityIds: readonly string[]): { earned: number; possible: number } {
  return { earned: activityIds.reduce((n, id) => n + (p.stars[id] ?? 0), 0), possible: activityIds.length * 3 };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run the Step 2 command. Expected: PASS, 8 tests (5 taps + 3 progress).

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/music/taps.ts artifacts/mobile/services/music/progress.ts artifacts/mobile/services/__tests__/musicTaps.test.ts artifacts/mobile/services/__tests__/musicProgress.test.ts
git diff --cached --stat
git commit -m "feat(music): score taps against a rhythm, calibrate latency, and keep progress"
```

---

### Task 4: Play a clip — and the audio spike (a gate)

This is the spec's unverified assumption. A header test says the WAV is well formed; only a player can say it plays. This task builds the one file that plays sound and a throwaway screen, and ends at a **gate**.

**Files:**
- Create: `artifacts/mobile/services/music/playClip.ts`
- Create (throwaway, deleted in Task 10): `artifacts/mobile/app/dev/music-spike.tsx`
- Create: `artifacts/mobile/components/music/ActionButton.tsx`, `artifacts/mobile/components/music/TapPad.tsx` (kept)

**Interfaces:**
- Consumes: `renderWav`, `SynthEvent` (Task 2); `claimAudio`, `registerAudioStop` from `services/audioExclusive.ts` (existing).
- Produces: `playEvents(events: readonly SynthEvent[]): Promise<number | null>` (the `performance.now()` at the `play()` call, or `null` if it could not play); `stopClip(): void`; `ActionButton({ label, onPress, outline?, disabled? })`; `TapPad({ label, onTap(at: number), disabled? })`.

- [ ] **Step 1: Write `playClip.ts`**

`artifacts/mobile/services/music/playClip.ts`:

```ts
/**
 * Plays the sound engine's output. The phrase is rendered to ONE WAV
 * (`synth.ts`) and played as a single clip, so every note in it is sample-exact
 * against the others. Native writes the WAV to the cache and plays it with
 * `expo-audio` (already in the binary — no native change); the web plays a Blob
 * through an `Audio` element.
 *
 * Returns `performance.now()` at the moment `play()` was called — the zero the
 * scorer measures taps from — or `null` when the clip could not play (silence,
 * never a thrown error, like `gameSounds.ts`). Registers as 'music' with
 * `audioExclusive.ts`, so it never talks over the Quran or English audio.
 */
import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { claimAudio, registerAudioStop } from '../audioExclusive.ts';
import { renderWav, type SynthEvent } from './synth.ts';

type WebAudio = { play(): Promise<void>; pause(): void; addEventListener(type: 'ended', fn: () => void): void };
const WebAudioCtor = (globalThis as unknown as { Audio?: new (src: string) => WebAudio }).Audio;

let player: AudioPlayer | null = null;
let webAudio: WebAudio | null = null;
let modeSet = false;
let fileCounter = 0;

export function stopClip(): void {
  try { player?.pause(); } catch { /* already silent */ }
  try { webAudio?.pause(); } catch { /* already silent */ }
}

registerAudioStop('music', stopClip);

export async function playEvents(events: readonly SynthEvent[]): Promise<number | null> {
  try {
    claimAudio('music');
    stopClip();
    const wav = renderWav(events);
    if (Platform.OS === 'web') {
      if (!WebAudioCtor) return null;
      const url = URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' }));
      const audio = new WebAudioCtor(url);
      audio.addEventListener('ended', () => URL.revokeObjectURL(url));
      webAudio = audio;
      const t0 = performance.now();
      await audio.play();
      return t0;
    }
    if (!modeSet) {
      modeSet = true;
      // iOS mutes playback on the silent switch by default.
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    }
    // A rotating name: replacing the file under a player that still holds it can fail.
    const file = new File(Paths.cache, `music-clip-${fileCounter++ % 4}.wav`);
    if (file.exists) file.delete();
    file.write(wav);
    const source = { uri: file.uri };
    if (player) player.replace(source);
    else player = createAudioPlayer(source);
    await player.seekTo(0);
    const t0 = performance.now();
    player.play();
    return t0;
  } catch {
    return null;
  }
}
```

- [ ] **Step 2: Write the two small shared components**

`artifacts/mobile/components/music/ActionButton.tsx`:

```tsx
import React from 'react';
import { Pressable, Text } from 'react-native';
import { useColors } from '@/hooks/useColors';

/** The room's one button: a 44-point target in the corner's colour, filled or outlined. */
export function ActionButton({ label, onPress, outline, disabled }: { label: string; onPress: () => void; outline?: boolean; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={{
        minHeight: 48,
        paddingHorizontal: 20,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: outline ? 'transparent' : colors.primary,
        borderWidth: 2,
        borderColor: colors.primary,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <Text style={{ color: outline ? colors.primary : colors.primaryForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}
```

`artifacts/mobile/components/music/TapPad.tsx`:

```tsx
import React from 'react';
import { Pressable, Text } from 'react-native';
import { useColors } from '@/hooks/useColors';

/** A big target that reports the moment a finger lands (`performance.now()`), not when it lifts. */
export function TapPad({ label, onTap, disabled }: { label: string; onTap: (at: number) => void; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPressIn={() => onTap(performance.now())}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        minHeight: 120,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.selected : colors.secondary,
        borderWidth: 2,
        borderColor: colors.primary,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', fontSize: 18 }}>{label}</Text>
    </Pressable>
  );
}
```

- [ ] **Step 3: Write the throwaway spike screen**

`artifacts/mobile/app/dev/music-spike.tsx`:

```tsx
/**
 * THROWAWAY (Task 4 of the slice 1 plan): does a WAV built at runtime play on
 * this platform, and what do the taps look like against it? Deleted by the plan's
 * last task. Teacher accounts only (`/dev` is not on the non-teacher allowlist).
 */
import React, { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { rhythmPhrase, clickPhrase, sequence } from '@/services/music/phrases';
import { playEvents } from '@/services/music/playClip';
import { ActionButton } from '@/components/music/ActionButton';
import { TapPad } from '@/components/music/TapPad';

export default function MusicSpike() {
  const [log, setLog] = useState<string[]>([]);
  const t0Ref = useRef<number | null>(null);
  const say = (line: string) => setLog(l => [...l, line]);
  const bar = [{ value: 'quarter' as const }, { value: 'eighth' as const }, { value: 'eighth' as const }, { value: 'half' as const }];

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ fontSize: 18 }}>Music clip spike</Text>
      <ActionButton
        label="Play 4 clicks then the bar"
        onPress={() => {
          void (async () => {
            const p = sequence(clickPhrase(4, 76), rhythmPhrase(bar, 76));
            const asked = performance.now();
            const t0 = await playEvents(p.events);
            t0Ref.current = t0;
            say(t0 === null ? 'FAILED: playEvents returned null' : `play() called ${(t0 - asked).toFixed(0)} ms after asking; expected onsets ${p.onsetsMs.map(Math.round).join(', ')}`);
          })();
        }}
      />
      <TapPad label="Tap along (times are from play())" onTap={at => say(t0Ref.current === null ? 'tap with no clip' : `tap at ${(at - t0Ref.current).toFixed(0)} ms`)} />
      <View>{log.map((l, i) => <Text key={i}>{l}</Text>)}</View>
    </ScrollView>
  );
}
```

- [ ] **Step 4: Typecheck**

Run (from the repo root, after `pnpm exec tsc --build`): `pnpm run typecheck`
Expected: no errors. Likely fix if not: `components/music/*` import `useColors` from `@/hooks/useColors`; that file exists. If `File.write` rejects a `Uint8Array`, read the installed `expo-file-system` typings (`node_modules/expo-file-system/build/ExpoFileSystem.types.d.ts`) for the `write` signature and convert accordingly (it accepts a `Uint8Array` in v19.0).

- [ ] **Step 5: Check the web path in a browser**

Start the API and web per `LOCAL_SETUP.md` (`pnpm run dev:api`, `pnpm run dev:mobile:web`), sign up a throwaway teacher (the API logs the 6-digit code when there is no `RESEND_API_KEY`), open `/dev/music-spike` with the Playwright MCP tools, and click «Play 4 clicks then the bar».
Expected: the log shows `play() called N ms after asking; expected onsets 0, 789, 1579, 2368, 3158, 3947, 4342, 4737` (the exact numbers at 76 bpm), with no `FAILED`. Headless Chromium cannot be listened to, so this proves `play()` resolved without a rejection, not that it sounds right.

- [ ] **Step 6: GATE — native playback and tap timing, by a person with a phone**

This container has no phone or emulator. **Stop here and ask the owner** to open `/dev/music-spike` on a real **Android** phone and on **iOS** if available (a local dev build or Expo dev client against their machine), press the button, and report: (a) is the click-click-click-click then the rhythm audible, with the second and third notes clearly separate; (b) does the log line appear; (c) tap along and paste the `tap at … ms` lines.
- **Plays on every platform tried:** continue to Task 5.
- **Silent on native, or an error:** do not continue on a guess. Try `player.replace` with a fresh `createAudioPlayer` per clip, and a `data:audio/wav;base64,` URI via `toBase64` instead of the file; re-run the gate. If neither plays, report back: the spec's fallback is pre-rendered per-note clips on that platform, which is a design change for the owner to approve.
- Task 9's checklist repeats this on the finished screens, so a pass here is not the last word on timing.

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/services/music/playClip.ts artifacts/mobile/components/music/ActionButton.tsx artifacts/mobile/components/music/TapPad.tsx artifacts/mobile/app/dev/music-spike.tsx
git diff --cached --stat
git commit -m "feat(music): play a rendered phrase on native and web, with a throwaway spike screen"
```

---

### Task 5: The `arts` corner shell

**Files:**
- Modify: `artifacts/mobile/constants/corners.ts`, `artifacts/mobile/constants/glyphs.ts`, `artifacts/mobile/components/corners/CornerMotif.tsx`
- Modify (tests): `artifacts/mobile/services/__tests__/cornerTheme.test.ts`, `artifacts/mobile/services/__tests__/glyphs.test.ts`
- Create: `artifacts/mobile/app/curriculum/arts/_layout.tsx`, a placeholder `artifacts/mobile/app/curriculum/arts/index.tsx` (replaced in Task 8)

**Interfaces:**
- Consumes: `CornerThemeProvider` (`context/CornerTheme.tsx`, existing).
- Produces: `CornerId` gains `'arts'`; `MotifId` gains `'staff'`; `GlyphId` gains `'music'`; `CORNER_IDS` gains `'arts'` (appended last); route `/curriculum/arts`.

- [ ] **Step 1: Update the tests first (they fail)**

In `artifacts/mobile/services/__tests__/cornerTheme.test.ts`, replace

```ts
test('five corners, in library order', () => {
  assert.deepEqual([...CORNER_IDS], ['math', 'english', 'lab', 'quran', 'play']);
```
with
```ts
test('six corners, in library order', () => {
  assert.deepEqual([...CORNER_IDS], ['math', 'english', 'lab', 'quran', 'play', 'arts']);
```
and replace `for (const id of ['english', 'lab', 'math', 'quran'] as const) {` with `for (const id of ['english', 'lab', 'math', 'quran', 'arts'] as const) {`.

In `artifacts/mobile/services/__tests__/glyphs.test.ts`, replace

```ts
test('the set is the twenty that were approved', () => {
  assert.deepEqual([...ids].sort(), [
    'activity', 'ask', 'challenge', 'classes', 'english', 'evaluations', 'games', 'homework', 'lab',
    'lesson-plan', 'library', 'math', 'messages', 'profile', 'quiz', 'quran', 'slides', 'today', 'tools', 'worksheet',
  ]);
```
with
```ts
test('the set is the twenty that were approved, plus the music note added with the arts corner', () => {
  assert.deepEqual([...ids].sort(), [
    'activity', 'ask', 'challenge', 'classes', 'english', 'evaluations', 'games', 'homework', 'lab',
    'lesson-plan', 'library', 'math', 'messages', 'music', 'profile', 'quiz', 'quran', 'slides', 'today', 'tools', 'worksheet',
  ]);
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts services/__tests__/glyphs.test.ts`
Expected: FAIL ("six corners": the list has five; "the set": `music` missing).

- [ ] **Step 3: Add the corner row, the motif id and the drawing**

In `artifacts/mobile/constants/corners.ts`:

Replace
```ts
export type CornerId = 'math' | 'english' | 'lab' | 'quran' | 'play';
export type MotifId = 'grid' | 'bubbles' | 'hex' | 'stars' | 'confetti' | 'leaf';
```
with
```ts
export type CornerId = 'math' | 'english' | 'lab' | 'quran' | 'play' | 'arts';
export type MotifId = 'grid' | 'bubbles' | 'hex' | 'stars' | 'confetti' | 'leaf' | 'staff';
```

Replace the end of the `play` row and the table's closing
```ts
    light: light('#BE185D', '#BE185D', '#FAEFF4', '#F6DFE8'),
    dark: dark('#9D174D', '#F9A8D4', '#331222', '#4A1A33'),
  },
};
```
with
```ts
    light: light('#BE185D', '#BE185D', '#FAEFF4', '#F6DFE8'),
    dark: dark('#9D174D', '#F9A8D4', '#331222', '#4A1A33'),
  },
  // The creative-arts subject's own catalog colour (#A21CAF), deepened for white text. The music room is its
  // first room (docs/superpowers/specs/2026-12-04-music-room-design.md); every pair is measured by cornerTheme.test.ts.
  arts: {
    id: 'arts', route: '/curriculum/arts', icon: 'musical-notes-outline', drawing: 'music', motif: 'staff', motifOpacity: 0.14, glyph: '♪',
    light: light('#86198F', '#A21CAF', '#FAF0FB', '#F5E1F7'),
    dark: dark('#86198F', '#F0ABFC', '#341238', '#4A1A52'),
  },
};
```

Replace `export const CORNER_IDS = ['math', 'english', 'lab', 'quran', 'play'] as const satisfies readonly CornerId[];` with `export const CORNER_IDS = ['math', 'english', 'lab', 'quran', 'play', 'arts'] as const satisfies readonly CornerId[];`.

In `artifacts/mobile/constants/glyphs.ts`, insert directly before the `  today: {` entry:

```ts
  music: {
    parts: [
      { el: 'circle', role: 'tinted', cx: 6.5, cy: 17.5, r: 2.8 },
      { el: 'circle', role: 'tinted', cx: 15.5, cy: 15.5, r: 2.8 },
      { el: 'path', d: 'M9.3 17.5V6.2l9-2v11.3' },
      { el: 'path', d: 'M9.3 9.6l9-2' },
    ],
  },
```

In `artifacts/mobile/components/corners/CornerMotif.tsx`, insert directly before the `  leaf: id => (` entry:

```tsx
  // Five-line staves tiled across the band with a few noteheads: the arts corner.
  staff: id => (
    <>
      <Defs>
        <Pattern id={id} width={420} height={170} patternUnits="userSpaceOnUse">
          <G fill="none" stroke="#fff" strokeWidth={1.4}>
            <Path d="M0 30H420M0 38H420M0 46H420M0 54H420M0 62H420" />
            <Path d="M0 110H420M0 118H420M0 126H420M0 134H420M0 142H420" />
          </G>
          <G fill="#fff">
            <Circle cx={60} cy={46} r={5} />
            <Circle cx={140} cy={38} r={5} />
            <Circle cx={250} cy={54} r={5} />
            <Circle cx={340} cy={30} r={5} />
            <Circle cx={90} cy={126} r={5} />
            <Circle cx={200} cy={118} r={5} />
            <Circle cx={300} cy={142} r={5} />
          </G>
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </>
  ),
```

Also update the first docstring paragraph of `glyphs.ts` only if it says "twenty drawings": change to "twenty-one drawings" and add "and the music note (the arts corner)". (Comment only.)

- [ ] **Step 4: Add the layout and a placeholder hub**

`artifacts/mobile/app/curriculum/arts/_layout.tsx`:

```tsx
import { Stack } from 'expo-router';
import { CornerThemeProvider } from '@/context/CornerTheme';

/** Every screen under /curriculum/arts takes the arts corner's hue (constants/corners.ts). */
export default function ArtsCornerLayout() {
  return (
    <CornerThemeProvider corner="arts">
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </CornerThemeProvider>
  );
}
```

`artifacts/mobile/app/curriculum/arts/index.tsx` (placeholder; Task 8 replaces it). It must already satisfy `cornerTheme.test.ts`'s "every corner hub card is a lifted surface that gives when pressed", which greps for `<PressableScale` and `useSurface(`:

```tsx
import React from 'react';
import { Text } from 'react-native';
import { useLanguage } from '@/context/LanguageContext';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';

export default function MusicRoomPlaceholder() {
  const surface = useSurface();
  const { isRTL } = useLanguage();
  return (
    <CornerFrame title="Music" subtitle="">
      <PressableScale style={[surface, { padding: 16 }]}>
        <Text style={{ textAlign: isRTL ? 'right' : 'left' }}>Music room</Text>
      </PressableScale>
    </CornerFrame>
  );
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run the Step 2 command. Expected: PASS. In particular `cornerTheme.test.ts` now measures the `arts` pairs (light and dark, band stops), checks the layout mounts `<CornerThemeProvider corner="arts"`, and checks no file in the corner imports the global `palette`; `glyphs.test.ts` checks `music` is two-tone, on the 24 grid, and drawn by the `arts` corner.

- [ ] **Step 6: Typecheck**

Run: `pnpm run typecheck` (root). Expected: no errors. A `Record<MotifId, …>` or `Record<CornerId, …>` elsewhere that now lacks `staff` / `arts` is reported here; fix each by adding the entry (do not cast).

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/constants/corners.ts artifacts/mobile/constants/glyphs.ts artifacts/mobile/components/corners/CornerMotif.tsx artifacts/mobile/app/curriculum/arts/_layout.tsx artifacts/mobile/app/curriculum/arts/index.tsx artifacts/mobile/services/__tests__/cornerTheme.test.ts artifacts/mobile/services/__tests__/glyphs.test.ts
git diff --cached --stat
git commit -m "feat(arts): the arts corner shell: colours, staff motif, music drawing, layout"
```

---

### Task 6: Strings, progress storage and the beat hook

**Files:**
- Modify: `artifacts/mobile/services/i18n.ts` (both the `ar` and the `en` block)
- Create: `artifacts/mobile/services/musicProgressStorage.ts`, `artifacts/mobile/hooks/useMusicProgress.ts`, `artifacts/mobile/hooks/useBeatPulse.ts`

**Interfaces:**
- Consumes: `parseProgress`, `musicProgressKey`, `recordStars`, `withLatency`, `EMPTY_PROGRESS`, `MusicProgress` (Task 3); `Stars` (Task 3); `useAuth` (existing).
- Produces: translation keys (below); `loadMusicProgress(accountId) → { progress, writable }`, `saveMusicProgress(accountId, progress)`; `useMusicProgress() → { progress, ready, record(activityId, stars), setLatency(ms) }`; `useBeatPulse(startedAt, beatMs, beats) → number`.

- [ ] **Step 1: Add the Arabic strings**

In `artifacts/mobile/services/i18n.ts`, in the **`ar`** block, directly after the line `    labEntryHint: 'قوانين ونماذج تفاعلية للحصة',` insert (use the Edit tool; that line is unique):

```ts
    musicTitle: 'غرفة الموسيقى',
    musicIntro: 'تدرّب على الإيقاع والمقاييس مع دروس كتاب التربية الفنية والموسيقية والمسرحية',
    musicEntryHint: 'استمع إلى الإيقاع وانقره وتعلّم قراءته',
    musicGradesNote: 'الدروس المتاحة الآن للصفين الرابع والخامس، وستُضاف بقية الصفوف تباعًا.',
    musicListen: 'استمع',
    musicYourTurn: 'جرّب أنت',
    musicTapHere: 'انقر هنا مع الإيقاع',
    musicMeterPrompt: 'استمع، ثم اختر عدد النبضات في المقياس الواحد',
    musicReadPrompt: 'استمع، ثم اختر الإيقاع الذي سمعته',
    musicEchoPrompt: 'استمع إلى الإيقاع، ثم اضغط «جرّب أنت» وانقره بعد العدّ التمهيدي',
    musicRhythmImage: 'نوتة الإيقاع',
    musicChoiceN: (n: number) => `الإيقاع رقم ${n}`,
    musicBeatsWord: 'نبضات',
    musicTryAgain: 'حاول مرة أخرى',
    musicCorrect: 'أحسنت!',
    musicNoSound: 'تعذّر تشغيل الصوت. تأكد من رفع الصوت وحاول مرة أخرى.',
    musicHits: (hits: number, total: number) => `أصبت ${hits} من ${total}`,
    musicNext: 'التالي',
    musicLessonDone: 'أنهيت أنشطة هذا الدرس',
    musicBackToLessons: 'العودة إلى الدروس',
    musicEmpty: 'لا توجد أنشطة لهذا الدرس بعد.',
    musicActivityN: (n: number, total: number) => `النشاط ${n} من ${total}`,
    musicLessonStars: (earned: number, possible: number) => `${earned} من ${possible} نجوم`,
    musicCalibrateTitle: 'لنضبط جهازك أولًا',
    musicCalibrateBody: 'ستسمع ست نقرات. انقر مع كل نقرة حتى نعرف مدى سرعة استجابة جهازك. نفعل ذلك مرة واحدة فقط.',
    musicCalibrateStart: 'ابدأ',
    musicCalibrateRetry: 'لم نتمكن من القياس. انقر مع كل نقرة وحاول مرة أخرى.',
    whatsNewMusicTitle: 'غرفة الموسيقى',
    whatsNewMusicBody: 'ركن جديد في المكتبة: استمع إلى الإيقاعات وانقرها، واختر نوتتها الصحيحة، وتعرّف إلى المقاييس. الدروس الآن للصفين الرابع والخامس.',
```

- [ ] **Step 2: Add the English strings**

In the **`en`** block, directly after the line `    labEntryHint: 'Interactive laws and models for class',` insert:

```ts
    musicTitle: 'Music Room',
    musicIntro: 'Practise rhythm and meter with the lessons of the Art, Music and Drama book',
    musicEntryHint: 'Listen to rhythms, tap them and learn to read them',
    musicGradesNote: 'Lessons are available for Grades 4 and 5 for now; more grades are coming.',
    musicListen: 'Listen',
    musicYourTurn: 'Your turn',
    musicTapHere: 'Tap here to the rhythm',
    musicMeterPrompt: 'Listen, then pick how many beats are in one bar',
    musicReadPrompt: 'Listen, then pick the rhythm you heard',
    musicEchoPrompt: 'Listen to the rhythm, then press «Your turn» and tap it after the count-in',
    musicRhythmImage: 'Rhythm notation',
    musicChoiceN: (n: number) => `Rhythm ${n}`,
    musicBeatsWord: 'beats',
    musicTryAgain: 'Try again',
    musicCorrect: 'Well done!',
    musicNoSound: 'The sound could not play. Check the volume and try again.',
    musicHits: (hits: number, total: number) => `You got ${hits} of ${total}`,
    musicNext: 'Next',
    musicLessonDone: 'You finished this lesson’s activities',
    musicBackToLessons: 'Back to lessons',
    musicEmpty: 'This lesson has no activities yet.',
    musicActivityN: (n: number, total: number) => `Activity ${n} of ${total}`,
    musicLessonStars: (earned: number, possible: number) => `${earned} of ${possible} stars`,
    musicCalibrateTitle: 'Let’s set up your device first',
    musicCalibrateBody: 'You will hear six clicks. Tap along with each one so we know how quickly your device responds. We only do this once.',
    musicCalibrateStart: 'Start',
    musicCalibrateRetry: 'We could not measure that. Tap with every click and try again.',
    whatsNewMusicTitle: 'The Music Room',
    whatsNewMusicBody: 'A new corner in the Library: listen to rhythms and tap them back, pick the right notation, and learn meters. Lessons are for Grades 4 and 5 for now.',
```

- [ ] **Step 3: Run the translation tests**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/i18n.test.ts services/__tests__/i18nTerminology.test.ts`
Expected: PASS (same keys in both languages; function keys are functions in both). Then `git diff --stat artifacts/mobile/services/i18n.ts` must show insertions only (no `Bin` line).

- [ ] **Step 4: Write the storage, the progress hook and the beat hook**

`artifacts/mobile/services/musicProgressStorage.ts`:

```ts
/**
 * AsyncStorage I/O for the music room's progress. The pure half — keys,
 * parsing, "a lower score never replaces a higher one" — is `music/progress.ts`
 * (the file `node --test` can load); this only reads and writes.
 *
 * A store that cannot be read is NOT «done»: `load` says `writable: false`,
 * the screen shows no stars, and `save` refuses, so a failed read can never be
 * written back over what the device really holds.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EMPTY_PROGRESS, musicProgressKey, parseProgress, type MusicProgress } from './music/progress.ts';

export type LoadedProgress = { progress: MusicProgress; writable: boolean };

export async function loadMusicProgress(accountId: string): Promise<LoadedProgress> {
  try {
    const parsed = parseProgress(await AsyncStorage.getItem(musicProgressKey(accountId)));
    return parsed === 'unreadable' ? { progress: EMPTY_PROGRESS, writable: false } : { progress: parsed, writable: true };
  } catch {
    return { progress: EMPTY_PROGRESS, writable: false };
  }
}

export async function saveMusicProgress(accountId: string, progress: MusicProgress): Promise<void> {
  try {
    await AsyncStorage.setItem(musicProgressKey(accountId), JSON.stringify(progress));
  } catch {
    // Best-effort: the worst a failed write does is lose a star on this device.
  }
}
```

`artifacts/mobile/hooks/useMusicProgress.ts`:

```ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { loadMusicProgress, saveMusicProgress } from '@/services/musicProgressStorage';
import { EMPTY_PROGRESS, recordStars, withLatency, type MusicProgress } from '@/services/music/progress';
import type { Stars } from '@/services/music/taps';

/** The signed-in account's progress, and the two ways to change it. `ready` is false until the store has been read. */
export function useMusicProgress() {
  const { user } = useAuth();
  const accountId = user?.id ?? 'device';
  const [progress, setProgress] = useState<MusicProgress>(EMPTY_PROGRESS);
  const [ready, setReady] = useState(false);
  const writable = useRef(false);
  const latest = useRef<MusicProgress>(EMPTY_PROGRESS);

  useEffect(() => {
    let alive = true;
    setReady(false);
    void loadMusicProgress(accountId).then(loaded => {
      if (!alive) return;
      writable.current = loaded.writable;
      latest.current = loaded.progress;
      setProgress(loaded.progress);
      setReady(true);
    });
    return () => { alive = false; };
  }, [accountId]);

  const commit = useCallback((next: MusicProgress) => {
    latest.current = next;
    setProgress(next);
    if (writable.current) void saveMusicProgress(accountId, next);
  }, [accountId]);

  const record = useCallback((activityId: string, stars: Stars) => commit(recordStars(latest.current, activityId, stars)), [commit]);
  const setLatency = useCallback((ms: number) => commit(withLatency(latest.current, ms)), [commit]);

  return { progress, ready, record, setLatency };
}
```

`artifacts/mobile/hooks/useBeatPulse.ts`:

```ts
import { useEffect, useState } from 'react';

/**
 * Which beat is sounding, for the visual twin of every sound (a student who
 * cannot hear, or is in a silent room, still sees the beat). `startedAt` is the
 * `performance.now()` that `playEvents` returned, or null when nothing plays.
 * Returns -1 outside the phrase.
 */
export function useBeatPulse(startedAt: number | null, beatMs: number, beats: number): number {
  const [beat, setBeat] = useState(-1);
  useEffect(() => {
    if (startedAt === null) {
      setBeat(-1);
      return;
    }
    const id = setInterval(() => {
      const i = Math.floor((performance.now() - startedAt) / beatMs);
      setBeat(i >= 0 && i < beats ? i : -1);
    }, 30);
    return () => clearInterval(id);
  }, [startedAt, beatMs, beats]);
  return beat;
}
```

- [ ] **Step 5: Typecheck and commit**

Run: `pnpm run typecheck` — Expected: no errors (`TranslationKey` is `keyof typeof translations.en`, so the keys are checked wherever `t('music…')` is used in Task 7/8).

```bash
git add artifacts/mobile/services/i18n.ts artifacts/mobile/services/musicProgressStorage.ts artifacts/mobile/hooks/useMusicProgress.ts artifacts/mobile/hooks/useBeatPulse.ts
git diff --cached --stat
git commit -m "feat(music): strings, device-only progress storage and the beat hook"
```

---

### Task 7: Notation and the three activity views

**Files:**
- Create: `artifacts/mobile/components/music/BarNotation.tsx`, `BeatDots.tsx`, `CalibrateView.tsx`, `MeterIdView.tsx`, `RhythmReadView.tsx`, `RhythmEchoView.tsx`

**Interfaces:**
- Consumes: Task 1 (`Bar`, `TimeSig`, `RhythmEvent`, `UNITS`, the three activity types); Task 2 (`rhythmPhrase`, `clickPhrase`, `meterPhrase`, `beatMs`); Task 3 (`scoreTaps`, `toleranceFor`, `starsFor`, `starsForAttempts`, `calibrationOffset`, `Stars`, `TapScore`); Task 4 (`playEvents`, `stopClip`, `ActionButton`, `TapPad`); Task 6 (`useBeatPulse`, the `music*` keys).
- Produces: `BarNotation({ bar, sig, active?, label })`; `BeatDots({ beats, active, group? })`; `CalibrateView({ onDone(latencyMs) })`; `MeterIdView({ activity, onDone(stars) })`; `RhythmReadView({ activity, onDone(stars) })`; `RhythmEchoView({ activity, latencyMs: number | undefined, onCalibrated(ms), onDone(stars) })`.

These are UI files with no `node --test` coverage: the cases that can be tested (scoring, phrases, content) already are, in Tasks 1–3. Their check is the typecheck here and the browser pass in Task 9.

- [ ] **Step 1: Write the notation and the dots**

`artifacts/mobile/components/music/BarNotation.tsx`:

```tsx
/**
 * One bar of rhythm on a single-line staff, with its time signature. Vector
 * only (react-native-svg). Music is not mirrored: the bar always reads left to
 * right, in an RTL screen too. Positions are proportional to duration, so a
 * half note takes twice the room of a quarter.
 *
 * Quarter, half, whole, eighth and sixteenth notes; quarter, half and whole
 * rests, and eighth/sixteenth rests as a simple stroke and dot. Check it
 * against the book's own page (the library's book pictures) before shipping.
 */
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { UNITS, type Bar, type RhythmEvent, type TimeSig } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';

const UNIT_W = 16;
const PAD_L = 36;
const PAD_R = 10;
const H = 84;
const LINE = 54;

function Symbol({ e, cx, ink }: { e: RhythmEvent; cx: number; ink: string }) {
  if (e.rest) {
    switch (e.value) {
      case 'half':
        return <Rect x={cx - 7} y={LINE - 5} width={14} height={5} fill={ink} />;
      case 'whole':
        return <Rect x={cx - 7} y={LINE} width={14} height={5} fill={ink} />;
      case 'quarter':
        return <Path d={`M${cx - 3} ${LINE - 18} l7 8 l-6 7 l7 8 q-7 1 -4 8`} fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />;
      default:
        return (
          <>
            <Path d={`M${cx + 4} ${LINE - 14} l-8 22`} stroke={ink} strokeWidth={2} strokeLinecap="round" />
            <Circle cx={cx - 2} cy={LINE - 8} r={2.4} fill={ink} />
            {e.value === 'sixteenth' ? <Circle cx={cx - 4} cy={LINE - 1} r={2.4} fill={ink} /> : null}
          </>
        );
    }
  }
  const hollow = e.value === 'half' || e.value === 'whole';
  const stem = e.value !== 'whole';
  const sx = cx + 5.4;
  return (
    <>
      <Ellipse
        cx={cx}
        cy={LINE}
        rx={e.value === 'whole' ? 7.5 : 5.8}
        ry={4.2}
        transform={`rotate(-20 ${cx} ${LINE})`}
        fill={hollow ? 'none' : ink}
        stroke={ink}
        strokeWidth={1.8}
      />
      {stem ? <Line x1={sx} y1={LINE - 1} x2={sx} y2={LINE - 32} stroke={ink} strokeWidth={1.8} strokeLinecap="round" /> : null}
      {e.value === 'eighth' || e.value === 'sixteenth' ? <Path d={`M${sx} ${LINE - 32} q11 5 8 17`} fill="none" stroke={ink} strokeWidth={1.8} strokeLinecap="round" /> : null}
      {e.value === 'sixteenth' ? <Path d={`M${sx} ${LINE - 25} q11 5 8 17`} fill="none" stroke={ink} strokeWidth={1.8} strokeLinecap="round" /> : null}
    </>
  );
}

export function BarNotation({ bar, sig, active = -1, label }: { bar: Bar; sig: TimeSig; active?: number; label: string }) {
  const colors = useColors();
  const ink = colors.foreground;
  const total = bar.reduce((n, e) => n + UNITS[e.value], 0);
  const W = PAD_L + total * UNIT_W + PAD_R;
  let at = 0;
  const symbols = bar.map((e, i) => {
    const cx = PAD_L + at * UNIT_W + 9;
    at += UNITS[e.value];
    return (
      <React.Fragment key={i}>
        {i === active ? <Rect x={cx - 12} y={8} width={26} height={H - 16} rx={8} fill={colors.selected} /> : null}
        <Symbol e={e} cx={cx} ink={ink} />
      </React.Fragment>
    );
  });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: '100%', maxWidth: 420, alignSelf: 'center', direction: 'ltr' }}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ aspectRatio: W / H }}>
        <Line x1={PAD_L - 6} y1={LINE} x2={W - 4} y2={LINE} stroke={ink} strokeWidth={1.4} />
        <Line x1={PAD_L - 6} y1={LINE - 16} x2={PAD_L - 6} y2={LINE + 16} stroke={ink} strokeWidth={1.4} />
        <Line x1={W - 4} y1={LINE - 16} x2={W - 4} y2={LINE + 16} stroke={ink} strokeWidth={1.4} />
        <SvgText x={18} y={LINE - 4} fontSize={22} fontWeight="700" textAnchor="middle" fill={ink}>{String(sig.beats)}</SvgText>
        <SvgText x={18} y={LINE + 19} fontSize={22} fontWeight="700" textAnchor="middle" fill={ink}>{String(sig.unit)}</SvgText>
        {symbols}
      </Svg>
    </View>
  );
}
```

`artifacts/mobile/components/music/BeatDots.tsx`:

```tsx
import React from 'react';
import { View } from 'react-native';
import { useColors } from '@/hooks/useColors';

/**
 * One dot per beat; the sounding one is filled. `group` leaves a wider gap
 * after every `group` dots, so two bars of three read as two bars. Colour only —
 * nothing scales, so reduced motion needs no case.
 */
export function BeatDots({ beats, active, group }: { beats: number; active: number; group?: number }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', paddingVertical: 8 }} accessibilityElementsHidden aria-hidden>
      {Array.from({ length: beats }, (_, i) => (
        <View
          key={i}
          style={{
            width: 18,
            height: 18,
            borderRadius: 9,
            borderWidth: 2,
            borderColor: colors.primary,
            backgroundColor: i === active ? colors.primary : 'transparent',
            marginHorizontal: 5,
            marginEnd: group && i % group === group - 1 && i < beats - 1 ? 18 : 5,
          }}
        />
      ))}
    </View>
  );
}
```

- [ ] **Step 2: Write the three views and the calibration step**

`artifacts/mobile/components/music/MeterIdView.tsx`:

```tsx
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import type { MeterIdActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useBeatPulse } from '@/hooks/useBeatPulse';
import { beatMs, meterPhrase } from '@/services/music/phrases';
import { playEvents } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BeatDots } from './BeatDots';

const CHOICES = [2, 3, 4] as const;

/** Hear two bars with the first beat of each accented, then say how many beats a bar has. */
export function MeterIdView({ activity, onDone }: { activity: MeterIdActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [heard, setHeard] = useState(false);
  const [noSound, setNoSound] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const beat = useBeatPulse(startedAt, beatMs(activity.tempo), activity.beats * 2);

  const listen = async () => {
    const t0 = await playEvents(meterPhrase(activity.beats, 2, activity.tempo).events);
    setNoSound(t0 === null);
    if (t0 !== null) {
      setHeard(true);
      setStartedAt(t0);
    }
  };
  const pick = (n: number) => {
    if (solved) return;
    const next = attempts + 1;
    setAttempts(next);
    if (n === activity.beats) {
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, n]);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 16, textAlign: 'center' }}>{t('musicMeterPrompt')}</Text>
      <BeatDots beats={activity.beats * 2} active={beat} group={activity.beats} />
      <ActionButton label={t('musicListen')} onPress={() => void listen()} />
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        {CHOICES.map(n => (
          <ActionButton key={n} label={`${n} ${t('musicBeatsWord')}`} outline={!solved || n !== activity.beats} disabled={!heard || wrong.includes(n) || (solved && n !== activity.beats)} onPress={() => pick(n)} />
        ))}
      </View>
      {wrong.length > 0 && !solved ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicTryAgain')}</Text> : null}
      {solved ? <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', textAlign: 'center' }}>{t('musicCorrect')}</Text> : null}
    </View>
  );
}
```

`artifacts/mobile/components/music/RhythmReadView.tsx`:

```tsx
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { RhythmReadActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { rhythmPhrase } from '@/services/music/phrases';
import { playEvents } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BarNotation } from './BarNotation';

/** Hear a bar, then pick which of the written bars it was. The order is shuffled on every open: the data keeps the answer wherever the author put it. */
export function RhythmReadView({ activity, onDone }: { activity: RhythmReadActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const order = useMemo(() => {
    const idx = activity.choices.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j]!, idx[i]!];
    }
    return idx;
  }, [activity]);
  const [heard, setHeard] = useState(false);
  const [noSound, setNoSound] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);

  const listen = async () => {
    const t0 = await playEvents(rhythmPhrase(activity.choices[activity.answer]!, activity.tempo).events);
    setNoSound(t0 === null);
    if (t0 !== null) setHeard(true);
  };
  const pick = (choice: number) => {
    if (solved || !heard) return;
    const next = attempts + 1;
    setAttempts(next);
    if (choice === activity.answer) {
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, choice]);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 16, textAlign: 'center' }}>{t('musicReadPrompt')}</Text>
      <ActionButton label={t('musicListen')} onPress={() => void listen()} />
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      <View style={{ gap: 10 }}>
        {order.map((choice, position) => {
          const isRight = solved && choice === activity.answer;
          const isWrong = wrong.includes(choice);
          return (
            <Pressable
              key={choice}
              onPress={() => pick(choice)}
              disabled={!heard || isWrong || solved}
              accessibilityRole="button"
              accessibilityLabel={t('musicChoiceN', position + 1)}
              style={{
                padding: 10,
                borderRadius: 14,
                borderWidth: 2,
                borderColor: isRight ? colors.primary : colors.border,
                backgroundColor: isRight ? colors.selected : colors.card,
                opacity: isWrong ? 0.35 : heard ? 1 : 0.6,
              }}
            >
              <BarNotation bar={activity.choices[choice]!} sig={activity.sig} label={t('musicChoiceN', position + 1)} />
            </Pressable>
          );
        })}
      </View>
      {wrong.length > 0 && !solved ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicTryAgain')}</Text> : null}
      {solved ? <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', textAlign: 'center' }}>{t('musicCorrect')}</Text> : null}
    </View>
  );
}
```

`artifacts/mobile/components/music/CalibrateView.tsx`:

```tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useBeatPulse } from '@/hooks/useBeatPulse';
import { beatMs, clickPhrase } from '@/services/music/phrases';
import { playEvents, stopClip } from '@/services/music/playClip';
import { calibrationOffset } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BeatDots } from './BeatDots';
import { TapPad } from './TapPad';

const CLICKS = 6;
const TEMPO = 80;

/** Once per device: tap along with six clicks, so the room knows how late this phone's taps arrive against its sound. */
export function CalibrateView({ onDone }: { onDone: (latencyMs: number) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const clicks = useMemo(() => clickPhrase(CLICKS, TEMPO), []);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [state, setState] = useState<'idle' | 'running' | 'retry' | 'nosound'>('idle');
  const taps = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beat = useBeatPulse(startedAt, beatMs(TEMPO), CLICKS);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); stopClip(); }, []);

  const run = async () => {
    taps.current = [];
    const t0 = await playEvents(clicks.events);
    if (t0 === null) {
      setState('nosound');
      return;
    }
    setStartedAt(t0);
    setState('running');
    timer.current = setTimeout(() => {
      const offset = calibrationOffset(clicks.onsetsMs, taps.current);
      setStartedAt(null);
      if (offset === null) setState('retry');
      else onDone(Math.round(offset));
    }, clicks.totalMs + 400);
  };

  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 17, textAlign: 'center' }}>{t('musicCalibrateTitle')}</Text>
      <Text style={{ color: colors.mutedForeground, textAlign: 'center', lineHeight: 22 }}>{t('musicCalibrateBody')}</Text>
      <BeatDots beats={CLICKS} active={beat} />
      {state === 'running' ? (
        <TapPad label={t('musicTapHere')} onTap={at => { if (startedAt !== null) taps.current.push(at - startedAt); }} />
      ) : (
        <ActionButton label={t('musicCalibrateStart')} onPress={() => void run()} />
      )}
      {state === 'retry' ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicCalibrateRetry')}</Text> : null}
      {state === 'nosound' ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
    </View>
  );
}
```

`artifacts/mobile/components/music/RhythmEchoView.tsx`:

```tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { RhythmEchoActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useBeatPulse } from '@/hooks/useBeatPulse';
import { beatMs, clickPhrase, rhythmPhrase } from '@/services/music/phrases';
import { playEvents, stopClip } from '@/services/music/playClip';
import { scoreTaps, starsFor, toleranceFor, type Stars, type TapScore } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BarNotation } from './BarNotation';
import { BeatDots } from './BeatDots';
import { CalibrateView } from './CalibrateView';
import { TapPad } from './TapPad';

/** Taps this long before the first expected onset are the child tapping along with the count-in, not answering. */
const COUNT_IN_SLACK_MS = 200;

/**
 * Hear the rhythm, then tap it back after a count-in. Taps are measured from the
 * moment the count-in's `play()` was called and the device's calibrated latency
 * is subtracted; they are never compared with an audio-position callback.
 */
export function RhythmEchoView({
  activity,
  latencyMs,
  onCalibrated,
  onDone,
}: {
  activity: RhythmEchoActivity;
  latencyMs: number | undefined;
  onCalibrated: (latencyMs: number) => void;
  onDone: (stars: Stars) => void;
}) {
  const colors = useColors();
  const { t } = useLanguage();
  const phrase = useMemo(() => rhythmPhrase(activity.bar, activity.tempo), [activity]);
  const countIn = useMemo(() => clickPhrase(activity.sig.beats, activity.tempo), [activity]);
  const [capturing, setCapturing] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [noSound, setNoSound] = useState(false);
  const [result, setResult] = useState<{ score: TapScore; stars: Stars } | null>(null);
  const taps = useRef<number[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beats = activity.sig.beats;
  const beat = useBeatPulse(startedAt, beatMs(activity.tempo), capturing ? beats * 2 : beats);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); stopClip(); }, []);

  if (latencyMs === undefined) return <CalibrateView onDone={onCalibrated} />;

  const listen = async () => {
    const t0 = await playEvents(phrase.events);
    setNoSound(t0 === null);
    setStartedAt(t0);
  };

  const finish = () => {
    const expected = phrase.onsetsMs.map(o => countIn.totalMs + o);
    const tolerance = toleranceFor(expected);
    const adjusted = taps.current.map(x => x - latencyMs).filter(x => x >= countIn.totalMs - COUNT_IN_SLACK_MS);
    const score = scoreTaps(expected, adjusted, tolerance);
    const stars = starsFor(score, tolerance);
    setCapturing(false);
    setStartedAt(null);
    setResult({ score, stars });
    onDone(stars);
  };

  const attempt = async () => {
    taps.current = [];
    setResult(null);
    const t0 = await playEvents(countIn.events);
    if (t0 === null) {
      setNoSound(true);
      return;
    }
    setNoSound(false);
    setStartedAt(t0);
    setCapturing(true);
    timer.current = setTimeout(finish, countIn.totalMs + phrase.totalMs + 500);
  };

  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 16, textAlign: 'center' }}>{t('musicEchoPrompt')}</Text>
      <BarNotation bar={activity.bar} sig={activity.sig} label={t('musicRhythmImage')} />
      <BeatDots beats={capturing ? beats * 2 : beats} active={beat} group={beats} />
      <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <ActionButton label={t('musicListen')} outline disabled={capturing} onPress={() => void listen()} />
        <ActionButton label={t('musicYourTurn')} disabled={capturing} onPress={() => void attempt()} />
      </View>
      {capturing ? <TapPad label={t('musicTapHere')} onTap={at => { if (startedAt !== null) taps.current.push(at - startedAt); }} /> : null}
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      {result ? (
        <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', textAlign: 'center' }}>
          {t('musicHits', result.score.hits, result.score.total)}
        </Text>
      ) : null}
    </View>
  );
}
```

- [ ] **Step 3: Typecheck**

Run: `pnpm run typecheck`
Expected: no errors. If `direction: 'ltr'` in `BarNotation`'s `View` style is rejected, use `style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}` and add `dir="ltr"` as a prop instead (react-native-web honours it; native ignores it, and the bar is drawn in absolute SVG coordinates so it is never mirrored either way).

- [ ] **Step 4: Run the corner-theme guard**

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts`
Expected: PASS. (It scans `app/curriculum/arts/`; `components/music/` is not scanned, but the same rule applies there: these files use `useColors()` only.)

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/music
git diff --cached --stat
git commit -m "feat(music): notation, beat dots and the rhythm and meter activity views"
```

---

### Task 8: The hub, the runner, the library tile and «ما الجديد»

**Files:**
- Replace: `artifacts/mobile/app/curriculum/arts/index.tsx`
- Create: `artifacts/mobile/app/curriculum/arts/[lessonId].tsx`
- Modify: `artifacts/mobile/app/curriculum/resources.tsx`, `artifacts/mobile/services/whatsNew.ts`

**Interfaces:**
- Consumes: everything above; `MUSIC_LESSONS`, `activitiesForLesson`; `lessonStars`; `getLessonById` from `services/knowledgeBase.ts` (existing).
- Produces: routes `/curriculum/arts` and `/curriculum/arts/<lessonId>`; a library tile; a «ما الجديد» entry.

- [ ] **Step 1: Write the hub**

Replace the whole of `artifacts/mobile/app/curriculum/arts/index.tsx` with:

```tsx
/**
 * The arts corner's front door: today the music room (docs/superpowers/specs/2026-12-04-music-room-design.md).
 * It lists the lessons that have activities, by grade. Student-reachable with no
 * gating change: `/curriculum` is already on the non-teacher allowlist and
 * matches by prefix (routeGating.test.ts).
 */
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MUSIC_LESSONS, type MusicLesson } from '@workspace/curriculum/music';
import { getVisibleGrades } from '@workspace/curriculum';
import { useAuth } from '@/context/AuthContext';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMusicProgress } from '@/hooks/useMusicProgress';
import { getLessonById } from '@/services/knowledgeBase';
import { lessonStars } from '@/services/music/progress';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';

const GRADE_IDS = [...new Set(MUSIC_LESSONS.map(l => l.gradeId))];
const VISIBLE_GRADES = getVisibleGrades();

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      aria-selected={on}
      style={[styles.chip, { backgroundColor: on ? colors.primary : colors.muted }]}
    >
      <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function LessonRow({ lesson, earned, possible }: { lesson: MusicLesson; earned: number; possible: number }) {
  const colors = useColors();
  const surface = useSurface();
  const { lang, isRTL, t } = useLanguage();
  const kb = getLessonById(lesson.lessonId);
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('musicTitle');
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/curriculum/arts/${lesson.lessonId}` as never);
      }}
      accessibilityRole="button"
      style={[styles.row, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
        <Ionicons name="musical-notes-outline" size={24} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 15, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
          {t('musicLessonStars', earned, possible)}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </PressableScale>
  );
}

export default function MusicRoomScreen() {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const { user } = useAuth();
  const { progress, ready } = useMusicProgress();
  const mine = GRADE_IDS.find(id => user?.gradeIds?.includes(id));
  const [picked, setPicked] = useState<string | null>(null);
  const gradeId = picked ?? mine ?? GRADE_IDS[0]!;
  const gradeName = (id: string) => {
    const g = VISIBLE_GRADES.find(x => x.id === id);
    return g ? (lang === 'ar' ? g.nameAr : g.name) : id;
  };
  const shown = MUSIC_LESSONS.filter(l => l.gradeId === gradeId);

  return (
    <CornerFrame title={t('musicTitle')} subtitle={t('musicIntro')}>
      <View style={[styles.chips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {GRADE_IDS.map(id => (
          <Chip key={id} label={gradeName(id)} on={gradeId === id} onPress={() => setPicked(id)} />
        ))}
      </View>
      <Text style={{ color: colors.mutedForeground, fontSize: 12, paddingHorizontal: 16, paddingTop: 8, textAlign: isRTL ? 'right' : 'left' }}>
        {t('musicGradesNote')}
      </Text>
      <CornerGrid>
        {shown.map(lesson => {
          const { earned, possible } = ready ? lessonStars(progress, lesson.activityIds) : { earned: 0, possible: lesson.activityIds.length * 3 };
          return <LessonRow key={lesson.lessonId} lesson={lesson} earned={earned} possible={possible} />;
        })}
      </CornerGrid>
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  chips: { flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  row: { flexGrow: 1, alignItems: 'center', gap: 12, padding: 14 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
```

- [ ] **Step 2: Write the lesson runner**

`artifacts/mobile/app/curriculum/arts/[lessonId].tsx`:

```tsx
/**
 * One lesson's activities, one after another. Each activity reports its stars
 * once it is done; the best is kept (`recordStars`) and a lower score on a
 * retry never replaces it. «التالي» appears only after the activity is done.
 */
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { activitiesForLesson } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useMusicProgress } from '@/hooks/useMusicProgress';
import { getLessonById } from '@/services/knowledgeBase';
import type { Stars } from '@/services/music/taps';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { ActionButton } from '@/components/music/ActionButton';
import { MeterIdView } from '@/components/music/MeterIdView';
import { RhythmEchoView } from '@/components/music/RhythmEchoView';
import { RhythmReadView } from '@/components/music/RhythmReadView';

export default function MusicLessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { progress, record, setLatency } = useMusicProgress();
  const activities = useMemo(() => activitiesForLesson(String(lessonId)), [lessonId]);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const kb = getLessonById(String(lessonId));
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('musicTitle');
  const back = () => router.replace('/curriculum/arts' as never);
  const activity = activities[index];
  const finished = index >= activities.length;
  const onDone = (stars: Stars) => {
    if (activity) record(activity.id, stars);
    setDone(true);
  };

  return (
    <CornerFrame title={title} subtitle={t('musicTitle')} onBack={back}>
      <View style={{ padding: 16, gap: 16 }}>
        {activities.length === 0 ? (
          <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicEmpty')}</Text>
        ) : finished ? (
          <View style={{ gap: 14, alignItems: 'center' }}>
            <Ionicons name="checkmark-circle" size={48} color={colors.primary} />
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: 18 }}>{t('musicLessonDone')}</Text>
            <ActionButton label={t('musicBackToLessons')} onPress={back} />
          </View>
        ) : (
          <>
            <Text style={{ color: colors.mutedForeground, textAlign: 'center', fontSize: 12 }}>{t('musicActivityN', index + 1, activities.length)}</Text>
            <View key={activity!.id}>
              {activity!.kind === 'meter-id' ? <MeterIdView activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'rhythm-read' ? <RhythmReadView activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'rhythm-echo' ? (
                <RhythmEchoView activity={activity!} latencyMs={progress.latencyMs} onCalibrated={setLatency} onDone={onDone} />
              ) : null}
            </View>
            {done ? (
              <ActionButton
                label={t('musicNext')}
                onPress={() => {
                  setIndex(i => i + 1);
                  setDone(false);
                }}
              />
            ) : null}
          </>
        )}
      </View>
    </CornerFrame>
  );
}
```

- [ ] **Step 3: Add the library tile**

In `artifacts/mobile/app/curriculum/resources.tsx`, directly after the Quran tile block

```tsx
    ...(quranCornerVisible(QURAN_CORNER_RELEASED, __DEV__)
      ? [{
          key: 'quran', icon: 'book-outline' as const, title: t('quranTitle'), desc: t('quranEntryHint'), ...cornerTile('quran'),
          go: () => router.push('/curriculum/quran' as never),
        }]
      : []),
```
add
```tsx
    {
      key: 'arts', icon: 'musical-notes-outline' as const, title: t('musicTitle'), desc: t('musicEntryHint'), ...cornerTile('arts'),
      go: () => router.push('/curriculum/arts' as never),
    },
```

- [ ] **Step 4: Add the «ما الجديد» entry**

In `artifacts/mobile/services/whatsNew.ts`, replace

```ts
export const WHATS_NEW: readonly WhatsNewEntry[] = [
  {
    id: 'lab-grades-and-media',
```
with
```ts
export const WHATS_NEW: readonly WhatsNewEntry[] = [
  {
    id: 'music-room',
    // The day it merges: change this if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-04',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewMusicTitle',
    bodyKey: 'whatsNewMusicBody',
    route: '/curriculum/arts',
  },
  {
    id: 'lab-grades-and-media',
```

- [ ] **Step 5: Typecheck, then the focused suites**

Run: `pnpm run typecheck` — Expected: no errors. Likeliest fixes: `user?.gradeIds` may be typed differently (read how `app/curriculum/lab/index.tsx` passes it to `initialLabGrade` and mirror that); `getLessonById` returns `KBLesson | undefined` with `titleAr` / `titleEn` as the lab screen uses them.

Run: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts services/__tests__/whatsNew.test.ts services/__tests__/routeGating.test.ts services/__tests__/i18n.test.ts`
Expected: PASS. `whatsNew.test.ts` checks the entry's keys exist, its date, and that `/curriculum/arts` is a route every named role may open (the `/curriculum` prefix is on the non-teacher allowlist); `cornerTheme.test.ts` checks the library tile wears the `arts` corner and the hub has `PressableScale` + `useSurface(`.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/app/curriculum/arts/index.tsx "artifacts/mobile/app/curriculum/arts/[lessonId].tsx" artifacts/mobile/app/curriculum/resources.tsx artifacts/mobile/services/whatsNew.ts
git diff --cached --stat
git commit -m "feat(music): the music room hub, the activity runner, a library tile and a what's-new entry"
```

---

### Task 9: Verify the whole thing — suites, browser, and a real phone

**Files:** none (this task changes code only to fix what it finds).

- [ ] **Step 1: Run every suite CI runs**

```bash
pnpm run typecheck
cd lib/curriculum && pnpm test && pnpm run verify && cd ../..
cd artifacts/api-server && pnpm build && pnpm test && cd ../..
cd artifacts/mobile && pnpm test
```
Expected: all PASS. The mobile suite prints nothing for minutes; that is not a hang. If a test outside the music files fails, read it: a hard-coded count of corners, glyphs or motifs elsewhere is the likely cause. Fix the test's list (not the product) only when the list is a roster of corners; otherwise report.

- [ ] **Step 2: Browser pass (Playwright MCP) — phone and desktop, light and dark, Arabic and English**

Start the API and web (`LOCAL_SETUP.md`), sign in as a throwaway teacher and again as a student, then at 390×844 and 1280×800:
- The library shows an arts tile in fuchsia with the staff pattern; it opens `/curriculum/arts`.
- The hub shows grade chips «الصف الرابع» / «الصف الخامس», the grades note, and lesson rows with their real titles (if a row shows only «غرفة الموسيقى», `getLessonById` did not find the lesson: check `isKbLessonVisible` for creative-arts and report).
- Open a Grade 4 «شكل البيضاء» lesson: the bar notation is drawn **left to right** with the time signature at its left in both languages; the notation of `[h, h]` shows two hollow heads with stems.
- «استمع» on a read activity enables the choices; a wrong pick greys that choice; the right pick shows «أحسنت!» and «التالي».
- A meter activity: dots appear in groups of 2/3/4 and light in sequence while listening.
- An echo activity opens on the calibration step the first time and on the notation afterwards.
- Check the console for errors, and take screenshots at `deviceScaleFactor: 2` for the PR.
- Check the notation against the book: open the same lesson's pages in the library's book pictures and compare the note and rest shapes. Fix `BarNotation.tsx` if a symbol is not what the book prints (the rest shapes are the likeliest).

- [ ] **Step 3: GATE — the real-phone checklist (a person with a phone)**

Ask the owner to run the finished room on a real Android phone (and iOS if available) and report, per item: (a) calibration completes; (b) a rhythm-read plays, with two quarter notes clearly two notes; (c) an echo activity: tap it accurately and see 3 stars, then tap badly and see fewer; (d) switch the silent switch on iOS and confirm sound still plays; (e) start Quran audio, then the music: only one plays; (f) with Bluetooth earbuds, calibrate and tap again, and note whether stars still follow accuracy. Tolerance (`toleranceFor`) and the tempos in `activities.ts` are first guesses; adjust them from these reports and re-run the Task 3 tests.

- [ ] **Step 4: Commit any fixes**

```bash
git add <the named files you changed>
git diff --cached --stat
git commit -m "fix(music): <what the verification found>"
```

---

### Task 10: Remove the spike, update the docs, open the PR

**Files:**
- Delete: `artifacts/mobile/app/dev/music-spike.tsx`
- Modify: `CLAUDE.md`, `docs/status-log.md`

- [ ] **Step 1: Remove the throwaway spike**

```bash
git rm artifacts/mobile/app/dev/music-spike.tsx
```
Confirm `grep -rn "music-spike" artifacts/mobile/app` returns nothing.

- [ ] **Step 2: Correct the corner count in `CLAUDE.md`**

In the bullet «A corner's colour lives in one table», replace `all five: math, lab, quran, english, play` with `all six: math, lab, quran, english, play, arts`. Then `grep -n "five corners\|all five" CLAUDE.md STATUS.md docs/team-onboarding.md` and fix any other claim that has stopped being true (edit `STATUS.md` only if a line there is now false).

- [ ] **Step 3: Write the log entry**

Add a section at the **top** of `docs/status-log.md`, directly under its header, titled `## The music room: engine, arts corner and Grade 4-5 rhythm activities — <merge date>`, with: **What changed** (the engine, the corner, the 21 activities across 7 lessons, device-only progress), **What was verified** (list the suites and the browser pass with what each proved; the audio spike's web result; the real-phone checklist items and who ran them), **What was not verified** (anything the phone check did not cover; that the notation matches the book only as far as Task 9 Step 2 compared it; that no activity is checked against the book's own exercises), and **Known limits** (Grade 6 has no music unit; grades 1–3 and 7–10, staff reading, Arabic rhythm cycles, instruments and forms are later slices; usage is counted under `curriculum`; progress does not follow a user to a new device).

- [ ] **Step 4: Final run and commit**

Run the Task 9 Step 1 commands once more. Then:

```bash
git add CLAUDE.md docs/status-log.md
git diff --cached --stat
git commit -m "docs: the music room's write-up; the corner count is six"
git push -u origin claude/gracious-planck-ycr5qu
```
If a draft PR for the branch is already open (#1590), it carries this work; update its description to say it now includes slice 1 (a draft PR the owner can mark ready). Otherwise open one as a **draft**, mirroring the repository's PR template headings. The PR body must say: no schema, API or native change; the «ما الجديد» entry is included; what the phone checklist covered.
