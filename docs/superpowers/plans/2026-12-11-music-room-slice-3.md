# Music Room Slice 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add 18 hand-written music activities (staff reading, delayed stress, two-line rhythm reading) for three Grade 4–5 lessons of the arts corner's music room.

**Architecture:** Content and pure rules live in `lib/curriculum/src/music/` (a staff table, a stress rule, three new activity kinds, a validator test). Pure sound and layout helpers live in `artifacts/mobile/services/music/`. Three React views in `artifacts/mobile/components/music/` draw and run them; the existing lesson runner and hub pick them up. No schema, API, native module or env key.

**Tech Stack:** TypeScript, Expo / React Native (+ web), react-native-svg, `node --test` with type stripping.

**Spec:** `docs/superpowers/specs/2026-12-11-music-room-slice-3-design.md` (read it; it also names slices 1 and 2).

## Global Constraints

- Every key is hand-written and checked by code; no model-generated content.
- A child must not be able to answer without the information the lesson teaches; no visible tell in a distractor or card length.
- `onDone` fires once; only the runner records progress; stars are 3 / 2 / 1 by `starsForAttempts`; a wrong choice is disabled, the others stay.
- Corner code takes colours from `useColors()`, never `palette`. Font sizes are `TYPE.*` steps (caption/label 14, body 16, bodyLg 18); no hand-written font size. Ionicons sizes 14/16/20/24. Tap targets at least 44 where a button is a button.
- Music notation never mirrors: wrap it in `direction: 'ltr'`. Arabic prompts stay RTL text.
- Activity ids are new and never reused; lists are appended to, never inserted into.
- Every user string goes into both `services/locales/ar.ts` and `services/locales/en.ts` (parity is tested).
- No `sed -i` / `perl -pi` on source; use the Edit tool. `git add` named paths only. Merge, never rebase. Commit trailers (last lines of every commit message):
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x`.
- No model names in code, comments or docs. Latin product name is "Iqrra" if it must appear.
- Mobile tests must live in `artifacts/mobile/services/__tests__/` and use explicit `.ts` import extensions for relative imports; they cannot import `react-native` / `expo-*`.
- Run mobile tests with `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/<file>.test.ts`; curriculum tests with `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/music.test.ts`.

## Rulings made while planning (spec is the authority; these settle what it leaves open)

- **Strong beat is beat 0 only**, for 2, 3 and 4 beats, because `meterPhrase` (slice 1) accents only the first beat of a bar. `strongBeats(beats)` returns `[0]`. Every `stress-id` bar carries exactly one accent. "Delayed" means that one accent is on a later beat; on 4 beats beat 2 (index 2, the secondary strong beat of 4/4) is not used for a delayed accent so the key is never arguable.
- **Place mode is select-then-confirm.** Staff positions are 7 sixteenths of a screen apart at best, too small to hit reliably, so a tap moves a ghost note and a «تأكيد» button submits it. Attempts are counted on confirm.
- **Staff geometry is scaled for touch** (position step 14, line gap 28 in a 240-wide view box). Real-device tap comfort is a known risk, not tested here.
- `staff-read` activities carry `tempo: 80` (only because every activity has one; within the tempo test's 60–100 range).

## File Structure

Create:
- `lib/curriculum/src/music/staff.ts` — the one solfège / position / pitch table and clef list.
- `lib/curriculum/src/music/stress.ts` — `strongBeats`, `isStrongStress`, `isDelayedStress`.
- `artifacts/mobile/services/music/staff.ts` — staff drawing geometry, `notePhrase`.
- `artifacts/mobile/services/music/stress.ts` — `stressPhrase`.
- `artifacts/mobile/services/music/twoLine.ts` — `twoLinePhrase`.
- `artifacts/mobile/services/music/notationLayout.ts` — shared horizontal layout of a rhythm row.
- `artifacts/mobile/services/music/order.ts` — `shuffledOrder`.
- `artifacts/mobile/components/music/StaffNotation.tsx` — staff, note, tap bands, clef drawings.
- `artifacts/mobile/components/music/StaffReadView.tsx`, `StressView.tsx`, `TwoLineView.tsx`.
- Tests: `artifacts/mobile/services/__tests__/musicStaff.test.ts`, `musicStress.test.ts`, `musicTwoLine.test.ts`, `musicLayout.test.ts`.

Modify:
- `lib/curriculum/src/music/index.ts`, `activities.ts`; `lib/curriculum/src/__tests__/music.test.ts`.
- `artifacts/mobile/components/music/BarNotation.tsx` (layout constants, `accents` prop).
- `artifacts/mobile/app/curriculum/arts/[lessonId].tsx`, `artifacts/mobile/app/curriculum/arts/index.tsx` (only if the subtitle key is read there; it is `musicIntro`, so only the locale strings change).
- `artifacts/mobile/services/locales/ar.ts`, `en.ts`; `artifacts/mobile/services/whatsNew.ts`; `docs/status-log.md`.

Branch: `claude/music-slice-3-179701524313270` (already checked out; the spec is committed on it). Do not force-push.

---

### Task 1: Content — staff table, stress rule, three activity kinds, 18 activities, validator tests

**Files:**
- Create: `lib/curriculum/src/music/staff.ts`, `lib/curriculum/src/music/stress.ts`
- Modify: `lib/curriculum/src/music/index.ts`, `lib/curriculum/src/music/activities.ts`
- Test: `lib/curriculum/src/__tests__/music.test.ts` (append)

**Interfaces:**
- Produces (from `@workspace/curriculum/music`): `SOLFEGE: readonly {ar:string;en:string}[]` (7 entries, index 0 = دو … 6 = سي); `STAFF_POSITIONS = 9`; `solfegeAt(pos:number): number` (index into SOLFEGE); `isLine(pos): boolean`; `staffHz(pos): number`; `UNIQUE_POSITIONS: readonly number[]` (`[2,3,4,5,6]`); `CLEFS: readonly ['treble','bass','reversed']`, `type Clef`; `strongBeats(beats): readonly number[]`; `isStrongStress(accents, beats): boolean`; `isDelayedStress(accents, beats): boolean`; types `StaffMode`, `StaffReadActivity`, `StressActivity`, `TwoLineActivity`; the three kinds added to `MusicActivity`.

- [ ] **Step 1: Write the failing tests.** Append to `lib/curriculum/src/__tests__/music.test.ts` (after the existing tests; add the new imports to the top import block: `SOLFEGE, STAFF_POSITIONS, solfegeAt, isLine, staffHz, UNIQUE_POSITIONS, CLEFS, strongBeats, isStrongStress, isDelayedStress`):

```ts
const STAFF = MUSIC_ACTIVITIES.filter(a => a.kind === 'staff-read');
const STRESS = MUSIC_ACTIVITIES.filter(a => a.kind === 'stress-id');
const TWO_LINE = MUSIC_ACTIVITIES.filter(a => a.kind === 'two-line-read');
const G4_STAFF = 'kbl-g4-arts-s1-nccd-u2_l5';
const G5_STRESS = 'kbl-g5-arts-s1-nccd-u2_l3';
const G5_TWO = 'kbl-g5-arts-s1-nccd-u2_l6';

test('the staff table: nine positions, the lesson’s names, lines and spaces', () => {
  assert.equal(STAFF_POSITIONS, 9);
  assert.deepEqual(SOLFEGE.map(s => s.ar), ['دو', 'ري', 'مي', 'فا', 'صول', 'لا', 'سي']);
  const names = Array.from({ length: 9 }, (_, p) => SOLFEGE[solfegeAt(p)]!.ar);
  assert.deepEqual(names, ['مي', 'فا', 'صول', 'لا', 'سي', 'دو', 'ري', 'مي', 'فا']);
  const lines = [0, 2, 4, 6, 8].map(p => SOLFEGE[solfegeAt(p)]!.ar);
  const spaces = [1, 3, 5, 7].map(p => SOLFEGE[solfegeAt(p)]!.ar);
  assert.deepEqual(lines, ['مي', 'صول', 'سي', 'ري', 'فا']);
  assert.deepEqual(spaces, ['فا', 'لا', 'دو', 'مي']);
  assert.ok([0, 2, 4, 6, 8].every(isLine) && [1, 3, 5, 7].every(p => !isLine(p)));
});

test('staff pitch rises with position, from E4 to F5', () => {
  const hz = Array.from({ length: 9 }, (_, p) => staffHz(p));
  assert.ok(hz.every((h, i) => i === 0 || h > hz[i - 1]!));
  assert.ok(Math.abs(hz[0]! - 329.63) < 0.01 && Math.abs(hz[8]! - 698.46) < 0.1);
});

test('UNIQUE_POSITIONS are exactly the positions whose name occurs once', () => {
  const names = Array.from({ length: 9 }, (_, p) => solfegeAt(p));
  const once = names.map((n, p) => (names.filter(x => x === n).length === 1 ? p : -1)).filter(p => p >= 0);
  assert.deepEqual([...UNIQUE_POSITIONS], once);
});

test('strong and delayed stress', () => {
  assert.deepEqual([...strongBeats(4)], [0]);
  assert.ok(isStrongStress([0], 3) && !isStrongStress([1], 3));
  assert.ok(isDelayedStress([1], 2) && isDelayedStress([2], 3) && isDelayedStress([3], 4));
  assert.ok(!isDelayedStress([0], 4) && !isDelayedStress([2], 4) && !isDelayedStress([2], 2), 'beat 2 of 4 is arguable; beat 2 of 2 does not exist');
  assert.ok(!isDelayedStress([1, 3], 4) && !isDelayedStress([], 4));
});

