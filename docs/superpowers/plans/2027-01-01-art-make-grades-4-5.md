# Art Room Make Toys for Grades 4–5 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Grades 4–5 a Make shelf with two new endless toys: «Spin it» (paint a round design so every wedge copies the top one) and «Shade it» (order one colour's tones lightest to darkest).

**Architecture:** Puzzles are pure seeded functions in `lib/curriculum/src/art/make/` (`spin.ts`, `shade.ts`), with answers derived and never stored, exactly like `mirror.ts`/`pattern.ts`. The mobile app draws them in two new components (`SpinToy`, `ShadeToy`), lays the wheel out with a pure helper (`services/art/wheelLayout.ts`), and a `toysForGrade(grade)` rule replaces the `isMakeGrade` gate on the shelf and the route. Progress reuses the device tally by appending `spin` and `shade` to `MAKE_TOYS`.

**Tech Stack:** TypeScript, React Native / Expo (web build too), `react-native-svg`, `node --test`.

**Spec:** `docs/superpowers/specs/2027-01-01-art-make-grades-4-5-design.md`

## Global Constraints

- Never `sed -i` / `perl -pi` on source (UTF-8 Arabic, `${}`); use the Edit tool. A `git diff --stat` line reading `Bin N -> M bytes` for a text file means corruption.
- Explicit `.ts` extensions on relative imports in `lib/curriculum` and in any mobile file loaded by `node --test`.
- Mobile tests live only in `artifacts/mobile/services/__tests__/`; curriculum tests in `lib/curriculum/src/art/__tests__/`. Mobile test command (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/<file>`. Curriculum (from `lib/curriculum`): `node --experimental-strip-types --test src/art/__tests__/<file>`.
- Corner code takes colours only from `useColors()` or the curriculum package (`COLOURS`, `INK`, `PAPER`, `MAKE_FREE`, `toneHex`), never `palette`. Only `TYPE`/`SPACE`/`RADIUS` tokens. Every touch target at least 44 pt. Icons at sizes 14/16/20/24.
- `MAKE_TOYS` is append-only (order is the shelf's and the store's key): `['mirror', 'pattern', 'spin', 'shade']`. Mirror and Pattern are unchanged and stay Grade 1–3 only.
- The grids and wheel are left-to-right whatever the language (`direction: 'ltr'`), as `MirrorToy`.
- No schema, API, migration or native module, so no `app.json` `version` bump.
- The toys practise the lesson's idea; they are not book exercises. Say so in the status log.
- Commit trailer exactly: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` then `Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv`. `git add` named paths only. No model names in code or commits.
- Spec divergences decided here (rulings): the wheel's cells are positioned `Pressable`s, not SVG paths (the spec's stated fallback, taken from the start, so the browser proof is the end-to-end check, not a first task); each other wedge reveals at most one given cell, with probability 0.6 (about 30% of the other cells, "about a third" in the spec); the shelf hint text names the lesson, in place of a separate label.

---

### Task 1: The two puzzles (curriculum package)

**Files:**
- Create: `lib/curriculum/src/art/make/spin.ts`
- Create: `lib/curriculum/src/art/make/shade.ts`
- Modify: `lib/curriculum/src/art/make/index.ts` (add two `export *` lines only; `MAKE_TOYS` is changed in Task 4)
- Test: `lib/curriculum/src/art/__tests__/makeSpin.test.ts`
- Test: `lib/curriculum/src/art/__tests__/makeShade.test.ts`

**Interfaces:**
- Consumes: `seeded`, `int`, `pick`, `shuffle` from `make/rng.ts`; `COLOUR_NAMES`, `ColourName`, `Tone`, `toneHex` from `colours.ts`; `ShapeName` from `figure.ts`.
- Produces (all exported from the package via `make/index.ts`):
  - `type SpinGrade = 4 | 5`, `isSpinGrade(g: number): g is SpinGrade`
  - `type SpinCell = ColourName | null`, `type Ring = 0 | 1` (0 inner, 1 outer), `type SpinRef = { wedge: number; ring: Ring }`
  - `type SpinPuzzle = { grade: SpinGrade; wedges: number; colours: readonly ColourName[]; shapes: readonly ShapeName[]; given: readonly (readonly [SpinCell, SpinCell])[] }` (`shapes[i]` belongs to `colours[i]`)
  - `spinPuzzle(grade: number, seed: number): SpinPuzzle`, `spinSolution(p): [SpinCell, SpinCell][]`, `emptySpin(p): [SpinCell, SpinCell][]` (a copy of `given`), `checkSpin(p, filled): SpinRef[]`
  - `type ShadeGrade = 4 | 5`, `isShadeGrade`, `type ShadePuzzle = { grade: ShadeGrade; colour: ColourName; order: readonly Tone[] }`
  - `shadePuzzle(grade: number, seed: number): ShadePuzzle`, `shadeSolution(p): Tone[]`, `checkShade(p, current: readonly Tone[]): number[]` (positions not in place)

- [ ] **Step 1: Write the failing tests**

