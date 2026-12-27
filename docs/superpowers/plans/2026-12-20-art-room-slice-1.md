# Art room, slice 1 (Grades 1–3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the visual-art room to the `arts` corner: 18 lessons and 90 look-and-answer activities for Grades 1–3, drawn from a figure spec in code.

**Architecture:** A pure content module `lib/curriculum/src/art/` (colours, a typed figure spec, the rules that derive every answer, the activities), pure mobile services (progress, figure layout, ask words), and three small views that paint figures with `react-native-svg`. The corner hub gets a «الموسيقى | الفن» switch; music routes do not change; art lessons live at `/curriculum/arts/art/[lessonId]`.

**Tech Stack:** TypeScript, `node --test` with `--experimental-strip-types`, Expo Router, React Native + `react-native-svg`, AsyncStorage.

**Spec:** `docs/superpowers/specs/2026-12-20-art-room-slice-1-design.md`. Read it first. Where this plan is narrower than the spec it says so (and the spec has been updated to match).

## Global Constraints

- Work in the worktree `../wt-art-room` on branch `claude/art-room-slice-1`. Never push to `main`. `git add` named paths only, never `-A` or `.`, and check `git diff --cached --stat` for files you did not touch before each commit.
- No `sed -i` or `perl -pi` on source (Arabic and `${...}` in these files). Use the Edit tool.
- Arabic is the product language and the UI is RTL-first. The Latin product name is **Iqrra**; the Arabic brand is «إقرأ». Neither is needed in this slice's copy; do not add «اقرأ» as a brand.
- No model names in code, comments or commits.
- Colours come from `useColors()` / `CornerThemeProvider` everywhere except the figures themselves: figure colours and the paper are lesson content (`@workspace/curriculum/art`). Never import `palette` from `@/constants/colors` in `components/art` (`cornerTheme.test.ts` fails it).
- Use only the design scales for new UI: `TYPE`, `SPACE`, `RADIUS` from `@/constants/theme` (`designScale.test.ts` ratchets off-scale values). No font below `TYPE.caption` (14). Touch targets are at least 44 points. Interactive state uses `aria-*`.
- Tests go inside the existing globs: `lib/curriculum` runs `src/**/__tests__/**/*.test.ts`; mobile runs only `services/__tests__/**/*.test.ts` (a mobile test anywhere else never runs). Extensionless relative imports only work through esbuild, so anything `node --test` loads uses explicit `.ts` extensions.
- Stars: 3 on a first-try answer, then 2, then 1 (`starsForAttempts` in `services/music/taps.ts`). Progress is on the device only, key `@iqra_art_v1:<accountId>`. No schema, API, native module or env key changes, so no `app.json` `version` bump.
- A change users can see adds a «ما الجديد» entry (`art-room`) dated the day it merges, in the same PR.
- Merging to `main` and any production OTA need the owner's explicit go-ahead. Open the PR as a draft (PR #1743 already exists for this branch).
- A fresh worktree needs a **full** `pnpm install` and `tsc --build` at the root before typecheck means anything (CLAUDE.md, «Parallel sessions»).

## File structure

| Path | Responsibility |
| --- | --- |
| `lib/curriculum/src/art/colours.ts` | Named colours, mixes, warm/cool, tones, luminance, paper and ink |
| `lib/curriculum/src/art/figure.ts` | The `Figure` type and the symmetry outlines |
| `lib/curriculum/src/art/rules.ts` | What each ask means (`matches`, `answerIndex`), sort bins |
| `lib/curriculum/src/art/activities.ts` | The 90 activities and `ART_LESSONS` |
| `lib/curriculum/src/art/index.ts` | Re-exports; package export `./art` |
| `artifacts/mobile/services/art/progress.ts` | Pure progress (best stars) |
| `artifacts/mobile/services/art/figureLayout.ts` | Figure → drawing primitives |
| `artifacts/mobile/services/art/askText.ts` | Ask → i18n key, colour keys, bin keys |
| `artifacts/mobile/services/artProgressStorage.ts`, `hooks/useArtProgress.ts` | AsyncStorage I/O and the hook |
| `artifacts/mobile/components/art/` | `ArtFigure`, `PickFigureView`, `ColourMixView`, `SortView`, `RoomSwitch`, `ArtRoom` |
| `artifacts/mobile/app/curriculum/arts/art/[lessonId].tsx` | The art lesson runner |
| `artifacts/mobile/app/curriculum/arts/index.tsx` | Four small edits: the room switch |

Tests: `lib/curriculum/src/art/__tests__/{artColours,artRules,art}.test.ts` and `artifacts/mobile/services/__tests__/{artProgress,artFigureLayout,artAskText}.test.ts`.

---

### Task 1: Colours

**Files:**
- Create: `lib/curriculum/src/art/colours.ts`
- Test: `lib/curriculum/src/art/__tests__/artColours.test.ts`

**Interfaces:**
- Produces: `COLOURS`, `ColourName`, `COLOUR_NAMES`, `PRIMARY`, `SECONDARY`, `WARM`, `COOL`, `mix(a, b): ColourName | null`, `temperature(c)`, `Tone` (0–4), `toneHex(c, tone)`, `luminance(hex)`, `contrast(a, b)`, `PAPER`, `INK`.

- [ ] **Step 1: Write the test**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS, COLOUR_NAMES, PRIMARY, SECONDARY, WARM, COOL, mix, temperature, toneHex, luminance, contrast, PAPER, INK, type Tone } from '../colours.ts';

test('every colour is a #RRGGBB hex', () => {
  for (const n of COLOUR_NAMES) assert.match(COLOURS[n], /^#[0-9A-F]{6}$/, n);
});

test('the three mixes the lessons teach, in either order; nothing else mixes', () => {
  assert.equal(mix('red', 'yellow'), 'orange');
  assert.equal(mix('yellow', 'red'), 'orange');
  assert.equal(mix('blue', 'yellow'), 'green');
  assert.equal(mix('red', 'blue'), 'purple');
  assert.equal(mix('blue', 'red'), 'purple');
  assert.equal(mix('red', 'red'), null);
  assert.equal(mix('orange', 'blue'), null);
});

test('every secondary is the mix of exactly one pair of primaries', () => {
  for (const s of SECONDARY) {
    const pairs = PRIMARY.flatMap(a => PRIMARY.filter(b => a < b).map(b => [a, b] as const)).filter(([a, b]) => mix(a, b) === s);
    assert.equal(pairs.length, 1, s);
  }
});

test('primary, secondary, warm and cool lists do not overlap where they must not', () => {
  assert.ok(PRIMARY.every(c => !SECONDARY.includes(c)));
  assert.ok(WARM.every(c => !COOL.includes(c)));
  assert.equal(temperature('red'), 'warm');
  assert.equal(temperature('green'), 'cool');
  assert.equal(temperature('pink'), null);
});

test('a tone gets strictly darker, with room between steps, for every colour', () => {
  for (const n of COLOUR_NAMES) {
    const lum = ([0, 1, 2, 3, 4] as Tone[]).map(t => luminance(toneHex(n, t)));
    for (let i = 1; i < lum.length; i++) assert.ok(lum[i - 1]! - lum[i]! >= 0.03, `${n}: tone ${i - 1} → ${i} is only ${(lum[i - 1]! - lum[i]!).toFixed(3)} apart`);
    assert.equal(toneHex(n, 2), COLOURS[n]);
  }
});

test('the outline reads against the paper', () => {
  assert.ok(contrast(INK, PAPER) >= 7);
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `lib/curriculum`): `node --experimental-strip-types --test src/art/__tests__/artColours.test.ts`
Expected: FAIL, `Cannot find module '../colours.ts'`.

- [ ] **Step 3: Write the implementation**

```ts
/**
 * The art room's colours (docs/superpowers/specs/2026-12-20-art-room-slice-1-design.md). A figure names a colour; this table
 * is the only place a name becomes a hex, and the mixing, warm/cool and tone rules all read it, so a key cannot disagree
 * with what the child sees. Figure colours are lesson content: they do not come from the theme.
 */
export const COLOURS = {
  red: '#D62828',
  yellow: '#F4C20D',
  blue: '#1D4ED8',
  orange: '#F28C28',
  green: '#2E9E4F',
  purple: '#7E3FBF',
  pink: '#EC4899',
  brown: '#8B5A2B',
} as const;
export type ColourName = keyof typeof COLOURS;
export const COLOUR_NAMES = Object.keys(COLOURS) as ColourName[];

export const PRIMARY: readonly ColourName[] = ['red', 'yellow', 'blue'];
export const SECONDARY: readonly ColourName[] = ['orange', 'green', 'purple'];
export const WARM: readonly ColourName[] = ['red', 'orange', 'yellow'];
export const COOL: readonly ColourName[] = ['blue', 'green', 'purple'];

/** The book's mixes. Order does not matter; anything else is not a mix the lessons teach. */
const MIXES: Readonly<Record<string, ColourName>> = { 'red+yellow': 'orange', 'blue+red': 'purple', 'blue+yellow': 'green' };
export const mix = (a: ColourName, b: ColourName): ColourName | null => MIXES[[a, b].sort().join('+')] ?? null;

export const temperature = (c: ColourName): 'warm' | 'cool' | null => (WARM.includes(c) ? 'warm' : COOL.includes(c) ? 'cool' : null);

/** 0 is the lightest tint, 2 is the colour itself, 4 is the darkest shade. */
export type Tone = 0 | 1 | 2 | 3 | 4;

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (c: readonly number[]): string => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const toward = (hex: string, target: [number, number, number], f: number): string => toHex(rgb(hex).map((v, i) => v + (target[i]! - v) * f));

export function toneHex(c: ColourName, tone: Tone): string {
  const base = COLOURS[c];
  if (tone === 2) return base;
  return tone < 2 ? toward(base, [255, 255, 255], (2 - tone) * 0.4) : toward(base, [0, 0, 0], (tone - 2) * 0.35);
}

const lin = (v: number): number => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
/** WCAG relative luminance of a #RRGGBB colour. */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** Every figure is drawn on this paper with this outline, so a pale colour (yellow) is never lost against it. */
export const PAPER = '#FBFAF6';
export const INK = '#1F2937';
```

- [ ] **Step 4: Run it to see it pass**

Run: `node --experimental-strip-types --test src/art/__tests__/artColours.test.ts`
Expected: 6 tests, 6 pass.

- [ ] **Step 5: Commit**

```bash
git add lib/curriculum/src/art/colours.ts lib/curriculum/src/art/__tests__/artColours.test.ts
git commit -m "feat(art): the art room's colours, mixes and tones"
```

---

### Task 2: The figure spec and the rules that derive answers

**Files:**
- Create: `lib/curriculum/src/art/figure.ts`, `lib/curriculum/src/art/rules.ts`
- Test: `lib/curriculum/src/art/__tests__/artRules.test.ts`

**Interfaces:**
- Consumes: Task 1's `ColourName`, `Tone`, `PRIMARY`, `SECONDARY`, `temperature`, `toneHex`, `luminance`.
- Produces: `Figure` (kinds `stroke | shape | poly | scene | row | ramp | swatch`), `Token`, `Point`, `StrokeStyle`, `Orientation`, `ShapeName`, `Size`, `POLYS`, `figuresEqual`; `Ask`, `matches(ask, figure, all)`, `answerIndex(ask, choices)` (the one matching index, else -1), `SortRule` (`temperature | primary-secondary`), `binOf(rule, item): 0 | 1 | null`, `isSymmetric`, `distanceOf`, `repeats`, `isGradation`.

- [ ] **Step 1: Write the test**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLYS, type Figure, type Token } from '../figure.ts';
import { answerIndex, binOf, distanceOf, isGradation, isSymmetric, matches, repeats } from '../rules.ts';

const tok = (shape: Token['shape'], size: Token['size'], colour: Token['colour']): Token => ({ shape, size, colour });

test('the four symmetric outlines mirror and the four others do not', () => {
  for (const n of ['house', 'arrow', 'diamond', 'tree'] as const) assert.ok(isSymmetric(POLYS[n]), n);
  for (const n of ['lopsidedHouse', 'flag', 'slantedArrow', 'stairs'] as const) assert.ok(!isSymmetric(POLYS[n]), n);
});

test('near is large and low, far is small and high, and in between is not asked', () => {
  assert.equal(distanceOf(tok('circle', 3, 'red'), 0.8), 'near');
  assert.equal(distanceOf(tok('circle', 1, 'red'), 0.25), 'far');
  assert.equal(distanceOf(tok('circle', 3, 'red'), 0.3), null);
  assert.equal(distanceOf(tok('circle', 2, 'red'), 0.5), null);
});

test('a row repeats when a unit of two or more different tokens tiles it', () => {
  const a = tok('circle', 2, 'red'), b = tok('square', 2, 'blue'), c = tok('triangle', 2, 'green');
  assert.ok(repeats([a, b, a, b, a, b]));
  assert.ok(repeats([a, a, b, a, a, b]));
  assert.ok(repeats([a, b, c, a, b, c]));
  assert.ok(!repeats([a, b, c, b, a, c]));
  assert.ok(!repeats([a, a, a, a, a, a]), 'one token over and over is not a pattern');
  assert.ok(!repeats([a, b, a]), 'too short');
  assert.ok(!repeats([a, b, a, b, a, c]));
});

test('a gradation is strictly one way for at least three steps', () => {
  assert.ok(isGradation([0, 1, 2, 3]));
  assert.ok(isGradation([3, 2, 1, 0]));
  assert.ok(!isGradation([0, 2, 1, 3]));
  assert.ok(!isGradation([0, 1]));
  assert.ok(!isGradation([0, 1, 1, 2]));
});

test('answerIndex finds the one match and says -1 for none or several', () => {
  const choices: Figure[] = [
    { kind: 'stroke', style: 'curved', weight: 2, orientation: 'horizontal' },
    { kind: 'stroke', style: 'zigzag', weight: 2, orientation: 'horizontal' },
  ];
  assert.equal(answerIndex({ type: 'stroke-style', style: 'zigzag' }, choices), 1);
  assert.equal(answerIndex({ type: 'stroke-style', style: 'dotted' }, choices), -1);
  assert.equal(answerIndex({ type: 'orientation', orientation: 'horizontal' }, choices), -1);
});

test('darkest and lightest read the luminance of the choices on screen', () => {
  const sw = (tone: 0 | 1 | 2 | 3 | 4): Figure => ({ kind: 'swatch', colour: 'blue', tone });
  const all = [sw(2), sw(4), sw(0)];
  assert.equal(answerIndex({ type: 'tone', which: 'darkest' }, all), 1);
  assert.equal(answerIndex({ type: 'tone', which: 'lightest' }, all), 2);
  assert.equal(matches({ type: 'tone', which: 'darkest' }, { kind: 'shape', token: tok('circle', 2, 'red') }, all), false);
});

test('odd one out needs three or more choices where all but one are the same', () => {
  const s = (c: Token['colour']): Figure => ({ kind: 'shape', token: tok('circle', 2, c) });
  assert.equal(answerIndex({ type: 'odd' }, [s('red'), s('red'), s('blue'), s('red')]), 2);
  assert.equal(answerIndex({ type: 'odd' }, [s('red'), s('blue')]), -1);
  assert.equal(answerIndex({ type: 'odd' }, [s('red'), s('blue'), s('green')]), -1);
});

test('sorting: warm and cool, primary and secondary', () => {
  const sw = (colour: 'red' | 'green' | 'pink' | 'orange'): Figure => ({ kind: 'swatch', colour, tone: 2 });
  assert.equal(binOf({ type: 'temperature' }, sw('red')), 0);
  assert.equal(binOf({ type: 'temperature' }, sw('green')), 1);
  assert.equal(binOf({ type: 'temperature' }, sw('pink')), null);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('red')), 0);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('orange')), 1);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('pink')), null);
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `lib/curriculum`): `node --experimental-strip-types --test src/art/__tests__/artRules.test.ts`
Expected: FAIL, `Cannot find module '../figure.ts'`.