test('slice 3 has six activities in each of its three lessons, in the stated kinds', () => {
  assert.deepEqual(activitiesForLesson(G4_STAFF).map(a => a.kind), Array(6).fill('staff-read'));
  assert.deepEqual(activitiesForLesson(G5_STRESS).map(a => a.kind), Array(6).fill('stress-id'));
  assert.deepEqual(activitiesForLesson(G5_TWO).map(a => a.kind), Array(6).fill('two-line-read'));
  assert.equal(STAFF.length + STRESS.length + TWO_LINE.length, 18);
});

test('staff-read: modes per lesson, valid positions, choices distinct with a neighbour, place asks only unique names', () => {
  const modes = STAFF.map(a => a.mode);
  assert.deepEqual(modes, ['name', 'name', 'line-or-space', 'place', 'place', 'clef']);
  for (const a of STAFF) {
    assert.ok(Number.isInteger(a.pos) && a.pos >= 0 && a.pos < STAFF_POSITIONS, `${a.id}: pos`);
    if (a.mode === 'name') {
      const c = a.choices!;
      assert.equal(c.length, 4, `${a.id}`);
      assert.equal(new Set(c).size, 4, `${a.id}: choices repeat`);
      assert.ok(c.every(i => Number.isInteger(i) && i >= 0 && i < SOLFEGE.length), `${a.id}`);
      assert.equal(c[a.answer!], solfegeAt(a.pos), `${a.id}: answer is not the note's name`);
      const near = [a.pos - 1, a.pos + 1].filter(p => p >= 0 && p < STAFF_POSITIONS).map(solfegeAt);
      assert.ok(c.some((i, k) => k !== a.answer && near.includes(i)), `${a.id}: no line/space mix-up among the wrong names`);
    }
    if (a.mode === 'place') assert.ok(UNIQUE_POSITIONS.includes(a.pos), `${a.id}: asks a name that sits at two positions`);
  }
  assert.equal(new Set(STAFF.filter(a => a.mode === 'place').map(a => a.pos)).size, 2, 'the two place items ask different notes');
  assert.deepEqual([...CLEFS], ['treble', 'bass', 'reversed']);
});

test('stress-id: three hear and three read over 2, 3 and 4 beats, each key follows the accent rule', () => {
  assert.deepEqual(STRESS.map(a => a.mode), ['hear', 'hear', 'hear', 'read', 'read', 'read']);
  for (const a of STRESS) {
    assert.ok(a.beats === 2 || a.beats === 3 || a.beats === 4, a.id);
    assert.ok(a.tempo >= 60 && a.tempo <= 100, a.id);
    const ok = (acc: readonly number[]) => isStrongStress(acc, a.beats) || isDelayedStress(acc, a.beats);
    assert.ok(ok(a.accents), `${a.id}: accents are neither strong nor delayed`);
    if (a.mode === 'hear') {
      assert.ok(a.other && ok(a.other), `${a.id}: other`);
      const cards = [a.accents, a.other!];
      assert.notDeepEqual(cards[0], cards[1], `${a.id}: both cards stress the same beat`);
      assert.ok(isDelayedStress(cards[a.answer], a.beats), `${a.id}: the answer card is not the delayed one`);
      assert.ok(isStrongStress(cards[1 - a.answer], a.beats), `${a.id}: the other card is not the strong one`);
    } else {
      assert.equal(a.other, undefined, a.id);
      assert.equal(a.answer === 1, isDelayedStress(a.accents, a.beats), `${a.id}: key disagrees with the drawn accent`);
    }
  }
  const beats = (m: string) => STRESS.filter(a => a.mode === m).map(a => a.beats).sort();
  assert.deepEqual(beats('hear'), [2, 3, 4]);
  assert.equal(new Set(STRESS.filter(a => a.mode === 'hear').map(a => a.answer)).size, 2, 'hear answers use both cards');
  assert.ok(STRESS.some(a => a.mode === 'read' && a.answer === 0) && STRESS.some(a => a.mode === 'read' && a.answer === 1));
});

test('two-line-read: every bar fits, four choices that all sound different, a valid answer', () => {
  for (const a of TWO_LINE) {
    assert.ok(barFits(a.top, a.sig), `${a.id}: top does not fill the bar`);
    assert.ok(sounded(a.top).length >= 2, `${a.id}: top has too few notes to follow`);
    assert.equal(a.choices.length, 4, a.id);
    a.choices.forEach((c, i) => assert.ok(barFits(c, a.sig), `${a.id}: choice ${i} does not fill the bar`));
    assert.ok(Number.isInteger(a.answer) && a.answer >= 0 && a.answer < 4, a.id);
    const keys = a.choices.map(soundKey);
    assert.equal(new Set(keys).size, 4, `${a.id}: two choices sound the same`);
    assert.ok(sounded(a.choices[a.answer]!).length >= 1, `${a.id}: the played line is silent`);
  }
  assert.deepEqual([...new Set(TWO_LINE.map(a => a.sig.beats))].sort(), [2, 3, 4]);
});
```

- [ ] **Step 2: Run to verify it fails.** `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/music.test.ts` → FAIL (missing exports / `Array(6)` kinds mismatch).

- [ ] **Step 3: Create `lib/curriculum/src/music/staff.ts`:**

```ts
/**
 * The treble staff of the music room (docs/superpowers/specs/2026-12-11-music-room-slice-3-design.md). The one table
 * of note names, positions and pitches: the drawing, the tests and the sound all read it.
 *
 * The names are solfège, taken from the Grade 4 lesson's own title «مفتاح (صول)»; the arts book's text is not in the
 * repo, so this is an assumption to confirm against the book (see the status log).
 *
 * A position is a place on the staff, 0 = the bottom line, 1 = the first space, … 8 = the top line. Even positions
 * are lines, odd are spaces.
 */
export const SOLFEGE = [
  { ar: 'دو', en: 'Do' },
  { ar: 'ري', en: 'Re' },
  { ar: 'مي', en: 'Mi' },
  { ar: 'فا', en: 'Fa' },
  { ar: 'صول', en: 'Sol' },
  { ar: 'لا', en: 'La' },
  { ar: 'سي', en: 'Si' },
] as const;

export const STAFF_POSITIONS = 9;

/** Index into SOLFEGE of the note at a staff position: the bottom line is مي (index 2), then up the scale. */
export const solfegeAt = (pos: number): number => (2 + pos) % 7;

export const isLine = (pos: number): boolean => pos % 2 === 0;

/** Semitones above the bottom line (E4) of each position: E F G A B C D E F. */
const STAFF_SEMITONES = [0, 1, 3, 5, 7, 8, 10, 12, 13] as const;
export const E4_HZ = 329.63;
export const staffHz = (pos: number): number => E4_HZ * 2 ** (STAFF_SEMITONES[pos]! / 12);

/** Positions whose name appears once in the range: مي and فا sit twice (a line and a space an octave up). */
export const UNIQUE_POSITIONS: readonly number[] = Array.from({ length: STAFF_POSITIONS }, (_, p) => p).filter(
  p => Array.from({ length: STAFF_POSITIONS }, (_, q) => solfegeAt(q)).filter(n => n === solfegeAt(p)).length === 1,
);

/** The three clef drawings of a `clef` item; the treble clef is the answer. `reversed` is the treble clef mirrored. */
export const CLEFS = ['treble', 'bass', 'reversed'] as const;
export type Clef = (typeof CLEFS)[number];
```

- [ ] **Step 4: Create `lib/curriculum/src/music/stress.ts`:**

```ts
/**
 * Where a bar's accent falls (docs/superpowers/specs/2026-12-11-music-room-slice-3-design.md). The strong beat is
 * the first of the bar — the one `meterPhrase` already accents — so a bar with the accent on any later beat has
 * «النبر المتأخر». A `stress-id` bar carries exactly one accent. Beat index 2 of four is the secondary strong beat
 * of 4/4, so it is never used for a delayed accent: the key must not be arguable.
 */
export const strongBeats = (_beats: 2 | 3 | 4): readonly number[] => [0];

export const isStrongStress = (accents: readonly number[], beats: 2 | 3 | 4): boolean => {
  const strong = strongBeats(beats);
  return accents.length === strong.length && accents.every((a, i) => a === strong[i]);
};

export const isDelayedStress = (accents: readonly number[], beats: 2 | 3 | 4): boolean => {
  if (accents.length !== 1) return false;
  const a = accents[0]!;
  return Number.isInteger(a) && a >= 1 && a < beats && !(beats === 4 && a === 2);
};
```

- [ ] **Step 5: Edit `lib/curriculum/src/music/index.ts`** to read:

```ts
export * from './rhythm.ts';
export * from './staff.ts';
export * from './stress.ts';
export * from './activities.ts';
```

- [ ] **Step 6: Edit `lib/curriculum/src/music/activities.ts`.**
  (a) Replace the import line with `import { UNIQUE_POSITIONS } ...` is NOT needed; keep `import type { Bar, RhythmEvent, TimeSig } from './rhythm.ts';`.
  (b) After the `SoundContrastActivity` type (before `export type MusicActivity`), insert:

```ts
export type StaffMode = 'name' | 'line-or-space' | 'place' | 'clef';
/**
 * Grade 4's staff lesson. `pos` is the note's place on the staff (0 bottom line … 8 top line; `staff.ts`). `name` shows
 * the note and asks its name: `choices` are four SOLFEGE indices and `answer` is the index in `choices` of the right
 * one. `line-or-space` shows the note and asks which it sits on. `place` gives the name of the note at `pos` and asks
 * the child to tap it on the staff. `clef` asks for the treble clef among three drawings (`pos` is unused).
 */
