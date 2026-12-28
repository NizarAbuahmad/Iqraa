# Art room «make» toys Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a «Make» shelf to the art room with two endless toys, *Finish the mirror* and *Continue the pattern*, for Grades 1–3, with a per-device solved tally.

**Architecture:** Pure seeded puzzle generators and checkers live in `lib/curriculum/src/art/make/` (a puzzle is a function of `(grade, seed)`, the answer is derived, nothing is stored). The mobile app draws them in two views on the fixed paper panel, reached from a shelf in `ArtRoom.tsx` through one new route. The tally is a new `made` field in the existing device-only art store.

**Tech Stack:** TypeScript, `node --test` (curriculum and mobile service tests), React Native / Expo Router, `react-native-svg` (through `ArtFigure`), Playwright for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-27-art-make-toys-design.md`

## Global Constraints

- No schema, no API route, no migration, no native module, no `app.json` `version` bump. `artifacts/api-server` must not change (`git diff origin/main -- artifacts/api-server` is empty).
- Puzzle answers are derived, never stored: `mirrorSolution`, `patternSolution`.
- Corner code takes colours from `useColors()` and never imports `palette`. Lesson-content colours (`COLOURS`, `PAPER`, `INK`, and `MAKE_FREE` from the curriculum package) are not theme colours.
- Use only the `TYPE`, `SPACE`, `RADIUS` tokens. No hand-written `shadowColor`. Every interactive target is at least 44 points. Reduced motion: these views add no motion.
- Product wording: Latin name **Iqrra** never appears in this change; the Arabic brand is «إقرأ» (this change needs neither).
- A mobile test outside `services/__tests__/` never runs. Curriculum tests go in `lib/curriculum/src/**/__tests__/`.
- Files loaded by `node --test` import with explicit `.ts` extensions.
- No `sed -i` / `perl -pi` on source; use the Edit tool. After each task `git diff --stat` must show no `Bin N -> M bytes` line for a text file.
- `git add` named paths only, never `-A` or `.`; check `git diff --cached --stat` for files you did not touch.
- Commit trailer, exactly these two lines at the end of every commit message, and no model name anywhere else in commits, code or comments:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv`
- Work only in the worktree `/home/user/wt-art-make` on branch `claude/art-make-toys`. Never push to `main`; never force-push; if `main` moves, merge `origin/main` into the branch.

## File Structure

| Path | Responsibility |
| --- | --- |
| `lib/curriculum/src/art/make/rng.ts` (new) | Seeded random numbers: `seeded`, `int`, `pick`, `shuffle`. |
| `lib/curriculum/src/art/make/mirror.ts` (new) | `MirrorPuzzle`, `mirrorPuzzle`, `mirrorSolution`, `checkMirror`, `emptyMirror`, grid helpers. |
| `lib/curriculum/src/art/make/pattern.ts` (new) | `PatternPuzzle`, `patternPuzzle`, `patternSolution`, `checkPattern`. |
| `lib/curriculum/src/art/make/index.ts` (new) | Re-exports, `MAKE_TOYS`, `MakeToy`, `MAKE_FREE`. |
| `lib/curriculum/src/art/index.ts` (modify) | `export * from './make/index.ts'`. |
| `lib/curriculum/src/art/__tests__/makeMirror.test.ts`, `makePattern.test.ts` (new) | Property tests over hundreds of seeds. |
| `artifacts/mobile/services/art/progress.ts` (modify) | `made` tally: type, parse, `recordMade`, `emptyMade`, `cloneMade`. |
| `artifacts/mobile/services/artProgressStorage.ts`, `hooks/useArtProgress.ts` (modify) | Carry `made`; add `recordMake`. |
| `artifacts/mobile/services/__tests__/artProgress.test.ts` (modify), `artMade.test.ts` (new) | Store tests. |
| `artifacts/mobile/services/locales/{ar,en}.ts` (modify), `services/__tests__/i18n.test.ts` (modify) | Strings. |
| `artifacts/mobile/components/art/MirrorToy.tsx`, `PatternToy.tsx`, `MakeShelf.tsx` (new) | The two views and the shelf. |
| `artifacts/mobile/app/curriculum/arts/make/[toy].tsx` (new) | The route. |
| `artifacts/mobile/components/art/ArtRoom.tsx` (modify) | Mount the shelf. |
| `artifacts/mobile/services/whatsNew.ts` (modify), `services/__tests__/artRouteKinds.test.ts` (modify) | What's-new entry; route test. |
| `docs/status-log.md` (modify) | Write-up at the TOP. |

Paths are relative to the worktree root `/home/user/wt-art-make`.

---

### Task 1: Seeded random numbers and the mirror toy (curriculum)

**Files:**
- Create: `lib/curriculum/src/art/make/rng.ts`
- Create: `lib/curriculum/src/art/make/mirror.ts`
- Create: `lib/curriculum/src/art/make/index.ts`
- Modify: `lib/curriculum/src/art/index.ts`
- Test: `lib/curriculum/src/art/__tests__/makeMirror.test.ts`

**Interfaces:**
- Consumes: `COLOUR_NAMES`, `ColourName` from `../colours.ts`.
- Produces (all re-exported from `@workspace/curriculum/art`):
  - `type Rng = () => number`; `seeded(seed: number): Rng`; `int(r: Rng, n: number): number`; `pick<T>(r: Rng, xs: readonly T[]): T`; `shuffle<T>(r: Rng, xs: readonly T[]): T[]`
  - `type MakeGrade = 1 | 2 | 3`; `isMakeGrade(g: number): g is MakeGrade`
  - `type Cell = ColourName | null`; `type CellRef = { row: number; col: number }`
  - `type MirrorPuzzle = { grade: MakeGrade; w: number; h: number; colours: readonly ColourName[]; given: readonly (readonly Cell[])[] }` (`given` is `h` rows × `givenCols(w)` columns)
  - `givenCols(w) = ceil(w/2)`, `freeCols(w) = floor(w/2)`
  - `mirrorPuzzle(grade: number, seed: number): MirrorPuzzle` (throws `RangeError` outside 1–3)
  - `mirrorSolution(p): Cell[][]` (`h` × `freeCols(w)`), `emptyMirror(p): Cell[][]`, `checkMirror(p, filled): CellRef[]` (wrong cells in the right-half grid; throws `RangeError` on a wrong shape)
  - `MAKE_TOYS = ['mirror', 'pattern'] as const`, `type MakeToy`, `MAKE_FREE = '#ECE9DF'`

- [ ] **Step 0: Set up the worktree (once)**

```bash
cd /home/user/wt-art-make && pnpm install && pnpm exec tsc --build
git status --short   # expect: nothing but possibly untracked build output you must not add
```

- [ ] **Step 1: Write the failing test**