- [ ] **Step 3: Write `figure.ts`**

```ts
/**
 * A figure is a value with no pixels in it: the app draws it (`components/art/ArtFigure.tsx`) and the rules in `rules.ts`
 * read it, so the picture a child sees and the key that grades it come from the same data.
 */
import type { ColourName, Tone } from './colours.ts';

export type StrokeStyle = 'straight' | 'curved' | 'zigzag' | 'dotted';
export type Orientation = 'horizontal' | 'vertical';
export type ShapeName = 'circle' | 'square' | 'triangle' | 'rectangle';
export type Size = 1 | 2 | 3;
export type Token = { shape: ShapeName; size: Size; colour: ColourName };
/** A point in [-1, 1] on both axes, y down, so the vertical mirror axis is x = 0. */
export type Point = readonly [number, number];

export type Figure =
  | { kind: 'stroke'; style: StrokeStyle; weight: 1 | 2 | 3; orientation: Orientation }
  | { kind: 'shape'; token: Token }
  | { kind: 'poly'; points: readonly Point[]; colour: ColourName }
  /** One object standing on the ground line: `y` 0 is far (high on the page), 1 is near (low). */
  | { kind: 'scene'; token: Token; y: number }
  | { kind: 'row'; tokens: readonly Token[] }
  | { kind: 'ramp'; colour: ColourName; tones: readonly Tone[] }
  | { kind: 'swatch'; colour: ColourName; tone: Tone };

export const figuresEqual = (a: Figure, b: Figure): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Outlines for the symmetry lessons. The first four mirror exactly about x = 0; the last four do not. */
export const POLYS = {
  house: [[-0.8, 0.8], [-0.8, -0.2], [0, -0.9], [0.8, -0.2], [0.8, 0.8]],
  arrow: [[0, -0.9], [0.7, 0], [0.3, 0], [0.3, 0.9], [-0.3, 0.9], [-0.3, 0], [-0.7, 0]],
  diamond: [[0, -0.9], [0.7, 0], [0, 0.9], [-0.7, 0]],
  tree: [[0, -0.9], [0.6, -0.2], [0.3, -0.2], [0.8, 0.5], [0.2, 0.5], [0.2, 0.9], [-0.2, 0.9], [-0.2, 0.5], [-0.8, 0.5], [-0.3, -0.2], [-0.6, -0.2]],
  lopsidedHouse: [[-0.8, 0.8], [-0.8, -0.2], [-0.2, -0.9], [0.8, -0.2], [0.8, 0.8]],
  flag: [[-0.7, -0.9], [0.8, -0.4], [-0.7, 0.1], [-0.7, 0.9], [-0.9, 0.9], [-0.9, -0.9]],
  slantedArrow: [[0.2, -0.9], [0.8, -0.1], [0.4, -0.1], [0.4, 0.9], [-0.3, 0.9], [-0.3, -0.1], [-0.7, -0.1]],
  stairs: [[-0.8, 0.8], [-0.8, 0.2], [-0.2, 0.2], [-0.2, -0.4], [0.4, -0.4], [0.4, -0.9], [0.8, -0.9], [0.8, 0.8]],
} as const satisfies Record<string, readonly Point[]>;
```

- [ ] **Step 4: Write `rules.ts`**

```ts
/**
 * What each ask means, computed from the figure. An activity stores no answer: it lists its choices and an ask, and the
 * answer is the one choice for which `matches` is true. `activityKey` checks that exactly one is.
 */
import { PRIMARY, SECONDARY, luminance, temperature, toneHex, type ColourName } from './colours.ts';
import { figuresEqual, type Figure, type Orientation, type Point, type ShapeName, type StrokeStyle, type Token } from './figure.ts';

/** True when the points mirror onto themselves about x = 0. A point-set test: right for the curated outlines in `POLYS`. */
export function isSymmetric(points: readonly Point[]): boolean {
  const key = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  const a = points.map(([x, y]) => key(x, y)).sort();
  const b = points.map(([x, y]) => key(-x, y)).sort();
  return a.every((k, i) => k === b[i]);
}

export type Distance = 'near' | 'far';
/** Large and low on the page is near; small and high is far. Anything between is not asked about, so the cues never disagree. */
export function distanceOf(token: Token, y: number): Distance | null {
  if (token.size === 3 && y >= 0.7) return 'near';
  if (token.size === 1 && y <= 0.35) return 'far';
  return null;
}

const tokenKey = (t: Token): string => `${t.shape}/${t.size}/${t.colour}`;

/** A row repeats when a unit of up to half its length tiles it, and the unit is not a single token. Needs at least four tokens. */
export function repeats(tokens: readonly Token[]): boolean {
  const keys = tokens.map(tokenKey);
  if (keys.length < 4 || new Set(keys).size < 2) return false;
  for (let p = 2; p <= keys.length / 2; p++) {
    if (new Set(keys.slice(0, p)).size >= 2 && keys.every((k, i) => k === keys[i % p])) return true;
  }
  return false;
}

/** Strictly lighter-to-darker or darker-to-lighter, at least three steps. */
export function isGradation(tones: readonly number[]): boolean {
  if (tones.length < 3) return false;
  const up = tones.every((t, i) => i === 0 || t > tones[i - 1]!);
  const down = tones.every((t, i) => i === 0 || t < tones[i - 1]!);
  return up || down;
}

export type Ask =
  | { type: 'stroke-style'; style: StrokeStyle }
  | { type: 'orientation'; orientation: Orientation }
  | { type: 'weight'; weight: 'thick' | 'thin' }
  | { type: 'shape'; shape: ShapeName }
  | { type: 'colour'; colour: ColourName }
  | { type: 'symmetric'; value: boolean }
  | { type: 'distance'; value: Distance }
  | { type: 'repeats'; value: boolean }
  | { type: 'tone'; which: 'darkest' | 'lightest' }
  | { type: 'gradation' }
  | { type: 'odd' };

const colourOf = (f: Figure): ColourName | null =>
  f.kind === 'shape' || f.kind === 'scene' ? f.token.colour : f.kind === 'poly' || f.kind === 'swatch' || f.kind === 'ramp' ? f.colour : null;

const lum = (f: Figure): number | null => (f.kind === 'swatch' ? luminance(toneHex(f.colour, f.tone)) : null);

/** Does `figure` (one of `all`, the choices on screen) have the property the ask names? */
export function matches(ask: Ask, figure: Figure, all: readonly Figure[]): boolean {
  switch (ask.type) {
    case 'stroke-style': return figure.kind === 'stroke' && figure.style === ask.style;
    case 'orientation': return figure.kind === 'stroke' && figure.orientation === ask.orientation;
    case 'weight': return figure.kind === 'stroke' && figure.weight === (ask.weight === 'thick' ? 3 : 1);
    case 'shape': return figure.kind === 'shape' && figure.token.shape === ask.shape;
    case 'colour': return colourOf(figure) === ask.colour;
    case 'symmetric': return figure.kind === 'poly' && isSymmetric(figure.points) === ask.value;
    case 'distance': return figure.kind === 'scene' && distanceOf(figure.token, figure.y) === ask.value;
    case 'repeats': return figure.kind === 'row' && repeats(figure.tokens) === ask.value;
    case 'gradation': return figure.kind === 'ramp' && isGradation(figure.tones);
    case 'tone': {
      const mine = lum(figure);
      const all2 = all.map(lum);
      if (mine === null || all2.some(l => l === null)) return false;
      const target = ask.which === 'darkest' ? Math.min(...(all2 as number[])) : Math.max(...(all2 as number[]));
      return mine === target;
    }
    case 'odd': {
      const others = all.filter(f => f !== figure);
      return others.length >= 2 && others.every(o => figuresEqual(o, others[0]!)) && !figuresEqual(figure, others[0]!);
    }
  }
}

/** The index of the one matching choice, or -1 when there is not exactly one. */
export function answerIndex(ask: Ask, choices: readonly Figure[]): number {
  const hits = choices.map((c, i) => (matches(ask, c, choices) ? i : -1)).filter(i => i >= 0);
  return hits.length === 1 ? hits[0]! : -1;
}

export type SortRule = { type: 'temperature' } | { type: 'primary-secondary' };

/** Which of the rule's two bins an item belongs in (0 = first label), or null when the rule does not cover it. */
export function binOf(rule: SortRule, item: Figure): 0 | 1 | null {
  const colour = colourOf(item);
  switch (rule.type) {
    case 'temperature': {
      const t = colour ? temperature(colour) : null;
      return t === 'warm' ? 0 : t === 'cool' ? 1 : null;
    }
    case 'primary-secondary':
      return colour && PRIMARY.includes(colour) ? 0 : colour && SECONDARY.includes(colour) ? 1 : null;
  }
}
```

- [ ] **Step 5: Run it to see it pass**

Run: `node --experimental-strip-types --test src/art/__tests__/artRules.test.ts`
Expected: 8 tests, 8 pass.

- [ ] **Step 6: Commit**

```bash
git add lib/curriculum/src/art/figure.ts lib/curriculum/src/art/rules.ts lib/curriculum/src/art/__tests__/artRules.test.ts
git commit -m "feat(art): the figure spec and the rules that derive every answer"
```

---

### Task 3: The activities and the package export

**Files:**
- Create: `lib/curriculum/src/art/activities.ts`, `lib/curriculum/src/art/index.ts`
- Modify: `lib/curriculum/package.json` (add `"./art": "./src/art/index.ts",` directly after the `"./music"` line)
- Test: `lib/curriculum/src/art/__tests__/art.test.ts`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces: `ART_ACTIVITIES`, `ART_LESSONS: { lessonId; gradeId: 'grade-1' | 'grade-2' | 'grade-3'; activityIds }[]`, `activitiesForLesson(lessonId)`, `activityById(id)`, and the types `ArtActivity`, `PickFigureActivity { kind: 'pick-figure'; ask; choices }`, `ColourMixActivity { kind: 'colour-mix'; a; b; choices }`, `SortActivity { kind: 'sort'; rule; items }`. Importable as `@workspace/curriculum/art`.
- An activity stores **no answer**. The answer is `answerIndex(ask, choices)`, `mix(a, b)` or `binOf(rule, item)`.

- [ ] **Step 1: Write the content test**