export type StaffReadActivity = Base & {
  kind: 'staff-read';
  mode: StaffMode;
  pos: number;
  choices?: readonly number[];
  answer?: number;
};
/**
 * Grade 5's delayed stress. `accents` are the beat indices (0-based) accented in the bar that is played or drawn; every
 * bar has exactly one. `hear`: the first card plays `accents`, the second `other`, and `answer` (0 or 1) is the card
 * with the delayed stress. `read`: one bar is drawn with `accents` marked, and `answer` is 0 for «النبر على الضربة
 * القوية», 1 for «النبر متأخر».
 */
export type StressActivity = Base & {
  kind: 'stress-id';
  mode: 'hear' | 'read';
  beats: 2 | 3 | 4;
  accents: readonly number[];
  other?: readonly number[];
  answer: 0 | 1;
};
/** Hear a top line and a bottom line together, then pick the written bottom line. The played one is `choices[answer]`. */
export type TwoLineActivity = Base & { kind: 'two-line-read'; sig: TimeSig; top: Bar; choices: readonly Bar[]; answer: number };
```

  (c) Replace the `MusicActivity` union line with:

```ts
export type MusicActivity = RhythmEchoActivity | RhythmReadActivity | MeterIdActivity | SoundContrastActivity | StaffReadActivity | StressActivity | TwoLineActivity;
```

  (d) After `const hr = rest('half');` add `const qr = rest('quarter');`.
  (e) After the `meter` helper definition add:

```ts
const staff = (n: number, mode: StaffMode, pos: number, choices?: readonly number[], answer?: number): StaffReadActivity =>
  ({ kind: 'staff-read', id: `g4-l5-staff-${n}`, lessonId: G4(5), tempo: 80, mode, pos, ...(choices ? { choices, answer } : {}) });
const stress = (n: number, mode: 'hear' | 'read', beats: 2 | 3 | 4, accents: readonly number[], answer: 0 | 1, other?: readonly number[]): StressActivity =>
  ({ kind: 'stress-id', id: `g5-l3-stress-${n}`, lessonId: G5(3), tempo: 80, mode, beats, accents, answer, ...(other ? { other } : {}) });
const twoLine = (n: number, sig: TimeSig, top: Bar, choices: readonly Bar[], answer: number): TwoLineActivity =>
  ({ kind: 'two-line-read', id: `g5-l6-twoline-${n}`, lessonId: G5(6), tempo: 76, sig, top, choices, answer });
```

  (f) In `MUSIC_ACTIVITIES`, after the `meter('g4-l6-meter-3', …)` line and before the `// Grade 5 — «علامة صمت البيضاء»` comment, nothing. Instead append the new entries at the END of the array (after the last `...contrast(9, 'direction', PATTERN_B),` line, before `];`) — positions are persisted, and `MUSIC_LESSONS` derives lesson order from first appearance, which keeps the three new lessons after the old ones:

```ts
  // Slice 3. Grade 4 — «المُدَرَّجُ الموسيقيُّ ومِفتاحُ (صول)»: name, line or space, place, clef.
  // SOLFEGE indices: 0 دو, 1 ري, 2 مي, 3 فا, 4 صول, 5 لا, 6 سي. A wrong name is always a neighbour of the note.
  staff(1, 'name', 2, [4, 5, 3, 1], 0),
  staff(2, 'name', 4, [5, 6, 0, 2], 1),
  staff(3, 'line-or-space', 7),
  staff(4, 'place', 3),
  staff(5, 'place', 6),
  staff(6, 'clef', 0),
  // Grade 5 — «النَّبْرُ المُتَأَخِّرُ»: the accent is on the first beat, or it has moved to a later one.
  stress(1, 'hear', 2, [0], 1, [1]),
  stress(2, 'hear', 3, [2], 0, [0]),
  stress(3, 'hear', 4, [0], 1, [3]),
  stress(4, 'read', 2, [0], 0),
  stress(5, 'read', 3, [2], 1),
  stress(6, 'read', 4, [0], 0),
  // «قِراءةٌ إيقاعيَّةٌ مِنْ خَطَّيْنِ»: hear both lines, pick the written bottom line.
  twoLine(1, S44, [q, q, q, q], [[h, h], [q, q, h], [h, q, q], [q, e, e, h]], 0),
  twoLine(2, S44, [h, q, q], [[q, q, q, q], [h, h], [q, q, h], [e, e, e, e, h]], 2),
  twoLine(3, S34, [q, q, q], [[h, q], [q, h], [q, q, q], [e, e, q, q]], 1),
  twoLine(4, S34, [h, q], [[q, q, q], [q, e, e, q], [e, e, e, e, q], [q, hr]], 2),
  twoLine(5, S24, [q, q], [[h], [e, e, e, e], [q, e, e], [e, e, q]], 2),
  twoLine(6, S24, [q, e, e], [[h], [q, q], [e, e, q], [q, qr]], 1),
```

  (g) `MusicLesson.gradeId` and its derivation are unchanged (both new grades are 4 and 5).

- [ ] **Step 7: Run the tests.** `cd lib/curriculum && node --experimental-strip-types --test src/__tests__/music.test.ts` → all PASS. If "every lessonId is a real lesson in the music unit" fails for one of the three new ids, the lesson id in the spec is wrong: stop and report (do not invent another id). Also run `pnpm run test` and `pnpm run verify` in `lib/curriculum` (0 errors), then `cd /home/user/Iqraa && pnpm run typecheck` (the new kinds must not break an exhaustive switch elsewhere; if one does, add the branch that treats the kind as "not applicable" there and say so in your report).

- [ ] **Step 8: Commit.** `git add lib/curriculum/src/music/staff.ts lib/curriculum/src/music/stress.ts lib/curriculum/src/music/index.ts lib/curriculum/src/music/activities.ts lib/curriculum/src/__tests__/music.test.ts` then commit "feat(music): slice 3 content — staff table, stress rule, 18 activities" with the two trailers.

---

### Task 2: Pure mobile services — staff geometry, stress and two-line phrases, layout, shuffle

**Files:**
- Create: `artifacts/mobile/services/music/staff.ts`, `stress.ts`, `twoLine.ts`, `notationLayout.ts`, `order.ts`
- Test: `artifacts/mobile/services/__tests__/musicStaff.test.ts`, `musicStress.test.ts`, `musicTwoLine.test.ts`, `musicLayout.test.ts`

**Interfaces:**
- Consumes: `staffHz`, `SOLFEGE`, `isLine`, `STAFF_POSITIONS` (Task 1); `rhythmPhrase`, `beatMs`, `Phrase` from `services/music/phrases.ts`; `renderPhrase` from `services/music/synth.ts`; `Bar` from `@workspace/curriculum/music`.
- Produces:
  - `services/music/staff.ts`: `STAFF_VIEW = { W: 240, H: 205, CLEF_W: 130, LEFT: 8, RIGHT: 232, BOTTOM_Y: 148, STEP: 14, NOTE_X: 170 }`; `staffGeometry(pos): { y: number; onLine: boolean }`; `staffLineYs(): number[]` (5 values, bottom to top); `CLEF_SCALE = 1.75`; `notePhrase(pos): Phrase`.
  - `services/music/stress.ts`: `stressPhrase(beats: 2|3|4, accents: readonly number[], tempo: number): Phrase`; constants `STRESS_BARS = 2`, `ACCENT_GAIN = 0.95`, `PLAIN_GAIN = 0.35`, `ACCENT_FILL = 0.9`, `PLAIN_FILL = 0.5`.
  - `services/music/twoLine.ts`: `twoLinePhrase(top: Bar, bottom: Bar, tempo: number): Phrase`; `TOP_HZ`, `BOTTOM_HZ`, `VOICE_GAIN`.
  - `services/music/notationLayout.ts`: `UNIT_W = 16`, `PAD_L = 36`, `PAD_R = 10`, `NOTE_OFFSET = 9`, `xAtUnit(unit: number): number`, `symbolXs(bar: Bar): number[]`, `barWidth(bar: Bar): number`.
  - `services/music/order.ts`: `shuffledOrder(n: number, random?: () => number): number[]`.

- [ ] **Step 1: Write the failing tests.**

`musicStaff.test.ts`:
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAFF_POSITIONS, staffHz } from '@workspace/curriculum/music';
import { STAFF_VIEW, staffGeometry, staffLineYs, notePhrase } from '../music/staff.ts';

test('y falls strictly as the position rises, one step apart, all inside the view', () => {
  const ys = Array.from({ length: STAFF_POSITIONS }, (_, p) => staffGeometry(p).y);
  ys.forEach((y, i) => {
    if (i > 0) assert.equal(ys[i - 1]! - y, STAFF_VIEW.STEP);
    assert.ok(y > 0 && y < STAFF_VIEW.H);
  });
});

test('even positions sit on the five drawn lines, odd ones between them', () => {
  const lines = staffLineYs();
  assert.equal(lines.length, 5);
  for (let p = 0; p < STAFF_POSITIONS; p++) {
    const g = staffGeometry(p);
    assert.equal(g.onLine, lines.includes(g.y), `position ${p}`);
    assert.equal(g.onLine, p % 2 === 0);
  }
  assert.ok(lines.every((y, i) => i === 0 || y < lines[i - 1]!), 'lines run bottom to top');
});