`lib/curriculum/src/art/__tests__/makeSpin.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSpin, emptySpin, isSpinGrade, spinPuzzle, spinSolution, type SpinCell } from '../make/spin.ts';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);
const GRADES = [4, 5] as const;
const SIZE = { 4: { wedges: 4, colours: 2 }, 5: { wedges: 6, colours: 3 } } as const;

test('only Grades 4 and 5 deal a wheel', () => {
  assert.equal(isSpinGrade(4), true);
  assert.equal(isSpinGrade(5), true);
  for (const g of [0, 1, 3, 6]) assert.throws(() => spinPuzzle(g, 1), RangeError);
});

test('the same seed deals the same puzzle, and seeds vary it', () => {
  for (const g of GRADES) {
    assert.deepEqual(spinPuzzle(g, 5), spinPuzzle(g, 5));
    const distinct = new Set(SEEDS.map((s) => JSON.stringify(spinPuzzle(g, s))));
    assert.ok(distinct.size >= 100, `grade ${g}: only ${distinct.size} distinct puzzles`);
  }
});

test('wedge and colour counts follow the grade; colours and shapes are distinct and paired', () => {
  for (const g of GRADES) for (const s of SEEDS) {
    const p = spinPuzzle(g, s);
    assert.equal(p.wedges, SIZE[g].wedges);
    assert.equal(p.given.length, p.wedges);
    assert.equal(p.colours.length, SIZE[g].colours);
    assert.equal(new Set(p.colours).size, p.colours.length);
    assert.equal(p.shapes.length, p.colours.length);
    assert.equal(new Set(p.shapes).size, p.shapes.length);
  }
});

test('the top wedge is complete with two different colours; every other wedge gives at most one cell, equal to the top', () => {
  for (const g of GRADES) for (const s of SEEDS) {
    const p = spinPuzzle(g, s);
    const [inner, outer] = p.given[0]!;
    assert.ok(inner !== null && outer !== null && inner !== outer, `seed ${s}: the motif must be two different colours`);
    for (let w = 1; w < p.wedges; w++) {
      const row = p.given[w]!;
      const shown = row.filter((c) => c !== null).length;
      assert.ok(shown <= 1, `seed ${s} wedge ${w}: two cells given`);
      if (row[0] !== null) assert.equal(row[0], inner);
      if (row[1] !== null) assert.equal(row[1], outer);
    }
    for (const c of [inner, outer]) assert.ok(p.colours.includes(c!));
  }
});

test('no puzzle starts solved, and the copy of the top wedge passes the check', () => {
  for (const g of GRADES) for (const s of SEEDS) {
    const p = spinPuzzle(g, s);
    assert.ok(checkSpin(p, emptySpin(p)).length > 0, `seed ${s}: dealt already solved`);
    assert.deepEqual(checkSpin(p, spinSolution(p)), []);
  }
});

test('the solution repeats the top wedge in every wedge', () => {
  const p = spinPuzzle(5, 11);
  const sol = spinSolution(p);
  assert.equal(sol.length, 6);
  for (const row of sol) assert.deepEqual(row, sol[0]);
});

test('one wrong cell is reported, exactly that cell', () => {
  const p = spinPuzzle(4, 3);
  const filled = spinSolution(p).map((row) => [...row] as [SpinCell, SpinCell]);
  const other = p.colours.find((c) => c !== filled[2]![1])!;
  filled[2]![1] = other;
  assert.deepEqual(checkSpin(p, filled), [{ wedge: 2, ring: 1 }]);
  filled[2]![1] = null;
  assert.deepEqual(checkSpin(p, filled), [{ wedge: 2, ring: 1 }]);
});

test('emptySpin is a copy: changing it never changes the puzzle', () => {
  const p = spinPuzzle(5, 2);
  const e = emptySpin(p);
  e[0]![0] = null;
  assert.notEqual(p.given[0]![0], null);
});

test('a fill of the wrong size is refused', () => {
  const p = spinPuzzle(4, 1);
  assert.throws(() => checkSpin(p, [[null, null]]), RangeError);
});
```

`lib/curriculum/src/art/__tests__/makeShade.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOUR_NAMES, toneHex, type Tone } from '../colours.ts';
import { checkShade, isShadeGrade, shadePuzzle, shadeSolution } from '../make/shade.ts';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);
const COUNT = { 4: 3, 5: 5 } as const;

const lum = (hex: string): number => {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!;
};

test('only Grades 4 and 5 deal a row', () => {
  assert.equal(isShadeGrade(4), true);
  for (const g of [1, 3, 6]) assert.throws(() => shadePuzzle(g, 1), RangeError);
});

test('for every colour a higher tone is strictly darker, so the derived order is the visible one', () => {
  for (const c of COLOUR_NAMES) {
    for (let t = 0; t < 4; t++) {
      assert.ok(lum(toneHex(c, (t + 1) as Tone)) < lum(toneHex(c, t as Tone)), `${c}: tone ${t + 1} is not darker than tone ${t}`);
    }
  }
});

test('the same seed deals the same puzzle, and seeds vary it', () => {
  for (const g of [4, 5] as const) {
    assert.deepEqual(shadePuzzle(g, 5), shadePuzzle(g, 5));
    const distinct = new Set(SEEDS.map((s) => JSON.stringify(shadePuzzle(g, s))));
    assert.ok(distinct.size >= 100, `grade ${g}: only ${distinct.size} distinct puzzles`);
  }
});

test('swatch count follows the grade, tones are distinct, and the row is never dealt in order', () => {
  for (const g of [4, 5] as const) for (const s of SEEDS) {
    const p = shadePuzzle(g, s);
    assert.equal(p.order.length, COUNT[g]);
    assert.equal(new Set(p.order).size, p.order.length);
    assert.ok(checkShade(p, p.order).length > 0, `seed ${s}: dealt in order`);
  }
});

test('the solution runs from the lightest tone to the darkest and passes the check', () => {
  for (const s of SEEDS) {
    const p = shadePuzzle(5, s);
    assert.deepEqual(shadeSolution(p), [0, 1, 2, 3, 4]);
    assert.deepEqual(checkShade(p, shadeSolution(p)), []);
  }
});

test('a swap that is wrong reports exactly the two places', () => {
  const p = shadePuzzle(5, 9);
  const sol = shadeSolution(p);
  const swapped = [...sol];
  [swapped[1], swapped[3]] = [swapped[3]!, swapped[1]!];
  assert.deepEqual(checkShade(p, swapped), [1, 3]);
});

test('a row of the wrong length is refused', () => {
  assert.throws(() => checkShade(shadePuzzle(4, 1), [0, 1]), RangeError);
});
```

- [ ] **Step 2: Run both to verify they fail**

Run (from `lib/curriculum`): `node --experimental-strip-types --test src/art/__tests__/makeSpin.test.ts src/art/__tests__/makeShade.test.ts`
Expected: FAIL (`Cannot find module '../make/spin.ts'`).

- [ ] **Step 3: Write `spin.ts`**