Create `lib/curriculum/src/art/__tests__/makeMirror.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seeded } from '../make/rng.ts';
import { checkMirror, emptyMirror, freeCols, givenCols, mirrorPuzzle, mirrorSolution, type Cell } from '../make/mirror.ts';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);
const GRADES = [1, 2, 3] as const;
const SIZE = { 1: { w: 4, h: 4, colours: 1 }, 2: { w: 5, h: 5, colours: 2 }, 3: { w: 6, h: 6, colours: 3 } } as const;

test('the seeded generator is deterministic and stays in [0, 1)', () => {
  const a = seeded(42);
  const b = seeded(42);
  for (let i = 0; i < 50; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
  assert.notEqual(seeded(1)(), seeded(2)());
});

test('the same seed deals the same puzzle, and seeds vary it', () => {
  for (const g of GRADES) {
    assert.deepEqual(mirrorPuzzle(g, 5), mirrorPuzzle(g, 5));
    const distinct = new Set(SEEDS.map((s) => JSON.stringify(mirrorPuzzle(g, s))));
    assert.ok(distinct.size >= 100, `grade ${g}: only ${distinct.size} distinct puzzles in ${SEEDS.length} seeds`);
  }
});

test('grid size and colour count follow the grade', () => {
  for (const g of GRADES) {
    for (const s of SEEDS) {
      const p = mirrorPuzzle(g, s);
      assert.equal(p.w, SIZE[g].w);
      assert.equal(p.h, SIZE[g].h);
      assert.equal(p.colours.length, SIZE[g].colours);
      assert.equal(new Set(p.colours).size, p.colours.length);
      assert.equal(p.given.length, p.h);
      for (const row of p.given) {
        assert.equal(row.length, givenCols(p.w));
        for (const c of row) assert.ok(c === null || p.colours.includes(c));
      }
    }
  }
});

test('there is always something to mirror: at least a third of the mirrored cells are filled', () => {
  for (const g of GRADES) {
    for (const s of SEEDS) {
      const p = mirrorPuzzle(g, s);
      const fc = freeCols(p.w);
      let filled = 0;
      for (const row of p.given) for (let c = 0; c < fc; c++) if (row[c] !== null) filled++;
      assert.ok(filled >= Math.ceil((p.h * fc) / 3), `grade ${g} seed ${s}`);
    }
  }
});

test('given half + solution is a mirror: every full row reads the same backwards', () => {
  for (const g of GRADES) {
    for (const s of SEEDS) {
      const p = mirrorPuzzle(g, s);
      const sol = mirrorSolution(p);
      assert.equal(sol.length, p.h);
      p.given.forEach((row, r) => {
        const full = [...row, ...sol[r]!];
        assert.equal(full.length, p.w);
        assert.deepEqual(full, [...full].reverse(), `grade ${g} seed ${s} row ${r}`);
      });
    }
  }
});

test('the solution passes the check; changing any single cell fails exactly that cell', () => {
  for (const g of GRADES) {
    for (const s of SEEDS.slice(0, 60)) {
      const p = mirrorPuzzle(g, s);
      const sol = mirrorSolution(p);
      assert.deepEqual(checkMirror(p, sol), []);
      sol.forEach((row, r) => row.forEach((v, c) => {
        const other: Cell = v === null ? p.colours[0]! : null;
        const changed = sol.map((rr) => [...rr]);
        changed[r]![c] = other;
        assert.deepEqual(checkMirror(p, changed), [{ row: r, col: c }]);
      }));
    }
  }
});

test('an empty grid is wrong exactly where the solution is painted', () => {
  const p = mirrorPuzzle(2, 11);
  const sol = mirrorSolution(p);
  const expected = sol.flatMap((row, r) => row.flatMap((v, c) => (v === null ? [] : [{ row: r, col: c }])));
  assert.deepEqual(checkMirror(p, emptyMirror(p)), expected);
});

test('a grade outside 1-3 is refused, and a wrongly shaped grid is not graded', () => {
  assert.throws(() => mirrorPuzzle(0, 1), RangeError);
  assert.throws(() => mirrorPuzzle(4, 1), RangeError);
  assert.throws(() => mirrorPuzzle(1.5, 1), RangeError);
  const p = mirrorPuzzle(1, 1);
  assert.throws(() => checkMirror(p, [[null]]), RangeError);
  assert.throws(() => checkMirror(p, emptyMirror(p).map((r) => r.slice(1))), RangeError);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/art/__tests__/makeMirror.test.ts`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../make/rng.ts`.

- [ ] **Step 3: Write the implementation**

Create `lib/curriculum/src/art/make/rng.ts`:

```ts
/**
 * A small seeded random generator (mulberry32). The «make» toys deal a puzzle from a seed, so a puzzle is a pure
 * function of (toy, grade, seed): the same seed is the same puzzle, and a test can name the seed it is checking.
 */
export type Rng = () => number;

export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [0, n). */
export const int = (r: Rng, n: number): number => Math.floor(r() * n);

export const pick = <T>(r: Rng, xs: readonly T[]): T => xs[int(r, xs.length)]!;