```ts
// Pins the art room's content: every activity names a real unit-1 lesson of the right grade, has exactly one right answer
// computed from its figures, and never offers choices that cannot be told apart. Computed checks only: they say the key is
// consistent with the figure, not that it matches the book.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART_ACTIVITIES, ART_LESSONS, activitiesForLesson, answerIndex, binOf, mix, luminance, toneHex, figuresEqual, type Figure } from '../index.ts';
import { findG1CreativeArtsLessonByKbId } from '../../catalogs/g1CreativeArts.ts';
import { findG2CreativeArtsLessonByKbId } from '../../catalogs/g2CreativeArts.ts';
import { findG3CreativeArtsLessonByKbId } from '../../catalogs/g3CreativeArts.ts';

const FIND = { 'grade-1': findG1CreativeArtsLessonByKbId, 'grade-2': findG2CreativeArtsLessonByKbId, 'grade-3': findG3CreativeArtsLessonByKbId } as const;

test('activity ids are unique and carry their grade and lesson', () => {
  const seen = new Set<string>();
  for (const a of ART_ACTIVITIES) {
    assert.ok(!seen.has(a.id), `duplicate id ${a.id}`);
    seen.add(a.id);
    const m = /^kbl-g(\d)-arts-s1-nccd-u1_l(\d+)$/.exec(a.lessonId);
    assert.ok(m, `${a.id}: lessonId ${a.lessonId} is not a creative-arts unit-1 lesson id`);
    assert.ok(a.id.startsWith(`g${m[1]}-l${m[2]}-`), `${a.id} does not say it is for ${a.lessonId}`);
  }
});

test('every lessonId is a real lesson in unit 1 (visual art) of its grade', () => {
  for (const lesson of ART_LESSONS) {
    const hit = FIND[lesson.gradeId](lesson.lessonId);
    assert.ok(hit, `${lesson.lessonId} is not in the ${lesson.gradeId} creative-arts book`);
    assert.match(hit.id, /^u1_l/, `${lesson.lessonId} is outside unit 1 (visual art)`);
  }
});

test('eighteen lessons, five activities each, contiguous in the list', () => {
  assert.equal(ART_LESSONS.length, 18);
  assert.equal(ART_ACTIVITIES.length, 90);
  for (const lesson of ART_LESSONS) assert.equal(lesson.activityIds.length, 5, lesson.lessonId);
  assert.deepEqual(ART_LESSONS.flatMap(l => l.activityIds), ART_ACTIVITIES.map(a => a.id));
});

test('a pick-figure has two to four distinct choices and exactly one right answer', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    assert.ok(a.choices.length >= 2 && a.choices.length <= 4, `${a.id}: ${a.choices.length} choices`);
    assert.notEqual(answerIndex(a.ask, a.choices), -1, `${a.id}: not exactly one choice matches ${JSON.stringify(a.ask)}`);
    a.choices.forEach((c, i) => a.choices.forEach((d, j) => i < j && assert.ok(!figuresEqual(c, d) || a.ask.type === 'odd', `${a.id}: choices ${i} and ${j} are the same`)));
  }
});

test('the right answer does not sit in the same place all five times in a lesson', () => {
  for (const lesson of ART_LESSONS) {
    const places = new Set(activitiesForLesson(lesson.lessonId).flatMap(a => (a.kind === 'pick-figure' ? [answerIndex(a.ask, a.choices)] : a.kind === 'colour-mix' ? [a.choices.indexOf(mix(a.a, a.b)!)] : [])));
    const picks = activitiesForLesson(lesson.lessonId).filter(a => a.kind !== 'sort').length;
    if (picks >= 3) assert.ok(places.size >= 2, `${lesson.lessonId}: the answer is always in place ${[...places][0]}`);
  }
});

test('a colour-mix has a real mix and exactly one choice that is it', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'colour-mix') continue;
    const answer = mix(a.a, a.b);
    assert.ok(answer, `${a.id}: ${a.a} + ${a.b} is not a mix the book teaches`);
    assert.equal(a.choices.filter(c => c === answer).length, 1, `${a.id}`);
    assert.equal(new Set(a.choices).size, a.choices.length, `${a.id}: repeated choice`);
    assert.ok(!a.choices.includes(a.a) && !a.choices.includes(a.b), `${a.id}: a choice is one of the colours being mixed`);
  }
});

test('a sort covers every item and uses both bins', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'sort') continue;
    const bins = a.items.map(i => binOf(a.rule, i));
    assert.ok(bins.every(b => b !== null), `${a.id}: an item the rule does not cover`);
    assert.ok(bins.includes(0) && bins.includes(1), `${a.id}: all items go in one bin`);
  }
});

test('shade choices are far enough apart in lightness to tell at a glance', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'tone') continue;
    const lum = a.choices.map((c: Figure) => (c.kind === 'swatch' ? luminance(toneHex(c.colour, c.tone)) : NaN)).sort((x, y) => x - y);
    for (let i = 1; i < lum.length; i++) assert.ok(lum[i]! - lum[i - 1]! >= 0.05, `${a.id}: two shades are only ${(lum[i]! - lum[i - 1]!).toFixed(3)} apart`);
  }
});

test('a row of tokens has the six it needs for a pattern', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    for (const c of a.choices) if (c.kind === 'row') assert.equal(c.tokens.length, 6, a.id);
  }
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `lib/curriculum`): `node --experimental-strip-types --test src/art/__tests__/art.test.ts`
Expected: FAIL, `Cannot find module '../index.ts'`.

- [ ] **Step 3: Write `activities.ts`** (18 lessons × 5 activities; the lesson comments are the book's titles)

```ts
/**
 * The art room's activities (docs/superpowers/specs/2026-12-20-art-room-slice-1-design.md): Grades 1–3, the design-element
 * lessons of unit 1. Every activity names its lesson by knowledge-base id, never by title, and stores NO answer: a
 * pick-figure's answer is the one choice its ask matches (`answerIndex`), a colour-mix's is `mix(a, b)`, a sort's is
 * `binOf` for each item. `__tests__/art.test.ts` checks each has exactly one right answer.
 *
 * These are hand-written from what each lesson teaches. A key here means "consistent with the figure", not "checked
 * against the book's own exercises".
 */
import type { ColourName, Tone } from './colours.ts';
import type { Figure, Orientation, ShapeName, Size, StrokeStyle, Token } from './figure.ts';
import { POLYS } from './figure.ts';
import type { Ask, SortRule } from './rules.ts';

type Base = {
  /** Never reused: progress is stored under it. `g<grade>-l<lesson>-<kind>-<n>`. */
  id: string;
  lessonId: string;
};
export type PickFigureActivity = Base & { kind: 'pick-figure'; ask: Ask; choices: readonly Figure[] };
export type ColourMixActivity = Base & { kind: 'colour-mix'; a: ColourName; b: ColourName; choices: readonly ColourName[] };
export type SortActivity = Base & { kind: 'sort'; rule: SortRule; items: readonly Figure[] };
export type ArtActivity = PickFigureActivity | ColourMixActivity | SortActivity;
export type ArtActivityKind = ArtActivity['kind'];

type Grade = 1 | 2 | 3;
const L = (g: Grade, n: number) => `kbl-g${g}-arts-s1-nccd-u1_l${n}`;

const line = (style: StrokeStyle, orientation: Orientation = 'horizontal', weight: 1 | 2 | 3 = 2): Figure => ({ kind: 'stroke', style, weight, orientation });
const shp = (shape: ShapeName, colour: ColourName, size: Size = 2): Figure => ({ kind: 'shape', token: { shape, size, colour } });
const sw = (colour: ColourName, tone: Tone = 2): Figure => ({ kind: 'swatch', colour, tone });
const poly = (name: keyof typeof POLYS, colour: ColourName = 'blue'): Figure => ({ kind: 'poly', points: POLYS[name], colour });
const scene = (shape: ShapeName, colour: ColourName, size: Size, y: number): Figure => ({ kind: 'scene', token: { shape, size, colour }, y });
const ramp = (colour: ColourName, ...tones: Tone[]): Figure => ({ kind: 'ramp', colour, tones });
const tk = (shape: ShapeName, size: Size, colour: ColourName): Token => ({ shape, size, colour });
const row = (...tokens: Token[]): Figure => ({ kind: 'row', tokens });

const pick = (g: Grade, n: number, i: number, ask: Ask, ...choices: Figure[]): PickFigureActivity =>
  ({ kind: 'pick-figure', id: `g${g}-l${n}-pick-${i}`, lessonId: L(g, n), ask, choices });
const mixing = (g: Grade, n: number, i: number, a: ColourName, b: ColourName, ...choices: ColourName[]): ColourMixActivity =>
  ({ kind: 'colour-mix', id: `g${g}-l${n}-mix-${i}`, lessonId: L(g, n), a, b, choices });
const sorting = (g: Grade, n: number, i: number, rule: SortRule, ...items: Figure[]): SortActivity =>
  ({ kind: 'sort', id: `g${g}-l${n}-sort-${i}`, lessonId: L(g, n), rule, items });

// Rows for the repetition lessons. Size 2 throughout so only the pattern differs.
const c = tk('circle', 2, 'red');
const s = tk('square', 2, 'blue');
const t = tk('triangle', 2, 'green');
// Rows for «الإيقاع في الحجم والشكل»: one circle in three sizes.
const B = tk('circle', 3, 'blue');
const M = tk('circle', 2, 'blue');
const S1 = tk('circle', 1, 'blue');

const HORIZONTAL: Ask = { type: 'orientation', orientation: 'horizontal' };
const VERTICAL: Ask = { type: 'orientation', orientation: 'vertical' };
const NEAR: Ask = { type: 'distance', value: 'near' };
const FAR: Ask = { type: 'distance', value: 'far' };
const SYMMETRIC: Ask = { type: 'symmetric', value: true };
const NOT_SYMMETRIC: Ask = { type: 'symmetric', value: false };
const REPEATS: Ask = { type: 'repeats', value: true };
const NO_REPEAT: Ask = { type: 'repeats', value: false };
const DARKEST: Ask = { type: 'tone', which: 'darkest' };
const LIGHTEST: Ask = { type: 'tone', which: 'lightest' };
const GRADATION: Ask = { type: 'gradation' };
const ODD: Ask = { type: 'odd' };
const colourAsk = (colour: ColourName): Ask => ({ type: 'colour', colour });
const shapeAsk = (shape: ShapeName): Ask => ({ type: 'shape', shape });
const styleAsk = (style: StrokeStyle): Ask => ({ type: 'stroke-style', style });

