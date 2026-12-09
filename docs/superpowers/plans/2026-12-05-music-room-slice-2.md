# Music Room Slice 2 (Grade 1 sound contrast) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Grade 1 students practise the six listening contrasts of the art-and-music book's unit 2 (`u2_l4`–`u2_l9`): hear two sounds, tap the one that matches a picture-and-word ask.

**Architecture:** One new activity kind, `sound-contrast`, whose data lives in `lib/curriculum/src/music` (which contrast, which pole is asked, which card is right). The two sounds are generated, not stored: `services/music/contrast.ts` builds both phrases from the contrast so they differ in exactly one property, and the existing `playEvents` plays them. A new view shows two neutral cards plus an ask carrying the pole's pictogram. The runner, hub, progress store and corner are reused unchanged apart from wiring.

**Tech Stack:** TypeScript, Expo/React Native (+ web), react-native-svg, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-05-music-room-slice-2-design.md` (read it first; slice 1's spec is `2026-12-04-music-room-design.md`).

## Global Constraints

- Sound is synthesized in code (`services/music/synth.ts`); no recorded or text-to-speech audio.
- Progress is on-device only: no schema, API, native module or `app.json` `version` change.
- Corner code takes colours from `useColors()`, never `palette` (`cornerTheme.test.ts` scans `components/music`). Text on a `colors.primary` fill is `colors.primaryForeground`.
- ar and en strings stay in parity in `artifacts/mobile/services/i18n.ts` (`i18n.test.ts`). Latin product name is "Iqrra"; no model names in code or docs.
- Append to lists, never insert: activity ids are persisted in `@iqra_music_v1:<accountId>`.
- Mobile tests live in `artifacts/mobile/services/__tests__/`; anything loaded by `node --test` imports with explicit `.ts` extensions and must not import `react-native`/`expo-*`.
- Only the runner (`app/curriculum/arts/[lessonId].tsx`) calls `record`/`setLatency`/`clearLatency`.
- Do not raise a `designScale.test.ts` ceiling or add an `ariaState` exemption to make a test pass; reuse tokens (`TYPE`, `RADIUS`, `SPACE` in `constants/theme.ts`) instead. If a ceiling is genuinely exceeded by a necessary value, stop and report.
- No `sed -i`/`perl -pi` on source; use the Edit tool. `git add` named paths only. Merge, never rebase.
- Run from `/home/user/Iqraa`. Lib tests: `pnpm --filter @workspace/curriculum test`. Mobile tests: `cd artifacts/mobile && pnpm test` (prints nothing until done, minutes), or one file: `cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/<file>.test.ts`.

## File Structure

| File | Responsibility |
| --- | --- |
| `lib/curriculum/src/music/activities.ts` (modify) | `Contrast`, `CONTRAST_POLES`, `SoundContrastActivity`, the 24 activities, `MUSIC_LESSONS` for grade 1 |
| `lib/curriculum/src/__tests__/music.test.ts` (modify) | grade-1 lesson check, tempo test skips this kind, contrast-data tests |
| `artifacts/mobile/services/music/contrast.ts` (create) | `CONTRAST_POLE_PHRASES`, `contrastCards(activity)` — pure |
| `artifacts/mobile/services/__tests__/musicContrast.test.ts` (create) | exactly-one-property tests, key tests, loudness peak test |
| `artifacts/mobile/components/music/ContrastPictogram.tsx` (create) | one SVG drawing per (contrast, pole) |
| `artifacts/mobile/components/music/SoundContrastView.tsx` (create) | the activity screen: demo, ask, two cards, feedback |
| `artifacts/mobile/services/i18n.ts` (modify) | ask strings, new view strings, grades note, what's-new strings |
| `artifacts/mobile/app/curriculum/arts/[lessonId].tsx` (modify) | branch for the new kind, demo on the first activity |
| `artifacts/mobile/app/curriculum/arts/index.tsx` (modify) | grade chips in numeric order |
| `artifacts/mobile/services/whatsNew.ts` (modify) | entry `music-room-grade1` |
| `docs/status-log.md` (modify) | write-up at the top |

---

### Task 1: Activity data and its tests

**Files:**
- Modify: `lib/curriculum/src/music/activities.ts`
- Modify: `lib/curriculum/src/__tests__/music.test.ts`

**Interfaces:**
- Produces (used by every later task):
  - `type Contrast = 'loudness' | 'tempo' | 'length' | 'regularity' | 'pitch' | 'direction'`
  - `CONTRAST_POLES: Record<Contrast, readonly [string, string]>` — `loudness: ['loud','soft']`, `tempo: ['fast','slow']`, `length: ['long','short']`, `regularity: ['steady','unsteady']`, `pitch: ['high','low']`, `direction: ['rising','falling']`
  - `type SoundContrastActivity = Base & { kind: 'sound-contrast'; contrast: Contrast; ask: 0 | 1; answer: 0 | 1 }` where `ask` indexes the pole asked and `answer` is the card (0 = first, 1 = second) that plays it
  - `MusicActivity` now includes it; `MusicLesson.gradeId` is `'grade-1' | 'grade-4' | 'grade-5'`

- [ ] **Step 1: Write the failing tests** — in `lib/curriculum/src/__tests__/music.test.ts`:

Change the imports/`FIND` to include grade 1:

```ts
import { findG1CreativeArtsLessonByKbId } from '../catalogs/g1CreativeArts.ts';
// ...
const FIND = { 'grade-1': findG1CreativeArtsLessonByKbId, 'grade-4': findG4CreativeArtsLessonByKbId, 'grade-5': findG5CreativeArtsLessonByKbId } as const;
```

Make the tempo test skip the new kind (a contrast has no tap tempo to be slow enough for), by replacing its loop body:

```ts
test('tempo is slow enough for a child to tap', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind === 'sound-contrast') continue; // nothing is tapped
    assert.ok(a.tempo >= 60 && a.tempo <= 100, `${a.id}: tempo ${a.tempo}`);
  }
});
```

Append:

```ts
import { CONTRAST_POLES } from '../music/index.ts';