test('a note plays the pitch of its position, long enough to hear', () => {
  const p = notePhrase(4);
  assert.equal(p.events.length, 1);
  assert.equal(p.events[0]!.hz, staffHz(4));
  assert.equal(p.events[0]!.kind, 'note');
  assert.ok(p.totalMs >= 500 && p.totalMs <= 1000);
});
```

`musicStress.test.ts`:
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSIC_ACTIVITIES } from '@workspace/curriculum/music';
import { stressPhrase, STRESS_BARS, ACCENT_GAIN, PLAIN_GAIN, ACCENT_FILL, PLAIN_FILL } from '../music/stress.ts';
import { beatMs } from '../music/phrases.ts';
import { renderPhrase } from '../music/synth.ts';

test('a stress phrase is two bars of beat-length notes, all one pitch', () => {
  const p = stressPhrase(3, [0], 80);
  assert.equal(p.events.length, 3 * STRESS_BARS);
  assert.equal(new Set(p.events.map(e => e.hz)).size, 1);
  assert.equal(p.totalMs, 3 * STRESS_BARS * beatMs(80));
  p.events.forEach((e, i) => assert.equal(e.at, i * beatMs(80)));
});

test('only the accented beats are louder and longer — in both bars', () => {
  const p = stressPhrase(4, [3], 80);
  p.events.forEach((e, i) => {
    const accented = i % 4 === 3;
    assert.equal(e.gain, accented ? ACCENT_GAIN : PLAIN_GAIN);
    assert.equal(e.dur, beatMs(80) * (accented ? ACCENT_FILL : PLAIN_FILL));
  });
  assert.ok(ACCENT_GAIN / PLAIN_GAIN >= 2.5 && ACCENT_FILL / PLAIN_FILL >= 1.5);
});

test('the two cards of every hear item differ in nothing but the accent', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'stress-id' || a.mode !== 'hear') continue;
    const x = stressPhrase(a.beats, a.accents, a.tempo);
    const y = stressPhrase(a.beats, a.other!, a.tempo);
    assert.equal(x.totalMs, y.totalMs, a.id);
    assert.deepEqual(x.events.map(e => [e.at, e.hz, e.kind]), y.events.map(e => [e.at, e.hz, e.kind]), a.id);
    assert.notDeepEqual(x.events.map(e => e.gain), y.events.map(e => e.gain), a.id);
  }
});

test('the accent is audible in the rendered samples: the accented beat’s peak is at least twice a plain beat’s', () => {
  const rate = 22050;
  const s = renderPhrase(stressPhrase(2, [0], 80).events, rate);
  const beat = Math.round((beatMs(80) / 1000) * rate);
  const peak = (from: number) => Math.max(...Array.from(s.slice(from, from + beat), Math.abs));
  assert.ok(peak(0) >= 2 * peak(beat));
});
```

`musicTwoLine.test.ts`:
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSIC_ACTIVITIES, UNITS } from '@workspace/curriculum/music';
import { twoLinePhrase, TOP_HZ, BOTTOM_HZ } from '../music/twoLine.ts';
import { renderPhrase } from '../music/synth.ts';
import { msPerUnit } from '../music/phrases.ts';

test('both voices are present, the top higher, and each starts where its bar says', () => {
  const a = MUSIC_ACTIVITIES.find(x => x.kind === 'two-line-read')!;
  if (a.kind !== 'two-line-read') throw new Error('unreachable');
  const p = twoLinePhrase(a.top, a.choices[a.answer]!, a.tempo);
  const top = p.events.filter(e => e.hz === TOP_HZ);
  const bottom = p.events.filter(e => e.hz === BOTTOM_HZ);
  assert.ok(top.length >= 2 && bottom.length >= 1);
  assert.ok(TOP_HZ > BOTTOM_HZ * 1.9);
  assert.equal(top.length + bottom.length, p.events.length);
  assert.deepEqual(p.onsetsMs, [...new Set(p.onsetsMs)].sort((x, y) => x - y), 'onsets are sorted and unique');
});

test('every two-line item is as long as its bar and never clips', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'two-line-read') continue;
    const p = twoLinePhrase(a.top, a.choices[a.answer]!, a.tempo);
    const units = a.sig.beats * (16 / a.sig.unit);
    assert.equal(p.totalMs, units * msPerUnit(a.tempo), a.id);
    const s = renderPhrase(p.events);
    assert.ok(Array.from(s).every(v => Math.abs(v) < 32767 * 0.95), `${a.id} clips`);
    assert.ok(Array.from(s).some(v => Math.abs(v) > 3000), `${a.id} is silent`);
  }
  assert.equal(UNITS.quarter, 4);
});
```

`musicLayout.test.ts`:
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSIC_ACTIVITIES, UNITS, sounded, type Bar } from '@workspace/curriculum/music';
import { symbolXs, xAtUnit, barWidth, UNIT_W, PAD_L } from '../music/notationLayout.ts';

const q = { value: 'quarter' } as const;
const h = { value: 'half' } as const;
const e = { value: 'eighth' } as const;

test('a symbol’s x depends only on the unit it starts at', () => {
  assert.equal(xAtUnit(0), PAD_L + 9);
  assert.equal(xAtUnit(4) - xAtUnit(0), 4 * UNIT_W);
  const a: Bar = [q, q, h];
  const b: Bar = [q, e, e, h];
  assert.deepEqual(symbolXs(a), [xAtUnit(0), xAtUnit(4), xAtUnit(8)]);
  assert.equal(symbolXs(a)[0], symbolXs(b)[0]);
  assert.equal(symbolXs(a)[1], symbolXs(b)[1], 'the note on beat 2 sits at the same x in both rows');
  assert.equal(symbolXs(a)[2], symbolXs(b)[3], 'the half on beat 3 sits at the same x in both rows');
});

test('in every two-line item the top row and each choice are the same width', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'two-line-read') continue;
    for (const c of a.choices) assert.equal(barWidth(c), barWidth(a.top), a.id);
    // and a beat that both rows sound starts at one x
    const topStarts = new Set(sounded(a.top).map(s => s.start));
    const same = sounded(a.choices[a.answer]!).filter(s => topStarts.has(s.start));
    for (const s of same) assert.equal(xAtUnit(s.start), PAD_L + s.start * UNIT_W + 9);
  }
  assert.equal(UNITS.sixteenth, 1);
});
```

`order` is covered inside `musicLayout.test.ts`? No — add to `musicStaff.test.ts` this extra test:
```ts
import { shuffledOrder } from '../music/order.ts';
test('shuffledOrder is a permutation and follows the random source', () => {
  const p = shuffledOrder(5);
  assert.deepEqual([...p].sort(), [0, 1, 2, 3, 4]);
  assert.deepEqual(shuffledOrder(4, () => 0), [1, 2, 3, 0]);
});
```
(with `random()=0` the Fisher–Yates loop from the end swaps index `i` with 0 each time: [0,1,2,3] → i=3: swap(3,0) → [3,1,2,0]; i=2: swap(2,0) → [2,1,3,0]; i=1: swap(1,0) → [1,2,3,0]. The expected value above is that result.)

- [ ] **Step 2: Run each to verify they fail** (modules missing).

- [ ] **Step 3: Create the five modules.**

`services/music/notationLayout.ts`:
```ts
/**
 * The horizontal layout of a rhythm row, shared by the bar drawing and by the two-line items, which draw two rows one
 * above the other: both read it, so a note that starts at unit u sits at the same x in both. Pure.
 */
import { UNITS, type Bar } from '@workspace/curriculum/music';

/** Width of one sixteenth. */
export const UNIT_W = 16;
export const PAD_L = 36;
export const PAD_R = 10;
/** A symbol's centre sits this far right of its start. */
export const NOTE_OFFSET = 9;

export const xAtUnit = (unit: number): number => PAD_L + unit * UNIT_W + NOTE_OFFSET;

export function symbolXs(bar: Bar): number[] {
  let at = 0;
  return bar.map(e => {
    const x = xAtUnit(at);
    at += UNITS[e.value];
    return x;
  });
}

export const barWidth = (bar: Bar): number => PAD_L + bar.reduce((n, e) => n + UNITS[e.value], 0) * UNIT_W + PAD_R;
```

`services/music/order.ts`:
```ts
/** A random order of 0..n-1 (Fisher–Yates). `random` is injectable so a test can pin it. */
export function shuffledOrder(n: number, random: () => number = Math.random): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [idx[i], idx[j]] = [idx[j]!, idx[i]!];
  }
  return idx;
}
```

`services/music/staff.ts`:
```ts
/**
 * Where things are drawn on the staff, and what a note sounds like. Pure. The view box is 240 x 205: the position step
 * (half a line gap) is 14, big enough to tap, and the treble clef is scaled 1.75 from its drawing grid (line gap 16).
 */
import { staffHz, STAFF_POSITIONS } from '@workspace/curriculum/music';
import type { Phrase } from './phrases.ts';

export const STAFF_VIEW = { W: 240, H: 205, CLEF_W: 130, LEFT: 8, RIGHT: 232, BOTTOM_Y: 148, STEP: 14, NOTE_X: 170 } as const;
export const CLEF_SCALE = 1.75;

export function staffGeometry(pos: number): { y: number; onLine: boolean } {
  return { y: STAFF_VIEW.BOTTOM_Y - pos * STAFF_VIEW.STEP, onLine: pos % 2 === 0 };
}

/** The five lines, bottom to top. */
export const staffLineYs = (): number[] => [0, 2, 4, 6, 8].map(p => staffGeometry(p).y);

export const NOTE_MS = 700;
export const notePhrase = (pos: number): Phrase => ({
  events: [{ at: 0, dur: NOTE_MS, kind: 'note', hz: staffHz(pos), gain: 0.8 }],
  onsetsMs: [0],
  totalMs: NOTE_MS,
});

export { STAFF_POSITIONS };
```