/** In the order a student meets them: grade, then lesson. Five activities per lesson. */
export const ART_ACTIVITIES: readonly ArtActivity[] = [
  // Grade 1 — «الخَطُّ الأُفُقِيُّ وَالخَطُّ العَمودِيُّ»
  pick(1, 1, 1, HORIZONTAL, line('straight', 'vertical'), line('straight', 'horizontal')),
  pick(1, 1, 2, VERTICAL, line('straight', 'vertical'), line('straight', 'horizontal')),
  pick(1, 1, 3, HORIZONTAL, line('straight', 'horizontal', 3), line('straight', 'vertical', 1)),
  pick(1, 1, 4, VERTICAL, line('straight', 'horizontal', 1), line('straight', 'horizontal', 3), line('straight', 'vertical', 2)),
  pick(1, 1, 5, HORIZONTAL, line('straight', 'vertical', 3), line('straight', 'vertical', 1), line('straight', 'horizontal', 2)),
  // «الأَشْكالُ»
  pick(1, 2, 1, shapeAsk('circle'), shp('square', 'blue'), shp('circle', 'red'), shp('triangle', 'yellow')),
  pick(1, 2, 2, shapeAsk('square'), shp('circle', 'green'), shp('triangle', 'red'), shp('square', 'yellow')),
  pick(1, 2, 3, shapeAsk('triangle'), shp('triangle', 'blue'), shp('rectangle', 'orange'), shp('circle', 'purple')),
  pick(1, 2, 4, shapeAsk('rectangle'), shp('square', 'red'), shp('triangle', 'green'), shp('rectangle', 'blue')),
  pick(1, 2, 5, shapeAsk('circle'), shp('rectangle', 'yellow'), shp('circle', 'blue'), shp('triangle', 'red')),
  // «القَريبُ وَالبَعيدُ»
  pick(1, 3, 1, NEAR, scene('circle', 'red', 1, 0.25), scene('circle', 'red', 3, 0.85)),
  pick(1, 3, 2, FAR, scene('square', 'blue', 3, 0.8), scene('square', 'blue', 1, 0.3)),
  pick(1, 3, 3, NEAR, scene('triangle', 'green', 3, 0.8), scene('triangle', 'green', 1, 0.3)),
  pick(1, 3, 4, FAR, scene('circle', 'yellow', 1, 0.3), scene('circle', 'yellow', 3, 0.85)),
  pick(1, 3, 5, NEAR, scene('square', 'purple', 1, 0.2), scene('square', 'purple', 3, 0.75)),
  // «الأَلْوانُ الأَساسِيَّةُ»: only the three primaries are named
  pick(1, 4, 1, colourAsk('red'), sw('green'), sw('red'), sw('purple')),
  pick(1, 4, 2, colourAsk('yellow'), sw('yellow'), sw('orange'), sw('blue')),
  pick(1, 4, 3, colourAsk('blue'), shp('circle', 'purple'), shp('circle', 'green'), shp('circle', 'blue')),
  pick(1, 4, 4, colourAsk('blue'), poly('house', 'red'), poly('house', 'blue'), poly('house', 'yellow')),
  pick(1, 4, 5, colourAsk('yellow'), shp('circle', 'blue'), shp('circle', 'red'), shp('circle', 'yellow')),
  // «الغامِقُ وَالفاتِحُ»
  pick(1, 6, 1, DARKEST, sw('blue', 0), sw('blue', 4)),
  pick(1, 6, 2, LIGHTEST, sw('red', 4), sw('red', 0)),
  pick(1, 6, 3, DARKEST, sw('green', 0), sw('green', 2), sw('green', 4)),
  pick(1, 6, 4, LIGHTEST, sw('purple', 4), sw('purple', 0), sw('purple', 2)),
  pick(1, 6, 5, DARKEST, sw('yellow', 4), sw('yellow', 2), sw('yellow', 0)),
  // «التَّشابُهُ وَالِاخْتِلافُ»: three alike, one different
  pick(1, 7, 1, ODD, shp('circle', 'red'), shp('circle', 'red'), shp('circle', 'blue'), shp('circle', 'red')),
  pick(1, 7, 2, ODD, shp('square', 'green'), shp('square', 'green'), shp('square', 'green'), shp('triangle', 'green')),
  pick(1, 7, 3, ODD, shp('circle', 'blue', 2), shp('circle', 'blue', 3), shp('circle', 'blue', 2)),
  pick(1, 7, 4, ODD, shp('triangle', 'red'), shp('rectangle', 'red'), shp('rectangle', 'red'), shp('rectangle', 'red')),
  pick(1, 7, 5, ODD, shp('square', 'yellow'), shp('square', 'yellow'), shp('square', 'purple')),

  // Grade 2 — «الخَطُّ المُنْحَني وَالخَطُّ المُتَعَرِّجُ»
  pick(2, 1, 1, styleAsk('curved'), line('zigzag'), line('curved'), line('straight')),
  pick(2, 1, 2, styleAsk('zigzag'), line('curved'), line('straight'), line('zigzag')),
  pick(2, 1, 3, styleAsk('curved'), line('curved', 'vertical'), line('zigzag', 'vertical')),
  pick(2, 1, 4, styleAsk('zigzag'), line('zigzag', 'horizontal', 3), line('curved', 'horizontal', 3), line('straight', 'horizontal', 3)),
  pick(2, 1, 5, styleAsk('curved'), line('zigzag', 'horizontal', 1), line('straight', 'horizontal', 1), line('curved', 'horizontal', 1)),
  // «الأَشْكالُ المُتَماثِلَةُ»
  pick(2, 2, 1, SYMMETRIC, poly('lopsidedHouse'), poly('house')),
  pick(2, 2, 2, NOT_SYMMETRIC, poly('house', 'red'), poly('arrow', 'red'), poly('flag', 'red')),
  pick(2, 2, 3, SYMMETRIC, poly('stairs', 'green'), poly('tree', 'green'), poly('slantedArrow', 'green')),
  pick(2, 2, 4, NOT_SYMMETRIC, poly('diamond', 'purple'), poly('slantedArrow', 'purple'), poly('tree', 'purple')),
  pick(2, 2, 5, SYMMETRIC, poly('flag', 'orange'), poly('stairs', 'orange'), poly('arrow', 'orange')),
  // «القَريبُ وَالبَعيدُ»
  pick(2, 3, 1, NEAR, scene('circle', 'blue', 3, 0.8), scene('circle', 'blue', 1, 0.3)),
  pick(2, 3, 2, FAR, scene('square', 'red', 3, 0.85), scene('square', 'red', 1, 0.25)),
  pick(2, 3, 3, NEAR, scene('triangle', 'yellow', 1, 0.3), scene('triangle', 'yellow', 3, 0.8)),
  pick(2, 3, 4, FAR, scene('circle', 'green', 1, 0.2), scene('circle', 'green', 3, 0.7)),
  pick(2, 3, 5, NEAR, scene('square', 'orange', 3, 0.75), scene('square', 'orange', 1, 0.35)),
  // «الأَلْوانُ الثّانَوِيَّةُ»
  mixing(2, 4, 1, 'red', 'yellow', 'green', 'orange', 'purple'),
  mixing(2, 4, 2, 'blue', 'yellow', 'green', 'orange', 'purple'),
  mixing(2, 4, 3, 'red', 'blue', 'orange', 'green', 'purple'),
  mixing(2, 4, 4, 'yellow', 'red', 'purple', 'orange', 'green'),
  sorting(2, 4, 5, { type: 'primary-secondary' }, sw('orange'), sw('yellow'), sw('purple'), sw('red'), sw('green'), sw('blue')),
  // «التَّدَرُّجُ اللَّوْنِيُّ»
  pick(2, 5, 1, GRADATION, ramp('blue', 0, 1, 2, 3), ramp('blue', 0, 3, 1, 2), ramp('blue', 2, 0, 3, 1)),
  pick(2, 5, 2, GRADATION, ramp('red', 1, 3, 0, 2), ramp('red', 3, 2, 1, 0), ramp('red', 0, 2, 1, 3)),
  pick(2, 5, 3, GRADATION, ramp('green', 0, 2, 1, 3), ramp('green', 3, 0, 2, 1), ramp('green', 0, 1, 2, 3)),
  pick(2, 5, 4, GRADATION, ramp('purple', 3, 2, 1, 0), ramp('purple', 1, 3, 2, 0), ramp('purple', 0, 3, 2, 1)),
  pick(2, 5, 5, GRADATION, ramp('orange', 3, 0, 1, 2), ramp('orange', 1, 2, 0, 3), ramp('orange', 0, 1, 2, 3)),
  // «التَّكْرارُ»
  pick(2, 6, 1, REPEATS, row(c, s, t, c, t, s), row(c, s, c, s, c, s)),
  pick(2, 6, 2, NO_REPEAT, row(c, s, c, s, c, s), row(s, t, s, t, s, t), row(c, t, s, s, t, c)),
  pick(2, 6, 3, REPEATS, row(c, c, s, t, t, c), row(c, c, s, c, c, s), row(s, t, t, c, s, t)),
  pick(2, 6, 4, NO_REPEAT, row(t, s, t, s, t, s), row(t, s, s, c, t, t), row(t, c, t, c, t, c)),
  pick(2, 6, 5, REPEATS, row(s, t, s, c, c, t), row(s, t, c, s, t, c), row(c, s, t, t, s, c)),
  // «الإيقاعُ في الحَجْمِ وَالشَّكْلِ»
  pick(2, 7, 1, REPEATS, row(B, S1, B, S1, B, S1), row(B, S1, M, B, M, S1)),
  pick(2, 7, 2, NO_REPEAT, row(B, M, S1, B, M, S1), row(S1, B, S1, B, S1, B), row(B, B, S1, M, M, B)),
  pick(2, 7, 3, REPEATS, row(S1, M, B, S1, M, B), row(S1, M, S1, B, B, M), row(B, S1, S1, M, B, B)),
  pick(2, 7, 4, NO_REPEAT, row(B, S1, B, S1, B, S1), row(M, B, B, S1, M, M), row(S1, B, S1, B, S1, B)),
  pick(2, 7, 5, REPEATS, row(B, B, M, B, B, M), row(B, M, M, S1, B, B), row(S1, S1, B, M, S1, B)),

  // Grade 3 — «الخُطوطُ السَّميكَةُ وَالرَّفيعَةُ وَالمُنْقَطَةُ»
  pick(3, 1, 1, { type: 'weight', weight: 'thick' }, line('straight', 'horizontal', 1), line('straight', 'horizontal', 3)),
  pick(3, 1, 2, { type: 'weight', weight: 'thin' }, line('straight', 'horizontal', 3), line('straight', 'horizontal', 2), line('straight', 'horizontal', 1)),
  pick(3, 1, 3, styleAsk('dotted'), line('straight'), line('dotted'), line('curved')),
  pick(3, 1, 4, { type: 'weight', weight: 'thin' }, line('curved', 'horizontal', 1), line('curved', 'horizontal', 3)),
  pick(3, 1, 5, styleAsk('dotted'), line('zigzag'), line('straight'), line('dotted')),
  // «الأَشْكالُ المُتَماثِلَةُ وَغَيْرُ المُتَماثِلَةِ»
  pick(3, 2, 1, NOT_SYMMETRIC, poly('tree', 'green'), poly('diamond', 'green'), poly('stairs', 'green')),
  pick(3, 2, 2, SYMMETRIC, poly('flag', 'red'), poly('diamond', 'red'), poly('stairs', 'red')),
  pick(3, 2, 3, NOT_SYMMETRIC, poly('house', 'purple'), poly('lopsidedHouse', 'purple')),
  pick(3, 2, 4, SYMMETRIC, poly('lopsidedHouse', 'orange'), poly('stairs', 'orange'), poly('house', 'orange')),
  pick(3, 2, 5, NOT_SYMMETRIC, poly('arrow', 'blue'), poly('slantedArrow', 'blue'), poly('diamond', 'blue')),
  // «الحَجْمُ وَالعُمْقُ»
  pick(3, 3, 1, FAR, scene('triangle', 'red', 3, 0.85), scene('triangle', 'red', 1, 0.2)),
  pick(3, 3, 2, NEAR, scene('circle', 'purple', 1, 0.3), scene('circle', 'purple', 3, 0.9)),
  pick(3, 3, 3, FAR, scene('square', 'green', 1, 0.3), scene('square', 'green', 3, 0.8)),
  pick(3, 3, 4, NEAR, scene('triangle', 'blue', 3, 0.75), scene('triangle', 'blue', 1, 0.25)),
  pick(3, 3, 5, FAR, scene('circle', 'orange', 3, 0.8), scene('circle', 'orange', 1, 0.35)),
  // «الأَلْوانُ الدّافِئَةُ وَالباردَةُ»
  sorting(3, 5, 1, { type: 'temperature' }, sw('red'), sw('blue'), sw('orange'), sw('green')),
  sorting(3, 5, 2, { type: 'temperature' }, sw('yellow'), sw('purple'), sw('green'), sw('red')),
  sorting(3, 5, 3, { type: 'temperature' }, sw('blue'), sw('orange'), sw('purple'), sw('yellow')),
  sorting(3, 5, 4, { type: 'temperature' }, sw('green'), sw('red'), sw('yellow'), sw('blue')),
  sorting(3, 5, 5, { type: 'temperature' }, sw('orange'), sw('purple'), sw('red'), sw('green')),
  // «دَرَجاتُ اللَّوْنِ»
  pick(3, 6, 1, DARKEST, sw('blue', 1), sw('blue', 3), sw('blue', 0)),
  pick(3, 6, 2, LIGHTEST, sw('green', 3), sw('green', 1), sw('green', 2), sw('green', 4)),
  pick(3, 6, 3, DARKEST, sw('red', 0), sw('red', 2), sw('red', 4), sw('red', 1)),
  pick(3, 6, 4, LIGHTEST, sw('purple', 4), sw('purple', 2), sw('purple', 1)),
  pick(3, 6, 5, DARKEST, sw('orange', 0), sw('orange', 2), sw('orange', 3), sw('orange', 1)),
];

export const activitiesForLesson = (lessonId: string): ArtActivity[] => ART_ACTIVITIES.filter(a => a.lessonId === lessonId);
export const activityById = (id: string): ArtActivity | undefined => ART_ACTIVITIES.find(a => a.id === id);

export type ArtLesson = { lessonId: string; gradeId: 'grade-1' | 'grade-2' | 'grade-3'; activityIds: string[] };

/** The lessons that have activities, in book order, each with its activity ids. */
export const ART_LESSONS: readonly ArtLesson[] = (() => {
  const order: string[] = [];
  for (const a of ART_ACTIVITIES) if (!order.includes(a.lessonId)) order.push(a.lessonId);
  return order.map(lessonId => ({
    lessonId,
    gradeId: lessonId.startsWith('kbl-g1-') ? 'grade-1' : lessonId.startsWith('kbl-g2-') ? 'grade-2' : 'grade-3',
    activityIds: ART_ACTIVITIES.filter(a => a.lessonId === lessonId).map(a => a.id),
  }));
})();
```

- [ ] **Step 4: Write `index.ts`**

```ts
export * from './colours.ts';
export * from './figure.ts';
export * from './rules.ts';
export * from './activities.ts';
```

- [ ] **Step 5: Add the package export**

In `lib/curriculum/package.json`, after the line `"./music": "./src/music/index.ts",` add `    "./art": "./src/art/index.ts",` (use the Edit tool).

- [ ] **Step 6: Run all the art tests, then the whole package**

Run (from `lib/curriculum`): `node --experimental-strip-types --test "src/art/__tests__/*.test.ts"`
Expected: 23 tests, 23 pass.
Then: `pnpm test` and `pnpm run verify` in `lib/curriculum`. Expected: 0 fail; `verify` 0 errors (its «gaps» count is unrelated to this change).

- [ ] **Step 7: Commit**

```bash
git add lib/curriculum/src/art/activities.ts lib/curriculum/src/art/index.ts lib/curriculum/package.json
git commit -m "feat(art): 90 activities for Grades 1-3 and the ./art package export"
```

---

### Task 4: Mobile pure services — progress and figure layout

**Files:**
- Create: `artifacts/mobile/services/art/progress.ts`, `artifacts/mobile/services/art/figureLayout.ts`
- Test: `artifacts/mobile/services/__tests__/artProgress.test.ts`, `artifacts/mobile/services/__tests__/artFigureLayout.test.ts`

**Interfaces:**
- Consumes: Task 3's `ART_ACTIVITIES`, `Figure`, `COLOURS`, `INK`, `toneHex` (from `@workspace/curriculum/art`) and `Stars` from `services/music/taps.ts`.
- Produces: `ArtProgress`, `EMPTY_ART_PROGRESS`, `artProgressKey`, `parseArtProgress`, `recordArtStars`, `artLessonStars`; `layoutFigure(figure): { w; h; prims }` where each `prim` has `d`, `fill`, `stroke`, `strokeWidth`, optional `dash`, and `bbox`.

- [ ] **Step 1: Write the progress test**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_ART_PROGRESS, artLessonStars, artProgressKey, parseArtProgress, recordArtStars } from '../art/progress.ts';

test('a broken store is unreadable, never done', () => {
  assert.deepEqual(parseArtProgress(null), EMPTY_ART_PROGRESS);
  assert.equal(parseArtProgress('not json'), 'unreadable');
  assert.equal(parseArtProgress('3'), 'unreadable');
  assert.deepEqual(parseArtProgress('{"stars":{"a":3,"b":9,"c":"x"}}'), { stars: { a: 3 } });
});

test('a lower score never replaces a higher one', () => {
  let p = recordArtStars(EMPTY_ART_PROGRESS, 'a', 2);
  p = recordArtStars(p, 'a', 1);
  assert.equal(p.stars.a, 2);
  p = recordArtStars(p, 'a', 3);
  assert.equal(p.stars.a, 3);
});

test('recording does not change the value it was given', () => {
  const before = { stars: { a: 1 as const } };
  recordArtStars(before, 'a', 3);
  assert.deepEqual(before, { stars: { a: 1 } });
});

test('lesson totals and the key', () => {
  const p = recordArtStars(EMPTY_ART_PROGRESS, 'a', 3);
  assert.deepEqual(artLessonStars(p, ['a', 'b']), { earned: 3, possible: 6 });
  assert.equal(artProgressKey('u1'), '@iqra_art_v1:u1');
});
```