```ts
/**
 * Spin it: a round design of `wedges` equal wedges, each with an inner and an outer cell. The top wedge (wedge 0) is given
 * in full; the child paints the rest so every wedge repeats it, which is what circular symmetry is (one motif at equal turns
 * around a centre). The answer is the copy (`spinSolution`), derived and never stored, so every dealt puzzle has exactly one
 * right fill.
 */
import { COLOUR_NAMES, type ColourName } from '../colours.ts';
import type { ShapeName } from '../figure.ts';
import { int, pick, seeded, shuffle } from './rng.ts';

export type SpinGrade = 4 | 5;
export const isSpinGrade = (g: number): g is SpinGrade => g === 4 || g === 5;

export type SpinCell = ColourName | null;
/** 0 is the inner ring, 1 the outer ring. */
export type Ring = 0 | 1;
export type SpinRef = { wedge: number; ring: Ring };

export type SpinPuzzle = {
  grade: SpinGrade;
  wedges: number;
  /** The colours the child may paint with. */
  colours: readonly ColourName[];
  /** `shapes[i]` is drawn in every cell painted `colours[i]`, so the match never rests on colour alone. */
  shapes: readonly ShapeName[];
  /** `wedges` rows of [inner, outer]. Row 0 is complete; every other row gives at most one cell, equal to row 0's. */
  given: readonly (readonly [SpinCell, SpinCell])[];
};

const SIZE: Record<SpinGrade, { wedges: number; colours: number }> = { 4: { wedges: 4, colours: 2 }, 5: { wedges: 6, colours: 3 } };
const SHAPES: readonly ShapeName[] = ['circle', 'square', 'triangle', 'rectangle'];
/** The chance that one of the two cells of a non-top wedge is given. */
const REVEAL = 0.6;

export function spinPuzzle(grade: number, seed: number): SpinPuzzle {
  if (!isSpinGrade(grade)) throw new RangeError(`the spin toy covers Grades 4 and 5, not ${grade}`);
  const { wedges, colours: n } = SIZE[grade];
  const r = seeded(seed);
  const colours = shuffle(r, COLOUR_NAMES).slice(0, n);
  const shapes = shuffle(r, SHAPES).slice(0, n);
  const inner = colours[int(r, n)]!;
  const outer = pick(r, colours.filter((c) => c !== inner));
  const given: [SpinCell, SpinCell][] = [[inner, outer]];
  for (let w = 1; w < wedges; w++) {
    const row: [SpinCell, SpinCell] = [null, null];
    if (r() < REVEAL) {
      const ring = int(r, 2) as Ring;
      row[ring] = ring === 0 ? inner : outer;
    }
    given.push(row);
  }
  return { grade, wedges, colours, shapes, given };
}

/** Every wedge is a copy of the top one. */
export function spinSolution(p: SpinPuzzle): [SpinCell, SpinCell][] {
  const [inner, outer] = p.given[0]!;
  return Array.from({ length: p.wedges }, (): [SpinCell, SpinCell] => [inner, outer]);
}

/** What the child starts with: the given cells, as a copy they may change. */
export const emptySpin = (p: SpinPuzzle): [SpinCell, SpinCell][] => p.given.map((row): [SpinCell, SpinCell] => [row[0], row[1]]);

/** The cells of the child's fill that are not what the copy needs. Empty means solved. */
export function checkSpin(p: SpinPuzzle, filled: readonly (readonly [SpinCell, SpinCell])[]): SpinRef[] {
  if (filled.length !== p.wedges) throw new RangeError(`the filled wheel must have ${p.wedges} wedges`);
  const wrong: SpinRef[] = [];
  spinSolution(p).forEach((row, wedge) => {
    for (const ring of [0, 1] as const) if (filled[wedge]![ring] !== row[ring]) wrong.push({ wedge, ring });
  });
  return wrong;
}
```

- [ ] **Step 4: Write `shade.ts`**

```ts
/**
 * Shade it: one colour in several tones, dealt out of order. The child swaps swatches until they run from the lightest to the
 * darkest. The right order is the tones sorted (`shadeSolution`), derived and never stored; a tone's rank is never part of the
 * puzzle. `colours.ts` makes a higher tone darker (a test pins that the luminance falls for every colour).
 */
import { COLOUR_NAMES, type ColourName, type Tone } from '../colours.ts';
import { pick, seeded, shuffle } from './rng.ts';

export type ShadeGrade = 4 | 5;
export const isShadeGrade = (g: number): g is ShadeGrade => g === 4 || g === 5;

export type ShadePuzzle = { grade: ShadeGrade; colour: ColourName; /** Left to right, as dealt. */ order: readonly Tone[] };

const TONES: readonly Tone[] = [0, 1, 2, 3, 4];
const COUNT: Record<ShadeGrade, number> = { 4: 3, 5: 5 };

const inOrder = (xs: readonly Tone[]): boolean => xs.every((x, i) => i === 0 || xs[i - 1]! < x);

export function shadePuzzle(grade: number, seed: number): ShadePuzzle {
  if (!isShadeGrade(grade)) throw new RangeError(`the shade toy covers Grades 4 and 5, not ${grade}`);
  const r = seeded(seed);
  const colour = pick(r, COLOUR_NAMES);
  for (let tries = 0; tries < 200; tries++) {
    const order = shuffle(r, TONES).slice(0, COUNT[grade]);
    if (!inOrder(order)) return { grade, colour, order };
  }
  throw new Error(`shadePuzzle: no dealable puzzle for grade ${grade} seed ${seed}`);
}

/** Lightest (tone 0) to darkest (tone 4). */
export const shadeSolution = (p: ShadePuzzle): Tone[] => [...p.order].sort((a, b) => a - b);

/** The places of the child's row that are not where they belong. Empty means solved. */
export function checkShade(p: ShadePuzzle, current: readonly Tone[]): number[] {
  if (current.length !== p.order.length) throw new RangeError(`the row must have ${p.order.length} swatches`);
  const want = shadeSolution(p);
  const wrong: number[] = [];
  want.forEach((t, i) => { if (current[i] !== t) wrong.push(i); });
  return wrong;
}
```

- [ ] **Step 5: Export them**

In `lib/curriculum/src/art/make/index.ts`, after `export * from './pattern.ts';` add `export * from './spin.ts';` and `export * from './shade.ts';`. Do **not** change `MAKE_TOYS` yet.

- [ ] **Step 6: Run the tests and the curriculum suite**

Run (from `lib/curriculum`): `node --experimental-strip-types --test src/art/__tests__/makeSpin.test.ts src/art/__tests__/makeShade.test.ts` — Expected: all pass. If the luminance test fails for some colour, stop and report which one: do not loosen it. Then `pnpm test` — Expected: no regressions. Then `pnpm --filter @workspace/curriculum run typecheck` (or the repo root `pnpm run typecheck`) — Expected: clean.

- [ ] **Step 7: Commit**

```bash
git add lib/curriculum/src/art/make/spin.ts lib/curriculum/src/art/make/shade.ts lib/curriculum/src/art/make/index.ts lib/curriculum/src/art/__tests__/makeSpin.test.ts lib/curriculum/src/art/__tests__/makeShade.test.ts
git commit -m "Art make toys: the Spin it and Shade it puzzles (Grades 4-5)"
```

---

### Task 2: Wheel layout and the strings

**Files:**
- Create: `artifacts/mobile/services/art/wheelLayout.ts`
- Modify: `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/locales/ar.ts` (new keys, beside `artMakeGiven`)
- Test: `artifacts/mobile/services/__tests__/artWheelLayout.test.ts`
- Test: `artifacts/mobile/services/__tests__/artMake45Strings.test.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `wheelLayout(wedges: number, available: number): WheelGeometry` where `WheelGeometry = { size: number; diameter: number; centres: { wedge: number; ring: 0 | 1; x: number; y: number }[] }`. Wedge 0 is at the top, wedges run clockwise. Translation keys (all in both locales): `artMakeSpinTitle`, `artMakeSpinHint`, `artMakeSpinPrompt`, `artMakeShadeTitle`, `artMakeShadeHint`, `artMakeShadePrompt`, `artMakeRingInner`, `artMakeRingOuter`, `artMakeSpinCell` (function `(wedge: number, ring: string, what: string)`), `artMakeShadePlace` (function `(n: number, total: number)`), `artMakeSelected`, `artMakeLightest`, `artMakeDarkest`.

- [ ] **Step 1: Write the failing tests**

`artWheelLayout.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wheelLayout } from '../art/wheelLayout.ts';