`services/music/stress.ts`:
```ts
/**
 * The sound of a `stress-id` bar (docs/superpowers/specs/2026-12-11-music-room-slice-3-design.md): two bars of `beats`
 * equal beats on one pitch. An accented beat is louder and longer, and that is the ONLY difference between two cards,
 * so the key cannot disagree with what is heard. Margins (about 2.7 to 1 in gain, 1.8 to 1 in length) are first
 * guesses until tried on a phone speaker. Pure.
 */
import { beatMs, type Phrase } from './phrases.ts';

export const STRESS_BARS = 2;
export const STRESS_HZ = 330;
export const ACCENT_GAIN = 0.95;
export const PLAIN_GAIN = 0.35;
export const ACCENT_FILL = 0.9;
export const PLAIN_FILL = 0.5;

export function stressPhrase(beats: 2 | 3 | 4, accents: readonly number[], tempo: number): Phrase {
  const beat = beatMs(tempo);
  const events: Phrase['events'] = [];
  for (let bar = 0; bar < STRESS_BARS; bar++) {
    for (let i = 0; i < beats; i++) {
      const accented = accents.includes(i);
      events.push({
        at: (bar * beats + i) * beat,
        dur: beat * (accented ? ACCENT_FILL : PLAIN_FILL),
        kind: 'note',
        hz: STRESS_HZ,
        gain: accented ? ACCENT_GAIN : PLAIN_GAIN,
      });
    }
  }
  return { events, onsetsMs: events.map(e => e.at), totalMs: STRESS_BARS * beats * beat };
}
```

`services/music/twoLine.ts`:
```ts
/**
 * The sound of a `two-line-read` item: the top and the bottom line as two voices in ONE clip, the top an octave above
 * the bottom so a child can follow each. The synth mixes overlapping events additively, so each voice's gain is kept
 * low enough that two notes sounding together never clip. Pure.
 */
import type { Bar } from '@workspace/curriculum/music';
import { rhythmPhrase, type Phrase } from './phrases.ts';

export const TOP_HZ = 523.25; // C5
export const BOTTOM_HZ = 261.63; // C4
export const VOICE_GAIN = 0.7;

export function twoLinePhrase(top: Bar, bottom: Bar, tempo: number): Phrase {
  const a = rhythmPhrase(top, tempo, TOP_HZ);
  const b = rhythmPhrase(bottom, tempo, BOTTOM_HZ);
  const events = [...a.events, ...b.events].map(e => ({ ...e, gain: VOICE_GAIN })).sort((x, y) => x.at - y.at);
  const onsetsMs = [...new Set(events.map(e => e.at))];
  return { events, onsetsMs, totalMs: Math.max(a.totalMs, b.totalMs) };
}
```

- [ ] **Step 4: Run the four test files; all PASS.** Fix the code, not the tests, if one fails. (If the clipping test fails, lower `VOICE_GAIN`; keep the ≥3000 audibility check.)

- [ ] **Step 5: Run `cd artifacts/mobile && pnpm test`** is slow (minutes, silent) — only run it once, in Task 6. Here run `cd /home/user/Iqraa && pnpm --filter @workspace/mobile run typecheck` (or the root `pnpm run typecheck`) → clean.

- [ ] **Step 6: Commit** the five modules and four tests (named paths) "feat(music): slice 3 pure services — staff geometry, stress and two-line phrases".

---

### Task 3: Staff drawing and the `staff-read` screen

**Files:**
- Create: `artifacts/mobile/components/music/StaffNotation.tsx`, `artifacts/mobile/components/music/StaffReadView.tsx`
- Modify: `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/locales/en.ts`

**Interfaces:**
- Consumes: Task 1 exports (`SOLFEGE`, `solfegeAt`, `isLine`, `CLEFS`, `Clef`, `StaffReadActivity`, `STAFF_POSITIONS`); Task 2 (`STAFF_VIEW`, `CLEF_SCALE`, `staffGeometry`, `staffLineYs`, `notePhrase`, `shuffledOrder`); existing `ActionButton`, `playEvents`, `stopClip`, `starsForAttempts`, `useColors`, `useLanguage`, `TYPE`, `SPACE`, `RADIUS`.
- Produces: `StaffNotation` props `{ note?: number; ghost?: number | null; onTap?: (pos: number) => void; blocked?: readonly number[]; label: string }`; `ClefDrawing` props `{ clef: Clef; label: string }`; `StaffReadView({ activity: StaffReadActivity, onDone(stars) })`. New locale keys (ar / en pairs given below).

- [ ] **Step 1: Locale keys.** Add to `services/locales/ar.ts` after the `musicAskUnsteady` area's last music key (find the last `musicAsk…` / `musicCard…` key with `grep -n "music" artifacts/mobile/services/locales/ar.ts`) and to `en.ts` at the matching place — keys identical in both files:

| key | ar | en |
| --- | --- | --- |
| `musicStaffImage` | `'المدرّج الموسيقي'` | `'Music staff'` |
| `musicStaffNamePrompt` | `'ما اسم هذه النوتة؟'` | `'What is this note called?'` |
| `musicStaffLinePrompt` | `'هل النوتة على خط أم في فراغ؟'` | `'Is the note on a line or in a space?'` |
| `musicStaffOnLine` | `'على خط'` | `'On a line'` |
| `musicStaffInSpace` | `'في فراغ'` | `'In a space'` |
| `musicStaffPlacePrompt` | `(name: string) => \`انقر على المدرّج لتضع النوتة «${name}»، ثم اضغط «تأكيد»\`` | `(name: string) => \`Tap the staff where the note “${name}” goes, then press “Check”\`` |
| `musicStaffCheck` | `'تأكيد'` | `'Check'` |
| `musicStaffPosN` | `(n: number) => \`المكان ${n} على المدرّج\`` | `(n: number) => \`Staff position ${n}\`` |
| `musicStaffClefPrompt` | `'أيّ هذه المفاتيح هو مفتاح (صول)؟'` | `'Which of these is the treble (G) clef?'` |
| `musicClefN` | `(n: number) => \`المفتاح رقم ${n}\`` | `(n: number) => \`Clef ${n}\`` |

(Use the file's existing style for function-valued keys: copy `musicChoiceN`'s form.)

- [ ] **Step 2: Create `StaffNotation.tsx`.**

```tsx
/**
 * The treble staff: five lines, one note head, a hand-drawn treble clef, and (for a `place` item) nine tap bands, one
 * per position. Vector only (react-native-svg). Never mirrored: music reads left to right in an RTL screen. The clef
 * is drawn as a path, not the Unicode character, which Android system fonts and many web fonts lack. The path is a
 * first drawing: compare it with the book's page and adjust it in a browser before shipping.
 */
import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path } from 'react-native-svg';
import { STAFF_POSITIONS, type Clef } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { CLEF_SCALE, STAFF_VIEW, staffGeometry, staffLineYs } from '@/services/music/staff';

const { W, H, CLEF_W, LEFT, RIGHT, NOTE_X, STEP, BOTTOM_Y } = STAFF_VIEW;

// Drawn on a grid whose bottom line is y=100 and line gap 16; CLEF_SCALE and the transforms below fit it to the staff.
const TREBLE =
  'M 41 100 C 41 80 62 70 62 56 C 62 40 52 28 46 22 C 40 30 38 40 40 54 C 42 74 48 100 48 112 C 48 124 38 128 32 122 C 26 116 32 108 38 110 C 44 112 44 120 38 120 M 36 84 C 30 76 40 66 54 66 C 70 66 74 84 62 92 C 52 98 38 92 40 80 C 42 72 52 70 56 76';
const BASS = 'M 30 52 C 50 48 64 58 62 72 C 60 88 46 100 28 110';

// Maps the drawing grid (bottom line y=100) onto the staff's bottom line.
const FIT_Y = BOTTOM_Y - 100 * CLEF_SCALE;
const FIT_X = -30;

function ClefPath({ clef, ink }: { clef: Clef; ink: string }) {
  const stroke = { fill: 'none', stroke: ink, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  if (clef === 'bass') {
    return (
      <G transform={`translate(${FIT_X} ${FIT_Y}) scale(${CLEF_SCALE})`}>
        <Path d={BASS} {...stroke} />
        <Circle cx={30} cy={52} r={4} fill={ink} />
        <Circle cx={72} cy={44} r={2.6} fill={ink} />
        <Circle cx={72} cy={60} r={2.6} fill={ink} />
      </G>
    );
  }
  // The reversed clef is the treble clef mirrored about the clef box's middle.
  const flip = clef === 'reversed';
  const transform = flip ? `translate(${CLEF_W + 15} ${FIT_Y}) scale(${-CLEF_SCALE} ${CLEF_SCALE})` : `translate(${FIT_X} ${FIT_Y}) scale(${CLEF_SCALE})`;
  return (
    <G transform={transform}>
      <Path d={TREBLE} {...stroke} />
    </G>
  );
}

function Lines({ ink, from, to }: { ink: string; from: number; to: number }) {
  return (
    <>
      {staffLineYs().map(y => (
        <Line key={y} x1={from} y1={y} x2={to} y2={y} stroke={ink} strokeWidth={1.4} />
      ))}
    </>
  );
}

function NoteHead({ pos, ink, faint }: { pos: number; ink: string; faint?: boolean }) {
  const { y } = staffGeometry(pos);
  const up = pos < 4; // the stem goes up from low notes, down from the rest
  const sx = up ? NOTE_X + 10.5 : NOTE_X - 10.5;
  return (
    <G opacity={faint ? 0.45 : 1}>
      <Ellipse cx={NOTE_X} cy={y} rx={11} ry={7.5} transform={`rotate(-20 ${NOTE_X} ${y})`} fill={ink} />
      <Line x1={sx} y1={y} x2={sx} y2={up ? y - 4 * STEP * 1.2 : y + 4 * STEP * 1.2} stroke={ink} strokeWidth={2.2} strokeLinecap="round" />
    </G>
  );
}

export function StaffNotation({ note, ghost, onTap, blocked = [], label }: { note?: number; ghost?: number | null; onTap?: (pos: number) => void; blocked?: readonly number[]; label: string }) {
  const colors = useColors();
  const ink = colors.foreground;
  return (
    <View accessible={!onTap} accessibilityRole="image" accessibilityLabel={label} style={{ width: '100%', maxWidth: 400, alignSelf: 'center', direction: 'ltr', aspectRatio: W / H }}>
      <Svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ position: 'absolute' }}>
        <Lines ink={ink} from={LEFT} to={RIGHT} />
        <ClefPath clef="treble" ink={ink} />
        {ghost !== null && ghost !== undefined ? <NoteHead pos={ghost} ink={colors.primary} faint /> : null}
        {note !== undefined ? <NoteHead pos={note} ink={ink} /> : null}
      </Svg>
      {onTap
        ? Array.from({ length: STAFF_POSITIONS }, (_, p) => {
            const top = staffGeometry(p).y - STEP / 2;
            const off = blocked.includes(p);
            return (
              <Pressable
                key={p}
                onPress={() => onTap(p)}
                disabled={off}
                accessibilityRole="button"
                accessibilityLabel={`${label} ${p + 1}`}
                aria-disabled={off}
                style={{ position: 'absolute', left: 0, right: 0, top: `${(top / H) * 100}%`, height: `${(STEP / H) * 100}%` }}
              />
            );
          })
        : null}
    </View>
  );
}

/** A staff with only a clef on it: one of the three choices of a `clef` item. */
export function ClefDrawing({ clef, label }: { clef: Clef; label: string }) {
  const colors = useColors();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: '100%', aspectRatio: CLEF_W / H, direction: 'ltr' }}>
      <Svg viewBox={`0 0 ${CLEF_W} ${H}`} width="100%" height="100%">
        <Lines ink={colors.foreground} from={LEFT} to={CLEF_W - 8} />
        <ClefPath clef={clef} ink={colors.foreground} />
      </Svg>
    </View>
  );
}
```
Note `accessibilityLabel={`${label} ${p + 1}`}` for the bands: replace with `t('musicStaffPosN', p + 1)` by passing a `bandLabel: (pos:number)=>string` prop instead (the component has no `t`): change the signature to take `bandLabel?: (pos: number) => string` and use it. Do that rather than the template string above.