const CONTRAST = MUSIC_ACTIVITIES.filter(a => a.kind === 'sound-contrast');
const G1_CONTRAST_LESSONS = ['u2_l4', 'u2_l5', 'u2_l6', 'u2_l7', 'u2_l8', 'u2_l9'].map(l => `kbl-g1-arts-s1-nccd-${l}`);

test('Grade 1 has four sound-contrast activities for each of the six contrast lessons', () => {
  assert.equal(CONTRAST.length, 24);
  for (const lessonId of G1_CONTRAST_LESSONS) {
    assert.equal(CONTRAST.filter(a => a.lessonId === lessonId).length, 4, lessonId);
  }
});

test('each contrast lesson teaches one contrast, asks both poles twice, and uses both card positions', () => {
  for (const lessonId of G1_CONTRAST_LESSONS) {
    const own = CONTRAST.filter(a => a.lessonId === lessonId);
    assert.equal(new Set(own.map(a => a.kind === 'sound-contrast' && a.contrast)).size, 1, `${lessonId}: more than one contrast`);
    const asks = own.map(a => a.kind === 'sound-contrast' && a.ask);
    assert.equal(asks.filter(x => x === 0).length, 2, `${lessonId}: pole 0 not asked twice`);
    assert.equal(asks.filter(x => x === 1).length, 2, `${lessonId}: pole 1 not asked twice`);
    const answers = own.map(a => a.kind === 'sound-contrast' && a.answer);
    assert.ok(answers.includes(0) && answers.includes(1), `${lessonId}: the right card is always the same one`);
    for (let i = 2; i < answers.length; i++) {
      assert.ok(!(answers[i] === answers[i - 1] && answers[i] === answers[i - 2]), `${lessonId}: the right card is the same three times running`);
    }
  }
});

test('every contrast names two poles and its ask/answer are 0 or 1', () => {
  for (const a of CONTRAST) {
    if (a.kind !== 'sound-contrast') continue;
    assert.equal(CONTRAST_POLES[a.contrast].length, 2, a.id);
    assert.ok(a.ask === 0 || a.ask === 1, `${a.id}: ask`);
    assert.ok(a.answer === 0 || a.answer === 1, `${a.id}: answer`);
  }
});
```

- [ ] **Step 2: Run to verify failure** — `pnpm --filter @workspace/curriculum test` → fails (`CONTRAST_POLES` not exported, 0 activities).

- [ ] **Step 3: Implement** — in `activities.ts`:

Add after `MeterIdActivity`:

```ts
export type Contrast = 'loudness' | 'tempo' | 'length' | 'regularity' | 'pitch' | 'direction';
/** The two poles of each contrast, in the order the book names them (قويّ/ضعيف, أسرع/أبطأ, …). */
export const CONTRAST_POLES: Record<Contrast, readonly [string, string]> = {
  loudness: ['loud', 'soft'],
  tempo: ['fast', 'slow'],
  length: ['long', 'short'],
  regularity: ['steady', 'unsteady'],
  pitch: ['high', 'low'],
  direction: ['rising', 'falling'],
};
/**
 * Hear two sounds that differ in one property and pick the one asked for. `ask` is the pole asked (index into
 * `CONTRAST_POLES[contrast]`); `answer` is the card, first (0) or second (1), that plays it. The sounds themselves are
 * made by the app from `contrast` alone (`services/music/contrast.ts`), so a key cannot disagree with its sound.
 * `tempo` is the beat of the sound's spacing, kept only because every activity has one; nothing is tapped.
 */
export type SoundContrastActivity = Base & { kind: 'sound-contrast'; contrast: Contrast; ask: 0 | 1; answer: 0 | 1 };
```

Change the union to `export type MusicActivity = RhythmEchoActivity | RhythmReadActivity | MeterIdActivity | SoundContrastActivity;`

Add near the other id helpers:

```ts
const G1 = (n: number) => `kbl-g1-arts-s1-nccd-u2_l${n}`;

// Every lesson asks each pole twice and uses both cards; the two patterns alternate so the right card is not a habit.
const PATTERN_A = [[0, 0], [1, 1], [0, 1], [1, 0]] as const;
const PATTERN_B = [[1, 1], [0, 0], [1, 0], [0, 1]] as const;
const contrast = (n: number, c: Contrast, pattern: typeof PATTERN_A | typeof PATTERN_B): SoundContrastActivity[] =>
  pattern.map(([ask, answer], i) => ({ kind: 'sound-contrast', id: `g1-l${n}-contrast-${i + 1}`, lessonId: G1(n), tempo: 120, contrast: c, ask, answer }));