test('every cell is at least 44 pt, none overlaps another, and all stay inside the wheel, for the widths of a phone and a desktop', () => {
  for (const wedges of [4, 6]) for (const available of [272, 300, 340, 420]) {
    const g = wheelLayout(wedges, available);
    assert.ok(g.diameter >= 44, `${wedges} wedges at ${available}: diameter ${g.diameter}`);
    assert.equal(g.centres.length, wedges * 2);
    for (const c of g.centres) {
      assert.ok(c.x - g.diameter / 2 >= -0.001 && c.x + g.diameter / 2 <= g.size + 0.001, `x out of the wheel: ${c.x}`);
      assert.ok(c.y - g.diameter / 2 >= -0.001 && c.y + g.diameter / 2 <= g.size + 0.001, `y out of the wheel: ${c.y}`);
    }
    for (let i = 0; i < g.centres.length; i++) for (let j = i + 1; j < g.centres.length; j++) {
      const a = g.centres[i]!;
      const b = g.centres[j]!;
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= g.diameter - 0.001, `cells ${i} and ${j} overlap at ${wedges}/${available}`);
    }
  }
});

test('wedge 0 is at the top and the wedges run clockwise', () => {
  const g = wheelLayout(4, 300);
  const top = g.centres.filter((c) => c.wedge === 0);
  assert.equal(top.length, 2);
  for (const c of top) assert.ok(Math.abs(c.x - g.size / 2) < 0.001 && c.y < g.size / 2);
  const right = g.centres.find((c) => c.wedge === 1 && c.ring === 1)!;
  assert.ok(right.x > g.size / 2 && Math.abs(right.y - g.size / 2) < 0.001);
});

test('the outer ring is farther from the centre than the inner ring', () => {
  const g = wheelLayout(6, 300);
  const dist = (w: number, ring: number) => { const c = g.centres.find((x) => x.wedge === w && x.ring === ring)!; return Math.hypot(c.x - g.size / 2, c.y - g.size / 2); };
  assert.ok(dist(0, 1) > dist(0, 0));
});
```

`artMake45Strings.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import translations from '../i18n.ts';

const TEXT = ['artMakeSpinTitle', 'artMakeSpinHint', 'artMakeSpinPrompt', 'artMakeShadeTitle', 'artMakeShadeHint', 'artMakeShadePrompt', 'artMakeRingInner', 'artMakeRingOuter', 'artMakeSelected', 'artMakeLightest', 'artMakeDarkest'];

test('the words of the two new toys exist in both languages, as text', () => {
  for (const k of TEXT) for (const lang of ['en', 'ar'] as const) {
    const v = (translations[lang] as Record<string, unknown>)[k];
    assert.equal(typeof v, 'string', `${lang}.${k}`);
    assert.ok((v as string).trim().length > 0, `${lang}.${k} is empty`);
  }
});

test('the two labels that take arguments put them in the sentence, in both languages', () => {
  for (const lang of ['en', 'ar'] as const) {
    const t = translations[lang] as Record<string, unknown>;
    const cell = (t.artMakeSpinCell as (w: number, ring: string, what: string) => string)(3, 'RING', 'WHAT');
    assert.ok(cell.includes('3') && cell.includes('RING') && cell.includes('WHAT'), `${lang} spin cell: ${cell}`);
    const place = (t.artMakeShadePlace as (n: number, total: number) => string)(2, 5);
    assert.ok(place.includes('2') && place.includes('5'), `${lang} shade place: ${place}`);
  }
});
```

- [ ] **Step 2: Run to verify they fail**

Run (from `artifacts/mobile`, mobile test command): both files. Expected: FAIL (missing module / missing keys).

- [ ] **Step 3: Write `wheelLayout.ts`**

```ts
/**
 * Where the cells of «Spin it» sit: two rings of round buttons around a centre, wedge 0 at the top and the wedges running
 * clockwise. Pure, so a test can pin that every cell is a 44-pt target and that none overlap at a phone's narrowest width.
 */
export type WheelCell = { wedge: number; ring: 0 | 1; x: number; y: number };
export type WheelGeometry = { size: number; diameter: number; centres: WheelCell[] };

const MAX = 340;
const INNER_RATIO = 0.55;

export function wheelLayout(wedges: number, available: number): WheelGeometry {
  const diameter = available >= 264 ? 48 : 44;
  const size = Math.max(Math.min(available, MAX), 5 * diameter);
  const outer = (size - diameter) / 2;
  const inner = outer * INNER_RATIO;
  const c = size / 2;
  const centres: WheelCell[] = [];
  for (let wedge = 0; wedge < wedges; wedge++) {
    const theta = -Math.PI / 2 + (2 * Math.PI * wedge) / wedges;
    for (const ring of [0, 1] as const) {
      const r = ring === 0 ? inner : outer;
      centres.push({ wedge, ring, x: c + r * Math.cos(theta), y: c + r * Math.sin(theta) });
    }
  }
  return { size, diameter, centres };
}
```

- [ ] **Step 4: Add the strings**

Insert, each after the existing `artMakeGiven` line, in `en.ts`:

```ts
  artMakeSpinTitle: 'Complete the circle',
  artMakeSpinHint: 'Repeat the top design in every wedge, as in the circular symmetry lesson',
  artMakeSpinPrompt: 'Paint the empty places so every wedge repeats the top one',
  artMakeShadeTitle: 'Order the shades',
  artMakeShadeHint: 'Put the tones in order from lightest to darkest, as in the colour value lesson',
  artMakeShadePrompt: 'Put the shades in order, lightest on the left to darkest on the right',
  artMakeRingInner: 'inner ring',
  artMakeRingOuter: 'outer ring',
  artMakeSpinCell: (wedge: number, ring: string, what: string) => `Wedge ${wedge}, ${ring}: ${what}`,
  artMakeShadePlace: (n: number, total: number) => `Swatch ${n} of ${total}`,
  artMakeSelected: 'selected',
  artMakeLightest: 'Lightest',
  artMakeDarkest: 'Darkest',