- [ ] **Step 3: Create `StaffReadView.tsx`.**

```tsx
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CLEFS, SOLFEGE, isLine, solfegeAt, type StaffReadActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { notePhrase } from '@/services/music/staff';
import { shuffledOrder } from '@/services/music/order';
import { playEvents, stopClip } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { ClefDrawing, StaffNotation } from './StaffNotation';

/**
 * Grade 4's staff lesson. Four ways to ask about the treble staff; none needs sound, so a child who cannot hear can
 * finish it. A correct answer plays the note. `place` is select-then-confirm: a tap moves a ghost note, «تأكيد» submits.
 * Option keys: `name` — index in `choices`; `line-or-space` — 0 line, 1 space; `clef` — index in CLEFS; `place` — position.
 */
export function StaffReadView({ activity, onDone }: { activity: StaffReadActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { mode, pos } = activity;
  const optionCount = mode === 'name' ? activity.choices!.length : mode === 'line-or-space' ? 2 : mode === 'clef' ? CLEFS.length : 0;
  const order = useMemo(() => shuffledOrder(optionCount), [activity.id, optionCount]);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    setPicked(null);
    return () => stopClip();
  }, [activity.id]);

  const correctKey = mode === 'name' ? activity.answer! : mode === 'line-or-space' ? (isLine(pos) ? 0 : 1) : mode === 'clef' ? 0 : pos;
  const nameOf = (solfegeIndex: number) => SOLFEGE[solfegeIndex]![lang === 'ar' ? 'ar' : 'en'];

  const submit = (key: number) => {
    if (solved || wrong.includes(key)) return;
    const next = attempts + 1;
    setAttempts(next);
    if (key === correctKey) {
      setSolved(true);
      setPicked(null);
      if (mode !== 'clef') void playEvents(notePhrase(pos).events);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, key]);
      setPicked(null);
    }
  };

  const prompt =
    mode === 'name' ? t('musicStaffNamePrompt') : mode === 'line-or-space' ? t('musicStaffLinePrompt') : mode === 'clef' ? t('musicStaffClefPrompt') : t('musicStaffPlacePrompt', nameOf(solfegeAt(pos)));
  const message = solved ? 'musicCorrect' : wrong.length > 0 ? 'musicTryAgain' : null;

  return (
    <View style={{ gap: SPACE.md }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: 'center' }}>{prompt}</Text>

      {mode === 'name' || mode === 'line-or-space' ? <StaffNotation note={pos} label={t('musicStaffImage')} /> : null}
      {mode === 'name' || mode === 'line-or-space' ? (
        <View style={{ flexDirection: 'row', gap: SPACE.sm, justifyContent: 'center', flexWrap: 'wrap' }}>
          {order.map(k => {
            const right = solved && k === correctKey;
            const label = mode === 'name' ? nameOf(activity.choices![k]!) : t(k === 0 ? 'musicStaffOnLine' : 'musicStaffInSpace');
            return <ActionButton key={k} label={label} outline={!right} disabled={wrong.includes(k) || (solved && !right)} onPress={() => submit(k)} />;
          })}
        </View>
      ) : null}

      {mode === 'place' ? (
        <>
          <StaffNotation
            note={solved ? pos : undefined}
            ghost={solved ? null : picked}
            onTap={solved ? undefined : p => setPicked(p)}
            blocked={wrong}
            bandLabel={p => t('musicStaffPosN', p + 1)}
            label={t('musicStaffImage')}
          />
          <ActionButton label={t('musicStaffCheck')} disabled={solved || picked === null} onPress={() => picked !== null && submit(picked)} />
        </>
      ) : null}

      {mode === 'clef' ? (
        <View style={{ flexDirection: 'row', gap: SPACE.sm, direction: 'ltr' }}>
          {order.map((k, position) => {
            const isWrong = wrong.includes(k);
            const right = solved && k === correctKey;
            return (
              <Pressable
                key={k}
                onPress={() => submit(k)}
                disabled={solved || isWrong}
                accessibilityRole="button"
                accessibilityLabel={t('musicClefN', position + 1)}
                aria-disabled={solved || isWrong}
                style={{
                  flex: 1,
                  minHeight: 44,
                  padding: SPACE.sm,
                  borderRadius: RADIUS.lg,
                  borderWidth: 3,
                  borderColor: right ? colors.primary : colors.border,
                  backgroundColor: right ? colors.selected : colors.card,
                  opacity: isWrong && !solved ? 0.35 : 1,
                }}
              >
                <ClefDrawing clef={CLEFS[k]!} label={t('musicClefN', position + 1)} />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {message ? <Text style={{ color: solved ? colors.primary : colors.mutedForeground, fontFamily: solved ? 'ReadexPro_700Bold' : undefined, textAlign: 'center' }}>{t(message)}</Text> : null}
    </View>
  );
}
```
Check `SPACE.sm/md` and `RADIUS.lg` exist in `@/constants/theme` (SoundContrastView imports `RADIUS, SPACE, TYPE` and uses `SPACE.sm/md/xl`, `RADIUS.lg/pill`: fine). In `StaffNotation`, rename the `onTap` band `accessibilityLabel` to `bandLabel?.(p) ?? label`, and add `bandLabel` to its props type.

- [ ] **Step 4: Verify.** From `artifacts/mobile`: `pnpm run typecheck` (or root typecheck) clean. Run `services/__tests__/i18n*.test.ts` and the guard tests: `cornerTheme`, `typeFloor`, `designScale`, `iconSystem`, `ariaState`, `glyphs` (each with the node command from Global Constraints) — all PASS. Then render the screens (Step 5).

- [ ] **Step 5: Look at it.** Start `pnpm run dev:mobile:web` (port 8081) in the background and open the music room Grade 4 «المُدَرَّجُ الموسيقيُّ ومِفتاحُ (صول)» lesson in Playwright (light and dark, phone 390x844 and desktop 1280x800); screenshot each of the six activities. Check: the clef reads as a treble clef and its spiral circles the second line from the bottom; the note head sits on a line or in a space exactly as `staffGeometry` says; the reversed clef is a clear mirror of the first; the tap bands line up with the positions; nothing is mirrored under `lang=ar` RTL. If the clef path looks wrong, adjust the `TREBLE` path constants (they are a first drawing) until it reads as a treble clef, and state in your report what you changed. If you cannot run the web build in this container, say so and mark the visual check as not done instead of claiming it.

- [ ] **Step 6: Commit** the two components and the two locale files "feat(music): staff drawing and the staff-read screen".

---

### Task 4: The `stress-id` screen and the accent mark on `BarNotation`

**Files:**
- Create: `artifacts/mobile/components/music/StressView.tsx`
- Modify: `artifacts/mobile/components/music/BarNotation.tsx`, `artifacts/mobile/services/locales/ar.ts`, `en.ts`