- [ ] **Step 2: Write the layout test**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART_ACTIVITIES, COLOURS, INK, toneHex, type Figure } from '@workspace/curriculum/art';
import { layoutFigure } from '../art/figureLayout.ts';

const allFigures = (): Figure[] =>
  ART_ACTIVITIES.flatMap(a => (a.kind === 'pick-figure' ? [...a.choices] : a.kind === 'sort' ? [...a.items] : []));

test('every figure in every activity stays inside its box, stroke included', () => {
  for (const f of allFigures()) {
    const { w, h, prims } = layoutFigure(f);
    assert.ok(prims.length >= 1);
    for (const p of prims) {
      const [x0, y0, x1, y1] = p.bbox;
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= w && y1 <= h, `${JSON.stringify(f)} paints outside ${w}×${h}: ${p.bbox.join(',')}`);
    }
  }
});

test('a figure is drawn in its named colour with the ink outline', () => {
  const red = layoutFigure({ kind: 'shape', token: { shape: 'circle', size: 2, colour: 'red' } }).prims[0]!;
  assert.equal(red.fill, COLOURS.red);
  assert.equal(red.stroke, INK);
  assert.equal(layoutFigure({ kind: 'swatch', colour: 'blue', tone: 4 }).prims[0]!.fill, toneHex('blue', 4));
});

test('weights, dots and orientation come through to the drawing', () => {
  const thin = layoutFigure({ kind: 'stroke', style: 'straight', weight: 1, orientation: 'horizontal' }).prims[0]!;
  const thick = layoutFigure({ kind: 'stroke', style: 'straight', weight: 3, orientation: 'horizontal' }).prims[0]!;
  assert.ok(thick.strokeWidth > thin.strokeWidth * 2);
  assert.ok(layoutFigure({ kind: 'stroke', style: 'dotted', weight: 2, orientation: 'horizontal' }).prims[0]!.dash);
  assert.equal(thin.dash, undefined);
  const h = layoutFigure({ kind: 'stroke', style: 'straight', weight: 2, orientation: 'horizontal' }).prims[0]!.bbox;
  const v = layoutFigure({ kind: 'stroke', style: 'straight', weight: 2, orientation: 'vertical' }).prims[0]!.bbox;
  assert.ok(h[2] - h[0] > h[3] - h[1] && v[3] - v[1] > v[2] - v[0], 'horizontal is wide, vertical is tall');
});

test('nearer objects are drawn larger and lower than farther ones', () => {
  const near = layoutFigure({ kind: 'scene', token: { shape: 'circle', size: 3, colour: 'red' }, y: 0.85 }).prims[1]!.bbox;
  const far = layoutFigure({ kind: 'scene', token: { shape: 'circle', size: 1, colour: 'red' }, y: 0.25 }).prims[1]!.bbox;
  assert.ok(near[2] - near[0] > far[2] - far[0]);
  assert.ok(near[3] > far[3]);
});

test('a symmetric outline is drawn symmetric about the middle of its box', () => {
  const box = layoutFigure({ kind: 'poly', points: [[-0.8, 0.8], [0, -0.9], [0.8, 0.8]], colour: 'red' }).prims[0]!.bbox;
  assert.equal(Math.round((box[0] + box[2]) / 2), 50);
});
```

- [ ] **Step 3: Run them to see them fail**

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/artProgress.test.ts services/__tests__/artFigureLayout.test.ts`
Expected: FAIL, `Cannot find module '../art/progress.ts'`.

- [ ] **Step 4: Write `progress.ts`**

```ts
/**
 * What the art room remembers per account on this device: the best stars per activity. Pure (the AsyncStorage I/O is
 * `artProgressStorage.ts`). A store that cannot be read is not «done»: the parse says `unreadable`, and the caller shows
 * no stars and writes nothing. Stars come from `starsForAttempts` in `music/taps.ts`: 3 on a first-try answer, then fewer.
 */
import type { Stars } from '../music/taps.ts';

export type ArtProgress = {
  /** Best stars per activity id. */
  stars: Record<string, Stars>;
};

export const EMPTY_ART_PROGRESS: ArtProgress = { stars: {} };

export const artProgressKey = (accountId: string): string => `@iqra_art_v1:${accountId}`;

const isStars = (v: unknown): v is Stars => v === 0 || v === 1 || v === 2 || v === 3;

export function parseArtProgress(raw: string | null): ArtProgress | 'unreadable' {
  if (raw === null) return EMPTY_ART_PROGRESS;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return 'unreadable';
    const v = value as { stars?: unknown };
    const stars: Record<string, Stars> = {};
    if (v.stars && typeof v.stars === 'object') {
      for (const [id, s] of Object.entries(v.stars)) if (isStars(s)) stars[id] = s;
    }
    return { stars };
  } catch {
    return 'unreadable';
  }
}

/** A lower score never replaces a better one. */
export function recordArtStars(p: ArtProgress, activityId: string, stars: Stars): ArtProgress {
  const best = Math.max(p.stars[activityId] ?? 0, stars) as Stars;
  return { stars: { ...p.stars, [activityId]: best } };
}

/** Stars earned out of three per activity, over the lesson's activities. */
export function artLessonStars(p: ArtProgress, activityIds: readonly string[]): { earned: number; possible: number } {
  return { earned: activityIds.reduce((n, id) => n + (p.stars[id] ?? 0), 0), possible: activityIds.length * 3 };
}
```

- [ ] **Step 5: Write `figureLayout.ts`**

```ts
/**
 * Turns a figure into drawing primitives in a small coordinate box, so `ArtFigure.tsx` only has to paint them and this
 * file can be tested under bare `node --test`. Pure: no React Native import. A figure never carries a colour of its own
 * beyond its named one, and every primitive is outlined in INK so a pale colour is not lost against the paper.
 */
import { COLOURS, INK, toneHex, type Figure, type Size, type StrokeStyle, type Token } from '@workspace/curriculum/art';

export type Prim = {
  /** SVG path data, absolute coordinates in the figure's box. */
  d: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  /** Dash pattern for a dotted stroke (round caps turn zero-length dashes into dots). */
  dash?: readonly [number, number];
  /** [x0, y0, x1, y1] of everything the primitive paints, stroke included. Tests keep it inside the box. */
  bbox: readonly [number, number, number, number];
};
export type Layout = { w: number; h: number; prims: Prim[] };

const f1 = (n: number): string => String(Math.round(n * 100) / 100);
const pts = (p: ReadonlyArray<readonly [number, number]>, close: boolean): string => p.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${f1(x)} ${f1(y)}`).join(' ') + (close ? ' Z' : '');
const boxOf = (p: ReadonlyArray<readonly [number, number]>, pad: number): Prim['bbox'] => {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
};

const WEIGHT = { 1: 3, 2: 6, 3: 11 } as const;
const OUTLINE = 3;

function strokeLayout(style: StrokeStyle, weight: 1 | 2 | 3, vertical: boolean): Layout {
  const w = WEIGHT[weight];
  // Built lying down, then turned on its side for a vertical line.
  const t = (x: number, y: number): [number, number] => (vertical ? [y, x] : [x, y]);
  let d: string;
  let all: Array<[number, number]>;
  if (style === 'zigzag') {
    all = [t(10, 62), t(26, 38), t(42, 62), t(58, 38), t(74, 62), t(90, 38)];
    d = pts(all, false);
  } else if (style === 'curved') {
    const [a, b, c, e, g] = [t(10, 50), t(30, 14), t(50, 50), t(70, 86), t(90, 50)];
    all = [a, b, c, e, g];
    d = `M${f1(a[0])} ${f1(a[1])} Q${f1(b[0])} ${f1(b[1])} ${f1(c[0])} ${f1(c[1])} T${f1(g[0])} ${f1(g[1])}`;
  } else {
    all = [t(10, 50), t(90, 50)];
    d = pts(all, false);
  }
  const prim: Prim = { d, fill: 'none', stroke: INK, strokeWidth: w, bbox: boxOf(all, w / 2), ...(style === 'dotted' ? { dash: [0.1, w * 2.2] as const } : {}) };
  return { w: 100, h: 100, prims: [prim] };
}

const SIZE_UNIT: Record<Size, number> = { 1: 22, 2: 40, 3: 62 };

/** A token drawn centred on (cx, cy) with `unit` as its width. */
function tokenPrim(token: Token, cx: number, cy: number, unit: number): Prim {
  const fill = COLOURS[token.colour];
  const half = unit / 2;
  if (token.shape === 'circle') {
    const d = `M${f1(cx - half)} ${f1(cy)} a${f1(half)} ${f1(half)} 0 1 0 ${f1(unit)} 0 a${f1(half)} ${f1(half)} 0 1 0 ${f1(-unit)} 0 Z`;
    return { d, fill, stroke: INK, strokeWidth: OUTLINE, bbox: [cx - half - OUTLINE / 2, cy - half - OUTLINE / 2, cx + half + OUTLINE / 2, cy + half + OUTLINE / 2] };
  }
  const h = token.shape === 'rectangle' ? unit * 0.5 : token.shape === 'triangle' ? unit * 0.9 : unit;
  const p: Array<[number, number]> =
    token.shape === 'triangle'
      ? [[cx, cy - h / 2], [cx + half, cy + h / 2], [cx - half, cy + h / 2]]
      : [[cx - half, cy - h / 2], [cx + half, cy - h / 2], [cx + half, cy + h / 2], [cx - half, cy + h / 2]];
  return { d: pts(p, true), fill, stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) };
}

export function layoutFigure(f: Figure): Layout {
  switch (f.kind) {
    case 'stroke':
      return strokeLayout(f.style, f.weight, f.orientation === 'vertical');
    case 'shape':
      return { w: 100, h: 100, prims: [tokenPrim(f.token, 50, 50, SIZE_UNIT[f.token.size] * 1.15)] };
    case 'poly': {
      const p = f.points.map(([x, y]) => [50 + x * 42, 50 + y * 42] as [number, number]);
      return { w: 100, h: 100, prims: [{ d: pts(p, true), fill: COLOURS[f.colour], stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) }] };
    }
    case 'scene': {
      // Higher on the page is farther; the ground line is the bottom of the page.
      const unit = SIZE_UNIT[f.token.size] * 0.85;
      const cy = 14 + f.y * 56;
      const ground: Prim = { d: 'M6 94 L94 94', fill: 'none', stroke: INK, strokeWidth: 2, bbox: [5, 93, 95, 95] };
      return { w: 100, h: 100, prims: [ground, tokenPrim(f.token, 50, cy, unit)] };
    }
    case 'row': {
      const cell = 120 / f.tokens.length;
      const unit: Record<Size, number> = { 1: cell * 0.35, 2: cell * 0.58, 3: cell * 0.8 };
      return { w: 120, h: 24, prims: f.tokens.map((tk, i) => tokenPrim(tk, cell * (i + 0.5), 12, unit[tk.size])) };
    }
    case 'ramp': {
      const cell = 120 / f.tones.length;
      return {
        w: 120,
        h: 30,
        prims: f.tones.map((tone, i) => {
          const x0 = i * cell + 2, x1 = (i + 1) * cell - 2;
          const p: Array<[number, number]> = [[x0, 3], [x1, 3], [x1, 27], [x0, 27]];
          return { d: pts(p, true), fill: toneHex(f.colour, tone), stroke: INK, strokeWidth: 2, bbox: boxOf(p, 1) };
        }),
      };
    }
    case 'swatch': {
      const p: Array<[number, number]> = [[14, 14], [86, 14], [86, 86], [14, 86]];
      return { w: 100, h: 100, prims: [{ d: pts(p, true), fill: toneHex(f.colour, f.tone), stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) }] };
    }
  }
}
```

- [ ] **Step 6: Run them to see them pass**

Run the Step 3 command. Expected: 9 tests, 9 pass. (The bounds test is the one that caught a real flaw while this plan was written: a size-3 circle in a row spilled over the edge. Do not loosen it.)

- [ ] **Step 7: Commit**

```bash
git add artifacts/mobile/services/art/progress.ts artifacts/mobile/services/art/figureLayout.ts artifacts/mobile/services/__tests__/artProgress.test.ts artifacts/mobile/services/__tests__/artFigureLayout.test.ts
git commit -m "feat(art): progress and figure layout services"
```

---

### Task 5: Words, storage and the progress hook

**Files:**
- Create: `artifacts/mobile/services/art/askText.ts`, `artifacts/mobile/services/artProgressStorage.ts`, `artifacts/mobile/hooks/useArtProgress.ts`
- Modify: `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/locales/ar.ts`
- Test: `artifacts/mobile/services/__tests__/artAskText.test.ts`

**Interfaces:**
- Consumes: Task 3 (`Ask`, `ColourName`, `SortRule`, `ART_ACTIVITIES`, `COLOUR_NAMES`), Task 4 (`ArtProgress`, `recordArtStars`, `parseArtProgress`, `artProgressKey`).
- Produces: `askText(ask): { key; colour? }`, `colourKey(c)`, `BIN_KEYS`; `loadArtProgress`, `saveArtProgress`; `useArtProgress(): { progress; ready; reload; record(activityId, stars) }`; the i18n keys listed below.

- [ ] **Step 1: Write the test**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART_ACTIVITIES, COLOUR_NAMES } from '@workspace/curriculum/art';
import translations from '../i18n.ts';
import { BIN_KEYS, askText, colourKey } from '../art/askText.ts';

const has = (key: string) => key in translations.en && key in translations.ar;

test('every ask in every activity has words in both languages', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    const { key, colour } = askText(a.ask);
    assert.ok(has(key), `${a.id}: ${key} is missing from en or ar`);
    assert.equal(colour !== undefined, a.ask.type === 'colour', `${a.id}: a colour is named only for a colour ask`);
  }
});

test('every colour name and both bin labels of both rules exist in both languages', () => {
  for (const c of COLOUR_NAMES) assert.ok(has(colourKey(c)), colourKey(c));
  for (const keys of Object.values(BIN_KEYS)) for (const k of keys) assert.ok(has(k), k);
  assert.equal(colourKey('red'), 'artColourRed');
});

test('the strings the art room adds are plain text or take the arguments the views give them', () => {
  const en = translations.en as Record<string, unknown>;
  for (const k of ['artAskColour', 'artMixPrompt', 'artSortItemN', 'artChoiceN', 'artLessonStars'] as const) assert.equal(typeof en[k], 'function', k);
  assert.equal((en.artAskColour as (c: string) => string)('red').includes('red'), true);
});
```