```

and in `ar.ts`:

```ts
  artMakeSpinTitle: 'أكمِل الدائرة',
  artMakeSpinHint: 'كرّر التصميم العلوي في كل شريحة، كما في درس التماثل الدائري',
  artMakeSpinPrompt: 'لوِّن الخانات الفارغة لتتكرّر الشريحة العليا في كل شريحة',
  artMakeShadeTitle: 'رتّب الدرجات',
  artMakeShadeHint: 'رتّب الدرجات من الأفتح إلى الأغمق، كما في درس القيمة اللونية',
  artMakeShadePrompt: 'رتّب الدرجات من الأفتح إلى الأغمق، من اليسار إلى اليمين',
  artMakeRingInner: 'الحلقة الداخلية',
  artMakeRingOuter: 'الحلقة الخارجية',
  artMakeSpinCell: (wedge: number, ring: string, what: string) => `الشريحة ${wedge}، ${ring}: ${what}`,
  artMakeShadePlace: (n: number, total: number) => `اللون ${n} من ${total}`,
  artMakeSelected: 'محدَّد',
  artMakeLightest: 'الأفتح',
  artMakeDarkest: 'الأغمق',
```

Use the Edit tool (one insertion per file, anchored on the unique `artMakeGiven:` line). After inserting, `git diff` both files and check the Arabic reads correctly (no mangled characters).

- [ ] **Step 5: Run the tests**

Run both test files. Expected: pass. Run `pnpm --filter @workspace/mobile run typecheck`. Expected: clean (the locale files are typed against each other, so both must carry every key).

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/art/wheelLayout.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/__tests__/artWheelLayout.test.ts artifacts/mobile/services/__tests__/artMake45Strings.test.ts
git commit -m "Art make toys: wheel layout and the words of the two new toys"
```

---

### Task 3: The two toy views

**Files:**
- Create: `artifacts/mobile/components/art/SpinToy.tsx`
- Create: `artifacts/mobile/components/art/ShadeToy.tsx`

**Interfaces:**
- Consumes: from the curriculum package `checkSpin`, `emptySpin`, `spinSolution` (not needed), `SpinPuzzle`, `SpinCell`, `SpinRef`, `Ring`, `checkShade`, `ShadePuzzle`, `COLOURS`, `INK`, `PAPER`, `MAKE_FREE`, `toneHex`, `Tone`, `ColourName`; `wheelLayout`; `colourKey` (`services/art/askText`); `ArtFigure` (`components/art/ArtFigure`, takes `{ figure: { kind: 'shape', token: { shape, size: 2, colour } }, width }` as `PatternToy` uses it); `ActionButton`; `SolvedMark`; the Task 2 keys.
- Produces: `SpinToy({ puzzle: SpinPuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void })` and `ShadeToy({ puzzle: ShadePuzzle; onSolved; onNew })`, the same contract as `MirrorToy`. These are wired in Task 4; verified in the browser in Task 5 (no node-loadable test: they import `react-native`).

- [ ] **Step 1: Confirm the imports exist**

Run `grep -n "export" lib/curriculum/src/art/index.ts` and check that `COLOURS`, `INK`, `PAPER`, `toneHex`, `Tone` and the make exports all come out of `@workspace/curriculum/art`. `PatternToy.tsx` (lines 1–40 and 70–125) shows how `ArtFigure` is given a shape token. If `toneHex` or `Tone` is not exported from the package index, add the export in `lib/curriculum/src/art/index.ts` in this task.

- [ ] **Step 2: Write `SpinToy.tsx`**

```tsx
import React, { useMemo, useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import {
  COLOURS, INK, MAKE_FREE, PAPER, checkSpin, emptySpin,
  type ColourName, type Ring, type SpinCell, type SpinPuzzle, type SpinRef,
} from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { colourKey } from '@/services/art/askText';
import { wheelLayout } from '@/services/art/wheelLayout';
import type { TranslationKey } from '@/services/i18n';
import { ActionButton } from '@/components/music/ActionButton';
import { ArtFigure } from './ArtFigure';
import { SolvedMark } from './SolvedMark';

const SHAPE_KEY = { circle: 'artShapeCircle', square: 'artShapeSquare', triangle: 'artShapeTriangle', rectangle: 'artShapeRectangle' } as const;

/**
 * Complete the circle: the top wedge is given, the child paints the empty cells so every wedge repeats it, then taps Check.
 * A tap paints with the chosen colour; a tap on a cell already that colour clears it. Given cells are fixed. Each colour
 * also has its own shape, so the match is never by colour alone. The wheel is left-to-right whatever the language. The answer
 * is `spinSolution`, derived in the curriculum package, never stored.
 */
export function SpinToy({ puzzle, onSolved, onNew }: { puzzle: SpinPuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const geo = useMemo(() => wheelLayout(puzzle.wedges, Math.min(width, 480) - 2 * SPACE.lg - 2 * SPACE.sm), [puzzle.wedges, width]);
  const [filled, setFilled] = useState<[SpinCell, SpinCell][]>(() => emptySpin(puzzle));
  const [brush, setBrush] = useState<ColourName>(puzzle.colours[0]!);
  const [wrong, setWrong] = useState<SpinRef[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);

  const shapeOf = (c: ColourName) => puzzle.shapes[puzzle.colours.indexOf(c)]!;
  const nameOf = (c: SpinCell): string => (c === null ? t('artMakeEmpty') : t('artMakeToken', t(SHAPE_KEY[shapeOf(c)] as TranslationKey), t(colourKey(c) as TranslationKey)));
  const ringName = (ring: Ring) => t(ring === 0 ? 'artMakeRingInner' : 'artMakeRingOuter');
  const isGiven = (wedge: number, ring: Ring) => puzzle.given[wedge]![ring] !== null;

  const paint = (wedge: number, ring: Ring) => {
    if (solved || isGiven(wedge, ring)) return;
    setWrong((w) => w.filter((x) => x.wedge !== wedge || x.ring !== ring));
    setFilled((f) => f.map((row, wi): [SpinCell, SpinCell] => (wi !== wedge ? row : ring === 0 ? [row[0] === brush ? null : brush, row[1]] : [row[0], row[1] === brush ? null : brush])));
  };

  const check = () => {
    if (solved || doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    const bad = checkSpin(puzzle, filled);
    if (bad.length === 0) {
      doneRef.current = true;
      setSolved(true);
      setWrong([]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSolved(next === 1);
    } else {
      setWrong(bad);
    }
  };

  const half = geo.size / 2;
  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('artMakeFix') : '';

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artMakeSpinPrompt')}</Text>
      <View style={{ alignSelf: 'center', padding: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr' }}>
        <View style={{ width: geo.size, height: geo.size }}>
          <Svg width={geo.size} height={geo.size} style={{ position: 'absolute', left: 0, top: 0 }} pointerEvents="none">
            {Array.from({ length: puzzle.wedges }, (_, w) => {
              const a = -Math.PI / 2 + (2 * Math.PI * (w + 0.5)) / puzzle.wedges - Math.PI / puzzle.wedges;
              return <Line key={w} x1={half} y1={half} x2={half + half * Math.cos(a)} y2={half + half * Math.sin(a)} stroke={INK} strokeOpacity={0.25} strokeWidth={2} />;
            })}
          </Svg>
          {geo.centres.map(({ wedge, ring, x, y }) => {
            const v = filled[wedge]![ring];
            const given = isGiven(wedge, ring);
            const isWrong = wrong.some((q) => q.wedge === wedge && q.ring === ring);
            const base = t('artMakeSpinCell', wedge + 1, ringName(ring), nameOf(v));
            return (
              <Pressable
                key={`${wedge}-${ring}`}
                onPress={() => paint(wedge, ring)}
                disabled={solved || given}
                accessibilityRole={given ? 'image' : 'button'}
                accessibilityLabel={given ? `${base}. ${t('artMakeGiven')}` : isWrong ? `${base}. ${t('artMakeNeedsFix')}` : base}
                aria-disabled={solved || given}
                style={{
                  position: 'absolute', left: x - geo.diameter / 2, top: y - geo.diameter / 2, width: geo.diameter, height: geo.diameter,
                  borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center',
                  borderWidth: isWrong ? 3 : 2, borderStyle: isWrong ? 'dashed' : 'solid', borderColor: INK, backgroundColor: v ? PAPER : MAKE_FREE,
                }}
              >
                {v ? <ArtFigure figure={{ kind: 'shape', token: { shape: shapeOf(v), size: 2, colour: v } }} width={geo.diameter - 12} /> : null}
              </Pressable>
            );
          })}
          <View pointerEvents="none" style={{ position: 'absolute', left: half - 6, top: half - 6, width: 12, height: 12, borderRadius: RADIUS.pill, backgroundColor: INK, opacity: 0.45 }} />
          {solved ? <SolvedMark /> : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: SPACE.md, direction: 'ltr' }}>
        {puzzle.colours.map((c) => (
          <Pressable
            key={c}
            onPress={() => setBrush(c)}
            accessibilityRole="button"
            accessibilityLabel={t('artMakeToken', t(SHAPE_KEY[shapeOf(c)] as TranslationKey), t(colourKey(c) as TranslationKey))}
            aria-selected={brush === c}
            style={{ width: 48, height: 48, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: PAPER, borderWidth: brush === c ? 4 : 2, borderColor: brush === c ? colors.primary : colors.border }}
          >
            <ArtFigure figure={{ kind: 'shape', token: { shape: shapeOf(c), size: 2, colour: c } }} width={32} />
          </Pressable>
        ))}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: solved ? colors.primary : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
        {message}
      </Text>
      <View style={{ alignItems: 'center' }}>
        {solved ? <ActionButton label={t('artMakeNew')} onPress={onNew} /> : <ActionButton label={t('artMakeCheck')} onPress={check} />}
      </View>
    </View>
  );
}
```