**Interfaces:**
- Consumes: `StressActivity`, `isDelayedStress`; `stressPhrase`; `beatMs`; `shuffledOrder` not needed; `UNIT_W/PAD_L/PAD_R/NOTE_OFFSET/barWidth/symbolXs` (Task 2); existing `ActionButton`, `playEvents`, `stopClip`, `starsForAttempts`.
- Produces: `BarNotation` gains optional `accents?: readonly number[]` (indices of symbols to mark with `>`); `StressView({ activity: StressActivity, onDone(stars) })`. Locale keys below.

- [ ] **Step 1: Locale keys** (same style as Task 3):

| key | ar | en |
| --- | --- | --- |
| `musicStressHearPrompt` | `'استمع إلى البطاقتين، ثم اختر التي فيها النبر المتأخر'` | `'Listen to both cards, then pick the one with the delayed stress'` |
| `musicStressReadPrompt` | `'انظر إلى علامات النبر (>) ثم اختر'` | `'Look at the accent marks (>), then choose'` |
| `musicStressStrong` | `'النبر على الضربة القوية'` | `'The stress is on the strong beat'` |
| `musicStressDelayed` | `'النبر متأخر'` | `'The stress is delayed'` |

Existing keys reused: `musicListen`, `musicNoSound`, `musicTryAgain`, `musicCorrect`, `musicHearBoth`, `musicCardN`, `musicHearCardN`, `musicRhythmImage`, `musicContrastIntro` is NOT reused (it is about contrasts); the hear screen has only the prompt line.

- [ ] **Step 2: Edit `BarNotation.tsx`.** (a) Replace the local `UNIT_W`, `PAD_L`, `PAD_R` constants with `import { NOTE_OFFSET, PAD_R as _unused …` — concretely: delete the three `const UNIT_W/PAD_L/PAD_R` lines and add `import { PAD_L, UNIT_W, barWidth, symbolXs } from '@/services/music/notationLayout';`. Keep `H` and `LINE`. (b) Replace the width / symbol positioning with the shared layout: `const W = barWidth(bar);` and in the map use `const xs = symbolXs(bar);` computed once above, `const cx = xs[i]!;` (drop the `at` accumulator). (c) Add the prop: signature `{ bar, sig, active = -1, label, accents = [] }: { …; accents?: readonly number[] }`. (d) Inside the per-symbol fragment, after `<NoteSymbol …/>`, add:

```tsx
{accents.includes(i) ? <Path d={`M${cx - 4} 4 L${cx + 8} 9 L${cx - 4} 14`} fill="none" stroke={ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" /> : null}
```
No other change: existing drawings stay byte-identical for bars without accents. After the edit run `musicLayout.test.ts` and the slice-1 guard tests again.

- [ ] **Step 3: Create `StressView.tsx`.** Two modes in one file.

```tsx
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Bar } from '@workspace/curriculum/music';
import type { StressActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { beatMs } from '@/services/music/phrases';
import { stressPhrase } from '@/services/music/stress';
import { playEvents, stopClip } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BarNotation } from './BarNotation';

const GAP_MS = 400;
const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const QUARTER: Bar[number] = { value: 'quarter' };

/**
 * Grade 5's delayed stress. `hear`: two neutral cards (one dot, two dots) that play the same notes and differ only in
 * where the accent falls; both must be heard before the answer, a wrong answer replays both. `read`: one bar is drawn
 * with accent marks and the child says whether the stress is on the strong beat or delayed; the choices need no sound,
 * and a correct answer plays the bar.
 */
export function StressView({ activity, onDone }: { activity: StressActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const reduceMotion = useReduceMotion();
  const { mode, beats, tempo } = activity;
  const cards = mode === 'hear' ? ([stressPhrase(beats, activity.accents, tempo), stressPhrase(beats, activity.other!, tempo)] as const) : null;
  const litMs = cards ? cards[0].totalMs : 0; // the two cards are the same length, so lighting tells nothing
  const [heard, setHeard] = useState<[boolean, boolean]>([false, false]);
  const [lit, setLit] = useState<0 | 1 | null>(null);
  const [noSound, setNoSound] = useState(false);
  const [early, setEarly] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [busy, setBusy] = useState(false);
  const gen = useRef(0);

  useEffect(() => {
    setHeard([false, false]);
    setLit(null);
    setNoSound(false);
    setEarly(false);
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    setBusy(false);
    return () => {
      gen.current++;
      stopClip();
    };
  }, [activity.id]);

  const playBoth = async (g: number): Promise<boolean> => {
    for (const i of [0, 1] as const) {
      const t0 = await playEvents(cards![i].events);
      if (g !== gen.current) return false;
      if (t0 === null) {
        setNoSound(true);
        return false;
      }
      setNoSound(false);
      setLit(i);
      await sleep(litMs + GAP_MS);
      if (g !== gen.current) return false;
      setLit(null);
    }
    return true;
  };
  const hear = async (i: 0 | 1) => {
    const g = ++gen.current;
    const t0 = await playEvents(cards![i].events);
    if (g !== gen.current) return;
    setNoSound(t0 === null);
    if (t0 === null) return;
    setHeard(h => (i === 0 ? [true, h[1]] : [h[0], true]));
    setEarly(false);
    setLit(i);
    await sleep(litMs);
    if (g !== gen.current) return;
    setLit(null);
  };
  const replayBoth = async () => {
    const g = ++gen.current;
    setBusy(true);
    await playBoth(g);
    if (g !== gen.current) return;
    setBusy(false);
  };

  const finish = (key: number) => {
    const next = attempts + 1;
    setAttempts(next);
    if (key === activity.answer) {
      gen.current++;
      stopClip();
      setLit(null);
      setSolved(true);
      if (mode === 'read') void playEvents(stressPhrase(beats, activity.accents, tempo).events);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, key]);
      if (mode === 'hear') void replayBoth();
    }
  };
  const pickCard = (i: 0 | 1) => {
    if (solved || busy || wrong.includes(i)) return;
    if (!heard[0] || !heard[1]) {
      setEarly(true);
      return;
    }
    finish(i);
  };
  const pickRead = (k: 0 | 1) => {
    if (solved || wrong.includes(k)) return;
    finish(k);
  };

  const ready = heard[0] && heard[1];
  const message = solved ? 'musicCorrect' : early && !ready ? 'musicHearBoth' : wrong.length > 0 ? 'musicTryAgain' : null;
  const bar: Bar = Array.from({ length: beats }, () => QUARTER);

  return (
    <View style={{ gap: SPACE.md }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: 'center' }}>
        {t(mode === 'hear' ? 'musicStressHearPrompt' : 'musicStressReadPrompt')}
      </Text>

      {mode === 'hear' ? (
        <View style={{ flexDirection: 'row', gap: SPACE.md, direction: 'ltr' }}>
          {([0, 1] as const).map(i => {
            const isLit = lit === i;
            const isWrong = wrong.includes(i);
            return (
              <View key={i} style={{ flex: 1, gap: SPACE.sm }}>
                <Pressable
                  onPress={() => pickCard(i)}
                  disabled={solved || isWrong}
                  accessibilityRole="button"
                  accessibilityLabel={t('musicCardN', i + 1)}
                  aria-disabled={solved || isWrong || !ready}
                  style={{
                    flex: 1,
                    minHeight: 120,
                    borderRadius: RADIUS.lg,
                    borderWidth: 3,
                    borderColor: solved && i === activity.answer ? colors.primary : isLit ? colors.primary : colors.border,
                    backgroundColor: isLit && !reduceMotion ? colors.selected : colors.card,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: isWrong && !solved ? 0.35 : ready || solved ? 1 : 0.7,
                  }}
                >
                  <View style={{ flexDirection: 'row', gap: SPACE.md }}>
                    {Array.from({ length: i + 1 }, (_, d) => (
                      <View key={d} style={{ width: 28, height: 28, borderRadius: RADIUS.pill, backgroundColor: colors.primary }} />
                    ))}
                  </View>
                </Pressable>
                <Pressable
                  onPress={() => void hear(i)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={t('musicHearCardN', i + 1)}
                  aria-disabled={busy}
                  style={{ minHeight: 44, minWidth: 44, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.xl, borderRadius: RADIUS.lg, borderWidth: 2, borderColor: colors.primary, opacity: busy ? 0.45 : 1 }}
                >
                  <Ionicons name="volume-high" size={24} color={colors.primary} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : (
        <>
          <BarNotation bar={bar} sig={{ beats, unit: 4 }} accents={activity.accents} label={t('musicRhythmImage')} />
          <View style={{ gap: SPACE.sm }}>
            {([0, 1] as const).map(k => {
              const right = solved && k === activity.answer;
              return (
                <ActionButton key={k} label={t(k === 0 ? 'musicStressStrong' : 'musicStressDelayed')} outline={!right} disabled={wrong.includes(k) || (solved && !right)} onPress={() => pickRead(k)} />
              );
            })}
          </View>
        </>
      )}
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      {message ? <Text style={{ color: solved ? colors.primary : colors.mutedForeground, fontFamily: solved ? 'ReadexPro_700Bold' : undefined, textAlign: 'center' }}>{t(message)}</Text> : null}
    </View>
  );
}
```
Remove the unused imports your editor flags (`beatMs` if unused; both `Bar` imports merged into one `import type { Bar, StressActivity }`). The two cards are the same length by construction (`musicStress.test.ts`), so lighting reveals nothing. In `read` mode a drawn bar shows only one accent mark and every note is a quarter, so the picture carries no other tell.