```

Append to `MUSIC_ACTIVITIES` (inside the array, after the g5 entries; keep the comment style):

```ts
  // Grade 1 — unit 2, the sound's properties. «الصَّوْتُ الْقَوِيُّ وَالضَّعيفُ»
  ...contrast(4, 'loudness', PATTERN_A),
  // «السُّرْعَةُ وَالْبُطْءُ»
  ...contrast(5, 'tempo', PATTERN_B),
  // «الصَّوْتُ الطَّويلُ وَالْقَصيرُ»
  ...contrast(6, 'length', PATTERN_A),
  // «الصَّوْتُ الْمُنْتَظِمُ وَغَيْرُ الْمُنْتَظِمِ»
  ...contrast(7, 'regularity', PATTERN_B),
  // «الصَّوْتُ الرَّفيعُ وَالصَّوْتُ الْغَليظُ»
  ...contrast(8, 'pitch', PATTERN_A),
  // «الصُّعودُ وَالْهُبوطُ في دَرَجَةِ الصَّوْتِ»
  ...contrast(9, 'direction', PATTERN_B),
```

Update `MusicLesson` and the derivation:

```ts
export type MusicLesson = { lessonId: string; gradeId: 'grade-1' | 'grade-4' | 'grade-5'; activityIds: string[] };
// in MUSIC_LESSONS:
    gradeId: lessonId.startsWith('kbl-g1-') ? 'grade-1' : lessonId.startsWith('kbl-g5-') ? 'grade-5' : 'grade-4',
```

Fix the file header comment's first lines if it says "Grade 4 and 5" only (read it; keep it true).

- [ ] **Step 4: Run to verify pass** — `pnpm --filter @workspace/curriculum test` → all pass, then `pnpm --filter @workspace/curriculum run verify`. Then `pnpm run typecheck` from the root: the mobile runner's `activity.kind` branches still compile (an unhandled kind is not a type error there); report any error that is a real one.

- [ ] **Step 5: Commit**

```bash
git add lib/curriculum/src/music/activities.ts lib/curriculum/src/__tests__/music.test.ts
git commit -m "feat(music): Grade 1 sound-contrast activity data

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 2: The sounds — `contrast.ts`

**Files:**
- Create: `artifacts/mobile/services/music/contrast.ts`
- Create: `artifacts/mobile/services/__tests__/musicContrast.test.ts`

**Interfaces:**
- Consumes: `Contrast`, `CONTRAST_POLES`, `SoundContrastActivity` (Task 1); `Phrase` from `./phrases.ts`; `renderPhrase`, `SynthEvent` from `./synth.ts`.
- Produces: `CONTRAST_POLE_PHRASES: Record<Contrast, readonly [Phrase, Phrase]>` and `contrastCards(a: SoundContrastActivity): readonly [Phrase, Phrase]` (card `a.answer` plays pole `a.ask`).

- [ ] **Step 1: Write the failing test** `musicContrast.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTRAST_POLES, MUSIC_ACTIVITIES, type Contrast } from '@workspace/curriculum/music';
import { CONTRAST_POLE_PHRASES, contrastCards } from '../music/contrast.ts';
import { renderPhrase } from '../music/synth.ts';

const CONTRASTS = Object.keys(CONTRAST_POLES) as Contrast[];
const same = <T,>(a: readonly T[], b: readonly T[]) => assert.deepEqual([...a], [...b]);
const parts = (c: Contrast) => {
  const [p0, p1] = CONTRAST_POLE_PHRASES[c];
  return { p0, p1, on0: p0.onsetsMs, on1: p1.onsetsMs, d0: p0.events.map(e => e.dur), d1: p1.events.map(e => e.dur), hz0: p0.events.map(e => e.hz), hz1: p1.events.map(e => e.hz), g0: p0.events.map(e => e.gain), g1: p1.events.map(e => e.gain) };
};
const gaps = (xs: readonly number[]) => xs.slice(1).map((x, i) => x - xs[i]!);

test('every contrast has two phrases, all notes, none longer than five seconds', () => {
  for (const c of CONTRASTS) {
    for (const p of CONTRAST_POLE_PHRASES[c]) {
      assert.ok(p.events.length >= 3, c);
      assert.ok(p.events.every(e => e.kind === 'note'), c);
      assert.ok(p.totalMs > 0 && p.totalMs <= 5000, `${c}: ${p.totalMs} ms`);
    }
  }
});

test('loudness: only the gain differs, by at least 4 to 1', () => {
  const x = parts('loudness');
  same(x.on0, x.on1); same(x.d0, x.d1); same(x.hz0, x.hz1);
  assert.ok(Math.min(...x.g0) / Math.max(...x.g1) >= 4);
});

test('tempo: same notes, the second pole is exactly twice as slow', () => {
  const x = parts('tempo');
  same(x.hz0, x.hz1); same(x.g0, x.g1);
  same(x.on1, x.on0.map(t => t * 2));
  same(x.d1, x.d0.map(d => d * 2));
});

test('length: only the note lengths differ, by at least 4 to 1', () => {
  const x = parts('length');
  same(x.on0, x.on1); same(x.hz0, x.hz1); same(x.g0, x.g1);
  x.d0.forEach((d, i) => assert.ok(d / x.d1[i]! >= 4));
});

test('regularity: one pole has equal gaps, the other clearly unequal ones, over the same span', () => {
  const x = parts('regularity');
  same(x.d0, x.d1); same(x.hz0, x.hz1); same(x.g0, x.g1);
  assert.equal(x.on0.length, x.on1.length);
  assert.equal(x.on0.at(-1), x.on1.at(-1));
  assert.equal(new Set(gaps(x.on0)).size, 1, 'steady pole has unequal gaps');
  const g = gaps(x.on1);
  assert.ok(Math.max(...g) / Math.min(...g) >= 3, 'unsteady pole is not clearly unsteady');
});

test('pitch: only the pitch differs, by at least 3 to 1', () => {
  const x = parts('pitch');
  same(x.on0, x.on1); same(x.d0, x.d1); same(x.g0, x.g1);
  assert.ok(Math.min(...(x.hz0 as number[])) / Math.max(...(x.hz1 as number[])) >= 3);
});

test('direction: the same notes in opposite order, the first pole rising', () => {
  const x = parts('direction');
  same(x.on0, x.on1); same(x.d0, x.d1); same(x.g0, x.g1);
  same(x.hz1, [...x.hz0].reverse());
  const up = x.hz0 as number[];
  assert.ok(up.every((h, i) => i === 0 || h > up[i - 1]!));
});

test('a soft pole is really quieter once rendered', () => {
  const peak = (s: Int16Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const [loud, soft] = CONTRAST_POLE_PHRASES.loudness;
  assert.ok(peak(renderPhrase(soft.events)) * 3 < peak(renderPhrase(loud.events)));
});

test('contrastCards puts the asked pole on the answer card, for every activity', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'sound-contrast') continue;
    const cards = contrastCards(a);
    assert.equal(cards[a.answer], CONTRAST_POLE_PHRASES[a.contrast][a.ask], a.id);
    assert.equal(cards[a.answer === 0 ? 1 : 0], CONTRAST_POLE_PHRASES[a.contrast][a.ask === 0 ? 1 : 0], a.id);
  }
});
```