`COLOURS` is imported above for parity with `MirrorToy` but is not used by the wheel; remove it from the import if the typechecker or lint flags it as unused.

- [ ] **Step 3: Write `ShadeToy.tsx`**

```tsx
import React, { useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import { INK, PAPER, checkShade, toneHex, type ShadePuzzle, type Tone } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { ActionButton } from '@/components/music/ActionButton';
import { SolvedMark } from './SolvedMark';

const GAP = SPACE.sm;

/**
 * Order the shades: one colour in several tones, out of order. Tap one swatch, then another, to swap them; tap the chosen one
 * again to let it go. The row must run lightest to darkest, left to right whatever the language. The answer is `shadeSolution`,
 * derived from the tones, never stored. The swatches differ in lightness, not hue, so colour-blindness does not matter.
 */
export function ShadeToy({ puzzle, onSolved, onNew }: { puzzle: ShadePuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const n = puzzle.order.length;
  const avail = Math.min(width, 480) - 2 * SPACE.lg - 2 * SPACE.sm;
  const sw = Math.max(44, Math.min(72, Math.floor((avail - (n - 1) * GAP) / n)));
  const [order, setOrder] = useState<Tone[]>(() => [...puzzle.order]);
  const [sel, setSel] = useState<number | null>(null);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);

  const tap = (i: number) => {
    if (solved) return;
    if (sel === null) { setSel(i); return; }
    if (sel === i) { setSel(null); return; }
    setOrder((o) => { const next = [...o]; [next[sel], next[i]] = [next[i]!, next[sel]!]; return next; });
    setSel(null);
    setWrong([]);
  };

  const check = () => {
    if (solved || doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    const bad = checkShade(puzzle, order);
    if (bad.length === 0) {
      doneRef.current = true;
      setSolved(true);
      setWrong([]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSolved(next === 1);
    } else {
      setWrong(bad);
    }
  };

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('artMakeFix') : '';

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artMakeShadePrompt')}</Text>
      <View style={{ alignSelf: 'center', padding: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr', gap: SPACE.sm }}>
        <View style={{ flexDirection: 'row', gap: GAP }}>
          {order.map((tone, i) => {
            const isWrong = wrong.includes(i);
            const base = t('artMakeShadePlace', i + 1, n);
            return (
              <Pressable
                key={i}
                onPress={() => tap(i)}
                disabled={solved}
                accessibilityRole="button"
                accessibilityLabel={sel === i ? `${base}, ${t('artMakeSelected')}` : isWrong ? `${base}. ${t('artMakeNeedsFix')}` : base}
                aria-selected={sel === i}
                aria-disabled={solved}
                style={{
                  width: sw, height: 96, borderRadius: RADIUS.sm, backgroundColor: toneHex(puzzle.colour, tone),
                  borderWidth: sel === i ? 4 : isWrong ? 3 : 2, borderStyle: isWrong && sel !== i ? 'dashed' : 'solid', borderColor: sel === i ? colors.primary : INK,
                }}
              />
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: INK, fontSize: TYPE.caption }}>{t('artMakeLightest')}</Text>
          <Text style={{ color: INK, fontSize: TYPE.caption }}>{t('artMakeDarkest')}</Text>
        </View>
        {solved ? <SolvedMark /> : null}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ minHeight: 24, color: solved ? colors.primary : colors.mutedForeground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body, textAlign: 'center' }}>
        {message}
      </Text>
      <View style={{ alignItems: 'center' }}>
        {solved ? <ActionButton label={t('artMakeNew')} onPress={onNew} /> : <ActionButton label={t('artMakeCheck')} onPress={check} />}
      </View>
    </View>
  );
}
```