- [ ] **Step 2: Run it to see it fail**

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test services/__tests__/artAskText.test.ts`
Expected: FAIL, `Cannot find module '../art/askText.ts'`.

- [ ] **Step 3: Write `askText.ts`**

```ts
/**
 * Which words go with an ask, a colour and a sort's two bins. Pure, so `node --test` can check that every key exists in
 * both languages (`artAskText.test.ts`); the views turn a key into text with `t`.
 */
import type { Ask, ColourName, SortRule } from '@workspace/curriculum/art';

export type AskText = { key: string; colour?: ColourName };

export function askText(ask: Ask): AskText {
  switch (ask.type) {
    case 'stroke-style': return { key: { curved: 'artAskCurved', zigzag: 'artAskZigzag', dotted: 'artAskDotted', straight: 'artAskStraight' }[ask.style] };
    case 'orientation': return { key: ask.orientation === 'horizontal' ? 'artAskHorizontal' : 'artAskVertical' };
    case 'weight': return { key: ask.weight === 'thick' ? 'artAskThick' : 'artAskThin' };
    case 'shape': return { key: { circle: 'artAskCircle', square: 'artAskSquare', triangle: 'artAskTriangle', rectangle: 'artAskRectangle' }[ask.shape] };
    case 'colour': return { key: 'artAskColour', colour: ask.colour };
    case 'symmetric': return { key: ask.value ? 'artAskSymmetric' : 'artAskNotSymmetric' };
    case 'distance': return { key: ask.value === 'near' ? 'artAskNear' : 'artAskFar' };
    case 'repeats': return { key: ask.value ? 'artAskRepeats' : 'artAskNoRepeat' };
    case 'tone': return { key: ask.which === 'darkest' ? 'artAskDarkest' : 'artAskLightest' };
    case 'gradation': return { key: 'artAskGradation' };
    case 'odd': return { key: 'artAskOdd' };
  }
}

/** `red` → `artColourRed`. */
export const colourKey = (c: ColourName): string => `artColour${c.charAt(0).toUpperCase()}${c.slice(1)}`;

/** The two bin labels of a sort, in bin order (0 first). */
export const BIN_KEYS: Record<SortRule['type'], readonly [string, string]> = {
  temperature: ['artBinWarm', 'artBinCool'],
  'primary-secondary': ['artBinPrimary', 'artBinSecondary'],
};
```

- [ ] **Step 4: Add the English strings**

In `artifacts/mobile/services/locales/en.ts`, with the Edit tool, replace the line
`  musicLessonStars: (earned: number, possible: number) => `${earned} of ${possible} stars`,`
with itself followed by this block:

```ts
  artTitle: 'Art Room',
  artIntro: 'Look closely and choose, to learn the building blocks of drawing with the lessons of the Art, Music and Drama book',
  artGradesNote: 'Lessons are available for Grades 1, 2 and 3 for now; more grades are coming.',
  artLessonStars: (earned: number, possible: number) => `${earned} of ${possible} stars`,
  artsTitle: 'Music and Art',
  artsEntryHint: 'Two rooms to practise in: rhythm and the staff, lines, colours and shapes',
  artsRoomMusic: 'Music',
  artsRoomArt: 'Art',
  artChoiceN: (n: number) => `Picture ${n}`,
  artAskCurved: 'Which line is curved?',
  artAskZigzag: 'Which line is zigzag?',
  artAskDotted: 'Which line is dotted?',
  artAskStraight: 'Which line is straight?',
  artAskHorizontal: 'Which line is horizontal (lying down)?',
  artAskVertical: 'Which line is vertical (standing up)?',
  artAskThick: 'Which line is thick?',
  artAskThin: 'Which line is thin?',
  artAskCircle: 'Touch the circle',
  artAskSquare: 'Touch the square',
  artAskTriangle: 'Touch the triangle',
  artAskRectangle: 'Touch the rectangle',
  artAskColour: (colour: string) => `Touch the ${colour} one`,
  artAskSymmetric: 'Which shape is symmetrical?',
  artAskNotSymmetric: 'Which shape is not symmetrical?',
  artAskNear: 'In which picture does the shape look near?',
  artAskFar: 'In which picture does the shape look far away?',
  artAskRepeats: 'Which row has a pattern that repeats?',
  artAskNoRepeat: 'Which row does not repeat a pattern?',
  artAskDarkest: 'Which colour is the darkest?',
  artAskLightest: 'Which colour is the lightest?',
  artAskGradation: 'Which row changes smoothly from one shade to the next?',
  artAskOdd: 'Which one is different from the others?',
  artMixPrompt: (a: string, b: string) => `What colour do you get by mixing ${a} and ${b}?`,
  artSortPrompt: 'Put each colour in its group',
  artSortItemN: (n: number, total: number) => `${n} of ${total}`,
  artBinWarm: 'Warm',
  artBinCool: 'Cool',
  artBinPrimary: 'Primary',
  artBinSecondary: 'Secondary',
  artColourRed: 'red',
  artColourYellow: 'yellow',
  artColourBlue: 'blue',
  artColourOrange: 'orange',
  artColourGreen: 'green',
  artColourPurple: 'purple',
  artColourPink: 'pink',
  artColourBrown: 'brown',
  whatsNewArtRoomTitle: 'The Art Room is here',
  whatsNewArtRoomBody: 'Look at lines, shapes and colours and choose the right answer: 18 lessons for Grades 1 to 3, next to the Music Room.',
```

- [ ] **Step 5: Add the Arabic strings**

In `artifacts/mobile/services/locales/ar.ts`, with the Edit tool, replace the line
`  musicLessonStars: (earned: number, possible: number) => `${earned} من ${possible} ${possible >= 11 ? 'نجمة' : 'نجوم'}`,`
with itself followed by this block:

```ts
  artTitle: 'غرفة الفن',
  artIntro: 'تأمّل واختر لتتعلّم عناصر الرسم مع دروس كتاب التربية الفنية والموسيقية والمسرحية',
  artGradesNote: 'الدروس المتاحة الآن للصفوف الأول والثاني والثالث، وستُضاف بقية الصفوف تباعًا.',
  artLessonStars: (earned: number, possible: number) => `${earned} من ${possible} ${possible >= 11 ? 'نجمة' : 'نجوم'}`,
  artsTitle: 'الموسيقى والفن',
  artsEntryHint: 'غرفتان للتدرّب: الإيقاع والمدرّج الموسيقي، والخطوط والألوان والأشكال',
  artsRoomMusic: 'الموسيقى',
  artsRoomArt: 'الفن',
  artChoiceN: (n: number) => `الصورة ${n}`,
  artAskCurved: 'أيّ الخطوط منحنٍ؟',
  artAskZigzag: 'أيّ الخطوط متعرّج؟',
  artAskDotted: 'أيّ الخطوط منقّط؟',
  artAskStraight: 'أيّ الخطوط مستقيم؟',
  artAskHorizontal: 'أيّ الخطوط أفقيّ (نائم)؟',
  artAskVertical: 'أيّ الخطوط عموديّ (واقف)؟',
  artAskThick: 'أيّ الخطوط سميك؟',
  artAskThin: 'أيّ الخطوط رفيع؟',
  artAskCircle: 'المس الدائرة',
  artAskSquare: 'المس المربّع',
  artAskTriangle: 'المس المثلّث',
  artAskRectangle: 'المس المستطيل',
  artAskColour: (colour: string) => `المس اللون ${colour}`,
  artAskSymmetric: 'أيّ الأشكال متماثل؟',
  artAskNotSymmetric: 'أيّ الأشكال غير متماثل؟',
  artAskNear: 'في أيّ صورة يبدو الشكل قريبًا؟',
  artAskFar: 'في أيّ صورة يبدو الشكل بعيدًا؟',
  artAskRepeats: 'أيّ الصفوف فيه نمط يتكرّر؟',
  artAskNoRepeat: 'أيّ الصفوف لا يتكرّر فيه النمط؟',
  artAskDarkest: 'أيّ الألوان أغمق؟',
  artAskLightest: 'أيّ الألوان أفتح؟',
  artAskGradation: 'أيّ الصفوف يتدرّج من درجة إلى التي تليها بسلاسة؟',
  artAskOdd: 'أيّ الأشكال مختلف عن البقية؟',
  artMixPrompt: (a: string, b: string) => `ما اللون الناتج من مزج ${a} مع ${b}؟`,
  artSortPrompt: 'ضع كلّ لون في مجموعته',
  artSortItemN: (n: number, total: number) => `${n} من ${total}`,
  artBinWarm: 'دافئ',
  artBinCool: 'بارد',
  artBinPrimary: 'أساسي',
  artBinSecondary: 'ثانوي',
  artColourRed: 'الأحمر',
  artColourYellow: 'الأصفر',
  artColourBlue: 'الأزرق',
  artColourOrange: 'البرتقالي',
  artColourGreen: 'الأخضر',
  artColourPurple: 'البنفسجي',
  artColourPink: 'الوردي',
  artColourBrown: 'البنّي',
  whatsNewArtRoomTitle: 'غرفة الفن وصلت',
  whatsNewArtRoomBody: 'انظر إلى الخطوط والأشكال والألوان واختر الإجابة الصحيحة: ثمانية عشر درسًا للصفوف الأول والثاني والثالث، بجانب غرفة الموسيقى.',
```

- [ ] **Step 6: Write the storage and the hook**

`artifacts/mobile/services/artProgressStorage.ts`:

```ts
/**
 * AsyncStorage I/O for the art room's progress. The pure half — keys, parsing, "a lower score never replaces a higher
 * one" — is `art/progress.ts` (the file `node --test` can load); this only reads and writes.
 *
 * A store that cannot be read is NOT «done»: `load` says `writable: false`, the screen shows no stars, and `save`
 * refuses, so a failed read can never be written back over what the device really holds.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { artProgressKey, parseArtProgress, type ArtProgress } from './art/progress.ts';

export type LoadedArtProgress = { progress: ArtProgress; writable: boolean };

/** Accounts whose last read failed: `save` refuses them even if a caller forgets to check `writable`. */
const unreadable = new Set<string>();

export async function loadArtProgress(accountId: string): Promise<LoadedArtProgress> {
  try {
    const parsed = parseArtProgress(await AsyncStorage.getItem(artProgressKey(accountId)));
    if (parsed === 'unreadable') {
      unreadable.add(accountId);
      return { progress: { stars: {} }, writable: false };
    }
    unreadable.delete(accountId);
    // A fresh object each time: `parseArtProgress(null)` hands back a shared constant, which must never be mutated.
    return { progress: { stars: { ...parsed.stars } }, writable: true };
  } catch {
    unreadable.add(accountId);
    return { progress: { stars: {} }, writable: false };
  }
}

export async function saveArtProgress(accountId: string, progress: ArtProgress): Promise<void> {
  if (unreadable.has(accountId)) return;
  try {
    await AsyncStorage.setItem(artProgressKey(accountId), JSON.stringify(progress));
  } catch {
    // Best-effort: the worst a failed write does is lose a star on this device.
  }
}
```

`artifacts/mobile/hooks/useArtProgress.ts`:

```ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { loadArtProgress, saveArtProgress } from '@/services/artProgressStorage';
import { EMPTY_ART_PROGRESS, recordArtStars, type ArtProgress } from '@/services/art/progress';
import type { Stars } from '@/services/music/taps';