- [ ] **Step 2: Run to verify failure** — the mobile test command for `musicContrast.test.ts` fails (module missing).

- [ ] **Step 3: Implement** `contrast.ts`:

```ts
/**
 * The sounds of a Grade 1 sound-contrast activity (docs/superpowers/specs/2026-12-05-music-room-slice-2-design.md).
 * Both phrases of a contrast are built here from the contrast alone, so they differ in exactly one property and an
 * activity's key (`answer`) cannot disagree with what is heard. Pure: `node --test` loads it.
 *
 * Margins are meant to be unmistakable on a phone speaker: loudness 4.5 to 1 (about 13 dB), tempo 2 to 1, length
 * 4.8 to 1, pitch 3 to 1. They are first guesses until tried on a device.
 */
import { CONTRAST_POLES, type Contrast, type SoundContrastActivity } from '@workspace/curriculum/music';
import type { Phrase } from './phrases.ts';

const BASE_HZ = 262; // middle C: audible on a small speaker, and the pitch contrast's low pole
const GAIN = 0.8;

type Note = { at: number; dur: number; hz: number; gain: number };
const phrase = (notes: readonly Note[]): Phrase => {
  const events = notes.map(n => ({ at: n.at, dur: n.dur, kind: 'note' as const, hz: n.hz, gain: n.gain }));
  return { events, onsetsMs: events.map(e => e.at), totalMs: Math.max(...notes.map(n => n.at + n.dur)) };
};
/** `n` notes `gap` ms apart. */
const evenly = (n: number, gap: number, dur: number, hz: number, gain: number): Phrase =>
  phrase(Array.from({ length: n }, (_, i) => ({ at: i * gap, dur, hz, gain })));
const atTimes = (times: readonly number[], dur: number, hz: number, gain: number): Phrase =>
  phrase(times.map(at => ({ at, dur, hz, gain })));
const melody = (hzs: readonly number[], gap: number, dur: number): Phrase =>
  phrase(hzs.map((hz, i) => ({ at: i * gap, dur, hz, gain: GAIN })));

const UP = [262, 330, 392, 523] as const;

export const CONTRAST_POLE_PHRASES: Record<Contrast, readonly [Phrase, Phrase]> = {
  loudness: [evenly(4, 500, 400, BASE_HZ, 0.9), evenly(4, 500, 400, BASE_HZ, 0.2)],
  tempo: [evenly(4, 500, 400, BASE_HZ, GAIN), evenly(4, 1000, 800, BASE_HZ, GAIN)],
  length: [evenly(3, 1400, 1200, BASE_HZ, GAIN), evenly(3, 1400, 250, BASE_HZ, GAIN)],
  regularity: [atTimes([0, 500, 1000, 1500, 2000], 200, BASE_HZ, GAIN), atTimes([0, 250, 1150, 1500, 2000], 200, BASE_HZ, GAIN)],
  pitch: [evenly(3, 700, 600, BASE_HZ * 3, GAIN), evenly(3, 700, 600, BASE_HZ, GAIN)],
  direction: [melody(UP, 500, 450), melody([...UP].reverse(), 500, 450)],
};

/** The two cards of an activity, in screen order: card `a.answer` plays the pole asked. */
export function contrastCards(a: SoundContrastActivity): readonly [Phrase, Phrase] {
  const [p0, p1] = CONTRAST_POLE_PHRASES[a.contrast];
  const asked = a.ask === 0 ? p0 : p1;
  const other = a.ask === 0 ? p1 : p0;
  return a.answer === 0 ? [asked, other] : [other, asked];
}

export { CONTRAST_POLES };
```