- [ ] **Step 4: Typecheck**

Run `pnpm --filter @workspace/mobile run typecheck`. Expected: clean. (The components are not imported yet; this proves they compile against the package types. Fix only what the compiler reports: the token type for `ArtFigure`, an unused import, or an export missing from the package index.)

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/art/SpinToy.tsx artifacts/mobile/components/art/ShadeToy.tsx
git commit -m "Art make toys: the Spin it and Shade it views"
```

(If Step 1 added an export to `lib/curriculum/src/art/index.ts`, add that path too.)

---

### Task 4: Wire the toys into the shelf, the route and the room

**Files:**
- Modify: `lib/curriculum/src/art/make/index.ts` (`MAKE_TOYS`, `toysForGrade`)
- Modify: `artifacts/mobile/components/art/MakeShelf.tsx`
- Modify: `artifacts/mobile/app/curriculum/arts/make/[toy].tsx`
- Modify: `artifacts/mobile/components/art/ArtRoom.tsx`
- Modify: `artifacts/mobile/services/__tests__/artRouteKinds.test.ts`, `artifacts/mobile/services/__tests__/artMade.test.ts`
- Test: `lib/curriculum/src/art/__tests__/makeToys.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `MAKE_TOYS = ['mirror', 'pattern', 'spin', 'shade']`; `toysForGrade(grade: number): readonly MakeToy[]` (`['mirror','pattern']` for Grades 1–3, `['spin','shade']` for Grades 4–5, `[]` otherwise).

- [ ] **Step 1: Write the failing curriculum test** `lib/curriculum/src/art/__tests__/makeToys.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAKE_TOYS, toysForGrade } from '../make/index.ts';

test('the toys are listed in shelf order, appended and never inserted', () => {
  assert.deepEqual([...MAKE_TOYS], ['mirror', 'pattern', 'spin', 'shade']);
});

test('each grade gets its own shelf', () => {
  for (const g of [1, 2, 3]) assert.deepEqual(toysForGrade(g), ['mirror', 'pattern']);
  for (const g of [4, 5]) assert.deepEqual(toysForGrade(g), ['spin', 'shade']);
  for (const g of [0, 6, 7, 10, NaN]) assert.deepEqual(toysForGrade(g), []);
});

test('every toy belongs to some grade, and only that grade\'s toys', () => {
  const all = new Set([1, 2, 3, 4, 5].flatMap((g) => toysForGrade(g)));
  assert.deepEqual([...all].sort(), [...MAKE_TOYS].sort());
});
```

Run it from `lib/curriculum`. Expected: FAIL (`toysForGrade` is not exported).

- [ ] **Step 2: Edit `make/index.ts`**: import `isMakeGrade` (from `./mirror.ts`) and `isSpinGrade` (from `./spin.ts`), change `MAKE_TOYS` to `['mirror', 'pattern', 'spin', 'shade'] as const`, and add:

```ts
/** The toys a grade's shelf shows: Grades 1-3 the mirror and the pattern, Grades 4-5 the wheel and the shades, else none. */
export const toysForGrade = (g: number): readonly MakeToy[] => (isMakeGrade(g) ? ['mirror', 'pattern'] : isSpinGrade(g) ? ['spin', 'shade'] : []);
```

Run `makeToys.test.ts`. Expected: pass.

- [ ] **Step 3: Run the mobile typecheck and let it find the rest**