/** The signed-in account's art progress, and the way to change it. `ready` is false until the store has been read. */
export function useArtProgress() {
  const { user } = useAuth();
  const accountId = user?.id ?? 'device';
  const [progress, setProgress] = useState<ArtProgress>(EMPTY_ART_PROGRESS);
  const [ready, setReady] = useState(false);
  const writable = useRef(false);
  const latest = useRef<ArtProgress>(EMPTY_ART_PROGRESS);

  useEffect(() => {
    let alive = true;
    setReady(false);
    writable.current = false;
    void loadArtProgress(accountId).then(loaded => {
      if (!alive) return;
      writable.current = loaded.writable;
      latest.current = loaded.progress;
      setProgress(loaded.progress);
      setReady(true);
    });
    return () => { alive = false; };
  }, [accountId]);

  /** Read the store again (the hub does, each time it is focused, so a lesson just played shows its stars). */
  const reload = useCallback(async () => {
    const loaded = await loadArtProgress(accountId);
    writable.current = loaded.writable;
    latest.current = loaded.progress;
    setProgress(loaded.progress);
    setReady(true);
  }, [accountId]);

  const record = useCallback((activityId: string, stars: Stars) => {
    const next = recordArtStars(latest.current, activityId, stars);
    latest.current = next;
    setProgress(next);
    if (writable.current) void saveArtProgress(accountId, next);
  }, [accountId]);

  return { progress, ready, reload, record };
}
```

- [ ] **Step 7: Run the new test and the i18n test**

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --experimental-strip-types --test services/__tests__/artAskText.test.ts services/__tests__/i18n.test.ts`
Expected: all pass (`i18n.test.ts` checks `ar` and `en` define the same keys and that a key taking arguments takes them in both).

- [ ] **Step 8: Commit**

```bash
git add artifacts/mobile/services/art/askText.ts artifacts/mobile/services/artProgressStorage.ts artifacts/mobile/hooks/useArtProgress.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/__tests__/artAskText.test.ts
git commit -m "feat(art): words for every ask, and device-only progress"
```

---

### Task 6: The figure painter and the three views

**Files:**
- Create: `artifacts/mobile/components/art/ArtFigure.tsx`, `PickFigureView.tsx`, `ColourMixView.tsx`, `SortView.tsx`

**Interfaces:**
- Consumes: Tasks 3–5 (`layoutFigure`, `answerIndex`, `mix`, `binOf`, `askText`, `colourKey`, `BIN_KEYS`, i18n keys, `starsForAttempts` from `services/music/taps.ts`).
- Produces: `ArtFigure({ figure, width })`; `PickFigureView / ColourMixView / SortView({ activity, onDone(stars) })`. Each view calls `onDone` exactly once, with 3 stars for a first-try answer. `SortView` counts every wrong touch across the whole sort.

These are screens, so there is no `node --test` for them (`react-native` cannot load there). The checks are the typecheck here and the browser pass in Task 8. The code follows `components/music/SoundContrastView.tsx`; read it first.

- [ ] **Step 1: Write `ArtFigure.tsx`**

```tsx
import React, { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PAPER, type Figure } from '@workspace/curriculum/art';
import { RADIUS } from '@/constants/theme';
import { layoutFigure } from '@/services/art/figureLayout';

/**
 * Paints one figure (`@workspace/curriculum/art`) on a fixed light paper panel. The paper and the figure's colours are
 * lesson content, not theme: they read the same in dark mode and a pale colour is never lost against the card. The panel
 * is left-to-right whatever the language, so a row or a gradation is not mirrored under Arabic.
 */
export function ArtFigure({ figure, width }: { figure: Figure; width: number }) {
  const { w, h, prims } = useMemo(() => layoutFigure(figure), [figure]);
  const height = (width * h) / w;
  return (
    <View style={{ width, height, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr' }} accessible={false}>
      <Svg width={width} height={height} viewBox={`0 0 ${w} ${h}`}>
        {prims.map((p, i) => (
          <Path
            key={i}
            d={p.d}
            fill={p.fill}
            stroke={p.stroke}
            strokeWidth={p.strokeWidth}
            strokeDasharray={p.dash ? p.dash.join(' ') : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    </View>
  );
}
```

- [ ] **Step 2: Write `PickFigureView.tsx`**

```tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { answerIndex, type PickFigureActivity } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { askText, colourKey } from '@/services/art/askText';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import type { TranslationKey } from '@/services/i18n';
import { ArtFigure } from './ArtFigure';

const NARROW = 132;
const WIDE = 264;

/**
 * Look at the choices and touch the one the ask describes. A wrong touch greys that choice out; the best stars are the
 * first-try ones. The right answer is computed from the figures (`answerIndex`), never stored.
 */
export function PickFigureView({ activity, onDone }: { activity: PickFigureActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const answer = useMemo(() => answerIndex(activity.ask, activity.choices), [activity]);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);
  const wide = activity.choices.some(c => c.kind === 'row' || c.kind === 'ramp');
  const text = askText(activity.ask);

  // A new activity starts clean.
  useEffect(() => {
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    doneRef.current = false;
  }, [activity.id]);

  const pick = (i: number) => {
    if (solved || doneRef.current || wrong.includes(i)) return;
    const next = attempts + 1;
    setAttempts(next);
    if (i === answer) {
      doneRef.current = true;
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, i]);
    }
  };

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('musicTryAgain') : null;

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>
        {text.colour ? t(text.key as TranslationKey, t(colourKey(text.colour) as TranslationKey)) : t(text.key as TranslationKey)}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.md }}>
        {activity.choices.map((figure, i) => {
          const isWrong = wrong.includes(i);
          const isRight = solved && i === answer;
          return (
            <Pressable
              key={i}
              onPress={() => pick(i)}
              disabled={solved || isWrong}
              accessibilityRole="button"
              accessibilityLabel={t('artChoiceN', i + 1)}
              aria-disabled={solved || isWrong}
              style={{
                minHeight: 44,
                minWidth: 44,
                padding: SPACE.sm,
                borderRadius: RADIUS.lg,
                borderWidth: 3,
                borderColor: isRight ? colors.primary : colors.border,
                backgroundColor: colors.card,
                opacity: isWrong && !solved ? 0.35 : 1,
              }}
            >
              <ArtFigure figure={figure} width={wide ? WIDE : NARROW} />
            </Pressable>
          );
        })}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: solved ? colors.primary : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
        {message ?? ''}
      </Text>
    </View>
  );
}
```

- [ ] **Step 3: Write `ColourMixView.tsx`**

```tsx
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { mix, type ColourMixActivity } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { colourKey } from '@/services/art/askText';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import type { TranslationKey } from '@/services/i18n';
import { ArtFigure } from './ArtFigure';

const SWATCH = 96;

/**
 * Two colours are shown, with their names, and the child picks the colour they make. Each choice carries its name as
 * text, so the question never depends on seeing colour alone. The answer is `mix(a, b)`.
 */
export function ColourMixView({ activity, onDone }: { activity: ColourMixActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const answer = mix(activity.a, activity.b);
  const [wrong, setWrong] = useState<string[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);
  const name = (c: Parameters<typeof colourKey>[0]) => t(colourKey(c) as TranslationKey);

  useEffect(() => {
    setWrong([]);
    setAttempts(0);
    setSolved(false);
    doneRef.current = false;
  }, [activity.id]);

  const pick = (c: string) => {
    if (solved || doneRef.current || wrong.includes(c)) return;
    const next = attempts + 1;
    setAttempts(next);
    if (c === answer) {
      doneRef.current = true;
      setSolved(true);
      onDone(starsForAttempts(next));
    } else {
      setWrong(w => [...w, c]);
    }
  };

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('musicTryAgain') : null;
  const label = (text: string) => (
    <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>{text}</Text>
  );

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>
        {t('artMixPrompt', name(activity.a), name(activity.b))}
      </Text>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: SPACE.lg }}>
        {([activity.a, activity.b] as const).map((c, i) => (
          <View key={i} style={{ alignItems: 'center', gap: SPACE.xs }}>
            <ArtFigure figure={{ kind: 'swatch', colour: c, tone: 2 }} width={SWATCH} />
            {label(name(c))}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.md }}>
        {activity.choices.map(c => {
          const isWrong = wrong.includes(c);
          const isRight = solved && c === answer;
          return (
            <Pressable
              key={c}
              onPress={() => pick(c)}
              disabled={solved || isWrong}
              accessibilityRole="button"
              accessibilityLabel={name(c)}
              aria-disabled={solved || isWrong}
              style={{
                minHeight: 44,
                minWidth: 44,
                alignItems: 'center',
                gap: SPACE.xs,
                padding: SPACE.sm,
                borderRadius: RADIUS.lg,
                borderWidth: 3,
                borderColor: isRight ? colors.primary : colors.border,
                backgroundColor: colors.card,
                opacity: isWrong && !solved ? 0.35 : 1,
              }}
            >
              <ArtFigure figure={{ kind: 'swatch', colour: c, tone: 2 }} width={SWATCH} />
              {label(name(c))}
            </Pressable>
          );
        })}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: solved ? colors.primary : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
        {message ?? ''}
      </Text>
    </View>
  );
}
```

- [ ] **Step 4: Write `SortView.tsx`**

```tsx
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { binOf, type SortActivity } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { BIN_KEYS, colourKey } from '@/services/art/askText';
import { starsForAttempts, type Stars } from '@/services/music/taps';
import type { TranslationKey } from '@/services/i18n';
import { ArtFigure } from './ArtFigure';

const ITEM = 128;

/**
 * Items come one at a time, each with its colour's name, and the child puts it in one of two groups. A wrong touch keeps
 * the same item; the stars count every wrong touch across the whole sort (none: 3, one: 2, more: 1). Which group an
 * item belongs in is `binOf`, computed from the item.
 */
export function SortView({ activity, onDone }: { activity: SortActivity; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const [index, setIndex] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [lastWrong, setLastWrong] = useState(false);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);
  const labels = BIN_KEYS[activity.rule.type];
  const item = activity.items[Math.min(index, activity.items.length - 1)]!;
  const colour = item.kind === 'swatch' || item.kind === 'poly' || item.kind === 'ramp' ? item.colour : item.kind === 'shape' || item.kind === 'scene' ? item.token.colour : null;

  useEffect(() => {
    setIndex(0);
    setWrongCount(0);
    setLastWrong(false);
    setSolved(false);
    doneRef.current = false;
  }, [activity.id]);

  const choose = (bin: 0 | 1) => {
    if (solved || doneRef.current) return;
    if (binOf(activity.rule, item) !== bin) {
      setWrongCount(n => n + 1);
      setLastWrong(true);
      return;
    }
    setLastWrong(false);
    if (index + 1 >= activity.items.length) {
      doneRef.current = true;
      setSolved(true);
      onDone(starsForAttempts(wrongCount + 1));
    } else {
      setIndex(i => i + 1);
    }
  };

  const message = solved ? t('musicCorrect') : lastWrong ? t('musicTryAgain') : null;

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artSortPrompt')}</Text>
      <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, textAlign: 'center' }}>
        {t('artSortItemN', Math.min(index + 1, activity.items.length), activity.items.length)}
      </Text>
      <View style={{ alignItems: 'center', gap: SPACE.xs }}>
        <ArtFigure figure={item} width={ITEM} />
        {colour ? <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.bodyLg }}>{t(colourKey(colour) as TranslationKey)}</Text> : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: SPACE.md }}>
        {([0, 1] as const).map(bin => (
          <Pressable
            key={bin}
            onPress={() => choose(bin)}
            disabled={solved}
            accessibilityRole="button"
            aria-disabled={solved}
            style={{
              flex: 1,
              minHeight: 56,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: SPACE.lg,
              borderRadius: RADIUS.lg,
              borderWidth: 3,
              borderColor: colors.primary,
              backgroundColor: colors.card,
            }}
          >
            <Text style={{ color: colors.primary, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg }}>{t(labels[bin] as TranslationKey)}</Text>
          </Pressable>
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: solved ? colors.primary : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
        {message ?? ''}
      </Text>
    </View>
  );
}
```

- [ ] **Step 5: Typecheck**

Run (from the repo root, after a full `pnpm install` and `tsc --build`): `pnpm run typecheck`
Expected: clean. This code was written against the music room's equivalents but could not be compiled when the plan was written; fix any type error at its cause (do not add `any` or `@ts-ignore`).

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/components/art/ArtFigure.tsx artifacts/mobile/components/art/PickFigureView.tsx artifacts/mobile/components/art/ColourMixView.tsx artifacts/mobile/components/art/SortView.tsx
git commit -m "feat(art): the figure painter and the pick, mix and sort views"
```

---

### Task 7: The lesson route, the room switch and the corner

**Files:**
- Create: `artifacts/mobile/app/curriculum/arts/art/[lessonId].tsx`, `artifacts/mobile/components/art/RoomSwitch.tsx`, `artifacts/mobile/components/art/ArtRoom.tsx`
- Modify: `artifacts/mobile/app/curriculum/arts/index.tsx` (four small edits), `artifacts/mobile/app/curriculum/resources.tsx` (one line), `artifacts/mobile/services/__tests__/cornerTheme.test.ts` (one line), `artifacts/mobile/services/whatsNew.ts` (one entry)

**Interfaces:**
- Consumes: Tasks 3–6.
- Produces: `/curriculum/arts/art/<lessonId>`; the hub switch; the `art-room` «ما الجديد» entry.

- [ ] **Step 1: Write the lesson route**

`artifacts/mobile/app/curriculum/arts/art/[lessonId].tsx`:

```tsx
/**
 * One art lesson's activities, one after another. Each activity reports its stars once it is done; the best is kept
 * (`recordArtStars`) and a lower score on a retry never replaces it. «التالي» appears only after the activity is done.
 */
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { activitiesForLesson } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useArtProgress } from '@/hooks/useArtProgress';
import { getLessonById } from '@/services/knowledgeBase';
import type { Stars } from '@/services/music/taps';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { ActionButton } from '@/components/music/ActionButton';
import { ColourMixView } from '@/components/art/ColourMixView';
import { PickFigureView } from '@/components/art/PickFigureView';
import { SortView } from '@/components/art/SortView';
import { SPACE, TYPE } from '@/constants/theme';