- [ ] **Step 4: Run to verify pass** — the one-file mobile test command → all pass. Then `pnpm run typecheck`.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/music/contrast.ts artifacts/mobile/services/__tests__/musicContrast.test.ts
git commit -m "feat(music): the six contrast sounds, one property apart

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 3: Pictograms and strings

**Files:**
- Create: `artifacts/mobile/components/music/ContrastPictogram.tsx`
- Modify: `artifacts/mobile/services/i18n.ts` (ar block near line 358–389, en block near line 4367–4396)

**Interfaces:**
- Produces: `ContrastPictogram({ contrast, pole, size }: { contrast: Contrast; pole: 0 | 1; size?: number })` (default size 96); `ASK_KEYS: Record<Contrast, readonly [AskKey, AskKey]>` exported from `components/music/askKeys.ts` — plain string keys that exist in both i18n blocks.
- i18n keys added (ar + en each): `musicAskLoud`, `musicAskSoft`, `musicAskFast`, `musicAskSlow`, `musicAskLong`, `musicAskShort`, `musicAskSteady`, `musicAskUnsteady`, `musicAskHigh`, `musicAskLow`, `musicAskRising`, `musicAskFalling`, `musicDemoWatch`, `musicDemoStart`, `musicHearBoth`, `musicCardN` (function `(n) =>`), `musicHearCardN` (function), `musicContrastIntro`, `whatsNewMusicG1Title`, `whatsNewMusicG1Body`; and **replace** the value of `musicGradesNote`.