/** Fisher–Yates on a copy. */
export function shuffle<T>(r: Rng, xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(r, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
```

Create `lib/curriculum/src/art/make/mirror.ts`:

```ts
/**
 * Finish the mirror: a grid mirrored about its vertical centre line. The left half (and the centre column when the
 * width is odd) is given; the child paints the right half. The answer is derived (`mirrorSolution`), never stored.
 */
import { COLOUR_NAMES, type ColourName } from '../colours.ts';
import { int, seeded, shuffle } from './rng.ts';

export type MakeGrade = 1 | 2 | 3;
export const isMakeGrade = (g: number): g is MakeGrade => g === 1 || g === 2 || g === 3;

export type Cell = ColourName | null;
export type CellRef = { row: number; col: number };

export type MirrorPuzzle = {
  grade: MakeGrade;
  w: number;
  h: number;
  /** The colours the child may paint with (one in Grade 1). */
  colours: readonly ColourName[];
  /** `h` rows × `givenCols(w)` columns: the left half, plus the centre column when `w` is odd. */
  given: readonly (readonly Cell[])[];
};

const SIZE: Record<MakeGrade, { w: number; h: number; colours: number }> = {
  1: { w: 4, h: 4, colours: 1 },
  2: { w: 5, h: 5, colours: 2 },
  3: { w: 6, h: 6, colours: 3 },
};

/** Columns that are given: the left half, and the centre column when the width is odd (it is its own mirror). */
export const givenCols = (w: number): number => Math.ceil(w / 2);
/** Columns the child paints: the right half. */
export const freeCols = (w: number): number => Math.floor(w / 2);

export function mirrorPuzzle(grade: number, seed: number): MirrorPuzzle {
  if (!isMakeGrade(grade)) throw new RangeError(`the art make toys cover Grades 1-3, not ${grade}`);
  const { w, h, colours: n } = SIZE[grade];
  const r = seeded(seed);
  const colours = shuffle(r, COLOUR_NAMES).slice(0, n);
  const gc = givenCols(w);
  const fc = freeCols(w);
  // The first `fc` columns are the ones that get mirrored; they must hold something to copy.
  const need = Math.ceil((h * fc) / 3);
  for (let tries = 0; tries < 1000; tries++) {
    const given = Array.from({ length: h }, () => Array.from({ length: gc }, (): Cell => (r() < 0.55 ? colours[int(r, colours.length)]! : null)));
    let filled = 0;
    for (const row of given) for (let c = 0; c < fc; c++) if (row[c] !== null) filled++;
    if (filled >= need) return { grade, w, h, colours, given };
  }
  throw new Error(`mirrorPuzzle: no dealable puzzle for grade ${grade} seed ${seed}`);
}

/** The right half the child should paint: `h` rows × `freeCols(w)` columns. */
export function mirrorSolution(p: MirrorPuzzle): Cell[][] {
  const gc = givenCols(p.w);
  return p.given.map((row) => Array.from({ length: freeCols(p.w) }, (_, j): Cell => row[p.w - 1 - (gc + j)]!));
}

export const emptyMirror = (p: MirrorPuzzle): Cell[][] => Array.from({ length: p.h }, () => Array.from({ length: freeCols(p.w) }, (): Cell => null));

/** The cells of the child's right half that are not what the mirror needs. Empty means solved. */
export function checkMirror(p: MirrorPuzzle, filled: readonly (readonly Cell[])[]): CellRef[] {
  const fc = freeCols(p.w);
  if (filled.length !== p.h || filled.some((row) => row.length !== fc)) throw new RangeError(`the filled grid must be ${p.h} rows of ${fc}`);
  const wrong: CellRef[] = [];
  mirrorSolution(p).forEach((row, r) => row.forEach((v, c) => {
    if (filled[r]![c] !== v) wrong.push({ row: r, col: c });
  }));
  return wrong;
}
```

Create `lib/curriculum/src/art/make/index.ts`:

```ts
export * from './rng.ts';
export * from './mirror.ts';

/** The art room's «make» toys. Append, never insert: the order is the shelf's order and the store's keys. */
export const MAKE_TOYS = ['mirror', 'pattern'] as const;
export type MakeToy = (typeof MAKE_TOYS)[number];

/** A cell the child may paint, drawn a shade off the paper so it reads as «your side» without relying on colour alone. */
export const MAKE_FREE = '#ECE9DF';
```

Edit `lib/curriculum/src/art/index.ts`: add the line `export * from './make/index.ts';` at the end.

- [ ] **Step 4: Run it to make sure it passes**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/art/__tests__/makeMirror.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Typecheck and commit**

```bash
cd /home/user/wt-art-make && pnpm run typecheck
git add lib/curriculum/src/art/make/rng.ts lib/curriculum/src/art/make/mirror.ts lib/curriculum/src/art/make/index.ts lib/curriculum/src/art/index.ts lib/curriculum/src/art/__tests__/makeMirror.test.ts
git diff --cached --stat
git commit -m "feat(art): seeded puzzles for the Finish-the-mirror toy

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 2: The pattern toy (curriculum)

**Files:**
- Create: `lib/curriculum/src/art/make/pattern.ts`
- Modify: `lib/curriculum/src/art/make/index.ts`
- Test: `lib/curriculum/src/art/__tests__/makePattern.test.ts`

**Interfaces:**
- Consumes: `seeded`, `int`, `pick`, `shuffle` (Task 1); `MakeGrade`, `isMakeGrade` (Task 1); `Token`, `ShapeName` from `../figure.ts`; `COLOUR_NAMES` from `../colours.ts`.
- Produces (re-exported from `@workspace/curriculum/art`):
  - `type PatternPuzzle = { grade: MakeGrade; unit: readonly Token[]; shown: readonly Token[]; blanks: number; tray: readonly Token[] }`
  - `patternPuzzle(grade: number, seed: number): PatternPuzzle` (throws `RangeError` outside 1–3)
  - `patternSolution(p): Token[]` (length `p.blanks`)
  - `checkPattern(p, filled: readonly (Token | null)[]): number[]` (indices of wrong blanks; throws `RangeError` if `filled.length !== p.blanks`)
  - `tokenKey(t: Token): string`

- [ ] **Step 1: Write the failing test**

Create `lib/curriculum/src/art/__tests__/makePattern.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPattern, patternPuzzle, patternSolution, tokenKey } from '../make/pattern.ts';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 6007 + 3);
const GRADES = [1, 2, 3] as const;
const UNIT_LENGTHS = { 1: [2], 2: [2, 3], 3: [3, 4] } as const;
const BLANKS = { 1: [2, 3], 2: [2, 4], 3: [3, 5] } as const;

test('the same seed deals the same puzzle, and seeds vary it', () => {
  for (const g of GRADES) {
    assert.deepEqual(patternPuzzle(g, 9), patternPuzzle(g, 9));
    const distinct = new Set(SEEDS.map((s) => JSON.stringify(patternPuzzle(g, s))));
    assert.ok(distinct.size >= 100, `grade ${g}: only ${distinct.size} distinct puzzles`);
  }
});

test('the unit, the blanks and the row length follow the grade', () => {
  for (const g of GRADES) {
    for (const s of SEEDS) {
      const p = patternPuzzle(g, s);
      assert.ok((UNIT_LENGTHS[g] as readonly number[]).includes(p.unit.length), `grade ${g} seed ${s}: unit ${p.unit.length}`);
      assert.ok(new Set(p.unit.map(tokenKey)).size >= 2, 'a unit of one token is not a pattern');
      const [lo, hi] = BLANKS[g];
      assert.ok(p.blanks >= 1 && p.blanks <= hi, `blanks ${p.blanks}`);
      assert.ok(p.blanks >= Math.min(lo, 12 - p.shown.length));
      assert.ok(p.shown.length + p.blanks <= 12, 'the row stays short enough for a phone');
      assert.ok(p.blanks <= 6);
    }
  }
});

test('at least two full repeats show, and what shows follows the unit', () => {
  for (const g of GRADES) {
    for (const s of SEEDS) {
      const p = patternPuzzle(g, s);
      assert.ok(p.shown.length >= 2 * p.unit.length);
      p.shown.forEach((t, i) => assert.equal(tokenKey(t), tokenKey(p.unit[i % p.unit.length]!)));
    }
  }
});

test('the continuation is unique: no period that explains what shows continues it differently', () => {
  for (const g of GRADES) {
    for (const s of SEEDS) {
      const p = patternPuzzle(g, s);
      const sol = patternSolution(p).map(tokenKey);
      const keys = p.shown.map(tokenKey);
      for (let q = 1; q <= Math.floor(keys.length / 2); q++) {
        if (!keys.every((k, i) => k === keys[i % q])) continue;
        const alt = sol.map((_, i) => keys[(keys.length + i) % q]);
        assert.deepEqual(alt, sol, `grade ${g} seed ${s}: period ${q} explains the row but continues it differently`);
      }
    }
  }
});

test('the tray is the unit’s distinct tokens, each once', () => {
  for (const g of GRADES) {
    for (const s of SEEDS) {
      const p = patternPuzzle(g, s);
      assert.deepEqual([...new Set(p.unit.map(tokenKey))].sort(), p.tray.map(tokenKey).sort());
    }
  }
});

test('the solution passes the check; changing or clearing any blank fails exactly that blank', () => {
  for (const g of GRADES) {
    for (const s of SEEDS.slice(0, 80)) {
      const p = patternPuzzle(g, s);
      const sol = patternSolution(p);
      assert.equal(sol.length, p.blanks);
      assert.deepEqual(checkPattern(p, sol), []);
      sol.forEach((t, i) => {
        const other = p.tray.find((x) => tokenKey(x) !== tokenKey(t))!;
        const swapped = sol.map((x, j) => (j === i ? other : x));
        assert.deepEqual(checkPattern(p, swapped), [i]);
        const cleared = sol.map((x, j) => (j === i ? null : x));
        assert.deepEqual(checkPattern(p, cleared), [i]);
      });
    }
  }
});

test('a grade outside 1-3 is refused, and a wrong number of blanks is not graded', () => {
  assert.throws(() => patternPuzzle(0, 1), RangeError);
  assert.throws(() => patternPuzzle(4, 1), RangeError);
  const p = patternPuzzle(1, 1);
  assert.throws(() => checkPattern(p, []), RangeError);
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/art/__tests__/makePattern.test.ts`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../make/pattern.ts`.

- [ ] **Step 3: Write the implementation**

Create `lib/curriculum/src/art/make/pattern.ts`:

```ts
/**
 * Continue the pattern: a row of tokens whose last few places are blank. The unit that repeats is chosen by grade; the
 * continuation is derived from it (`patternSolution`), never stored. A seed whose visible part is also explained by a
 * different period that continues the row differently is rejected, so every dealt puzzle has exactly one right answer.
 */
import { COLOUR_NAMES } from '../colours.ts';
import type { ShapeName, Token } from '../figure.ts';
import { int, pick, seeded, shuffle } from './rng.ts';
import { isMakeGrade, type MakeGrade } from './mirror.ts';

export type PatternPuzzle = {
  grade: MakeGrade;
  /** One full repeat of the pattern. */
  unit: readonly Token[];
  /** The visible part of the row: at least two full repeats. */
  shown: readonly Token[];
  /** How many places are blank after `shown`. */
  blanks: number;
  /** What the child may place: the unit's distinct tokens, once each, shuffled. */
  tray: readonly Token[];
};

const UNITS: Record<MakeGrade, readonly string[]> = {
  1: ['AB'],
  2: ['AB', 'AAB', 'ABB', 'ABC'],
  3: ['ABC', 'ABCD', 'AABB', 'ABAC'],
};
const BLANKS: Record<MakeGrade, readonly [number, number]> = { 1: [2, 3], 2: [2, 4], 3: [3, 5] };
/** Shown + blank places in one row, so it fits two lines on a phone. */
const MAX_LEN = 12;
const SHAPES: readonly ShapeName[] = ['circle', 'square', 'triangle'];

export const tokenKey = (t: Token): string => `${t.shape}/${t.size}/${t.colour}`;

/** True when some shorter period explains `shown` but would continue the row differently from the unit. */
function ambiguous(shown: readonly Token[], continuation: readonly Token[]): boolean {
  const keys = shown.map(tokenKey);
  const want = continuation.map(tokenKey);
  for (let q = 1; q <= Math.floor(keys.length / 2); q++) {
    if (!keys.every((k, i) => k === keys[i % q])) continue;
    if (want.some((k, i) => k !== keys[(keys.length + i) % q])) return true;
  }
  return false;
}

export function patternPuzzle(grade: number, seed: number): PatternPuzzle {
  if (!isMakeGrade(grade)) throw new RangeError(`the art make toys cover Grades 1-3, not ${grade}`);
  const r = seeded(seed);
  for (let tries = 0; tries < 200; tries++) {
    const code = pick(r, UNITS[grade]);
    const letters = [...new Set(code)];
    const colours = shuffle(r, COLOUR_NAMES).slice(0, letters.length);
    const token = new Map(letters.map((l, i) => [l, { shape: pick(r, SHAPES), size: 2, colour: colours[i]! } as Token]));
    const unit = [...code].map((l) => token.get(l)!);
    const shownLen = 2 * unit.length + (unit.length < 4 ? int(r, unit.length) : 0);
    const [lo, hi] = BLANKS[grade];
    const blanks = Math.min(lo + int(r, hi - lo + 1), MAX_LEN - shownLen);
    const shown = Array.from({ length: shownLen }, (_, i) => unit[i % unit.length]!);
    const continuation = Array.from({ length: blanks }, (_, i) => unit[(shownLen + i) % unit.length]!);
    if (blanks < 1 || ambiguous(shown, continuation)) continue;
    const tray = shuffle(r, letters.map((l) => token.get(l)!));
    return { grade, unit, shown, blanks, tray };
  }
  throw new Error(`patternPuzzle: no dealable puzzle for grade ${grade} seed ${seed}`);
}

/** What the blanks should hold, in order. */
export const patternSolution = (p: PatternPuzzle): Token[] =>
  Array.from({ length: p.blanks }, (_, i) => p.unit[(p.shown.length + i) % p.unit.length]!);

/** The blanks (by index) that do not hold what the pattern needs; an empty blank is wrong. Empty result means solved. */
export function checkPattern(p: PatternPuzzle, filled: readonly (Token | null)[]): number[] {
  if (filled.length !== p.blanks) throw new RangeError(`the filled row must have ${p.blanks} places`);
  const sol = patternSolution(p);
  const wrong: number[] = [];
  sol.forEach((t, i) => {
    const got = filled[i];
    if (!got || tokenKey(got) !== tokenKey(t)) wrong.push(i);
  });
  return wrong;
}
```

Edit `lib/curriculum/src/art/make/index.ts`: add `export * from './pattern.ts';` after the `./mirror.ts` line.

- [ ] **Step 4: Run it to make sure it passes**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/art/__tests__/makePattern.test.ts src/art/__tests__/makeMirror.test.ts`
Expected: PASS (both files).

- [ ] **Step 5: Whole curriculum suite, typecheck, commit**

```bash
cd /home/user/wt-art-make/lib/curriculum && pnpm test 2>&1 | tail -8
cd /home/user/wt-art-make && pnpm run typecheck
git add lib/curriculum/src/art/make/pattern.ts lib/curriculum/src/art/make/index.ts lib/curriculum/src/art/__tests__/makePattern.test.ts
git diff --cached --stat
git commit -m "feat(art): seeded puzzles for the Continue-the-pattern toy

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

Expected: all curriculum tests pass (the count rises by 14 over the previous total); typecheck clean.

---

### Task 3: The solved tally in the device store (mobile)

**Files:**
- Modify: `artifacts/mobile/services/art/progress.ts`
- Modify: `artifacts/mobile/services/artProgressStorage.ts`
- Modify: `artifacts/mobile/hooks/useArtProgress.ts`
- Modify (test): `artifacts/mobile/services/__tests__/artProgress.test.ts`
- Create (test): `artifacts/mobile/services/__tests__/artMade.test.ts`

**Interfaces:**
- Consumes: `MAKE_TOYS`, `MakeToy` from `@workspace/curriculum/art` (Task 1).
- Produces:
  - `type MadeTally = { solved: number; firstTry: number }`
  - `ArtProgress = { stars: Record<string, Stars>; made: Record<MakeToy, MadeTally> }`
  - `emptyMade(): Record<MakeToy, MadeTally>`, `cloneMade(m): Record<MakeToy, MadeTally>`, `recordMade(p, toy, firstTry): ArtProgress`
  - `useArtProgress()` additionally returns `recordMake(toy: MakeToy, firstTry: boolean): void`

- [ ] **Step 1: Write the failing tests**

Replace the first two tests' expectations in `artifacts/mobile/services/__tests__/artProgress.test.ts` and add the import. The file's import line becomes:

```ts
import { EMPTY_ART_PROGRESS, artLessonStars, artProgressKey, emptyMade, parseArtProgress, recordArtStars } from '../art/progress.ts';
```

Change `assert.deepEqual(parseArtProgress('{"stars":{"a":3,"b":9,"c":"x"}}'), { stars: { a: 3 } });` to
`assert.deepEqual(parseArtProgress('{"stars":{"a":3,"b":9,"c":"x"}}'), { stars: { a: 3 }, made: emptyMade() });`
and in `recording does not change the value it was given` use
`const before = { stars: { a: 1 as const }, made: emptyMade() };` and
`assert.deepEqual(before, { stars: { a: 1 }, made: emptyMade() });`.

Create `artifacts/mobile/services/__tests__/artMade.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_ART_PROGRESS, cloneMade, emptyMade, parseArtProgress, recordArtStars, recordMade } from '../art/progress.ts';

test('a store with no tally is zeros, so nothing earned before the toys is lost', () => {
  const p = parseArtProgress('{"stars":{"a":3}}');
  assert.notEqual(p, 'unreadable');
  assert.deepEqual((p as { made: unknown }).made, emptyMade());
  assert.equal((p as { stars: Record<string, number> }).stars.a, 3);
});

test('a malformed tally entry is dropped to zero, the others are kept', () => {
  const raw = JSON.stringify({ stars: {}, made: { mirror: { solved: 4, firstTry: 3 }, pattern: { solved: 2, firstTry: 5 } } });
  const p = parseArtProgress(raw);
  assert.deepEqual((p as { made: unknown }).made, { mirror: { solved: 4, firstTry: 3 }, pattern: { solved: 0, firstTry: 0 } });
  for (const bad of [{ solved: -1, firstTry: 0 }, { solved: 1.5, firstTry: 0 }, { solved: '2', firstTry: 0 }, { solved: 1 }, 7, null]) {
    const q = parseArtProgress(JSON.stringify({ stars: {}, made: { mirror: bad } }));
    assert.deepEqual((q as { made: { mirror: unknown } }).made.mirror, { solved: 0, firstTry: 0 });
  }
});

test('a made field that is not an object is ignored, and a broken store is still unreadable', () => {
  assert.deepEqual((parseArtProgress('{"stars":{},"made":3}') as { made: unknown }).made, emptyMade());
  assert.equal(parseArtProgress('not json'), 'unreadable');
});

test('recording a solve counts it, and a first-try solve counts in both', () => {
  let p = recordMade(EMPTY_ART_PROGRESS, 'mirror', false);
  assert.deepEqual(p.made.mirror, { solved: 1, firstTry: 0 });
  p = recordMade(p, 'mirror', true);
  assert.deepEqual(p.made.mirror, { solved: 2, firstTry: 1 });
  assert.deepEqual(p.made.pattern, { solved: 0, firstTry: 0 });
});

test('recording changes neither the value it was given nor the shared empty store', () => {
  const before = recordMade(EMPTY_ART_PROGRESS, 'pattern', true);
  recordMade(before, 'pattern', true);
  assert.deepEqual(before.made.pattern, { solved: 1, firstTry: 1 });
  assert.deepEqual(EMPTY_ART_PROGRESS.made, emptyMade());
});

test('recording a star keeps the tally, and cloneMade is a copy', () => {
  const p = recordArtStars(recordMade(EMPTY_ART_PROGRESS, 'mirror', true), 'a', 2);
  assert.deepEqual(p.made.mirror, { solved: 1, firstTry: 1 });
  assert.equal(p.stars.a, 2);
  const c = cloneMade(p.made);
  c.mirror.solved = 99;
  assert.equal(p.made.mirror.solved, 1);
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run (from `artifacts/mobile`):
`node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artMade.test.ts services/__tests__/artProgress.test.ts`
Expected: FAIL (`emptyMade` is not exported).

- [ ] **Step 3: Write the implementation**

Replace the body of `artifacts/mobile/services/art/progress.ts` with:

```ts
/**
 * What the art room remembers per account on this device: the best stars per lesson activity, and how many «make»
 * puzzles the child has solved. Pure (the AsyncStorage I/O is `artProgressStorage.ts`). A store that cannot be read is
 * not «done»: the parse says `unreadable`, and the caller shows nothing and writes nothing. Stars come from
 * `starsForAttempts` in `music/taps.ts`: 3 on a first-try answer, then fewer. The toys are endless, so they have a
 * tally, not stars.
 */
import { MAKE_TOYS, type MakeToy } from '@workspace/curriculum/art';
import type { Stars } from '../music/taps.ts';

export type MadeTally = { solved: number; firstTry: number };
export type ArtProgress = {
  /** Best stars per activity id. */
  stars: Record<string, Stars>;
  /** Puzzles solved per toy, across grades; `firstTry` is the ones solved without a wrong Check. */
  made: Record<MakeToy, MadeTally>;
};

export const emptyMade = (): Record<MakeToy, MadeTally> => Object.fromEntries(MAKE_TOYS.map((t) => [t, { solved: 0, firstTry: 0 }])) as Record<MakeToy, MadeTally>;
export const cloneMade = (m: Record<MakeToy, MadeTally>): Record<MakeToy, MadeTally> =>
  Object.fromEntries(MAKE_TOYS.map((t) => [t, { ...m[t] }])) as Record<MakeToy, MadeTally>;

export const EMPTY_ART_PROGRESS: ArtProgress = { stars: {}, made: emptyMade() };

export const artProgressKey = (accountId: string): string => `@iqra_art_v1:${accountId}`;

const isStars = (v: unknown): v is Stars => v === 0 || v === 1 || v === 2 || v === 3;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

export function parseArtProgress(raw: string | null): ArtProgress | 'unreadable' {
  if (raw === null) return EMPTY_ART_PROGRESS;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return 'unreadable';
    const v = value as { stars?: unknown; made?: unknown };
    const stars: Record<string, Stars> = {};
    if (v.stars && typeof v.stars === 'object') {
      for (const [id, s] of Object.entries(v.stars)) if (isStars(s)) stars[id] = s;
    }
    const made = emptyMade();
    if (v.made && typeof v.made === 'object') {
      for (const toy of MAKE_TOYS) {
        const m = (v.made as Record<string, unknown>)[toy];
        if (m && typeof m === 'object') {
          const { solved, firstTry } = m as { solved?: unknown; firstTry?: unknown };
          if (isCount(solved) && isCount(firstTry) && firstTry <= solved) made[toy] = { solved, firstTry };
        }
      }
    }
    return { stars, made };
  } catch {
    return 'unreadable';
  }
}

/** A lower score never replaces a better one. */
export function recordArtStars(p: ArtProgress, activityId: string, stars: Stars): ArtProgress {
  const best = Math.max(p.stars[activityId] ?? 0, stars) as Stars;
  return { ...p, stars: { ...p.stars, [activityId]: best } };
}

/** One more puzzle solved; `firstTry` when no Check was wrong on it. */
export function recordMade(p: ArtProgress, toy: MakeToy, firstTry: boolean): ArtProgress {
  const cur = p.made[toy];
  return { ...p, made: { ...p.made, [toy]: { solved: cur.solved + 1, firstTry: cur.firstTry + (firstTry ? 1 : 0) } } };
}

/** Stars earned out of three per activity, over the lesson's activities. */
export function artLessonStars(p: ArtProgress, activityIds: readonly string[]): { earned: number; possible: number } {
  return { earned: activityIds.reduce((n, id) => n + (p.stars[id] ?? 0), 0), possible: activityIds.length * 3 };
}
```

In `artifacts/mobile/services/artProgressStorage.ts` change the import to
`import { artProgressKey, cloneMade, emptyMade, parseArtProgress, type ArtProgress } from './art/progress.ts';`
and replace the two unreadable returns with `return { progress: { stars: {}, made: emptyMade() }, writable: false };` and the readable one with
`return { progress: { stars: { ...parsed.stars }, made: cloneMade(parsed.made) }, writable: true };`.

In `artifacts/mobile/hooks/useArtProgress.ts`: extend the imports to
`import { EMPTY_ART_PROGRESS, recordArtStars, recordMade, type ArtProgress } from '@/services/art/progress';`
and `import type { MakeToy } from '@workspace/curriculum/art';`, add after `record`:

```ts
  const recordMake = useCallback((toy: MakeToy, firstTry: boolean) => {
    const next = recordMade(latest.current, toy, firstTry);
    latest.current = next;
    setProgress(next);
    if (writable.current) void saveArtProgress(accountId, next);
  }, [accountId]);
```

and return `{ progress, ready, reload, record, recordMake }`.

- [ ] **Step 4: Run them to make sure they pass**

Run the Step 2 command again, then `cd /home/user/wt-art-make && pnpm run typecheck`.
Expected: PASS; typecheck clean (anything else that built an `ArtProgress` literal now fails typecheck — fix it with `made: emptyMade()`; `grep -rn "stars: {}" artifacts/mobile --include=*.ts --include=*.tsx` finds them).

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/art/progress.ts artifacts/mobile/services/artProgressStorage.ts artifacts/mobile/hooks/useArtProgress.ts artifacts/mobile/services/__tests__/artProgress.test.ts artifacts/mobile/services/__tests__/artMade.test.ts
git diff --cached --stat
git commit -m "feat(art): a solved tally for the make toys in the device store

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 4: The words (Arabic and English)

**Files:**
- Modify: `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/locales/ar.ts` (after the `artColourBrown` line of each)
- Modify: `artifacts/mobile/services/__tests__/i18n.test.ts`

**Interfaces:**
- Produces these translation keys (both languages; the type `TranslationKey` comes from `en`):
  - plain: `artMakeShelf`, `artMakeMirrorTitle`, `artMakeMirrorHint`, `artMakePatternTitle`, `artMakePatternHint`, `artMakeMirrorPrompt`, `artMakePatternPrompt`, `artMakeCheck`, `artMakeNew`, `artMakeFix`, `artMakeEmpty`, `artMakeTryFirst`, `artShapeCircle`, `artShapeSquare`, `artShapeTriangle`
  - functions: `artMakeTally(solved, firstTry)`, `artMakeCell(row, col, what)`, `artMakeBlankN(n, what)`, `artMakeToken(shape, colour)`
  - what's new: `whatsNewArtMakeTitle`, `whatsNewArtMakeBody`

- [ ] **Step 1: Write the failing test**

Append to `artifacts/mobile/services/__tests__/i18n.test.ts` (it already imports `ar` and `en`; keep that import style used by the file's other art tests — look at how `artLessonStars` is imported there and reuse it):

```ts
test('the make toys have words in both languages, and the tally reads right', () => {
  const plain = ['artMakeShelf', 'artMakeMirrorTitle', 'artMakeMirrorHint', 'artMakePatternTitle', 'artMakePatternHint', 'artMakeMirrorPrompt',
    'artMakePatternPrompt', 'artMakeCheck', 'artMakeNew', 'artMakeFix', 'artMakeEmpty', 'artMakeTryFirst', 'artShapeCircle', 'artShapeSquare',
    'artShapeTriangle', 'whatsNewArtMakeTitle', 'whatsNewArtMakeBody'] as const;
  for (const k of plain) {
    assert.equal(typeof ar[k], 'string', `ar ${k}`);
    assert.equal(typeof en[k], 'string', `en ${k}`);
    assert.ok((ar[k] as string).length > 0 && (en[k] as string).length > 0);
  }
  assert.equal(en.artMakeTally(4, 0), 'Solved 4');
  assert.equal(en.artMakeTally(4, 3), 'Solved 4 · 3 on the first try');
  assert.equal(ar.artMakeTally(4, 0), 'ما حللته: 4');
  assert.equal(ar.artMakeTally(4, 3), 'ما حللته: 4 · 3 من أول محاولة');
  assert.equal(en.artMakeCell(2, 3, 'red'), 'Row 2, column 3: red');
  assert.equal(ar.artMakeCell(2, 3, 'أحمر'), 'الصف 2، العمود 3: أحمر');
  assert.equal(en.artMakeBlankN(1, 'empty'), 'Place 1: empty');
  assert.equal(ar.artMakeBlankN(1, 'فارغ'), 'المكان 1: فارغ');
  assert.equal(en.artMakeToken('circle', 'red'), 'circle, red');
  assert.equal(ar.artMakeToken('دائرة', 'أحمر'), 'دائرة، أحمر');
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/i18n.test.ts`
Expected: FAIL (`artMakeShelf` is undefined).

- [ ] **Step 3: Add the strings**

In `artifacts/mobile/services/locales/en.ts`, after the line `  artColourBrown: 'brown',` add:

```ts
  artMakeShelf: 'Make',
  artMakeMirrorTitle: 'Finish the mirror',
  artMakeMirrorHint: 'Copy the picture onto the other side, as a mirror would',
  artMakePatternTitle: 'Continue the pattern',
  artMakePatternHint: 'Fill the empty places so the pattern keeps going',
  artMakeMirrorPrompt: 'Paint the right side so it mirrors the left',
  artMakePatternPrompt: 'What comes next? Fill the empty places.',
  artMakeCheck: 'Check',
  artMakeNew: 'New puzzle',
  artMakeFix: 'Not quite. Fix the places with a dashed border, then check again.',
  artMakeEmpty: 'empty',
  artMakeTryFirst: 'Try it',
  artMakeTally: (solved: number, firstTry: number) => `Solved ${solved}${firstTry > 0 ? ` · ${firstTry} on the first try` : ''}`,
  artMakeCell: (row: number, col: number, what: string) => `Row ${row}, column ${col}: ${what}`,
  artMakeBlankN: (n: number, what: string) => `Place ${n}: ${what}`,
  artMakeToken: (shape: string, colour: string) => `${shape}, ${colour}`,
  artShapeCircle: 'circle',
  artShapeSquare: 'square',
  artShapeTriangle: 'triangle',
  whatsNewArtMakeTitle: 'Make in the Art Room: mirrors and patterns',
  whatsNewArtMakeBody: 'Finish a mirror picture and continue a pattern: two new toys on the Make shelf, with a new puzzle every time, for Grades 1 to 3.',
```

In `artifacts/mobile/services/locales/ar.ts`, after the line `  artColourBrown: …` add:

```ts
  artMakeShelf: 'اصنع',
  artMakeMirrorTitle: 'أكمل الانعكاس',
  artMakeMirrorHint: 'انسخ الصورة إلى الجهة الأخرى كما تفعل المرآة',
  artMakePatternTitle: 'أكمل النمط',
  artMakePatternHint: 'املأ الأماكن الفارغة ليستمر النمط',
  artMakeMirrorPrompt: 'لوّن الجهة اليمنى لتعكس الجهة اليسرى',
  artMakePatternPrompt: 'ماذا يأتي بعد ذلك؟ املأ الأماكن الفارغة.',
  artMakeCheck: 'تحقّق',
  artMakeNew: 'لغز جديد',
  artMakeFix: 'ليس تمامًا. صحّح الأماكن ذات الإطار المتقطع ثم تحقّق من جديد.',
  artMakeEmpty: 'فارغ',
  artMakeTryFirst: 'جرّب',
  artMakeTally: (solved: number, firstTry: number) => `ما حللته: ${solved}${firstTry > 0 ? ` · ${firstTry} من أول محاولة` : ''}`,
  artMakeCell: (row: number, col: number, what: string) => `الصف ${row}، العمود ${col}: ${what}`,
  artMakeBlankN: (n: number, what: string) => `المكان ${n}: ${what}`,
  artMakeToken: (shape: string, colour: string) => `${shape}، ${colour}`,
  artShapeCircle: 'دائرة',
  artShapeSquare: 'مربع',
  artShapeTriangle: 'مثلث',
  whatsNewArtMakeTitle: 'اصنع في غرفة الفن: انعكاسات وأنماط',
  whatsNewArtMakeBody: 'أكمل صورة الانعكاس وتابع النمط: لعبتان جديدتان في رفّ «اصنع»، بلغز جديد في كل مرة، للصفوف الأول والثاني والثالث.',
```

(The Arabic is a first draft: the PR body must say a native speaker should read it before it is marked ready.)

- [ ] **Step 4: Run it, the whole i18n and the brand check**

Run the Step 2 command (expect PASS), then `cd /home/user/wt-art-make && pnpm run typecheck`. The brand rule (`ci.yml`, «إقرأ») is not touched: none of these strings names the product.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/__tests__/i18n.test.ts
git diff --cached --stat
git commit -m "feat(art): words for the make toys, Arabic and English

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 5: The mirror toy view and the route

**Files:**
- Create: `artifacts/mobile/components/art/MirrorToy.tsx`
- Create: `artifacts/mobile/app/curriculum/arts/make/[toy].tsx`
- Test: covered by Task 7's route test and Task 8's browser check (a view that imports `react-native` cannot be loaded by `node --test`); the pure rules it calls are tested in Task 1.

**Interfaces:**
- Consumes: `MirrorPuzzle`, `Cell`, `CellRef`, `ColourName`, `COLOURS`, `PAPER`, `INK`, `MAKE_FREE`, `givenCols`, `freeCols`, `emptyMirror`, `checkMirror`, `mirrorPuzzle`, `patternPuzzle`, `isMakeGrade`, `MAKE_TOYS` from `@workspace/curriculum/art`; `useArtProgress().recordMake`, `.ready` (Task 3); `colourKey` from `@/services/art/askText`; `SolvedMark`, `ActionButton`; keys from Task 4.
- Produces: `MirrorToy({ puzzle, onSolved, onNew }: { puzzle: MirrorPuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void })` — calls `onSolved` exactly once per mounted puzzle; the route keys it by seed. Route `/curriculum/arts/make/<toy>?grade=<1|2|3>`.

- [ ] **Step 1: Write the view**

Create `artifacts/mobile/components/art/MirrorToy.tsx`:

```tsx
import React, { useRef, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import {
  COLOURS, INK, MAKE_FREE, PAPER, checkMirror, emptyMirror, givenCols,
  type Cell, type CellRef, type ColourName, type MirrorPuzzle,
} from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { colourKey } from '@/services/art/askText';
import type { TranslationKey } from '@/services/i18n';
import { ActionButton } from '@/components/music/ActionButton';
import { SolvedMark } from './SolvedMark';

const GAP = SPACE.xxs;

/**
 * Finish the mirror: the left half is given, the child paints the right half, then taps Check. A tap paints with the
 * chosen colour; a tap on a cell already that colour clears it. The grid is left-to-right whatever the language (the
 * picture is not mirrored by Arabic). The answer is `mirrorSolution`, derived in the curriculum package, never stored.
 */
export function MirrorToy({ puzzle, onSolved, onNew }: { puzzle: MirrorPuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const { width } = useWindowDimensions();
  const { w, h } = puzzle;
  const gc = givenCols(w);
  const [filled, setFilled] = useState<Cell[][]>(() => emptyMirror(puzzle));
  const [brush, setBrush] = useState<ColourName>(puzzle.colours[0]!);
  const [wrong, setWrong] = useState<CellRef[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);
  const cell = Math.max(44, Math.min(56, Math.floor((Math.min(width, 480) - 2 * SPACE.lg - 2 * SPACE.sm - (w - 1) * GAP) / w)));
  const nameOf = (c: Cell): string => (c === null ? t('artMakeEmpty') : t(colourKey(c) as TranslationKey));

  const paint = (row: number, col: number) => {
    if (solved) return;
    setWrong([]);
    setFilled(f => f.map((r, ri) => (ri !== row ? r : r.map((v, ci) => (ci !== col ? v : v === brush ? null : brush)))));
  };

  const check = () => {
    if (solved || doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    const bad = checkMirror(puzzle, filled);
    if (bad.length === 0) {
      doneRef.current = true;
      setSolved(true);
      setWrong([]);
      onSolved(next === 1);
    } else {
      setWrong(bad);
    }
  };

  const box = (fill: string, dashed: boolean) => ({
    width: cell,
    height: cell,
    borderRadius: RADIUS.sm,
    borderWidth: 2,
    borderStyle: dashed ? ('dashed' as const) : ('solid' as const),
    borderColor: INK,
    backgroundColor: fill,
  });

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('artMakeFix') : '';

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artMakeMirrorPrompt')}</Text>
      <View style={{ alignSelf: 'center', padding: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr', gap: GAP }}>
        {Array.from({ length: h }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: GAP }}>
            {Array.from({ length: w }, (_, c) => {
              if (c < gc) {
                const v = puzzle.given[r]![c]!;
                return (
                  <View key={c} accessible accessibilityLabel={t('artMakeCell', r + 1, c + 1, nameOf(v))} style={box(v ? COLOURS[v] : PAPER, false)} />
                );
              }
              const j = c - gc;
              const v = filled[r]![j]!;
              const isWrong = wrong.some(x => x.row === r && x.col === j);
              return (
                <Pressable
                  key={c}
                  onPress={() => paint(r, j)}
                  disabled={solved}
                  accessibilityRole="button"
                  accessibilityLabel={t('artMakeCell', r + 1, c + 1, nameOf(v))}
                  aria-disabled={solved}
                  style={box(v ? COLOURS[v] : MAKE_FREE, isWrong)}
                />
              );
            })}
          </View>
        ))}
        {/* The mirror line: between the halves when the width is even, through the centre column when it is odd. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: SPACE.sm, bottom: SPACE.sm, left: SPACE.sm + (w * cell + (w - 1) * GAP) / 2 - 1, width: 2, backgroundColor: INK, opacity: 0.45 }} />
        {solved ? <SolvedMark /> : null}
      </View>
      {puzzle.colours.length > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: SPACE.md }}>
          {puzzle.colours.map(c => (
            <Pressable
              key={c}
              onPress={() => setBrush(c)}
              accessibilityRole="button"
              accessibilityLabel={t(colourKey(c) as TranslationKey)}
              aria-selected={brush === c}
              style={{ width: 48, height: 48, borderRadius: RADIUS.pill, backgroundColor: COLOURS[c], borderWidth: brush === c ? 4 : 2, borderColor: brush === c ? colors.primary : colors.border }}
            />
          ))}
        </View>
      ) : null}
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

- [ ] **Step 2: Write the route**

Create `artifacts/mobile/app/curriculum/arts/make/[toy].tsx`:

```tsx
/**
 * One «make» toy: Finish the mirror or Continue the pattern. A fresh seed is dealt on open and on «New puzzle»; the
 * view is keyed by the seed, so a new puzzle starts clean. A solve is recorded once, in the device tally.
 */
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MAKE_TOYS, isMakeGrade, mirrorPuzzle } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useArtProgress } from '@/hooks/useArtProgress';
import { CornerFrame } from '@/components/corners/CornerFrame';
import { MirrorToy } from '@/components/art/MirrorToy';
import { SPACE } from '@/constants/theme';

const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);

export default function ArtMakeScreen() {
  const { toy, grade } = useLocalSearchParams<{ toy: string; grade: string }>();
  const colors = useColors();
  const { t } = useLanguage();
  const { ready, recordMake } = useArtProgress();
  const [seed, setSeed] = useState(newSeed);
  const toyId = MAKE_TOYS.find(x => x === toy);
  const g = Number(grade);
  const valid = toyId !== undefined && isMakeGrade(g);
  const mirror = useMemo(() => (valid && toyId === 'mirror' ? mirrorPuzzle(g, seed) : null), [valid, toyId, g, seed]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/curriculum/arts' as never));
  const title = toyId === 'pattern' ? t('artMakePatternTitle') : t('artMakeMirrorTitle');

  return (
    <CornerFrame title={valid ? title : t('artTitle')} subtitle={t('artTitle')} onBack={back}>
      <View style={{ padding: SPACE.lg, gap: SPACE.lg }}>
        {!valid ? (
          <Text style={{ color: colors.mutedForeground, textAlign: 'center' }}>{t('notFoundTitle')}</Text>
        ) : !ready ? (
          <ActivityIndicator color={colors.primary} />
        ) : mirror ? (
          <MirrorToy key={seed} puzzle={mirror} onSolved={firstTry => recordMake('mirror', firstTry)} onNew={() => setSeed(newSeed())} />
        ) : null}
      </View>
    </CornerFrame>
  );
}
```

- [ ] **Step 3: Typecheck, then run the app's guard tests**

```bash
cd /home/user/wt-art-make && pnpm run typecheck
cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts services/__tests__/designScale.test.ts services/__tests__/typeFloor.test.ts services/__tests__/iconSystem.test.ts
```
Expected: typecheck clean; the four guard suites PASS (the view uses no `palette`, only tokens, and no literal `Ionicons` size).

- [ ] **Step 4: Look at it in a browser (phone width, light, English)**

Start `pnpm run dev:mobile:web` (not with `CI=1`), open `/curriculum/arts/make/mirror?grade=1`, then `grade=2` and `grade=3`: the left half is given, a wrong Check rings cells with a dashed border, fixing and re-checking solves, and the check mark and «New puzzle» appear. Record what you actually looked at; Task 8 does the full matrix.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/art/MirrorToy.tsx "artifacts/mobile/app/curriculum/arts/make/[toy].tsx"
git diff --cached --stat
git commit -m "feat(art): the Finish-the-mirror toy and its route

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 6: The pattern toy view

**Files:**
- Create: `artifacts/mobile/components/art/PatternToy.tsx`
- Modify: `artifacts/mobile/app/curriculum/arts/make/[toy].tsx`

**Interfaces:**
- Consumes: `PatternPuzzle`, `Token`, `checkPattern`, `tokenKey`, `PAPER`, `INK` from `@workspace/curriculum/art`; `ArtFigure` (`{ figure: Figure; width: number }`); Task 4 keys; `SolvedMark`, `ActionButton`.
- Produces: `PatternToy({ puzzle, onSolved, onNew })` with the same contract as `MirrorToy` (`onSolved` once; `firstTry` = first Check was right).

- [ ] **Step 1: Write the view**

Create `artifacts/mobile/components/art/PatternToy.tsx`:

```tsx
import React, { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { INK, PAPER, checkPattern, tokenKey, type PatternPuzzle, type Token } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import { colourKey } from '@/services/art/askText';
import type { TranslationKey } from '@/services/i18n';
import { ActionButton } from '@/components/music/ActionButton';
import { ArtFigure } from './ArtFigure';
import { SolvedMark } from './SolvedMark';

const CELL = 48;
const SHAPE_KEY = { circle: 'artShapeCircle', square: 'artShapeSquare', triangle: 'artShapeTriangle', rectangle: 'artShapeSquare' } as const;

/**
 * Continue the pattern: a row of tokens with empty places at the end. The child taps a place, then a token from the
 * tray (or just taps tokens: they fill the next empty place), then Check. A tap on a filled place clears it. The row is
 * left-to-right whatever the language. The answer is `patternSolution`, derived, never stored.
 */
export function PatternToy({ puzzle, onSolved, onNew }: { puzzle: PatternPuzzle; onSolved: (firstTry: boolean) => void; onNew: () => void }) {
  const colors = useColors();
  const { t } = useLanguage();
  const [filled, setFilled] = useState<(Token | null)[]>(() => Array.from({ length: puzzle.blanks }, () => null));
  const [active, setActive] = useState(0);
  const [wrong, setWrong] = useState<number[]>([]);
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  const doneRef = useRef(false);

  const describe = (tok: Token | null): string =>
    tok === null ? t('artMakeEmpty') : t('artMakeToken', t(SHAPE_KEY[tok.shape] as TranslationKey), t(colourKey(tok.colour) as TranslationKey));

  const place = (tok: Token) => {
    if (solved) return;
    setWrong([]);
    const next = filled.map((v, i) => (i === active ? tok : v));
    setFilled(next);
    const nextEmpty = next.findIndex((v, i) => v === null && i !== active);
    setActive(nextEmpty === -1 ? active : nextEmpty);
  };

  const tapBlank = (i: number) => {
    if (solved) return;
    setWrong([]);
    setActive(i);
    if (filled[i] !== null) setFilled(f => f.map((v, j) => (j === i ? null : v)));
  };

  const check = () => {
    if (solved || doneRef.current) return;
    const next = attempts + 1;
    setAttempts(next);
    const bad = checkPattern(puzzle, filled);
    if (bad.length === 0) {
      doneRef.current = true;
      setSolved(true);
      setWrong([]);
      onSolved(next === 1);
    } else {
      setWrong(bad);
    }
  };

  const message = solved ? t('musicCorrect') : wrong.length > 0 ? t('artMakeFix') : '';

  return (
    <View style={{ gap: SPACE.lg }}>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, textAlign: 'center' }}>{t('artMakePatternPrompt')}</Text>
      <View style={{ alignSelf: 'center', maxWidth: 6 * CELL + 5 * SPACE.xxs + 2 * SPACE.sm, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.xxs, padding: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: PAPER, direction: 'ltr' }}>
        {puzzle.shown.map((tok, i) => (
          <View key={`s${i}`} accessible accessibilityLabel={describe(tok)}>
            <ArtFigure figure={{ kind: 'shape', token: tok }} width={CELL} />
          </View>
        ))}
        {filled.map((tok, i) => (
          <Pressable
            key={`b${i}`}
            onPress={() => tapBlank(i)}
            disabled={solved}
            accessibilityRole="button"
            accessibilityLabel={t('artMakeBlankN', i + 1, describe(tok))}
            aria-selected={!solved && active === i}
            aria-disabled={solved}
            style={{
              width: CELL,
              height: CELL,
              minWidth: 44,
              minHeight: 44,
              borderRadius: RADIUS.md,
              borderWidth: !solved && active === i ? 4 : 2,
              borderStyle: wrong.includes(i) ? 'dashed' : 'solid',
              borderColor: !solved && active === i ? colors.primary : INK,
              backgroundColor: PAPER,
              overflow: 'hidden',
            }}
          >
            {tok ? <ArtFigure figure={{ kind: 'shape', token: tok }} width={CELL - 4} /> : null}
          </Pressable>
        ))}
        {solved ? <SolvedMark /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.md }}>
        {puzzle.tray.map(tok => (
          <Pressable
            key={tokenKey(tok)}
            onPress={() => place(tok)}
            disabled={solved}
            accessibilityRole="button"
            accessibilityLabel={describe(tok)}
            aria-disabled={solved}
            style={{ minWidth: 44, minHeight: 44, padding: SPACE.xs, borderRadius: RADIUS.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card, opacity: solved ? 0.5 : 1 }}
          >
            <ArtFigure figure={{ kind: 'shape', token: tok }} width={CELL} />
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

- [ ] **Step 2: Add the pattern branch to the route**

In `artifacts/mobile/app/curriculum/arts/make/[toy].tsx`:
- change the curriculum import to `import { MAKE_TOYS, isMakeGrade, mirrorPuzzle, patternPuzzle } from '@workspace/curriculum/art';`
- import `PatternToy` after the `MirrorToy` import: `import { PatternToy } from '@/components/art/PatternToy';`
- add after the `mirror` memo:

```tsx
  const pattern = useMemo(() => (valid && toyId === 'pattern' ? patternPuzzle(g, seed) : null), [valid, toyId, g, seed]);
```

- add after the `mirror ? (...)` branch, before `: null}`:

```tsx
        ) : pattern ? (
          <PatternToy key={seed} puzzle={pattern} onSolved={firstTry => recordMake('pattern', firstTry)} onNew={() => setSeed(newSeed())} />
```

(so the chain reads `mirror ? … : pattern ? … : null`).

- [ ] **Step 3: Typecheck and the guard suites**

Run the Task 5 Step 3 commands again. Expected: clean and PASS.

- [ ] **Step 4: Look at it in a browser (phone width, light, English)**

Open `/curriculum/arts/make/pattern?grade=1`, `grade=2`, `grade=3`: the row shows two or more repeats with empty places at the end; tray tokens fill the active place and move on; a wrong Check dashes the wrong places; a right Check solves. Record what you actually looked at.

- [ ] **Step 5: Commit**

```bash
git add artifacts/mobile/components/art/PatternToy.tsx "artifacts/mobile/app/curriculum/arts/make/[toy].tsx"
git diff --cached --stat
git commit -m "feat(art): the Continue-the-pattern toy

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 7: The shelf, the what's-new entry, the route test and the status log

**Files:**
- Create: `artifacts/mobile/components/art/MakeShelf.tsx`
- Modify: `artifacts/mobile/components/art/ArtRoom.tsx`
- Modify: `artifacts/mobile/services/whatsNew.ts`
- Modify (test): `artifacts/mobile/services/__tests__/artRouteKinds.test.ts`
- Modify: `docs/status-log.md`

**Interfaces:**
- Consumes: `MAKE_TOYS`, `MakeToy` (Task 1); `MadeTally` (Task 3); keys from Task 4; `useArtProgress().progress.made`.
- Produces: `MakeShelf({ gradeNumber, made }: { gradeNumber: number; made: Record<MakeToy, MadeTally> })`.

- [ ] **Step 1: Write the failing test**

Append to `artifacts/mobile/services/__tests__/artRouteKinds.test.ts`:

```ts
const MAKE_ROUTE = join(MOBILE, 'app', 'curriculum', 'arts', 'make', '[toy].tsx');

test('the make route draws a view for every toy, and each view file exists', () => {
  assert.ok(existsSync(MAKE_ROUTE), 'app/curriculum/arts/make/[toy].tsx is missing');
  const make = readFileSync(MAKE_ROUTE, 'utf8');
  for (const toy of ['mirror', 'pattern']) {
    assert.ok(make.includes(`toyId === '${toy}'`), `the make route has no branch for ${toy}`);
  }
  const views = [...make.matchAll(/from '@\/components\/art\/([A-Za-z]+)'/g)].map((m) => m[1]!);
  assert.deepEqual(views.sort(), ['MirrorToy', 'PatternToy']);
  for (const name of views) assert.ok(existsSync(join(MOBILE, 'components', 'art', `${name}.tsx`)), `${name}.tsx is missing`);
});

test('the shelf links every toy to the make route with a grade', () => {
  const shelf = readFileSync(join(MOBILE, 'components', 'art', 'MakeShelf.tsx'), 'utf8');
  assert.ok(shelf.includes('/curriculum/arts/make/'), 'the shelf must push the make route');
  assert.ok(shelf.includes('MAKE_TOYS'), 'the shelf must list the toys from the curriculum package, not its own list');
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artRouteKinds.test.ts`
Expected: the shelf test FAILS (`MakeShelf.tsx` does not exist); the route test passes if Tasks 5–6 are in.

- [ ] **Step 3: Write the shelf and mount it**

Create `artifacts/mobile/components/art/MakeShelf.tsx`:

```tsx
import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MAKE_TOYS, type MakeToy } from '@workspace/curriculum/art';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { CornerGrid } from '@/components/corners/CornerGrid';
import { PressableScale } from '@/components/ui/PressableScale';
import { useSurface } from '@/components/ui/Surface';
import { RADIUS, SPACE, TYPE } from '@/constants/theme';
import type { MadeTally } from '@/services/art/progress';

const TITLE = { mirror: 'artMakeMirrorTitle', pattern: 'artMakePatternTitle' } as const;
const HINT = { mirror: 'artMakeMirrorHint', pattern: 'artMakePatternHint' } as const;
const ICON = { mirror: 'swap-horizontal-outline', pattern: 'shapes-outline' } as const;

function ToyCard({ toy, gradeNumber, tally }: { toy: MakeToy; gradeNumber: number; tally: MadeTally }) {
  const colors = useColors();
  const surface = useSurface();
  const { isRTL, t } = useLanguage();
  return (
    <PressableScale
      onPress={() => {
        Haptics.selectionAsync();
        router.push(`/curriculum/arts/make/${toy}?grade=${gradeNumber}` as never);
      }}
      accessibilityRole="button"
      style={[{ flexGrow: 1, alignItems: 'center', gap: SPACE.md, padding: SPACE.md, flexDirection: isRTL ? 'row-reverse' : 'row' }, surface]}
    >
      <View style={{ width: 44, height: 44, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary }}>
        <Ionicons name={ICON[toy]} size={24} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.body, textAlign: isRTL ? 'right' : 'left' }}>{t(TITLE[toy])}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, marginTop: SPACE.xxs, textAlign: isRTL ? 'right' : 'left' }}>
          {tally.solved > 0 ? t('artMakeTally', tally.solved, tally.firstTry) : t(HINT[toy])}
        </Text>
      </View>
      <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.mutedForeground} />
    </PressableScale>
  );
}

/** The «Make» shelf under the art lessons: the two toys, each with the solved tally for this device. */
export function MakeShelf({ gradeNumber, made }: { gradeNumber: number; made: Record<MakeToy, MadeTally> }) {
  const colors = useColors();
  const { t, isRTL } = useLanguage();
  return (
    <View>
      <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_700Bold', fontSize: TYPE.title, paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, textAlign: isRTL ? 'right' : 'left' }}>
        {t('artMakeShelf')}
      </Text>
      <CornerGrid>
        {MAKE_TOYS.map(toy => <ToyCard key={toy} toy={toy} gradeNumber={gradeNumber} tally={made[toy]} />)}
      </CornerGrid>
    </View>
  );
}
```

If `swap-horizontal-outline` or `shapes-outline` is not an Ionicons glyph in the installed version, pick the nearest valid outline names (`typecheck` fails on an invalid name); `iconSystem.test.ts` requires sizes on the scale (24 and 20 are).

In `artifacts/mobile/components/art/ArtRoom.tsx`: add `import { MakeShelf } from './MakeShelf';` and `import { emptyMade, ... }`: change the progress import to `import { artLessonStars, emptyMade } from '@/services/art/progress';`; then inside `<CornerFrame>` after `</CornerGrid>` add:

```tsx
      <MakeShelf gradeNumber={gradeNumber(gradeId)} made={ready ? progress.made : emptyMade()} />
```

(`gradeNumber` is the helper already defined at the top of this file.)

- [ ] **Step 4: The what's-new entry and the status-log section**

In `artifacts/mobile/services/whatsNew.ts`, insert directly above the `art-room` entry (newest first):

```ts
  {
    id: 'art-make',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '2026-12-27',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtMakeTitle',
    bodyKey: 'whatsNewArtMakeBody',
    route: '/curriculum/arts',
  },
```

At the TOP of `docs/status-log.md` (directly under the intro paragraph, above the newest section) add a section titled `## Art room slice 2: the «make» toys, Finish the mirror and Continue the pattern (2026-12-27)` in the log's existing style: **What** (two endless toys on a Make shelf, Grades 1–3, seeded generators in `lib/curriculum/src/art/make/`, answers derived, Check button with the 3/2/1 first-try rule feeding a «solved N · M on the first try» tally in the existing device store), **Verified** (only what Task 8 actually ran: test counts, the browser matrix and screenshots actually taken), **Not verified** (anything on a real phone; the Arabic read by a native speaker; desktop width if not looked at), **Known limits** (tally per device and account; seeded generators shown correct by property tests over 300 seeds, not proved for every seed; the Arabic strings are a first draft; no star line for toys; no teacher view). Fill the **Verified** section from Task 8's real results, not from this plan.

- [ ] **Step 5: Run the tests, then commit**

```bash
cd /home/user/wt-art-make/artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artRouteKinds.test.ts services/__tests__/whatsNew.test.ts services/__tests__/i18n.test.ts
cd /home/user/wt-art-make && pnpm run typecheck
git add artifacts/mobile/components/art/MakeShelf.tsx artifacts/mobile/components/art/ArtRoom.tsx artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/__tests__/artRouteKinds.test.ts docs/status-log.md
git diff --cached --stat
git commit -m "feat(art): the Make shelf, a what's-new entry and the status-log write-up

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

Expected: PASS and typecheck clean. (Write the status-log section after Task 8 if you prefer; the commit then comes last, but the section must exist before the PR is opened.)

---

### Task 8: Whole-branch verification

**Files:** none modified except fixes found here, and the status-log «Verified» lines.

- [ ] **Step 1: Everything CI runs for this change**

```bash
cd /home/user/wt-art-make && pnpm run typecheck
cd lib/curriculum && pnpm test 2>&1 | tail -6 && pnpm run verify 2>&1 | tail -4
cd ../../artifacts/mobile && pnpm test 2>&1 | tail -8
cd ../.. && git diff origin/main --stat -- artifacts/api-server lib/db | tail -2
git diff origin/main --stat | tail -20
```
Expected: typecheck clean; curriculum tests pass and `verify` reports the same pre-existing gap count as `main` (record it); the mobile suite prints nothing for minutes, then 0 fail; the api-server/db diff is empty; the diff lists only the files in this plan (no `Bin N -> M bytes`).

- [ ] **Step 2: Browser matrix with Playwright**

Serve the web app (`pnpm run dev:mobile:web`) and, with `playwright` from any directory, play both toys at Grades 1, 2 and 3 in: 390×844 light English, 390×844 dark Arabic, 390×844 light Arabic, 390×844 dark English, and 1280×800 light English. For each: first-try solve (paint or place the derived answer), wrong-then-right (leave one cell/place wrong, Check, see the dashed border, fix, Check), «New puzzle» deals a different puzzle, the hub shelf tally goes up after returning (solved N, M on the first try), and the console has 0 errors. In Arabic confirm the grid and row are NOT mirrored by RTL while the labels and buttons are. Screenshot at `deviceScaleFactor: 1`. Read the real values off the DOM (the tally text, the dashed `borderStyle`), do not assume them.

- [ ] **Step 3: Fix anything found, then record the truth**

A bug found here gets its own failing test first (curriculum or `services/__tests__`) where the logic is pure, then the fix, then a commit. Then fill the status-log «Verified» / «Not verified» lines with exactly what Steps 1–2 ran (counts, the matrix actually covered, what was not looked at, e.g. a real phone and desktop dark mode if skipped).

- [ ] **Step 4: Push and open a draft PR**

```bash
cd /home/user/wt-art-make && git fetch -q origin main && git merge origin/main   # if main moved; keep both sections of docs/status-log.md and services/whatsNew.ts, ours first
git push -u origin claude/art-make-toys
gh api repos/nizarabuahmad/iqraa/pulls -f title='feat(art): the make shelf, Finish the mirror and Continue the pattern' -f head='claude/art-make-toys' -f base='main' -F draft=true -f body="$(cat <<'EOF'
## What
Two endless «make» toys on a new Make shelf in the art room, Grades 1-3: Finish the mirror and Continue the pattern. Seeded generators in `lib/curriculum/src/art/make/`, answers derived and never stored, a Check button with the first-try rule, and a per-device solved tally in the existing art store.

Spec: `docs/superpowers/specs/2026-12-27-art-make-toys-design.md`. Plan: `docs/superpowers/plans/2026-12-27-art-make-toys.md`.

## Not in this PR
No schema, API, migration or native module (no `app.json` version bump). `artifacts/api-server` is unchanged.

## Verified / not verified
See the status-log section for exactly what ran. The Arabic strings are a first draft and need a native read before this is marked ready.

## What's new
Entry `art-make` added, dated 2026-12-27; re-date it if this merges on a later day.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv
EOF
)"
```

Then subscribe this session to the PR's activity. Do not mark it ready, merge it, or publish an OTA without the owner's explicit go-ahead.