export default function ArtLessonScreen() {
  const { lessonId } = useLocalSearchParams<{ lessonId: string }>();
  const colors = useColors();
  const { t, lang } = useLanguage();
  const { ready, record } = useArtProgress();
  const activities = useMemo(() => activitiesForLesson(String(lessonId)), [lessonId]);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const kb = getLessonById(String(lessonId));
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('artTitle');
  const back = () => (router.canGoBack() ? router.back() : router.replace('/curriculum/arts' as never));
  const activity = activities[index];
  const finished = index >= activities.length;
  const onDone = (stars: Stars) => {
    if (activity) record(activity.id, stars);
    setDone(true);
  };

  return (
    <CornerFrame title={title} subtitle={t('artTitle')} onBack={back}>
      <View style={{ padding: SPACE.lg, gap: SPACE.lg }}>
        {activities.length === 0 ? (
          <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('musicEmpty')}</Text>
        ) : !ready ? (
          <ActivityIndicator color={colors.primary} />
        ) : finished ? (
          <View style={{ gap: SPACE.lg, alignItems: 'center' }}>
            <Ionicons name="checkmark-circle" size={48} color={colors.primary} />
            <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.bodyLg }}>{t('musicLessonDone')}</Text>
            <ActionButton label={t('musicBackToLessons')} onPress={back} />
          </View>
        ) : (
          <>
            <Text style={{ color: colors.mutedForeground, textAlign: 'center', fontSize: TYPE.caption }}>{t('musicActivityN', index + 1, activities.length)}</Text>
            <View key={activity!.id}>
              {activity!.kind === 'pick-figure' ? <PickFigureView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'colour-mix' ? <ColourMixView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
              {activity!.kind === 'sort' ? <SortView key={activity!.id} activity={activity!} onDone={onDone} /> : null}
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

- [ ] **Step 2: Write `RoomSwitch.tsx`**

```tsx
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { SPACE, TYPE } from '@/constants/theme';

export type ArtsRoom = 'music' | 'art';

/** The arts corner's two rooms, as two chips above the grade chips. Colours come from the corner (`useColors()`). */
export function RoomSwitch({ room, onChange }: { room: ArtsRoom; onChange: (room: ArtsRoom) => void }) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: SPACE.sm, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md }}>
      {(['music', 'art'] as const).map(r => {
        const on = r === room;
        return (
          <Pressable
            key={r}
            onPress={() => {
              Haptics.selectionAsync();
              onChange(r);
            }}
            accessibilityRole="button"
            aria-selected={on}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm, borderRadius: 999, backgroundColor: on ? colors.primary : colors.muted }}
          >
            <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body }}>
              {r === 'music' ? t('artsRoomMusic') : t('artsRoomArt')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
```

- [ ] **Step 3: Write `ArtRoom.tsx`**

```tsx
import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Pressable } from 'react-native';
import { ART_LESSONS, type ArtLesson } from '@workspace/curriculum/art';
import { getVisibleGrades } from '@workspace/curriculum';
import { useAuth } from '@/context/AuthContext';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useArtProgress } from '@/hooks/useArtProgress';
import { getLessonById } from '@/services/knowledgeBase';
import { artLessonStars } from '@/services/art/progress';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { SPACE, TYPE } from '@/constants/theme';

const gradeNumber = (id: string) => Number(id.replace('grade-', ''));
const GRADE_IDS = [...new Set(ART_LESSONS.map(l => l.gradeId))].sort((a, b) => gradeNumber(a) - gradeNumber(b));
const VISIBLE_GRADES = getVisibleGrades();
const lessonNo = (id: string) => Number(/_l(\d+)$/.exec(id)?.[1] ?? 0);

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
      <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: 'ReadexPro_500Medium', fontSize: TYPE.caption }}>{label}</Text>
    </Pressable>
  );
}

function LessonRow({ lesson, earned, possible }: { lesson: ArtLesson; earned: number; possible: number }) {
  const colors = useColors();
  const surface = useSurface();
  const { lang, isRTL, t } = useLanguage();
  const kb = getLessonById(lesson.lessonId);
  const title = kb ? (lang === 'ar' ? kb.titleAr : kb.titleEn) : t('artTitle');
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/curriculum/arts/art/${lesson.lessonId}` as never);
      }}
      accessibilityRole="button"
      style={[styles.row, surface, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.secondary }]}>
        <Ionicons name="color-palette-outline" size={24} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}>{title}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, marginTop: SPACE.xxs, textAlign: isRTL ? 'right' : 'left' }}>
          {t('artLessonStars', earned, possible)}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </PressableScale>
  );
}

/** The art room's front door: grade chips, then the lessons that have activities, with the stars earned in each. */
export function ArtRoom({ switcher }: { switcher: React.ReactNode }) {
  const colors = useColors();
  const { t, lang, isRTL } = useLanguage();
  const { user } = useAuth();
  const { progress, ready, reload } = useArtProgress();
  // Coming back from a lesson re-reads the store, or the hub would keep showing the stars it had on first mount.
  useFocusEffect(useCallback(() => { void reload(); }, [reload]));
  const mine = GRADE_IDS.find(id => user?.gradeIds?.includes(id));
  const [picked, setPicked] = useState<string | null>(null);
  const gradeId = picked ?? mine ?? GRADE_IDS[0]!;
  const gradeName = (id: string) => {
    const g = VISIBLE_GRADES.find(x => x.id === id);
    return g ? (lang === 'ar' ? g.nameAr : g.name) : t('grade');
  };
  const shown = ART_LESSONS.filter(l => l.gradeId === gradeId).sort((a, b) => lessonNo(a.lessonId) - lessonNo(b.lessonId));

  return (
    <CornerFrame title={t('artTitle')} subtitle={t('artIntro')}>
      {switcher}
      <View style={[styles.chips, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {GRADE_IDS.map(id => (
          <Chip key={id} label={gradeName(id)} on={gradeId === id} onPress={() => setPicked(id)} />
        ))}
      </View>
      <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, textAlign: isRTL ? 'right' : 'left' }}>
        {t('artGradesNote')}
      </Text>
      <CornerGrid>
        {shown.map(lesson => {
          const { earned, possible } = ready ? artLessonStars(progress, lesson.activityIds) : { earned: 0, possible: lesson.activityIds.length * 3 };
          return <LessonRow key={lesson.lessonId} lesson={lesson} earned={earned} possible={possible} />;
        })}
      </CornerGrid>
    </CornerFrame>
  );
}

const styles = StyleSheet.create({
  chips: { flexWrap: 'wrap', gap: SPACE.sm, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, borderRadius: 999 },
  row: { flexGrow: 1, alignItems: 'center', gap: SPACE.md, padding: SPACE.md },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
```

- [ ] **Step 4: Edit the hub — four small edits to `app/curriculum/arts/index.tsx`**

The music session edits this file too: keep the edits exactly this small. With the Edit tool:

(a) After `import { CornerGrid } from '@/components/corners/CornerGrid';` add:
```tsx
import { ArtRoom } from '@/components/art/ArtRoom';
import { RoomSwitch, type ArtsRoom } from '@/components/art/RoomSwitch';
```
(b) Replace `export default function MusicRoomScreen() {` with `function MusicHub({ switcher }: { switcher: React.ReactNode }) {`
(c) Replace `    <CornerFrame title={t('musicTitle')} subtitle={t('musicIntro')}>` with:
```tsx
    <CornerFrame title={t('musicTitle')} subtitle={t('musicIntro')}>
      {switcher}
```
(d) Append at the end of the file, after the `styles` constant:
```tsx

/** The arts corner's front door: a switch between its two rooms, music (the original hub) and art. */
export default function ArtsCornerScreen() {
  const [room, setRoom] = useState<ArtsRoom>('music');
  const switcher = <RoomSwitch room={room} onChange={setRoom} />;
  return room === 'art' ? <ArtRoom switcher={switcher} /> : <MusicHub switcher={switcher} />;
}
```

- [ ] **Step 5: The library tile says music and art**

In `artifacts/mobile/app/curriculum/resources.tsx` replace
`key: 'arts', icon: 'musical-notes-outline' as const, title: t('musicTitle'), desc: t('musicEntryHint'),`
with
`key: 'arts', icon: 'musical-notes-outline' as const, title: t('artsTitle'), desc: t('artsEntryHint'),`

- [ ] **Step 6: Guard `components/art` against the global palette**

In `artifacts/mobile/services/__tests__/cornerTheme.test.ts`, after the line `    join(root, 'components', 'music'),` add `    join(root, 'components', 'art'),`

- [ ] **Step 7: Add the «ما الجديد» entry**

In `artifacts/mobile/services/whatsNew.ts`, replace `export const WHATS_NEW: readonly WhatsNewEntry[] = [\n` with the same line followed by:
```ts
  {
    id: 'art-room',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-20',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtRoomTitle',
    bodyKey: 'whatsNewArtRoomBody',
    route: '/curriculum/arts',
  },
```

- [ ] **Step 8: Run the guards and the whole mobile suite**

Run (from `artifacts/mobile`): `pnpm test` (it prints nothing until it finishes; that is minutes, not a hang).
Expected: 0 failures. If `designScale`, `iconSystem`, `typeFloor`, `whatsNew` or `cornerTheme` fail, fix the new code to satisfy them; never raise a ceiling.
Then from the root: `pnpm run typecheck`. Expected: clean.

- [ ] **Step 9: Commit**

```bash
git add "artifacts/mobile/app/curriculum/arts/art/[lessonId].tsx" artifacts/mobile/components/art/RoomSwitch.tsx artifacts/mobile/components/art/ArtRoom.tsx artifacts/mobile/app/curriculum/arts/index.tsx artifacts/mobile/app/curriculum/resources.tsx artifacts/mobile/services/__tests__/cornerTheme.test.ts artifacts/mobile/services/whatsNew.ts
git commit -m "feat(art): the art room's hub, lesson route and what's-new entry"
```

---

### Task 8: Verify in a real browser, write it up, update the PR

**Files:**
- Modify: `docs/status-log.md` (a new section at the very top, directly under the header)

- [ ] **Step 1: Run what CI runs**

From the root: `pnpm run typecheck`. In `lib/curriculum`: `pnpm test` and `pnpm run verify`. In `artifacts/mobile`: `pnpm test`. In `artifacts/api-server`: `git diff --stat origin/main -- artifacts/api-server` must be empty (no API test needed). Record each result as run.

- [ ] **Step 2: Play every activity in a browser**

Start `pnpm run dev:mobile:web` (do not set `CI=1`). The music slices were checked with a teacher account planted in `localStorage` (token + saved profile) and every `/api` call refused, because the room needs no API; the «Music room, slice 3» entry of `docs/status-log.md` says how, and `e2e/` shows which keys the app reads (it also sets `@iqra_tour_off_v1` and the intro-skip keys). With Playwright (the pre-installed Chromium; `deviceScaleFactor: 2` for screenshots a person will see):
- Open `/curriculum/arts`, switch to «الفن», pick each of Grades 1–3, open every lesson and play all five activities to the end. Wrong choices first, then the right one, to see the grey-out and the stars; then play one lesson with first-try answers and confirm the hub shows the stars after coming back.
- Do it at **390×844 and 1280×800**, in **light and dark**, in **Arabic and English**. Look at screenshots: figures not clipped or mirrored under Arabic, the paper panel readable in dark mode, rows and gradations left-to-right, labels readable, no console errors from the room.
- Check specifically: yellow on the paper (outline visible), the dotted line shows dots, a size-3 object in a near/far scene is not clipped by the ground line, the sort's wrong touch keeps the same item, and the room switch returns to music with its grade chips intact.
If a defect shows up, fix it with a test where the defect can be tested, and say so in the write-up.

- [ ] **Step 3: Write the status-log entry**

At the top of `docs/status-log.md`, under the header and before the first `##` section, add `## The art room, slice 1: Grades 1–3 design elements — <the day it merges>` with the sections **What**, **Verified** and **Not verified / known limits**, in the style of «Music room, slice 3». Write only what was actually run in Steps 1–2, with the real counts. State the known limits you know now: the texture lessons and the craft lessons are not covered; the keys are consistent with the figures, not checked against the book's own exercises; Grades 4–10 and the making toys are later slices; a phone was not used (browser only), unless it was.

- [ ] **Step 4: Commit, push, and update the PR**

```bash
git add docs/status-log.md
git commit -m "docs: status-log entry for the art room, slice 1"
git push -u origin claude/art-room-slice-1
```
PR #1743 is already open as a draft: update its body to say it now carries the implementation, list what was verified and what was not, and end with the standard attribution. Leave it a **draft**. Do not merge, and do not publish an OTA: both need the owner's explicit go-ahead.