- [ ] **Step 1: Strings.** Arabic (vowelled, the book's own terms):

| key | ar | en |
| --- | --- | --- |
| musicAskLoud | أَيُّهُما أَقْوى؟ | Which is louder? |
| musicAskSoft | أَيُّهُما أَضْعَف؟ | Which is softer? |
| musicAskFast | أَيُّهُما أَسْرَع؟ | Which is faster? |
| musicAskSlow | أَيُّهُما أَبْطَأ؟ | Which is slower? |
| musicAskLong | أَيُّهُما أَطْوَل؟ | Which is longer? |
| musicAskShort | أَيُّهُما أَقْصَر؟ | Which is shorter? |
| musicAskSteady | أَيُّهُما مُنْتَظِم؟ | Which is steady? |
| musicAskUnsteady | أَيُّهُما غَيْرُ مُنْتَظِم؟ | Which is unsteady? |
| musicAskHigh | أَيُّهُما أَرْفَع؟ | Which is higher? |
| musicAskLow | أَيُّهُما أَغْلَظ؟ | Which is lower? |
| musicAskRising | أَيُّهُما يَصْعَد؟ | Which goes up? |
| musicAskFalling | أَيُّهُما يَهْبِط؟ | Which goes down? |
| musicDemoWatch | شاهِد مِثالًا | Watch an example |
| musicDemoStart | هَيّا نَبْدَأ | Let’s start |
| musicHearBoth | اِسْتَمِعْ إِلى الصَّوْتَيْنِ أَوَّلًا | Listen to both sounds first |
| musicCardN | `(n) => n === 1 ? 'الصوت الأول' : 'الصوت الثاني'` | `(n) => n === 1 ? 'Sound 1' : 'Sound 2'` |
| musicHearCardN | `(n) => n === 1 ? 'استمع إلى الصوت الأول' : 'استمع إلى الصوت الثاني'` | `(n) => n === 1 ? 'Listen to sound 1' : 'Listen to sound 2'` |
| musicContrastIntro | هذِهِ الأَنْشِطَةُ لِلاسْتِماع. اِسْتَمِعْ ثُمَّ اخْتَرْ. | These activities are for listening. Listen, then choose. |
| whatsNewMusicG1Title | أَصْواتٌ لِلصَّفِّ الأَوَّل | Sounds for Grade 1 |
| whatsNewMusicG1Body | غرفة الموسيقى صار فيها دروس للصف الأول: استمع إلى صوتين واختر الأقوى أو الأسرع أو الأطول أو الأرفع. | The Music Room now has Grade 1 lessons: listen to two sounds and pick the louder, faster, longer or higher one. |
| musicGradesNote (replace) | الدروس المتاحة الآن للصفوف الأول والرابع والخامس، وستُضاف بقية الصفوف تباعًا. | Lessons are available for Grades 1, 4 and 5 for now; more grades are coming. |

Put the new keys directly after the existing `musicRecalibrate` line in each block. Do not touch `whatsNewMusicTitle/Body` (a shipped entry's text stays as it was).

- [ ] **Step 2: Create `components/music/askKeys.ts`**

```ts
import type { Contrast } from '@workspace/curriculum/music';

/** The i18n key of the ask for each pole of each contrast (the book's own words). */
export const ASK_KEYS = {
  loudness: ['musicAskLoud', 'musicAskSoft'],
  tempo: ['musicAskFast', 'musicAskSlow'],
  length: ['musicAskLong', 'musicAskShort'],
  regularity: ['musicAskSteady', 'musicAskUnsteady'],
  pitch: ['musicAskHigh', 'musicAskLow'],
  direction: ['musicAskRising', 'musicAskFalling'],
} as const satisfies Record<Contrast, readonly [string, string]>;
```

(If `t()` is typed to a key union, the typechecker will say whether these literals satisfy it; adjust the type only as far as needed.)

- [ ] **Step 3: Create `ContrastPictogram.tsx`.** 100×100 viewBox, `react-native-svg`, colours only from `useColors()`: ink `colors.foreground` for strokes, accent `colors.primary` for fills. The drawing never mirrors (music reads the same either way). Exactly these twelve drawings; each is a small block of shapes:

```tsx
import React from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';
import type { Contrast } from '@workspace/curriculum/music';
import { useColors } from '@/hooks/useColors';

type P = { ink: string; fill: string };
const S = { strokeWidth: 5, strokeLinecap: 'round' as const, fill: 'none' };

const Speaker = ({ ink, fill }: P) => <Path d="M14 40 H28 L48 24 V76 L28 60 H14 Z" fill={fill} stroke={ink} strokeWidth={4} strokeLinejoin="round" />;
const Loud = (p: P) => (<G><Speaker {...p} /><Path d="M58 38 Q66 50 58 62" stroke={p.ink} {...S} /><Path d="M66 28 Q80 50 66 72" stroke={p.ink} {...S} /><Path d="M74 18 Q94 50 74 82" stroke={p.ink} {...S} /></G>);
const Soft = (p: P) => (<G><Speaker {...p} /><Path d="M58 38 Q66 50 58 62" stroke={p.ink} {...S} /></G>);
const Fast = ({ ink, fill }: P) => (
  <G>
    <Ellipse cx={52} cy={62} rx={26} ry={16} fill={fill} stroke={ink} strokeWidth={3} />
    <Circle cx={82} cy={52} r={11} fill={fill} stroke={ink} strokeWidth={3} />
    <Ellipse cx={78} cy={30} rx={4} ry={13} fill={fill} stroke={ink} strokeWidth={3} />
    <Ellipse cx={88} cy={31} rx={4} ry={12} fill={fill} stroke={ink} strokeWidth={3} />
    <Line x1={4} y1={50} x2={18} y2={50} stroke={ink} {...S} strokeWidth={4} />
    <Line x1={2} y1={64} x2={16} y2={64} stroke={ink} {...S} strokeWidth={4} />
    <Line x1={6} y1={78} x2={20} y2={78} stroke={ink} {...S} strokeWidth={4} />
  </G>
);
const Slow = ({ ink, fill }: P) => (
  <G>
    <Path d="M20 70 A30 30 0 0 1 80 70 Z" fill={fill} stroke={ink} strokeWidth={3} strokeLinejoin="round" />
    <Circle cx={88} cy={64} r={8} fill={fill} stroke={ink} strokeWidth={3} />
    <Rect x={30} y={70} width={9} height={11} rx={3} fill={ink} />
    <Rect x={60} y={70} width={9} height={11} rx={3} fill={ink} />
  </G>
);
const Long = ({ ink, fill }: P) => <Rect x={8} y={40} width={84} height={20} rx={10} fill={fill} stroke={ink} strokeWidth={3} />;
const Short = ({ ink, fill }: P) => <Rect x={36} y={40} width={28} height={20} rx={10} fill={fill} stroke={ink} strokeWidth={3} />;
const Dots = ({ xs, fill, ink }: P & { xs: readonly number[] }) => (<G>{xs.map(x => <Circle key={x} cx={x} cy={50} r={7} fill={fill} stroke={ink} strokeWidth={2} />)}</G>);
const Steady = (p: P) => <Dots {...p} xs={[14, 32, 50, 68, 86]} />;
const Unsteady = (p: P) => <Dots {...p} xs={[10, 20, 56, 66, 90]} />;
const Thin = ({ ink, fill }: P) => <Rect x={47} y={10} width={6} height={80} rx={3} fill={fill} stroke={ink} strokeWidth={2} />;
const Thick = ({ ink, fill }: P) => <Rect x={36} y={10} width={28} height={80} rx={8} fill={fill} stroke={ink} strokeWidth={3} />;
const Up = ({ ink }: P) => (<G><Path d="M12 82 H34 V64 H56 V46 H78 V28" stroke={ink} {...S} /><Path d="M68 38 L78 26 L88 38" stroke={ink} {...S} /></G>);
const Down = ({ ink }: P) => (<G><Path d="M12 28 H34 V46 H56 V64 H78 V82" stroke={ink} {...S} /><Path d="M68 72 L78 84 L88 72" stroke={ink} {...S} /></G>);

const DRAW: Record<Contrast, readonly [React.FC<P>, React.FC<P>]> = {
  loudness: [Loud, Soft],
  tempo: [Fast, Slow],
  length: [Long, Short],
  regularity: [Steady, Unsteady],
  pitch: [Thin, Thick], // رفيع is "thin", غليظ is "thick": the book's own words are the picture
  direction: [Up, Down],
};

/** The drawing of one pole of a contrast. Decorative: the ask's words carry the meaning. */
export function ContrastPictogram({ contrast, pole, size = 96 }: { contrast: Contrast; pole: 0 | 1; size?: number }) {
  const colors = useColors();
  const Draw = DRAW[contrast][pole];
  return (
    <Svg viewBox="0 0 100 100" width={size} height={size} accessibilityElementsHidden aria-hidden>
      <Draw ink={colors.foreground} fill={colors.primary} />
    </Svg>
  );
}
```

`P` must have `ink`/`fill` only; spread `{...p}` through `Speaker`. If a shape does not type-check against `react-native-svg`'s props, fix the shape, not the types.

- [ ] **Step 4: Verify** — `pnpm run typecheck`; the mobile tests `cornerTheme`, `iconSystem`, `i18n`, `designScale`, `glyphs` one file at a time (command in Global Constraints). They must pass without any ceiling being raised: if `designScale` fails, replace the offending literal with a token. Report each result.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/music/ContrastPictogram.tsx artifacts/mobile/components/music/askKeys.ts artifacts/mobile/services/i18n.ts
git commit -m "feat(music): contrast pictograms and Grade 1 strings

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 4: `SoundContrastView`

**Files:**
- Create: `artifacts/mobile/components/music/SoundContrastView.tsx`

**Interfaces:**
- Consumes: `SoundContrastActivity` (Task 1); `contrastCards` (Task 2); `ContrastPictogram`, `ASK_KEYS` (Task 3); existing `playEvents`/`stopClip` (`@/services/music/playClip`), `starsForAttempts`/`Stars` (`@/services/music/taps`), `ActionButton`, `useColors`, `useLanguage`, `useReduceMotion`.
- Produces: `SoundContrastView({ activity, demo, onDone })` — `demo` true shows the worked example first; `onDone(stars)` fires once, when the child picks the right card (3 first try, 2 second, 1 after).

- [ ] **Step 1: Implement.** Behaviour, in this order:
  1. **Reset on `activity.id`** exactly as `MeterIdView` does (an effect that clears state, bumps a `gen` ref and calls `stopClip()` on cleanup).
  2. **Demo phase** (only when `demo`): shown first. The view uses `shown = { ...activity, ask: flip(activity.ask), answer: flip(activity.answer) }` (the same two cards, the opposite pole asked). It shows the ask for `shown` and one button `musicDemoWatch`. Pressing it plays card 0, waits its `totalMs + 400`, plays card 1, waits likewise, then highlights card `shown.answer` and shows `musicDemoStart`; pressing that ends the demo (`setDemoDone(true)`) and clears `lit`. Every `await` is followed by a `gen` check. The demo never calls `onDone`.
  3. **Play phase** layout, top to bottom: the line `musicContrastIntro` (small, muted); the **ask bar** — `ContrastPictogram` of `activity.contrast` and pole `activity.ask` (size 72) beside the ask text `t(ASK_KEYS[contrast][ask])` (bold, `ReadexPro_700Bold`, 20); then two **cards** side by side (`flexDirection: 'row'`, `gap`, `direction: 'ltr'` so card 1 is always left — the cards are numbered by dots, not by language).
  4. **A card** is a column: a `Pressable` (the answer; `minHeight: 140`, `flex: 1`, rounded, `borderWidth: 3`) showing one dot (card 1) or two dots (card 2) as filled circles in `colors.primary` — nothing else, until the child has answered correctly, when it shows that card's `ContrastPictogram` for its pole (the one the activity asked for on `answer`, the other on the other card); beneath it a **speaker button** (`Ionicons name="volume-high"`, 44×44 minimum target, `accessibilityLabel={t('musicHearCardN', n)}`) that plays that card's phrase with `playEvents(card.events)` and sets `lit` for `totalMs`.
  5. The answer `Pressable`s are `disabled` until both speakers have been pressed once (`heard` flags for card 0 and 1), and while `solved`; when the child presses one too early show `musicHearBoth`. `aria-disabled` set like `ActionButton`. A highlighted (`lit`) card gets a `colors.primary` border; with `useReduceMotion()` the highlight is the border only, nothing scales.
  6. **Picking:** `attempts + 1`; the right card → `solved = true`, show `musicCorrect` and the pictograms, `onDone(starsForAttempts(attempts))`. The wrong card → push to `wrong`, show `musicTryAgain`, disable that card, and replay both sounds in order with `lit` (a `replayBoth` that is generation-guarded like the demo). A wrong pick is never an error screen.
  7. A play that returns `null` shows `musicNoSound`, as `MeterIdView` does.
  8. Colours only from `useColors()`; fonts and radii from `TYPE`/`RADIUS`/`SPACE` tokens in `constants/theme.ts` where a step exists (read how `RhythmReadView.tsx` does it and copy that; do not invent a literal if a token fits). Hit targets ≥ 44. Strings through `t()`.

Write the file in the style of `MeterIdView.tsx` (read it and `RhythmReadView.tsx` first; copy their generation-ref and busy-flag pattern exactly rather than inventing a new one).

- [ ] **Step 2: Verify** — `pnpm run typecheck`; mobile tests `cornerTheme`, `ariaState`, `designScale`, `iconSystem`, `statusBar`, `i18n`, one file at a time; all pass with no ceiling raised.

- [ ] **Step 3: Look at it.** Start `pnpm run dev:mobile:web`, and render the view with a stub as slice 1's browser pass did (see the verification section of the slice-1 entry in `docs/status-log.md`). Take screenshots of the demo, the play phase before and after a correct answer, in phone and desktop widths, light and dark, Arabic and English. Look at each. Report anything wrong rather than fixing silently, and say plainly what you could not see (sound).

- [ ] **Step 4: Commit**

```bash
git add artifacts/mobile/components/music/SoundContrastView.tsx
git commit -m "feat(music): the sound-contrast activity screen

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 5: Runner, hub and «ما الجديد»

**Files:**
- Modify: `artifacts/mobile/app/curriculum/arts/[lessonId].tsx`
- Modify: `artifacts/mobile/app/curriculum/arts/index.tsx`
- Modify: `artifacts/mobile/services/whatsNew.ts`

- [ ] **Step 1: Runner.** Import `SoundContrastView` and add, with the other branches:

```tsx
{activity!.kind === 'sound-contrast' ? <SoundContrastView key={activity!.id} activity={activity!} demo={index === 0} onDone={onDone} /> : null}
```

- [ ] **Step 2: Hub.** The chips must read in grade order whatever order the activities are listed in: replace `const GRADE_IDS = [...new Set(MUSIC_LESSONS.map(l => l.gradeId))];` with a numeric sort:

```tsx
const gradeNumber = (id: string) => Number(id.replace('grade-', ''));
const GRADE_IDS = [...new Set(MUSIC_LESSONS.map(l => l.gradeId))].sort((a, b) => gradeNumber(a) - gradeNumber(b));
```

Check the default (`mine ?? GRADE_IDS[0]`) still does what is wanted: a student of Grade 4 or 5 opens their own grade; an account with no music grade now opens Grade 1.

- [ ] **Step 3: «ما الجديد».** Add the entry **above** `music-room`, dated the day it merges (use today's date `2026-12-05` unless the PR lands later; a later date stays hidden until it comes):

```ts
  {
    id: 'music-room-grade1',
    date: '2026-12-05',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewMusicG1Title',
    bodyKey: 'whatsNewMusicG1Body',
    route: '/curriculum/arts',
  },
```

Do not change the `music-room` entry.

- [ ] **Step 4: Verify** — `pnpm run typecheck`; the full mobile suite (`cd artifacts/mobile && pnpm test`) must pass with 0 failures (compare the skipped count with the last run: 10); `whatsNew`, `routeGating`, `designScale`, `ariaState` among them.

- [ ] **Step 5: Look at it.** In the browser, open `/curriculum/arts` as a Grade 1 student stub: the chips read Grade 1, 4, 5; Grade 1 lists six lessons; opening one shows the demo then four activities; finishing shows the lesson-done screen and the hub shows the stars after returning. Screenshot and say what you saw.

- [ ] **Step 6: Commit**

```bash
git add "artifacts/mobile/app/curriculum/arts/[lessonId].tsx" artifacts/mobile/app/curriculum/arts/index.tsx artifacts/mobile/services/whatsNew.ts
git commit -m "feat(music): Grade 1 in the runner, the hub and what's new

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

---

### Task 6: Write-up

**Files:**
- Modify: `docs/status-log.md` (a new entry at the TOP: «The music room: Grade 1 sound-contrast activities — 2026-12-05»)

- [ ] **Step 1:** Write the entry in the style of the slice-1 entry directly below it: what was built (the six lessons, 24 activities, the generated sounds and their margins, the neutral cards, the demo, the stars), what was verified with the command output actually seen (lib tests and verify, mobile suite counts, typecheck, the browser pass and which viewport/theme/language combinations), and what was not: a six-year-old's understanding of the ask; the pictograms against the book's pages; the audibility of 262 Hz and of the soft pole on a phone speaker; native playback; the Arabic asks beyond a pass through the Arabic copy reviewer (run the `arabic-copy-reviewer` skill on the twelve asks and the new strings first and record what it said); no print-only path for deaf students (said on the intro line).
- [ ] **Step 2:** Run `pnpm run typecheck`, `pnpm --filter @workspace/curriculum test`, the full mobile suite, and `pnpm --filter @workspace/api-server build` then its tests (the CI set), and record the real numbers.
- [ ] **Step 3: Commit**

```bash
git add docs/status-log.md
git commit -m "docs: music room Grade 1 write-up

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01VikuhbvfoawebLLmt7X48x"
```

## Self-review notes

- Spec coverage: content/data (Task 1), generated one-property sounds with margins (Task 2), pictograms and book-terms asks (Task 3), neutral cards, demo, stars, wrong-answer replay, listening-first note (Task 4), runner/hub/«ما الجديد» (Task 5), limits and write-up (Task 6). The spec's "Arabic copy reviewer pass" is in Task 6 step 1.
- Type consistency: `Contrast`, `CONTRAST_POLES`, `SoundContrastActivity`, `contrastCards`, `CONTRAST_POLE_PHRASES`, `ContrastPictogram`, `ASK_KEYS`, and the view's `demo`/`onDone` are named the same in every task that uses them.
- The spec's "pole" wording for the book's رفيع/غليظ (thin/thick) is used for the pitch pictograms.