Run `pnpm --filter @workspace/mobile run typecheck`. Expected: errors where `Record<MakeToy, …>` maps are now missing `spin`/`shade` (`MakeShelf.tsx`'s `TITLE`/`HINT`/`ICON`), and possibly others. Fix each in Steps 4–6; any further site the compiler names is in scope for this task.

- [ ] **Step 4: `MakeShelf.tsx`** — extend the three maps and list the grade's toys:

```ts
const TITLE = { mirror: 'artMakeMirrorTitle', pattern: 'artMakePatternTitle', spin: 'artMakeSpinTitle', shade: 'artMakeShadeTitle' } as const;
const HINT = { mirror: 'artMakeMirrorHint', pattern: 'artMakePatternHint', spin: 'artMakeSpinHint', shade: 'artMakeShadeHint' } as const;
const ICON = { mirror: 'swap-horizontal-outline', pattern: 'shapes-outline', spin: 'sync-outline', shade: 'contrast-outline' } as const;
```

Replace `import { MAKE_TOYS, type MakeToy }` with `import { toysForGrade, type MakeToy }` and `{MAKE_TOYS.map(` with `{toysForGrade(gradeNumber).map(`; update the doc comment ("the toys for this grade").

- [ ] **Step 5: The route `[toy].tsx`** — replace the file body's validity rule, puzzles and render with:

```tsx
import { toysForGrade, mirrorPuzzle, patternPuzzle, spinPuzzle, shadePuzzle } from '@workspace/curriculum/art';
import { SpinToy } from '@/components/art/SpinToy';
import { ShadeToy } from '@/components/art/ShadeToy';
// …
const TITLE = { mirror: 'artMakeMirrorTitle', pattern: 'artMakePatternTitle', spin: 'artMakeSpinTitle', shade: 'artMakeShadeTitle' } as const;
// …
  const g = Number(grade);
  const toyId = toysForGrade(g).find(x => x === toy);
  const valid = toyId !== undefined;
  const mirror = useMemo(() => (valid && toyId === 'mirror' ? mirrorPuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const pattern = useMemo(() => (valid && toyId === 'pattern' ? patternPuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const spin = useMemo(() => (valid && toyId === 'spin' ? spinPuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const shade = useMemo(() => (valid && toyId === 'shade' ? shadePuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const title = toyId ? t(TITLE[toyId]) : t('artTitle');
// …
        ) : spin ? (
          <SpinToy key={`${g}-${seed}`} puzzle={spin} onSolved={firstTry => recordMake('spin', firstTry)} onNew={() => setSeed(newSeed())} />
        ) : shade ? (
          <ShadeToy key={`${g}-${seed}`} puzzle={shade} onSolved={firstTry => recordMake('shade', firstTry)} onNew={() => setSeed(newSeed())} />
        ) : null}
```

Keep the existing `mirror`/`pattern` branches and the `!valid`/`!ready` branches. Remove the now-unused `MAKE_TOYS`/`isMakeGrade` imports; update the file's doc comment to name all four toys. In `CornerFrame`, `title={valid ? title : t('artTitle')}` stays.

- [ ] **Step 6: `ArtRoom.tsx`** — change the import `isMakeGrade` → `toysForGrade` and the gate to:

```tsx
{toysForGrade(gradeNumber(gradeId)).length > 0 ? <MakeShelf gradeNumber={gradeNumber(gradeId)} made={ready ? progress.made : emptyMade()} /> : null}
```

- [ ] **Step 7: Update the two existing mobile tests**
  - `artRouteKinds.test.ts`: the make-route test must expect all four views (`'<MirrorToy', '<PatternToy', '<SpinToy', '<ShadeToy'`) and `deepEqual(views.sort(), ['MirrorToy', 'PatternToy', 'ShadeToy', 'SpinToy'])`; the shelf test must expect `toysForGrade` in `MakeShelf.tsx` instead of `MAKE_TOYS` (keep the `/curriculum/arts/make/` check); the hub-gate regex becomes `/toysForGrade\(.*?\)\.length\s*>\s*0\s*\?\s*<MakeShelf/s`. Add a test: the hub shows the shelf for Grades 1–5 only, by calling `toysForGrade` for 0..10.
  - `artMade.test.ts`: the test `a malformed tally entry is dropped to zero…` deepEquals an object holding only `mirror` and `pattern`; add `spin: { solved: 0, firstTry: 0 }, shade: { solved: 0, firstTry: 0 }` to the expected object. Add a test that a store written before this change (made holds only mirror and pattern) loads with the two new toys at zero and keeps the old tallies.

- [ ] **Step 8: Run everything touched**

From `lib/curriculum`: `pnpm test`. From `artifacts/mobile`: the mobile test command on `artRouteKinds.test.ts artMade.test.ts artProgress.test.ts artWheelLayout.test.ts artMake45Strings.test.ts`. From the root: `pnpm run typecheck`. Expected: all pass, typecheck clean.

- [ ] **Step 9: Commit**

```bash
git add lib/curriculum/src/art/make/index.ts lib/curriculum/src/art/__tests__/makeToys.test.ts artifacts/mobile/components/art/MakeShelf.tsx "artifacts/mobile/app/curriculum/arts/make/[toy].tsx" artifacts/mobile/components/art/ArtRoom.tsx artifacts/mobile/services/__tests__/artRouteKinds.test.ts artifacts/mobile/services/__tests__/artMade.test.ts
git commit -m "Art make toys: a Make shelf for Grades 4-5 with Spin it and Shade it"
```

---

### Task 5: Browser check, «ما الجديد», status log

**Files:**
- Modify: `artifacts/mobile/services/whatsNew.ts`, `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/locales/ar.ts`
- Modify: `docs/status-log.md` (new section at the top)
- Scratch (not committed): a Playwright script in the scratchpad directory

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: the «ما الجديد» entry `art-make-grades-4-5` and the status-log section, plus the browser evidence for the log.

- [ ] **Step 1: Run the app and drive both toys in a real browser**

Start `MOBILE_PORT=8399 pnpm run dev:mobile:web` from the worktree (not `CI=1`). Use Playwright with the demo session from `e2e/fixtures/demoApi.mjs` (`seedDemoSession`, `installDemoApi`, `launchChromium`), as the art slices did. For Grade 4 and Grade 5 (`/curriculum/arts/make/spin?grade=4|5`, `…/shade?grade=4|5`), in 390 light English, 390 dark Arabic and 1280 light Arabic:
  - The hub shows the Make shelf with exactly Spin it and Shade it for Grades 4 and 5, and Mirror and Pattern for Grades 1–3; never for an unserved grade. A toy opened with the wrong grade shows the not-found text.
  - Spin: read each cell's `aria-label`, paint the right answer into every empty cell by reading the given cells (derive from the page: wedge 0's two cells), Check, and read «أحسنت!»/«Well done!»; then a wrong Check first (paint one cell wrong) shows «Not quite…» and a dashed cell, and after fixing it solves with `firstTry` false; «New puzzle» deals a fresh one. Given cells are not pressable.
  - Shade: swap until sorted by reading each swatch's `background-color` and ordering by luminance; Check solves; a wrong Check marks the wrong places dashed; selecting then re-tapping a swatch deselects.
  - Every cell/swatch/palette button `getBoundingClientRect()` is at least 44 × 44; no horizontal overflow at 320 px; no console errors; the shelf tally reads «Solved N» after returning.
  Record the numbers (checks run, failures) for the status log. Stop the dev server you started, by its pid, when done.

- [ ] **Step 2: Fix anything the browser run shows** (as a follow-up commit in this task), re-running only the failing scenario and then the affected tests.

- [ ] **Step 3: The «ما الجديد» entry.** In `artifacts/mobile/services/whatsNew.ts`, add at the top of `WHATS_NEW`:

```ts
  {
    id: 'art-make-grades-4-5',
    // The day it merges: re-date it if the merge is another day (a later day stays hidden until it comes).
    date: '2027-01-01',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtMake45Title',
    bodyKey: 'whatsNewArtMake45Body',
    route: '/curriculum/arts',
  },
```

and in the locale files, above `whatsNewArtAboutTitle`:

```ts
  // en.ts
  whatsNewArtMake45Title: 'Two new Make toys for Grades 4 and 5',
  whatsNewArtMake45Body: 'The Make shelf now opens for Grades 4 and 5: complete a circular design so every wedge repeats the top one, and put the tones of one colour in order from lightest to darkest.',
  // ar.ts
  whatsNewArtMake45Title: 'لعبتان جديدتان في غرفة الفن للصفين الرابع والخامس',
  whatsNewArtMake45Body: 'يُفتح رفّ «اصنع» الآن للصفين الرابع والخامس: أكمِل تصميمًا دائريًا ليتكرّر الشكل العلوي في كل شريحة، ورتّب درجات اللون الواحد من الأفتح إلى الأغمق.',
```

If the `date` is no longer today's Amman day when this merges, re-date it. `whatsNew.test.ts` checks the keys, the date and the route.

- [ ] **Step 4: The status-log section.** At the top of `docs/status-log.md`, a section «Art Room: Make toys for Grades 4–5, <date>» that says: what was built (the two toys, the `toysForGrade` shelf rule, the two appended `MAKE_TOYS` keys, no schema/native change); what was verified (the browser run's numbers from Step 1, the suites and their counts); and what was **not** (a real phone, a screen reader, a native Arabic read of the new strings, and that these toys practise the lesson's idea and are not book exercises). Note the rulings from the plan (positioned buttons, 0.6 reveal).

- [ ] **Step 5: The full checks** — root `pnpm run typecheck`; `lib/curriculum` `pnpm test` and `pnpm run verify` if it exists (it must not regress: 0 errors); `artifacts/mobile` `pnpm test` (prints nothing until it ends, minutes). Expected: all green, no fails.

- [ ] **Step 6: Commit**

```bash
git add artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts docs/status-log.md
git commit -m "Art make toys for Grades 4-5: what's new and the status log"
```