- [ ] **Step 4: Verify.** Typecheck; `musicLayout`, `musicStress` and the guard tests (`cornerTheme`, `typeFloor`, `designScale`, `iconSystem`, `ariaState`, `i18n`) PASS; confirm `BarNotation` bars without `accents` still draw as before by viewing a slice-1 rhythm-read screen in the browser (Task 3 Step 5's server; skip the screenshot only if the web build cannot run, and say so). Look at the stress read screen: the `>` sits above the right note and is not clipped (the view box top is y=0; the mark is at y 4–14, the flag tops reach y=22).

- [ ] **Step 5: Commit** `StressView.tsx`, `BarNotation.tsx`, the two locale files "feat(music): delayed-stress screen and accent marks on bars".

---

### Task 5: The `two-line-read` screen

**Files:**
- Create: `artifacts/mobile/components/music/TwoLineView.tsx`
- Modify: `artifacts/mobile/services/locales/ar.ts`, `en.ts`

**Interfaces:**
- Consumes: `TwoLineActivity`; `twoLinePhrase`; `shuffledOrder`; `BarNotation`; `playEvents`, `stopClip`, `starsForAttempts`, `ActionButton`.
- Produces: `TwoLineView({ activity: TwoLineActivity, onDone(stars) })`. Locale keys: `musicTwoLinePrompt` ar `'استمع إلى الخطين معًا، ثم اختر الخط السفلي الذي سمعته'` / en `'Listen to both lines together, then pick the bottom line you heard'`; `musicTwoLineTop` ar `'الخط العلوي'` / en `'Top line'`; `musicTwoLineBottom` ar `'الخط السفلي'` / en `'Bottom line'`.

- [ ] **Step 1: Locale keys** as above.

- [ ] **Step 2: Create `TwoLineView.tsx`.** Modelled on `RhythmReadView` (same gates, same shuffle, same stars), with the top line drawn over every candidate:

```tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { TwoLineActivity } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { twoLinePhrase } from '@/services/music/twoLine';
import { shuffledOrder } from '@/services/music/order';
import { playEvents, stopClip } from '@/services/music/playClip';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import { ActionButton } from './ActionButton';
import { BarNotation } from './BarNotation';

/**
 * Hear a top line and a bottom line together (the top an octave higher), then pick which written bottom line was
 * played. Each choice is drawn as the top line over that candidate; the two rows share one margin and one unit width
 * (`notationLayout.ts`), so a beat in the top row sits straight above the same beat in the bottom row. The choices are
 * shuffled on every open and unlock after the first listen; replay is free.
 */
export function TwoLineView({ activity, onDone }: { activity: TwoLineActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const order = useMemo(() => shuffledOrder(activity.choices.length), [activity.id, activity.choices.length]);
  const [heard, setHeard] = useState(false);
  const [noSound, setNoSound] = useState(false);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const [pending, setPending] = useState(false);
  const gen = useRef(0);

  useEffect(() => {
    setHeard(false);
    setNoSound(false);
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    setPending(false);
    return () => {
      gen.current++;
      stopClip();
    };
  }, [activity.id]);

  const listen = async () => {
    if (pending) return;
    const g = ++gen.current;
    setPending(true);
    const t0 = await playEvents(twoLinePhrase(activity.top, activity.choices[activity.answer]!, activity.tempo).events);
    if (g !== gen.current) return;
    setPending(false);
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
    <View style={{ gap: SPACE.md }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: 'center' }}>{t('musicTwoLinePrompt')}</Text>
      <ActionButton label={t('musicListen')} disabled={pending} onPress={() => void listen()} />
      {noSound ? <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicNoSound')}</Text> : null}
      <View style={{ gap: SPACE.sm }}>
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
              aria-disabled={!heard || isWrong || solved}
              style={{
                padding: SPACE.sm,
                borderRadius: RADIUS.lg,
                borderWidth: 2,
                borderColor: isRight ? colors.primary : colors.border,
                backgroundColor: isRight ? colors.selected : colors.card,
                opacity: isWrong ? 0.35 : heard ? 1 : 0.6,
              }}
            >
              <BarNotation bar={activity.top} sig={activity.sig} label={t('musicTwoLineTop')} />
              <BarNotation bar={activity.choices[choice]!} sig={activity.sig} label={t('musicTwoLineBottom')} />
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

- [ ] **Step 3: Verify.** Typecheck, guard tests and `i18n` PASS. Look at it in the browser: the two rows of each card line up note for note, and a beat in the top row is directly above the same beat in the bottom row (draw a vertical ruler with Playwright `page.evaluate` or compare screenshots; report what you saw). If the web build cannot run, say the alignment check was not done.

- [ ] **Step 4: Commit** `TwoLineView.tsx` and the two locale files "feat(music): two-line rhythm reading screen".

---

### Task 6: Wiring, hub wording, «ما الجديد», status log, full verification

**Files:**
- Modify: `artifacts/mobile/app/curriculum/arts/[lessonId].tsx`, `artifacts/mobile/services/locales/ar.ts`, `en.ts`, `artifacts/mobile/services/whatsNew.ts`, `docs/status-log.md`

- [ ] **Step 1: Runner.** In `[lessonId].tsx` add the three imports next to the other views (`StaffReadView`, `StressView`, `TwoLineView`) and, inside `<View key={activity!.id}>`, three more branches in the same style as the existing ones:

```tsx
{activity!.kind === 'staff-read' ? <StaffReadView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
{activity!.kind === 'stress-id' ? <StressView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
{activity!.kind === 'two-line-read' ? <TwoLineView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
```

- [ ] **Step 2: Hub subtitle.** Change only the two `musicIntro` strings (it is rendered as the hub's subtitle and must stop saying rhythm only): ar `'تدرّب على الإيقاع والمدرّج الموسيقي والنبر مع دروس كتاب التربية الفنية والموسيقية والمسرحية'`, en `'Practise rhythm, the staff and stress with the lessons of the Art, Music and Drama book'`. `musicEntryHint` («استمع إلى الإيقاع وانقره وتعلّم قراءته») is the library tile's hint; leave it. `musicGradesNote` stays.

- [ ] **Step 3: «ما الجديد».** In `whatsNew.ts` insert a new entry as the FIRST element of `WHATS_NEW` (above every existing entry; the list is newest first and a test checks the dates never increase going down, so if the current top entry is dated later than the day you are merging, use that date or the later one):

```ts
  {
    id: 'music-room-staff',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-11',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewMusicStaffTitle',
    bodyKey: 'whatsNewMusicStaffBody',
    route: '/curriculum/arts',
  },
```
Add the keys next to the `whatsNewMusic*` ones in both locales: title ar `'غرفة الموسيقى: المدرّج والنبر'` / en `'Music Room: the staff and stress'`; body ar `'ثلاثة دروس جديدة للصفين الرابع والخامس: المدرّج الموسيقي ومفتاح (صول)، والنبر المتأخر، والقراءة الإيقاعية من خطين.'` / en `'Three new lessons for Grades 4 and 5: the music staff and the treble clef, delayed stress, and reading rhythm from two lines.'`. Do not touch the `music-room` entry or its keys.

- [ ] **Step 4: Status log.** Add a section at the TOP of `docs/status-log.md`, directly under the header paragraph (above the newest existing section), titled `## Music room, slice 3: the staff, delayed stress and two-line reading (Grades 4–5) — 2026-12-11`, with these parts: **What** (18 activities, three kinds, files, no schema/API/native change; a web deploy plus an OTA, no `app.json` version bump); **Verified** (list exactly what you ran in Step 5 and its result — never claim a visual check you did not make); **Not verified / known limits**: the treble clef is a hand-drawn path and its look was checked only as stated; **the solfège names are inferred from the lesson title «مفتاح (صول)» — the arts book's text is not in the repo, so someone with the book must confirm them**; delayed-accent audibility on a phone speaker (gain 0.95 vs 0.35 and length 0.9 vs 0.5 of a beat are first guesses); two-line alignment proven in pure code (`musicLayout.test.ts`), seen on a screen only as stated; place-mode tap targets are about 21–23 points high (select-then-confirm mitigates); drawing the clef or writing dictated notes (objectives 2 and 3 of the staff lesson) is replaced by recognising and placing notes, so the lesson is **not** claimed covered; Grade 5 u2_l5 (Saidi/Sengin) is deliberately not built (slice 4, needs a music-teacher-reviewed source). Write it in the same plain style as the entry below it.

- [ ] **Step 5: Full verification** (run each and read the result; the mobile suite prints nothing for minutes, that is not a hang):
  1. `cd /home/user/Iqraa && pnpm run typecheck` → clean.
  2. `cd lib/curriculum && pnpm test && pnpm run verify` → 0 failures, 0 errors.
  3. `cd artifacts/mobile && pnpm test` → 0 failures. If the type-scale / designScale / typeFloor guards fail, the cause is a hand-written font size or a literal under 14 in a new file: use `TYPE.*`.
  4. `cd artifacts/api-server && pnpm build && pnpm test` only if `git diff --stat origin/main` touches api-server (it should not; skip otherwise).
  5. Web smoke: build or run the web app and open the music room hub → each of the three new lessons; play each activity once to completion (use Playwright; sound can be silent). Report anything that could not be run.
  If a check fails, fix the cause (never skip a test), re-run, and say what you fixed.

- [ ] **Step 6: Commit** the runner, both locale files, `whatsNew.ts`, `docs/status-log.md` "feat(music): wire slice 3 into the runner and hub; what's new; status log". Do not push, mark ready or merge: that is the controller's step after the final review.
