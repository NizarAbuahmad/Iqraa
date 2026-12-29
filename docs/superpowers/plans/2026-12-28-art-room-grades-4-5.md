# Art room Grades 4–5 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the eleven drawable Grade 4 and Grade 5 unit-1 art lessons (55 look-and-answer activities) to the art room, and make the pattern toy's letters differ by shape as well as colour.

**Architecture:** Eight new small figure kinds (`radial`, `road`, `strip`, `shadow`, `hatch`, `space`, `pair`, `rect`) and thirteen new asks join the existing figure spec and `matches` rules in `lib/curriculum/src/art/`; every key is derived from the figure, nothing is stored. The mobile app paints the new kinds in `figureLayout.ts`, words them in `askText` and the locales, and reuses the three existing activity views. The hub's chips already come from the lesson data.

**Tech Stack:** TypeScript, `node --test`, React Native / Expo Router, `react-native-svg` (through `ArtFigure`), Playwright for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-28-art-room-grades-4-5-design.md`

## Global Constraints

- No schema, API route, migration, native module or `app.json` `version` change. `git diff origin/main --stat -- artifacts/api-server lib/db` must be empty.
- Activities store **no answer**: a pick's answer is `answerIndex(ask, choices)`, a sort's is `binOf(rule, item)`. The one-right-answer test must pass for all 145 activities.
- Use only facts that hold everywhere; never ask what only the book decides (names of hatching types, which colours the book calls neutral). Keys are «consistent with the figure», not «checked against the book», and the status log says so.
- Corner code takes colours from `useColors()` and never imports `palette`; lesson-content colours (`COLOURS`, `PAPER`, `INK`, `SHADOW`, `MAKE_FREE`) come from the curriculum package. Only `TYPE`/`SPACE`/`RADIUS` tokens; targets ≥ 44 points; Ionicons sizes from the scale; no hand-written `shadowColor`.
- Complementary-pair choices print the colour names under the swatches. On other asks names stay off where they would give the answer away.
- No new `Celebrate` moment. Progress stays in the existing store (`@iqra_art_v1:<accountId>`) with `starsForAttempts` (3/2/1).
- Mobile tests live in `artifacts/mobile/services/__tests__/`, curriculum tests in `lib/curriculum/src/**/__tests__/`; files loaded by `node --test` import with explicit `.ts` extensions.
- No `sed -i` / `perl -pi` on source (Arabic and `${}` in files): use the Edit/Write tools. `git diff --stat` must show no `Bin N -> M bytes` for a text file.
- Product wording: never write "Iqraa" or "Iqra" in new copy; the Arabic brand is «إقرأ». (This change should not name the product.)
- `git add` named paths only, never `-A` or `.`; check `git diff --cached --stat`. Never push to `main`, never force-push.
- Every commit message ends with exactly these two lines after a blank line, and no model name appears anywhere else in commits, code or comments:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv`
- Work only in the worktree `/home/user/wt-art-g45` on branch `claude/art-grades-4-5`.

## File Structure

| Path (relative to the worktree) | Responsibility |
| --- | --- |
| `lib/curriculum/src/art/make/pattern.ts` (modify) | Each unit letter gets its own shape (Task 1). |
| `lib/curriculum/src/art/colours.ts` (modify) | `complementOf`, `SHADOW`. |
| `lib/curriculum/src/art/figure.ts` (modify) | The eight new figure kinds and their helper types. |
| `lib/curriculum/src/art/rules.ts` (modify) | New rules, asks, `matches` cases, the `value` sort rule. |
| `lib/curriculum/src/art/activityKit.ts` (new, Task 3) | Activity types, `Grade`, `L`, builders and figure shorthands shared by the activity files. |
| `lib/curriculum/src/art/activitiesG123.ts` (renamed from `activities.ts`) | The existing 90 activities, unchanged. |
| `lib/curriculum/src/art/activitiesG45.ts` (new) | The 55 new activities. |
| `lib/curriculum/src/art/activities.ts` (new content) | The combined list, lookups, `ART_LESSONS`. |
| `artifacts/mobile/services/art/figureLayout.ts` (modify) | Paints the new kinds. |
| `artifacts/mobile/services/art/askText.ts` (modify) | Words for the new asks and the `value` bins. |
| `artifacts/mobile/services/locales/{ar,en}.ts` (modify) | The strings. |
| `artifacts/mobile/components/art/PickFigureView.tsx` (modify) | Reference picture, captions, wide strips/pairs. |
| `artifacts/mobile/components/art/ArtRoom.tsx`, `PatternToy.tsx` (modify) | Shelf gating; rectangle label. |
| `artifacts/mobile/services/whatsNew.ts` (modify), `docs/status-log.md` (modify) | Write-ups. |
| tests | `makePattern.test.ts`, `artRules45.test.ts` (new), `art.test.ts` (modify), `artFigureLayout.test.ts`, `artAskText.test.ts`, `i18n.test.ts`, `artRouteKinds.test.ts` (modify). |

---

### Task 1: The pattern toy's letters differ by shape

**Files:**
- Modify: `lib/curriculum/src/art/make/pattern.ts`
- Modify: `lib/curriculum/src/art/__tests__/makePattern.test.ts`
- Modify: `artifacts/mobile/components/art/PatternToy.tsx`
- Modify: `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/locales/ar.ts`
- Modify: `artifacts/mobile/services/__tests__/i18n.test.ts`

**Interfaces:**
- Consumes: `shuffle`, `pick` from `./rng.ts`; `ShapeName` from `../figure.ts` (already imported in `pattern.ts`).
- Produces: `patternPuzzle` units whose distinct tokens all have distinct shapes (so `puzzle.tray` shapes are all different); string `artShapeRectangle`.

- [ ] **Step 0: Set up the worktree (once)**

```bash
cd /home/user/wt-art-g45 && pnpm install && pnpm exec tsc --build
git status --short   # expect nothing to add
```

- [ ] **Step 1: Write the failing test**

Append to `lib/curriculum/src/art/__tests__/makePattern.test.ts`:

```ts
test('each letter of a unit has its own shape as well as its own colour, so colour is never the only cue', () => {
  for (const g of GRADES) {
    for (const s of SEEDS) {
      const p = patternPuzzle(g, s);
      const shapes = p.tray.map((t) => t.shape);
      assert.equal(new Set(shapes).size, shapes.length, `grade ${g} seed ${s}: two letters share a shape (${shapes.join(',')})`);
      const colours = p.tray.map((t) => t.colour);
      assert.equal(new Set(colours).size, colours.length, `grade ${g} seed ${s}: two letters share a colour`);
    }
  }
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/art/__tests__/makePattern.test.ts`
Expected: FAIL on the new test (two letters share a shape on some seed).

- [ ] **Step 3: Implement**

In `lib/curriculum/src/art/make/pattern.ts` replace the `SHAPES` line with
`const SHAPES: readonly ShapeName[] = ['circle', 'square', 'triangle', 'rectangle'];`
and replace the line that builds `token` (the `new Map(letters.map(...))` using `pick(r, SHAPES)`) with:

```ts
    const shapes = shuffle(r, SHAPES).slice(0, letters.length);
    const token = new Map(letters.map((l, i) => [l, { shape: shapes[i]!, size: 2, colour: colours[i]! } as Token]));
```

(`pick` is still used for `code`, so its import stays; four shapes cover the longest unit, `ABCD`.)

In `artifacts/mobile/components/art/PatternToy.tsx` change `SHAPE_KEY` to
`const SHAPE_KEY = { circle: 'artShapeCircle', square: 'artShapeSquare', triangle: 'artShapeTriangle', rectangle: 'artShapeRectangle' } as const;`

In `artifacts/mobile/services/locales/en.ts` add after the `artShapeTriangle` line: `  artShapeRectangle: 'rectangle',` and in `ar.ts`: `  artShapeRectangle: 'مستطيل',`. In `artifacts/mobile/services/__tests__/i18n.test.ts` add `'artShapeRectangle'` to the `plain` key list of the make-toys test (next to `'artShapeTriangle'`).

- [ ] **Step 4: Run the tests**

```bash
cd /home/user/wt-art-g45/lib/curriculum && node --experimental-strip-types --test src/art/__tests__/makePattern.test.ts && pnpm test 2>&1 | grep -E "^# (tests|pass|fail)"
cd ../../artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/i18n.test.ts
cd ../.. && pnpm run typecheck
```
Expected: all PASS (the variety test of ≥100 distinct puzzles still holds), typecheck clean.

- [ ] **Step 5: Commit**

```bash
git add lib/curriculum/src/art/make/pattern.ts lib/curriculum/src/art/__tests__/makePattern.test.ts artifacts/mobile/components/art/PatternToy.tsx artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/__tests__/i18n.test.ts
git diff --cached --stat
git commit -m "fix(art): pattern letters differ by shape as well as colour

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 2: The new figure kinds, asks and rules, painted and worded

This is one task because adding a member to `Figure` or `Ask` makes the exhaustive `switch` in `figureLayout.ts` and `askText.ts` fail to typecheck, so rules, painting and words must land together. Do Parts A, B, C in order; commit once at the end.

**Files:**
- Modify: `lib/curriculum/src/art/colours.ts`, `figure.ts`, `rules.ts`
- Create (test): `lib/curriculum/src/art/__tests__/artRules45.test.ts`
- Modify: `artifacts/mobile/services/art/figureLayout.ts`, `artifacts/mobile/services/__tests__/artFigureLayout.test.ts`
- Modify: `artifacts/mobile/services/art/askText.ts`, `artifacts/mobile/services/__tests__/artAskText.test.ts`
- Modify: `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/locales/ar.ts`, `artifacts/mobile/services/__tests__/i18n.test.ts`

**Interfaces (produced, all re-exported from `@workspace/curriculum/art`):**
- `colours.ts`: `complementOf(c: ColourName): ColourName | null`; `SHADOW = '#9AA3B0'`.
- `figure.ts`: `type Side = 'left' | 'right'`; `type Spacing = 1 | 2 | 3`; `type HatchAngle = 0 | 45 | 90 | 135`; `type Copy = { token: Token; angle: number }`; `Figure` gains
  `{ kind: 'radial'; copies: readonly Copy[] }`, `{ kind: 'road'; converge: boolean }`,
  `{ kind: 'strip'; swatches: readonly { colour: ColourName; tone: Tone }[] }`,
  `{ kind: 'shadow'; token: Token; light: Side; height: 1 | 2 | 3; shadowSide: Side }`,
  `{ kind: 'hatch'; directions: readonly HatchAngle[]; spacing: Spacing }`,
  `{ kind: 'space'; points: readonly Point[]; colour: ColourName; filled: 'shape' | 'around' }`,
  `{ kind: 'pair'; a: ColourName; b: ColourName }`, `{ kind: 'rect'; w: number; h: number }`.
- `rules.ts`: `isRadial(copies)`, `isReceding(tokens)`, `isMonochrome(swatches)`, `shadowIsRight(light, side)`, `shadowLength(height)`, `hatchDarkness(directions, spacing)`, `hasDominant(tokens)`, `sameProportion(w, h, refW, refH)`; `Ask` gains
  `{ type: 'radial'; value: boolean }`, `{ type: 'radial-count'; n: number }`, `{ type: 'depth' }`, `{ type: 'receding' }`, `{ type: 'monochrome'; value: boolean }`, `{ type: 'shadow-side' }`, `{ type: 'shadow-length'; which: 'longest' | 'shortest' }`, `{ type: 'dominant'; value: boolean }`, `{ type: 'hatch'; directions: 'one' | 'two' }`, `{ type: 'hatch-dark'; which: 'darkest' | 'lightest' }`, `{ type: 'space'; which: 'positive' | 'negative' }`, `{ type: 'complementary'; value: boolean }`, `{ type: 'complement-of'; colour: ColourName }`, `{ type: 'proportion'; w: number; h: number }`; `SortRule` gains `{ type: 'value' }`.
- `askText`: `AskText = { key: string; colour?: ColourName; n?: number }`; `BIN_KEYS.value = ['artBinLight', 'artBinDark']`.
- Strings (both languages): see Part C.

#### Part A: the curriculum rules

- [ ] **Step 1: Write the failing test**

Create `lib/curriculum/src/art/__tests__/artRules45.test.ts`:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOUR_NAMES, complementOf } from '../colours.ts';
import type { Copy, Figure, Token } from '../figure.ts';
import { POLYS } from '../figure.ts';
import {
  answerIndex, binOf, hasDominant, hatchDarkness, isMonochrome, isRadial, isReceding, matches, sameProportion, shadowIsRight, shadowLength,
} from '../rules.ts';

const tk = (shape: Token['shape'], size: Token['size'], colour: Token['colour']): Token => ({ shape, size, colour });
const copies = (token: Token, ...angles: number[]): Copy[] => angles.map((angle) => ({ token, angle }));
const red = tk('circle', 2, 'red');

test('circular symmetry: equal copies at equal gaps, at least three, in any order and with any start', () => {
  assert.ok(isRadial(copies(red, 0, 60, 120, 180, 240, 300)));
  assert.ok(isRadial(copies(red, 45, 135, 225, 315)));
  assert.ok(isRadial(copies(red, 240, 0, 120)), 'order and start do not matter');
  assert.ok(!isRadial(copies(red, 0, 50, 120, 180, 240, 300)), 'one uneven gap');
  assert.ok(!isRadial(copies(red, 0, 180)), 'two copies are only a mirror');
  const odd = [...copies(red, 0, 90, 180), { token: tk('circle', 2, 'blue'), angle: 270 }];
  assert.ok(!isRadial(odd), 'one copy differs');
});

test('receding: the same shape getting smaller, never growing, ending smaller than it began', () => {
  const row = (...sizes: Token['size'][]) => sizes.map((s) => tk('circle', s, 'blue'));
  assert.ok(isReceding(row(3, 3, 2, 2, 1, 1)));
  assert.ok(isReceding(row(3, 2, 1)));
  assert.ok(!isReceding(row(1, 1, 2, 2, 3, 3)), 'growing is coming closer');
  assert.ok(!isReceding(row(2, 2, 2, 2, 2, 2)), 'all the same size');
  assert.ok(!isReceding(row(3, 1, 2, 1, 3, 1)), 'up and down');
  assert.ok(!isReceding([tk('circle', 3, 'blue'), tk('square', 2, 'blue'), tk('circle', 1, 'blue')]), 'a different shape is not the same object going away');
});

test('monochrome: one colour in at least two tones, at least three swatches', () => {
  assert.ok(isMonochrome([{ colour: 'blue', tone: 0 }, { colour: 'blue', tone: 2 }, { colour: 'blue', tone: 4 }]));
  assert.ok(!isMonochrome([{ colour: 'blue', tone: 0 }, { colour: 'blue', tone: 2 }, { colour: 'green', tone: 4 }]), 'one swatch of another colour');
  assert.ok(!isMonochrome([{ colour: 'red', tone: 2 }, { colour: 'red', tone: 2 }, { colour: 'red', tone: 2 }]), 'one tone only');
  assert.ok(!isMonochrome([{ colour: 'red', tone: 1 }, { colour: 'red', tone: 3 }]), 'two swatches are not a strip');
});

test('shadow: opposite the light, and lower light casts a longer shadow', () => {
  assert.ok(shadowIsRight('left', 'right') && shadowIsRight('right', 'left'));
  assert.ok(!shadowIsRight('left', 'left') && !shadowIsRight('right', 'right'));
  assert.ok(shadowLength(1) > shadowLength(2) && shadowLength(2) > shadowLength(3));
});

test('hatch darkness: more directions or tighter spacing is darker', () => {
  assert.ok(hatchDarkness([0, 90], 2) > hatchDarkness([0], 2));
  assert.ok(hatchDarkness([0], 1) > hatchDarkness([0], 3));
  assert.ok(hatchDarkness([0, 90], 3) > hatchDarkness([0], 3));
});

test('dominance: exactly one object differs from a group of identical ones', () => {
  const a = tk('circle', 2, 'blue');
  const b = tk('circle', 2, 'red');
  const c = tk('square', 2, 'blue');
  assert.ok(hasDominant([a, a, a, b, a, a]));
  assert.ok(hasDominant([a, a, a, a, a, c]));
  assert.ok(!hasDominant([a, a, a, a, a, a]), 'nothing stands out');
  assert.ok(!hasDominant([a, a, b, a, b, a]), 'two differ');
  assert.ok(!hasDominant([a, c, b, a, c, b]), 'a pattern');
  assert.ok(!hasDominant([a, b]), 'too few to stand out');
});

test('complements: red-green, blue-orange, yellow-purple, both ways; others have none', () => {
  const pairs: Array<[string, string]> = [['red', 'green'], ['blue', 'orange'], ['yellow', 'purple']];
  for (const [x, y] of pairs) {
    assert.equal(complementOf(x as never), y);
    assert.equal(complementOf(y as never), x);
  }
  assert.equal(complementOf('pink'), null);
  assert.equal(complementOf('brown'), null);
  for (const c of COLOUR_NAMES) {
    const d = complementOf(c);
    if (d) assert.equal(complementOf(d), c, `${c} -> ${d} must come back`);
  }
});

test('proportion: a scaled copy of the rectangle, not the rectangle itself, not a stretched one', () => {
  assert.ok(sameProportion(8, 4, 4, 2));
  assert.ok(sameProportion(2, 1, 4, 2));
  assert.ok(!sameProportion(4, 2, 4, 2), 'the same rectangle is not a scaled copy');
  assert.ok(!sameProportion(8, 6, 4, 2), 'stretched');
  assert.ok(!sameProportion(4, 4, 4, 2));
});

test('every new ask picks out exactly the figure it describes', () => {
  const radial = (n: number): Figure => ({ kind: 'radial', copies: copies(red, ...Array.from({ length: n }, (_, i) => (360 / n) * i)) });
  const lopsided: Figure = { kind: 'radial', copies: copies(red, 0, 40, 90, 200, 250, 320) };
  assert.equal(answerIndex({ type: 'radial', value: true }, [lopsided, radial(6)]), 1);
  assert.equal(answerIndex({ type: 'radial', value: false }, [radial(8), lopsided]), 1);
  assert.equal(answerIndex({ type: 'radial-count', n: 6 }, [radial(4), radial(6), radial(8)]), 1);
  assert.equal(answerIndex({ type: 'depth' }, [{ kind: 'road', converge: false }, { kind: 'road', converge: true }]), 1);

  const strip = (...s: Array<[Token['colour'], 0 | 1 | 2 | 3 | 4]>): Figure => ({ kind: 'strip', swatches: s.map(([colour, tone]) => ({ colour, tone })) });
  const mono = strip(['blue', 0], ['blue', 2], ['blue', 4]);
  const mixed = strip(['red', 2], ['blue', 2], ['green', 2]);
  assert.equal(answerIndex({ type: 'monochrome', value: true }, [mixed, mono]), 1);
  assert.equal(answerIndex({ type: 'monochrome', value: false }, [mono, mixed]), 1);

  const sh = (light: 'left' | 'right', height: 1 | 2 | 3, shadowSide: 'left' | 'right'): Figure => ({ kind: 'shadow', token: red, light, height, shadowSide });
  assert.equal(answerIndex({ type: 'shadow-side' }, [sh('left', 2, 'left'), sh('left', 2, 'right')]), 1);
  assert.equal(answerIndex({ type: 'shadow-length', which: 'longest' }, [sh('left', 3, 'right'), sh('left', 1, 'right'), sh('left', 2, 'right')]), 1);
  assert.equal(answerIndex({ type: 'shadow-length', which: 'shortest' }, [sh('left', 3, 'right'), sh('left', 1, 'right')]), 0);
  assert.equal(answerIndex({ type: 'shadow-length', which: 'longest' }, [sh('left', 2, 'right'), { kind: 'road', converge: true }]), -1, 'a non-shadow choice makes the ask unanswerable');

  const hatch = (spacing: 1 | 2 | 3, ...directions: Array<0 | 45 | 90 | 135>): Figure => ({ kind: 'hatch', directions, spacing });
  assert.equal(answerIndex({ type: 'hatch', directions: 'one' }, [hatch(2, 0, 90), hatch(2, 45)]), 1);
  assert.equal(answerIndex({ type: 'hatch', directions: 'two' }, [hatch(2, 135), hatch(2, 45, 135)]), 1);
  assert.equal(answerIndex({ type: 'hatch-dark', which: 'darkest' }, [hatch(3, 0), hatch(1, 0), hatch(2, 0)]), 1);
  assert.equal(answerIndex({ type: 'hatch-dark', which: 'lightest' }, [hatch(1, 0, 90), hatch(3, 0)]), 1);

  const space = (filled: 'shape' | 'around'): Figure => ({ kind: 'space', points: POLYS.house, colour: 'blue', filled });
  assert.equal(answerIndex({ type: 'space', which: 'positive' }, [space('around'), space('shape')]), 1);
  assert.equal(answerIndex({ type: 'space', which: 'negative' }, [space('shape'), space('around')]), 1);

  const pair = (a: Token['colour'], b: Token['colour']): Figure => ({ kind: 'pair', a, b });
  assert.equal(answerIndex({ type: 'complementary', value: true }, [pair('red', 'blue'), pair('green', 'red')]), 1);
  assert.equal(answerIndex({ type: 'complementary', value: false }, [pair('blue', 'orange'), pair('yellow', 'orange')]), 1);
  const swatch = (colour: Token['colour']): Figure => ({ kind: 'swatch', colour, tone: 2 });
  assert.equal(answerIndex({ type: 'complement-of', colour: 'red' }, [swatch('blue'), swatch('green'), swatch('yellow')]), 1);
  assert.equal(answerIndex({ type: 'complement-of', colour: 'pink' }, [swatch('blue'), swatch('green')]), -1, 'pink has no complement');

  const rect = (w: number, h: number): Figure => ({ kind: 'rect', w, h });
  assert.equal(answerIndex({ type: 'proportion', w: 4, h: 2 }, [rect(8, 6), rect(8, 4), rect(4, 4)]), 1);

  const a = tk('circle', 2, 'blue');
  const b = tk('circle', 2, 'red');
  const stand: Figure = { kind: 'row', tokens: [a, a, a, b, a, a] };
  const flat: Figure = { kind: 'row', tokens: [a, a, a, a, a, a] };
  assert.equal(answerIndex({ type: 'dominant', value: true }, [flat, stand]), 1);
  assert.equal(answerIndex({ type: 'dominant', value: false }, [stand, flat]), 1);
  const going = (...sizes: Token['size'][]): Figure => ({ kind: 'row', tokens: sizes.map((s) => tk('circle', s, 'blue')) });
  assert.equal(answerIndex({ type: 'receding' }, [going(1, 1, 2, 2, 3, 3), going(3, 3, 2, 2, 1, 1), going(2, 2, 2, 2, 2, 2)]), 1);
});

test('the value sort puts tones 0-1 in the light bin, 3-4 in the dark bin, and refuses the middle tone and non-swatches', () => {
  const sw = (tone: 0 | 1 | 2 | 3 | 4): Figure => ({ kind: 'swatch', colour: 'red', tone });
  assert.equal(binOf({ type: 'value' }, sw(0)), 0);
  assert.equal(binOf({ type: 'value' }, sw(1)), 0);
  assert.equal(binOf({ type: 'value' }, sw(2)), null);
  assert.equal(binOf({ type: 'value' }, sw(3)), 1);
  assert.equal(binOf({ type: 'value' }, sw(4)), 1);
  assert.equal(binOf({ type: 'value' }, { kind: 'shape', token: red }), null);
});

test('a new ask never matches a figure of a kind it is not about', () => {
  const road: Figure = { kind: 'road', converge: true };
  assert.ok(!matches({ type: 'radial', value: true }, road, [road]));
  assert.ok(!matches({ type: 'hatch', directions: 'one' }, road, [road]));
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/art/__tests__/artRules45.test.ts`
Expected: FAIL (`complementOf` is not exported).

- [ ] **Step 3: Implement the curriculum side**

In `lib/curriculum/src/art/colours.ts`, after the `temperature` line add:

```ts
/** The colour opposite on the wheel: red-green, blue-orange, yellow-purple. Pink and brown are not on the wheel. */
const COMPLEMENTS: Readonly<Partial<Record<ColourName, ColourName>>> = {
  red: 'green', green: 'red', blue: 'orange', orange: 'blue', yellow: 'purple', purple: 'yellow',
};
export const complementOf = (c: ColourName): ColourName | null => COMPLEMENTS[c] ?? null;
```

and at the end of the file add: `/** A cast shadow's grey, drawn under an object. */` newline `export const SHADOW = '#9AA3B0';`.

In `lib/curriculum/src/art/figure.ts`, after the `Point` type add:

```ts
export type Side = 'left' | 'right';
export type Spacing = 1 | 2 | 3;
/** The four line directions a hatched patch can use, in degrees. */
export type HatchAngle = 0 | 45 | 90 | 135;
/** One copy of a motif, `angle` in degrees clockwise from the top of the design. */
export type Copy = { token: Token; angle: number };
```

and extend the `Figure` union (keep the existing members, add before the closing `;`):

```ts
  /** Copies of a motif around a centre. */
  | { kind: 'radial'; copies: readonly Copy[] }
  /** Two lines going away: they meet at a vanishing point when `converge`, else stay parallel. */
  | { kind: 'road'; converge: boolean }
  /** A row of swatches. */
  | { kind: 'strip'; swatches: readonly { colour: ColourName; tone: Tone }[] }
  /** An object lit from `light`; `height` 1 is a low light, 3 a high one; the shadow falls on `shadowSide`. */
  | { kind: 'shadow'; token: Token; light: Side; height: 1 | 2 | 3; shadowSide: Side }
  /** A square patch of pencil lines in one or more directions; `spacing` 1 is tight, 3 is wide. */
  | { kind: 'hatch'; directions: readonly HatchAngle[]; spacing: Spacing }
  /** A silhouette with either the shape or the space around it coloured. */
  | { kind: 'space'; points: readonly Point[]; colour: ColourName; filled: 'shape' | 'around' }
  /** Two swatches side by side. */
  | { kind: 'pair'; a: ColourName; b: ColourName }
  /** A rectangle w × h in small whole units (1-10), drawn at 8 points per unit. */
  | { kind: 'rect'; w: number; h: number }
```

In `lib/curriculum/src/art/rules.ts`: extend the imports

```ts
import { PRIMARY, SECONDARY, complementOf, luminance, temperature, toneHex, type ColourName, type Tone } from './colours.ts';
import { figuresEqual, type Copy, type Figure, type HatchAngle, type Orientation, type Point, type ShapeName, type Side, type Spacing, type StrokeStyle, type Token } from './figure.ts';
```

then, after `isGradation`, add the rules:

```ts
const norm360 = (a: number): number => ((a % 360) + 360) % 360;

/** Three or more copies of one motif at equal angular gaps. */
export function isRadial(copies: readonly Copy[]): boolean {
  if (copies.length < 3) return false;
  const key = tokenKey(copies[0]!.token);
  if (!copies.every((c) => tokenKey(c.token) === key)) return false;
  const angles = copies.map((c) => norm360(c.angle)).sort((a, b) => a - b);
  const want = 360 / copies.length;
  return angles.every((a, i) => {
    const gap = i === angles.length - 1 ? angles[0]! + 360 - a : angles[i + 1]! - a;
    return Math.abs(gap - want) < 0.5;
  });
}

/** The same object getting smaller from the first to the last, never bigger on the way. */
export function isReceding(tokens: readonly Token[]): boolean {
  if (tokens.length < 3) return false;
  const first = tokens[0]!;
  if (!tokens.every((t) => t.shape === first.shape && t.colour === first.colour)) return false;
  return tokens.every((t, i) => i === 0 || t.size <= tokens[i - 1]!.size) && first.size > tokens[tokens.length - 1]!.size;
}

/** One colour in at least two tones, in a strip of at least three. */
export function isMonochrome(swatches: readonly { colour: ColourName; tone: Tone }[]): boolean {
  return swatches.length >= 3 && swatches.every((s) => s.colour === swatches[0]!.colour) && new Set(swatches.map((s) => s.tone)).size >= 2;
}

/** The shadow falls away from the light. */
export const shadowIsRight = (light: Side, shadowSide: Side): boolean => light !== shadowSide;
/** A lower light (height 1) casts a longer shadow. The order is the rule; no angles are computed. */
export const shadowLength = (height: 1 | 2 | 3): number => 4 - height;
/** More directions or tighter spacing is darker. */
export const hatchDarkness = (directions: readonly HatchAngle[], spacing: Spacing): number => directions.length * (4 - spacing);

/** Exactly one object differs from a group of at least two identical ones. */
export function hasDominant(tokens: readonly Token[]): boolean {
  if (tokens.length < 3) return false;
  const counts = new Map<string, number>();
  for (const t of tokens) counts.set(tokenKey(t), (counts.get(tokenKey(t)) ?? 0) + 1);
  if (counts.size !== 2) return false;
  const sizes = [...counts.values()].sort((a, b) => a - b);
  return sizes[0] === 1 && sizes[1]! >= 2;
}

/** A bigger or smaller copy of the rectangle: the same ratio, not the same size. */
export const sameProportion = (w: number, h: number, refW: number, refH: number): boolean => w * refH === h * refW && !(w === refW && h === refH);
```

Extend `Ask` with the fourteen members listed under Interfaces, and `SortRule` with `| { type: 'value' }`. Add the new cases to the `matches` switch (before its closing brace; each returns a boolean):

```ts
    case 'radial': return figure.kind === 'radial' && isRadial(figure.copies) === ask.value;
    case 'radial-count': return figure.kind === 'radial' && isRadial(figure.copies) && figure.copies.length === ask.n;
    case 'depth': return figure.kind === 'road' && figure.converge;
    case 'receding': return figure.kind === 'row' && isReceding(figure.tokens);
    case 'monochrome': return figure.kind === 'strip' && isMonochrome(figure.swatches) === ask.value;
    case 'shadow-side': return figure.kind === 'shadow' && shadowIsRight(figure.light, figure.shadowSide);
    case 'shadow-length': {
      if (figure.kind !== 'shadow') return false;
      const lens = all.map((f) => (f.kind === 'shadow' ? shadowLength(f.height) : NaN));
      if (lens.some(Number.isNaN)) return false;
      const target = ask.which === 'longest' ? Math.max(...lens) : Math.min(...lens);
      return shadowLength(figure.height) === target;
    }
    case 'dominant': return figure.kind === 'row' && hasDominant(figure.tokens) === ask.value;
    case 'hatch': return figure.kind === 'hatch' && (ask.directions === 'one' ? figure.directions.length === 1 : figure.directions.length >= 2);
    case 'hatch-dark': {
      if (figure.kind !== 'hatch') return false;
      const dark = all.map((f) => (f.kind === 'hatch' ? hatchDarkness(f.directions, f.spacing) : NaN));
      if (dark.some(Number.isNaN)) return false;
      const target = ask.which === 'darkest' ? Math.max(...dark) : Math.min(...dark);
      return hatchDarkness(figure.directions, figure.spacing) === target;
    }
    case 'space': return figure.kind === 'space' && figure.filled === (ask.which === 'positive' ? 'shape' : 'around');
    case 'complementary': return figure.kind === 'pair' && (complementOf(figure.a) === figure.b) === ask.value;
    case 'complement-of': return figure.kind === 'swatch' && figure.colour === complementOf(ask.colour);
    case 'proportion': return figure.kind === 'rect' && sameProportion(figure.w, figure.h, ask.w, ask.h);
```

and in `binOf`, add inside the `switch (rule.type)` (after the `primary-secondary` case):

```ts
    case 'value':
      return item.kind === 'swatch' ? (item.tone <= 1 ? 0 : item.tone >= 3 ? 1 : null) : null;
```

(`binOf` computes `const colour = colourOf(item)` first; that is fine for the new kinds, which `colourOf` maps to null.)

- [ ] **Step 4: Run the curriculum tests**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/art/__tests__/artRules45.test.ts && pnpm test 2>&1 | grep -E "^# (tests|pass|fail)"`
Expected: the new file passes; the whole suite passes (the existing art tests still pass, no activity uses the new kinds yet).

#### Part B: painting the new kinds (mobile)

- [ ] **Step 5: Write the failing layout tests**

Append to `artifacts/mobile/services/__tests__/artFigureLayout.test.ts` (extend its first import line with `SHADOW`, `PAPER`; the file already imports `COLOURS`, `INK`, `toneHex`, `Figure`):

```ts
const tokenOf = (shape: 'circle' | 'square' | 'triangle' | 'rectangle', size: 1 | 2 | 3, colour: 'red' | 'blue' | 'green' | 'yellow') => ({ shape, size, colour }) as const;
const SAMPLES: Figure[] = [
  { kind: 'radial', copies: [0, 60, 120, 180, 240, 300].map((angle) => ({ token: tokenOf('square', 3, 'red'), angle })) },
  { kind: 'radial', copies: [0, 45, 90, 135, 180, 225, 270, 315].map((angle) => ({ token: tokenOf('circle', 3, 'blue'), angle })) },
  { kind: 'road', converge: true },
  { kind: 'road', converge: false },
  { kind: 'strip', swatches: [{ colour: 'blue', tone: 0 }, { colour: 'blue', tone: 2 }, { colour: 'blue', tone: 4 }, { colour: 'red', tone: 2 }] },
  ...(['left', 'right'] as const).flatMap((light) => ([1, 2, 3] as const).flatMap((height) => (['circle', 'square', 'triangle', 'rectangle'] as const).map((shape): Figure => ({
    kind: 'shadow', token: tokenOf(shape, 2, 'green'), light, height, shadowSide: light === 'left' ? 'right' : 'left',
  })))),
  ...([1, 2, 3] as const).map((spacing): Figure => ({ kind: 'hatch', directions: [0, 45, 90, 135], spacing })),
  { kind: 'hatch', directions: [45], spacing: 1 },
  { kind: 'space', points: [[-0.8, 0.8], [0, -0.9], [0.8, 0.8]], colour: 'blue', filled: 'shape' },
  { kind: 'space', points: [[-0.8, 0.8], [0, -0.9], [0.8, 0.8]], colour: 'blue', filled: 'around' },
  { kind: 'pair', a: 'red', b: 'green' },
  { kind: 'rect', w: 10, h: 10 },
  { kind: 'rect', w: 1, h: 1 },
  { kind: 'rect', w: 10, h: 2 },
];

test('every new figure kind stays inside its box, stroke included', () => {
  for (const f of SAMPLES) {
    const { w, h, prims } = layoutFigure(f);
    assert.ok(prims.length >= 1, JSON.stringify(f));
    for (const p of prims) {
      const [x0, y0, x1, y1] = p.bbox;
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= w && y1 <= h, `${JSON.stringify(f)} paints outside ${w}×${h}: ${p.bbox.join(',')}`);
    }
  }
});

test('a road that converges draws lines that meet; parallel ones do not', () => {
  const lines = (converge: boolean) => layoutFigure({ kind: 'road', converge }).prims.filter((p) => p.strokeWidth > 3);
  const ends = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const [a, b] = lines(true).map((p) => ends(p.d));
  assert.deepEqual([a![2], a![3]], [b![2], b![3]], 'both lines end at the same point');
  const [c, d] = lines(false).map((p) => ends(p.d));
  assert.notEqual(c![2], d![2], 'parallel lines end at different x');
  assert.equal(c![0], c![2], 'a parallel line is straight up');
});

test('a lower light draws a longer shadow, on the side the figure names', () => {
  const widthOf = (height: 1 | 2 | 3, side: 'left' | 'right') => {
    const prims = layoutFigure({ kind: 'shadow', token: tokenOf('circle', 2, 'red'), light: side === 'right' ? 'left' : 'right', height, shadowSide: side }).prims;
    const grey = prims.find((p) => p.fill === SHADOW)!;
    return { w: grey.bbox[2] - grey.bbox[0], left: grey.bbox[0], right: grey.bbox[2] };
  };
  assert.ok(widthOf(1, 'right').w > widthOf(2, 'right').w && widthOf(2, 'right').w > widthOf(3, 'right').w);
  assert.ok(widthOf(2, 'right').right > 50 && widthOf(2, 'left').left < 50, 'the shadow falls to the named side of the object');
});

test('a patch with more directions or tighter spacing draws more line', () => {
  const length = (f: Figure) => layoutFigure(f).prims.find((p) => p.fill === 'none')!.d.split('M').length - 1;
  const h = (spacing: 1 | 2 | 3, ...directions: Array<0 | 45 | 90 | 135>): Figure => ({ kind: 'hatch', directions, spacing });
  assert.ok(length(h(2, 0, 90)) > length(h(2, 0)));
  assert.ok(length(h(1, 45)) > length(h(3, 45)));
  assert.ok(length(h(2, 135)) > 3 && length(h(2, 45)) > 3, 'diagonals are clipped into the patch but not lost');
});

test('the positive-space picture colours the shape, the negative-space picture colours the frame', () => {
  const pts = [[-0.8, 0.8], [0, -0.9], [0.8, 0.8]] as const;
  const shape = layoutFigure({ kind: 'space', points: pts, colour: 'blue', filled: 'shape' }).prims;
  const around = layoutFigure({ kind: 'space', points: pts, colour: 'blue', filled: 'around' }).prims;
  assert.equal(shape[0]!.fill, PAPER); assert.equal(shape[1]!.fill, COLOURS.blue);
  assert.equal(around[0]!.fill, COLOURS.blue); assert.equal(around[1]!.fill, PAPER);
});

test('a pair is two swatches in their colours; a rectangle keeps its ratio at eight points per unit', () => {
  const pair = layoutFigure({ kind: 'pair', a: 'red', b: 'green' }).prims;
  assert.deepEqual(pair.map((p) => p.fill), [COLOURS.red, COLOURS.green]);
  const box = layoutFigure({ kind: 'rect', w: 4, h: 2 }).prims[0]!.bbox;
  const big = layoutFigure({ kind: 'rect', w: 8, h: 4 }).prims[0]!.bbox;
  assert.ok(Math.abs((box[2] - box[0] - 3) / (box[3] - box[1] - 3) - 2) < 1e-9, '4 x 2 is twice as wide as tall');
  assert.ok(big[2] - big[0] > (box[2] - box[0]) * 1.9, 'the bigger copy is drawn bigger, so scaling is visible');
});
```

Add `PAPER` and `SHADOW` to the file's import from `@workspace/curriculum/art`.

- [ ] **Step 6: Run it to make sure it fails**

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artFigureLayout.test.ts`
Expected: FAIL (`layoutFigure` does not handle the new kinds; the switch falls through and returns `undefined`).

- [ ] **Step 7: Implement the layout**

In `artifacts/mobile/services/art/figureLayout.ts` extend the import to
`import { COLOURS, INK, PAPER, SHADOW, shadowLength, toneHex, type ColourName, type Figure, type HatchAngle, type Size, type StrokeStyle, type Token } from '@workspace/curriculum/art';`
and add, above `layoutFigure`:

```ts
type Seg = readonly [readonly [number, number], readonly [number, number]];

/** Pencil lines in one direction, clipped to the box, spaced `gap` apart (measured across the lines). */
function hatchSegments(angle: HatchAngle, gap: number, x0: number, y0: number, x1: number, y1: number): Seg[] {
  const out: Seg[] = [];
  if (angle === 0) {
    for (let y = y0 + gap / 2; y < y1; y += gap) out.push([[x0, y], [x1, y]]);
  } else if (angle === 90) {
    for (let x = x0 + gap / 2; x < x1; x += gap) out.push([[x, y0], [x, y1]]);
  } else if (angle === 45) {
    // "/" lines: x + y = c
    for (let c = x0 + y0 + gap; c < x1 + y1; c += gap * Math.SQRT2) {
      const a = Math.max(x0, c - y1), b = Math.min(x1, c - y0);
      if (b > a) out.push([[a, c - a], [b, c - b]]);
    }
  } else {
    // "\" lines: x - y = k
    for (let k = x0 - y1 + gap; k < x1 - y0; k += gap * Math.SQRT2) {
      const a = Math.max(x0, y0 + k), b = Math.min(x1, y1 + k);
      if (b > a) out.push([[a, a - k], [b, b - k]]);
    }
  }
  return out;
}

const HATCH_GAP: Record<1 | 2 | 3, number> = { 1: 6, 2: 10, 3: 16 };
const SHAPE_HEIGHT: Record<Token['shape'], number> = { circle: 1, square: 1, triangle: 0.9, rectangle: 0.5 };
const square = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
```

and add these cases to the `switch` in `layoutFigure` (before its closing brace):

```ts
    case 'radial': {
      // Copies sit on a ring of radius 30; the motif is drawn a little smaller than a lone shape.
      const prims = f.copies.map((c) => {
        const a = (c.angle * Math.PI) / 180;
        return tokenPrim(c.token, 50 + 30 * Math.sin(a), 50 - 30 * Math.cos(a), SIZE_UNIT[c.token.size] * 0.45);
      });
      return { w: 100, h: 100, prims };
    }
    case 'road': {
      const horizon: Prim = { d: 'M6 38 L94 38', fill: 'none', stroke: INK, strokeWidth: 2, bbox: [5, 37, 95, 39] };
      const sides: Array<Array<[number, number]>> = f.converge
        ? [[[14, 94], [50, 38]], [[86, 94], [50, 38]]]
        : [[[34, 94], [34, 38]], [[66, 94], [66, 38]]];
      return { w: 100, h: 100, prims: [horizon, ...sides.map((p): Prim => ({ d: pts(p, false), fill: 'none', stroke: INK, strokeWidth: 5, bbox: boxOf(p, 2.5) }))] };
    }
    case 'strip': {
      const cell = 120 / f.swatches.length;
      return {
        w: 120,
        h: 30,
        prims: f.swatches.map((s, i) => {
          const p = square(i * cell + 2, 3, (i + 1) * cell - 2, 27);
          return { d: pts(p, true), fill: toneHex(s.colour, s.tone), stroke: INK, strokeWidth: 2, bbox: boxOf(p, 1) };
        }),
      };
    }
    case 'shadow': {
      const dir = f.shadowSide === 'right' ? 1 : -1;
      const length = 14 * shadowLength(f.height);
      const ground: Prim = { d: 'M4 80 L96 80', fill: 'none', stroke: INK, strokeWidth: 2, bbox: [3, 79, 97, 81] };
      const cast = [[50, 80], [50 + dir * length, 80], [50 + dir * length, 90], [50, 90]] as Array<[number, number]>;
      const shadow: Prim = { d: pts(cast, true), fill: SHADOW, stroke: INK, strokeWidth: 2, bbox: boxOf(cast, 1) };
      const sun = tokenPrim({ shape: 'circle', size: 1, colour: 'yellow' }, f.light === 'left' ? 14 : 86, 56 - f.height * 14, 16);
      const object = tokenPrim(f.token, 50, 79 - (SHAPE_HEIGHT[f.token.shape] * 28) / 2, 28);
      return { w: 100, h: 100, prims: [ground, shadow, sun, object] };
    }
    case 'hatch': {
      const [x0, y0, x1, y1] = [14, 14, 86, 86];
      const gap = HATCH_GAP[f.spacing];
      const segs = f.directions.flatMap((a) => hatchSegments(a, gap, x0, y0, x1, y1));
      const frame: Prim = { d: pts(square(x0, y0, x1, y1), true), fill: PAPER, stroke: INK, strokeWidth: 3, bbox: [x0 - 1.5, y0 - 1.5, x1 + 1.5, y1 + 1.5] };
      const lines: Prim = { d: segs.map(([a, b]) => `M${f1(a[0])} ${f1(a[1])} L${f1(b[0])} ${f1(b[1])}`).join(' '), fill: 'none', stroke: INK, strokeWidth: 1.6, bbox: [x0 - 1, y0 - 1, x1 + 1, y1 + 1] };
      return { w: 100, h: 100, prims: [frame, lines] };
    }
    case 'space': {
      const frame = square(8, 8, 92, 92);
      const shape = f.points.map(([x, y]) => [50 + x * 36, 50 + y * 36] as [number, number]);
      const around = f.filled === 'around';
      return {
        w: 100,
        h: 100,
        prims: [
          { d: pts(frame, true), fill: around ? COLOURS[f.colour] : PAPER, stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(frame, OUTLINE / 2) },
          { d: pts(shape, true), fill: around ? PAPER : COLOURS[f.colour], stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(shape, OUTLINE / 2) },
        ],
      };
    }
    case 'pair': {
      const swatch = (x0: number, colour: ColourName): Prim => {
        const p = square(x0, 6, x0 + 52, 54);
        return { d: pts(p, true), fill: COLOURS[colour], stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) };
      };
      return { w: 120, h: 60, prims: [swatch(4, f.a), swatch(64, f.b)] };
    }
    case 'rect': {
      const w = f.w * 8, h = f.h * 8;
      const p = square(50 - w / 2, 50 - h / 2, 50 + w / 2, 50 + h / 2);
      return { w: 100, h: 100, prims: [{ d: pts(p, true), fill: COLOURS.blue, stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) }] };
    }
```

- [ ] **Step 8: Run the layout tests**

Run the Step 6 command again. Expected: PASS (the new tests and the existing ones). If the shadow `bbox` test for the leftmost/rightmost shadow reports an overflow, narrow `14 * shadowLength` to `13 *`, never widen the box.

#### Part C: the words

- [ ] **Step 9: Write the failing word tests**

In `artifacts/mobile/services/__tests__/artAskText.test.ts` replace the first test's colour assertion line and add a new test. Change
`assert.equal(colour !== undefined, a.ask.type === 'colour', ...)`
to
`assert.equal(colour !== undefined, a.ask.type === 'colour' || a.ask.type === 'complement-of', \`${a.id}: a colour is named only for a colour ask\`);`
and append:

```ts
import type { Ask, SortRule } from '@workspace/curriculum/art';

const NEW_ASKS: Ask[] = [
  { type: 'radial', value: true }, { type: 'radial', value: false }, { type: 'radial-count', n: 6 }, { type: 'depth' }, { type: 'receding' },
  { type: 'monochrome', value: true }, { type: 'monochrome', value: false }, { type: 'shadow-side' },
  { type: 'shadow-length', which: 'longest' }, { type: 'shadow-length', which: 'shortest' }, { type: 'dominant', value: true }, { type: 'dominant', value: false },
  { type: 'hatch', directions: 'one' }, { type: 'hatch', directions: 'two' }, { type: 'hatch-dark', which: 'darkest' }, { type: 'hatch-dark', which: 'lightest' },
  { type: 'space', which: 'positive' }, { type: 'space', which: 'negative' }, { type: 'complementary', value: true }, { type: 'complementary', value: false },
  { type: 'complement-of', colour: 'red' }, { type: 'proportion', w: 4, h: 2 },
];

test('every new ask has words in both languages, and the right argument', () => {
  const keys = new Set<string>();
  for (const ask of NEW_ASKS) {
    const { key, colour, n } = askText(ask);
    assert.ok(has(key), `${ask.type}: ${key} is missing from en or ar`);
    keys.add(key);
    assert.equal(colour !== undefined, ask.type === 'complement-of', ask.type);
    assert.equal(n !== undefined, ask.type === 'radial-count', ask.type);
  }
  assert.equal(keys.size, NEW_ASKS.length, 'two asks share a key');
  assert.equal(askText({ type: 'radial-count', n: 6 }).n, 6);
  const rule: SortRule = { type: 'value' };
  for (const k of BIN_KEYS[rule.type]) assert.ok(has(k), k);
});

test('the new strings that take arguments interpolate them', () => {
  const en = translations.en as Record<string, unknown>;
  const ar = translations.ar as Record<string, unknown>;
  assert.ok((en.artAskRadialCount as (n: number) => string)(6).includes('6'));
  assert.ok((ar.artAskRadialCount as (n: number) => string)(6).includes('6'));
  assert.ok((en.artAskComplementOf as (c: string) => string)('red').includes('red'));
  assert.ok((ar.artAskComplementOf as (c: string) => string)('أحمر').includes('أحمر'));
});
```

(Place the `import type` line with the file's other imports.) Also append to the `plain` key list of the make-toys test in `i18n.test.ts` nothing; the new keys are covered above.

- [ ] **Step 10: Run it to make sure it fails**

Run the artAskText test with the three `--import` flags (see Step 6) on `services/__tests__/artAskText.test.ts`.
Expected: FAIL (`askText` does not know the new asks).

- [ ] **Step 11: Implement the words**

In `artifacts/mobile/services/art/askText.ts` change `export type AskText = { key: string; colour?: ColourName };` to `export type AskText = { key: string; colour?: ColourName; n?: number };` and add these cases to the `switch` in `askText` (before its closing brace):

```ts
    case 'radial': return { key: ask.value ? 'artAskRadial' : 'artAskNotRadial' };
    case 'radial-count': return { key: 'artAskRadialCount', n: ask.n };
    case 'depth': return { key: 'artAskDepth' };
    case 'receding': return { key: 'artAskReceding' };
    case 'monochrome': return { key: ask.value ? 'artAskMono' : 'artAskNotMono' };
    case 'shadow-side': return { key: 'artAskShadowSide' };
    case 'shadow-length': return { key: ask.which === 'longest' ? 'artAskShadowLong' : 'artAskShadowShort' };
    case 'dominant': return { key: ask.value ? 'artAskDominant' : 'artAskNoDominant' };
    case 'hatch': return { key: ask.directions === 'one' ? 'artAskHatchOne' : 'artAskHatchTwo' };
    case 'hatch-dark': return { key: ask.which === 'darkest' ? 'artAskHatchDarkest' : 'artAskHatchLightest' };
    case 'space': return { key: ask.which === 'positive' ? 'artAskSpacePositive' : 'artAskSpaceNegative' };
    case 'complementary': return { key: ask.value ? 'artAskComplementary' : 'artAskNotComplementary' };
    case 'complement-of': return { key: 'artAskComplementOf', colour: ask.colour };
    case 'proportion': return { key: 'artAskProportion' };
```

and extend `BIN_KEYS`: `value: ['artBinLight', 'artBinDark'],`.

In `artifacts/mobile/services/locales/en.ts` add after the `artShapeRectangle` line (Task 1) :

```ts
  artAskRadial: 'Which design repeats the same shape evenly around the centre?',
  artAskNotRadial: 'Which design does NOT repeat the shape evenly around the centre?',
  artAskRadialCount: (n: number) => `Which design repeats the shape ${n} times?`,
  artAskDepth: 'In which picture do the lines seem to meet far away, giving a feeling of depth?',
  artAskReceding: 'Which row looks as if the shapes are going farther and farther away?',
  artAskMono: 'Which strip uses ONE colour in different tones?',
  artAskNotMono: 'Which strip is NOT one colour in different tones?',
  artAskShadowSide: 'In which picture is the shadow on the right side, away from the light?',
  artAskShadowLong: 'In which picture is the shadow the longest?',
  artAskShadowShort: 'In which picture is the shadow the shortest?',
  artAskDominant: 'In which row does one object stand out from the others?',
  artAskNoDominant: 'In which row does no single object stand out?',
  artAskHatchOne: 'Which patch has lines in ONE direction only?',
  artAskHatchTwo: 'Which patch has lines in TWO directions, crossing each other?',
  artAskHatchDarkest: 'Which patch looks the darkest?',
  artAskHatchLightest: 'Which patch looks the lightest?',
  artAskSpacePositive: 'In which picture is the shape itself coloured (the positive space)?',
  artAskSpaceNegative: 'In which picture is the space around the shape coloured (the negative space)?',
  artAskComplementary: 'Which pair is made of complementary colours, opposite each other on the colour wheel?',
  artAskNotComplementary: 'Which pair is NOT made of complementary colours?',
  artAskComplementOf: (colour: string) => `Which colour is the complement of ${colour}?`,
  artAskProportion: 'Which rectangle is a bigger or smaller copy of the first one, with the same proportions?',
  artReferenceLabel: 'The first rectangle',
  artBinLight: 'Light',
  artBinDark: 'Dark',
```

and in `ar.ts` at the same place:

```ts
  artAskRadial: 'أيّ التصاميم يكرّر الشكل نفسه بالتساوي حول المركز؟',
  artAskNotRadial: 'أيّ التصاميم لا يكرّر الشكل بالتساوي حول المركز؟',
  artAskRadialCount: (n: number) => `أيّ التصاميم يكرّر الشكل ${n} مرّات؟`,
  artAskDepth: 'في أيّ الصور تبدو الخطوط وكأنها تلتقي بعيدًا فتعطي إحساسًا بالعمق؟',
  artAskReceding: 'أيّ الصفوف تبدو أشكاله وكأنها تبتعد أكثر فأكثر؟',
  artAskMono: 'أيّ الشرائط يستخدم لونًا واحدًا بدرجات مختلفة؟',
  artAskNotMono: 'أيّ الشرائط ليس لونًا واحدًا بدرجات مختلفة؟',
  artAskShadowSide: 'في أيّ الصور يقع الظلّ في الجهة الصحيحة، بعيدًا عن الضوء؟',
  artAskShadowLong: 'في أيّ الصور يكون الظلّ الأطول؟',
  artAskShadowShort: 'في أيّ الصور يكون الظلّ الأقصر؟',
  artAskDominant: 'في أيّ الصفوف يبرز شيء واحد عن البقية؟',
  artAskNoDominant: 'في أيّ الصفوف لا يبرز شيء واحد عن البقية؟',
  artAskHatchOne: 'أيّ المربعات خطوطه في اتجاه واحد فقط؟',
  artAskHatchTwo: 'أيّ المربعات خطوطه في اتجاهين متقاطعين؟',
  artAskHatchDarkest: 'أيّ المربعات يبدو الأغمق؟',
  artAskHatchLightest: 'أيّ المربعات يبدو الأفتح؟',
  artAskSpacePositive: 'في أيّ الصور تُلوَّن الصورة نفسها (المساحة الإيجابية)؟',
  artAskSpaceNegative: 'في أيّ الصور يُلوَّن الفراغ حول الشكل (المساحة السلبية)؟',
  artAskComplementary: 'أيّ الأزواج ألوانه متكاملة، متقابلة في عجلة الألوان؟',
  artAskNotComplementary: 'أيّ الأزواج ألوانه غير متكاملة؟',
  artAskComplementOf: (colour: string) => `ما اللون المتكامل مع ${colour}؟`,
  artAskProportion: 'أيّ المستطيلات نسخة مكبّرة أو مصغّرة من الأول بالتناسب نفسه؟',
  artReferenceLabel: 'المستطيل الأول',
  artBinLight: 'فاتح',
  artBinDark: 'غامق',
```

(The Arabic is a first draft for a native read before the PR leaves draft. The test file `i18n.test.ts` needs no change: the key-parity of `en` and `ar` is already checked by its loops.)

- [ ] **Step 12: Run everything this task touched, then typecheck, then commit**

```bash
cd /home/user/wt-art-g45/artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artFigureLayout.test.ts services/__tests__/artAskText.test.ts services/__tests__/i18n.test.ts services/__tests__/cornerTheme.test.ts services/__tests__/designScale.test.ts services/__tests__/typeFloor.test.ts
cd ../../lib/curriculum && pnpm test 2>&1 | grep -E "^# (tests|pass|fail)"
cd ../.. && pnpm run typecheck
git add lib/curriculum/src/art/colours.ts lib/curriculum/src/art/figure.ts lib/curriculum/src/art/rules.ts lib/curriculum/src/art/__tests__/artRules45.test.ts artifacts/mobile/services/art/figureLayout.ts artifacts/mobile/services/art/askText.ts artifacts/mobile/services/__tests__/artFigureLayout.test.ts artifacts/mobile/services/__tests__/artAskText.test.ts artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts
git diff --cached --stat
git commit -m "feat(art): eight new figure kinds with their rules, painting and words

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```
Expected: everything PASSES and the typecheck is clean.

---

### Task 3: Split the activity file so Grades 4–5 can join it

A pure restructure: no activity changes, all existing tests stay green.

**Files:**
- Create: `lib/curriculum/src/art/activityKit.ts`
- Rename: `lib/curriculum/src/art/activities.ts` → `lib/curriculum/src/art/activitiesG123.ts` (`git mv`)
- Create: `lib/curriculum/src/art/activitiesG45.ts` (empty list for now)
- Create: `lib/curriculum/src/art/activities.ts` (new content)
- Modify: `lib/curriculum/src/art/__tests__/art.test.ts`

**Interfaces:**
- Produces from `activityKit.ts` (not re-exported from the package index except the types): `Base`, `PickFigureActivity`, `ColourMixActivity`, `SortActivity`, `ArtActivity`, `ArtActivityKind`, `Grade = 1 | 2 | 3 | 4 | 5`, `L(g: Grade, n: number): string`, and the builders/shorthands `line`, `shp`, `sw`, `poly`, `scene`, `ramp`, `tk`, `row`, `pick`, `mixing`, `sorting`, and the ask constants/helpers `HORIZONTAL`, `VERTICAL`, `NEAR`, `FAR`, `SYMMETRIC`, `NOT_SYMMETRIC`, `REPEATS`, `NO_REPEAT`, `DARKEST`, `LIGHTEST`, `GRADATION`, `ODD`, `colourAsk`, `shapeAsk`, `styleAsk`.
- Produces from `activities.ts` (the public surface, unchanged names): `ART_ACTIVITIES`, `activitiesForLesson`, `activityById`, `ArtLesson` (`gradeId` widened to `'grade-1' | … | 'grade-5'`), `ART_LESSONS`, and the activity types.
- Produces from `activitiesG123.ts`: `ART_ACTIVITIES_G123`; from `activitiesG45.ts`: `ART_ACTIVITIES_G45`.

- [ ] **Step 1: Move the file and carve out the kit**

```bash
cd /home/user/wt-art-g45/lib/curriculum/src/art
git mv activities.ts activitiesG123.ts
```

Create `activityKit.ts` by moving, verbatim, these parts out of `activitiesG123.ts` (read the file first; they are the blocks from the file's header comment to the end of `styleAsk`):
- the `import type` lines for colours, figure, rules (add `Side`, `Spacing` are NOT needed here);
- the types `Base`, `PickFigureActivity`, `ColourMixActivity`, `SortActivity`, `ArtActivity`, `ArtActivityKind`;
- `type Grade` and `L`;
- the figure shorthands `line`, `shp`, `sw`, `poly`, `scene`, `ramp`, `tk`, `row`;
- the builders `pick`, `mixing`, `sorting`;
- the ask constants `HORIZONTAL … ODD` and the helpers `colourAsk`, `shapeAsk`, `styleAsk`.

Keep in `activitiesG123.ts` only: the grade 1–3 token rows (`c`, `s`, `t`, `B`, `M`, `S1` and their comments) and the `ART_ACTIVITIES` array. In the kit: add `export` to every moved declaration, widen `type Grade = 1 | 2 | 3;` to `export type Grade = 1 | 2 | 3 | 4 | 5;`, and give it this header comment instead of the old one:

```ts
/**
 * What every art activity file shares: the activity types and the builders that make them. An activity names its lesson by
 * knowledge-base id, never by title, and stores NO answer: a pick-figure's answer is the one choice its ask matches
 * (`answerIndex`), a colour-mix's is `mix(a, b)`, a sort's is `binOf` for each item. `__tests__/art.test.ts` checks each
 * has exactly one right answer.
 */
```

- [ ] **Step 2: Rewrite the Grade 1–3 file's head and tail**

At the top of `activitiesG123.ts` the header comment becomes
`/** The art room's Grades 1–3 activities (see activityKit.ts for how an activity is built). In the order a student meets them: grade, then lesson. Five activities per lesson. */`
followed by imports from the kit (`import { … } from './activityKit.ts';` listing every name the array uses plus `type ArtActivity`) and `import type { Token } from './figure.ts';` (the token rows use it through `tk`). Rename the array: `export const ART_ACTIVITIES_G123: readonly ArtActivity[] = [` … and delete everything after the array (`activitiesForLesson`, `activityById`, `ArtLesson`, `ART_LESSONS`, they move to the new `activities.ts`).

- [ ] **Step 3: Create the empty Grades 4–5 list and the aggregator**

Create `activitiesG45.ts`:

```ts
/**
 * The art room's Grades 4–5 activities (docs/superpowers/specs/2026-12-28-art-room-grades-4-5-design.md): the drawable design-element
 * lessons of unit 1. Hand-written from what each lesson's learning outcomes say, using only facts that hold everywhere; a key here
 * means "consistent with the figure", not "checked against the book's own exercises".
 */
import type { ArtActivity } from './activityKit.ts';

export const ART_ACTIVITIES_G45: readonly ArtActivity[] = [];
```

Create the new `activities.ts`:

```ts
/**
 * The art room's activities, Grades 1–5, in the order a student meets them (grade, then lesson). Every activity names its
 * lesson by knowledge-base id and stores no answer (see activityKit.ts).
 */
import { ART_ACTIVITIES_G123 } from './activitiesG123.ts';
import { ART_ACTIVITIES_G45 } from './activitiesG45.ts';
import type { ArtActivity } from './activityKit.ts';

export type { ArtActivity, ArtActivityKind, ColourMixActivity, PickFigureActivity, SortActivity } from './activityKit.ts';

export const ART_ACTIVITIES: readonly ArtActivity[] = [...ART_ACTIVITIES_G123, ...ART_ACTIVITIES_G45];

export const activitiesForLesson = (lessonId: string): ArtActivity[] => ART_ACTIVITIES.filter(a => a.lessonId === lessonId);
export const activityById = (id: string): ArtActivity | undefined => ART_ACTIVITIES.find(a => a.id === id);

export type ArtLesson = { lessonId: string; gradeId: 'grade-1' | 'grade-2' | 'grade-3' | 'grade-4' | 'grade-5'; activityIds: string[] };

/** The lessons that have activities, in book order, each with its activity ids. */
export const ART_LESSONS: readonly ArtLesson[] = (() => {
  const order: string[] = [];
  for (const a of ART_ACTIVITIES) if (!order.includes(a.lessonId)) order.push(a.lessonId);
  return order.map(lessonId => ({
    lessonId,
    gradeId: `grade-${/^kbl-g(\d)-/.exec(lessonId)![1]}` as ArtLesson['gradeId'],
    activityIds: ART_ACTIVITIES.filter(a => a.lessonId === lessonId).map(a => a.id),
  }));
})();
```

`lib/curriculum/src/art/index.ts` keeps `export * from './activities.ts';` and must not export the kit's builders (their names clash with `make/rng.ts`'s `pick`). Check: `grep -n "activityKit" lib/curriculum/src/art/index.ts` prints nothing.

- [ ] **Step 4: Extend the existing test for Grades 4–5 catalogs, still at 18 lessons**

In `lib/curriculum/src/art/__tests__/art.test.ts` add the imports
`import { findG4CreativeArtsLessonByKbId } from '../../catalogs/g4CreativeArts.ts';`
`import { findG5CreativeArtsLessonByKbId } from '../../catalogs/g5CreativeArts.ts';`
extend `FIND` with `'grade-4': findG4CreativeArtsLessonByKbId, 'grade-5': findG5CreativeArtsLessonByKbId`, and rename the count test to be driven by a named constant so later tasks change one place:

```ts
const EXPECTED = { lessons: 18, activities: 90 } as const;

test('every lesson has five activities, contiguous in the list', () => {
  assert.equal(ART_LESSONS.length, EXPECTED.lessons);
  assert.equal(ART_ACTIVITIES.length, EXPECTED.activities);
  for (const lesson of ART_LESSONS) assert.equal(lesson.activityIds.length, 5, lesson.lessonId);
  assert.deepEqual(ART_LESSONS.flatMap(l => l.activityIds), ART_ACTIVITIES.map(a => a.id));
});
```

(replace the old `eighteen lessons …` test with this one).

- [ ] **Step 5: Run everything**

```bash
cd /home/user/wt-art-g45/lib/curriculum && pnpm test 2>&1 | grep -E "^# (tests|pass|fail)"
cd ../.. && pnpm run typecheck
cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artAskText.test.ts services/__tests__/artFigureLayout.test.ts services/__tests__/artRouteKinds.test.ts services/__tests__/artProgress.test.ts
git -C /home/user/wt-art-g45 diff --stat -M HEAD | tail -8
```
Expected: all green; the curriculum test count is unchanged (the same 90 activities, the same tests). `git diff --stat -M` shows `activities.ts => activitiesG123.ts` as a rename with modest edits, not a rewrite.

- [ ] **Step 6: Commit**

```bash
cd /home/user/wt-art-g45
git add lib/curriculum/src/art/activityKit.ts lib/curriculum/src/art/activitiesG123.ts lib/curriculum/src/art/activitiesG45.ts lib/curriculum/src/art/activities.ts lib/curriculum/src/art/__tests__/art.test.ts
git diff --cached --stat
git commit -m "refactor(art): split the activity file so Grades 4-5 can join it

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 4: The pick view shows a reference, captions and wide strips

**Files:**
- Modify: `artifacts/mobile/components/art/PickFigureView.tsx`
- Test: browser look in Task 8; the pure parts it calls are tested in Task 2 (a view that imports `react-native` cannot be loaded by `node --test`).

**Interfaces:**
- Consumes: `askText(ask)` → `{ key, colour?, n? }` (Task 2); `colourKey`; the new `Figure` kinds; string `artReferenceLabel` (Task 2); `ArtFigure`.
- Produces: `PickFigureView` that (a) prints `t(key, n)` for count asks, (b) shows a reference rectangle above the choices for `proportion` asks, (c) prints the colour names under `pair` choices and under swatch choices of a `complement-of` ask, (d) lays `strip` and `pair` choices out wide like rows and ramps.

- [ ] **Step 1: Edit the view**

In `artifacts/mobile/components/art/PickFigureView.tsx`:

1. Change the `wide` line to
`const wide = activity.choices.some(c => c.kind === 'row' || c.kind === 'ramp' || c.kind === 'strip' || c.kind === 'pair');`
2. Replace the prompt `<Text>` expression
`{text.colour ? t(text.key as TranslationKey, t(colourKey(text.colour) as TranslationKey)) : t(text.key as TranslationKey)}`
with
```tsx
        {text.colour
          ? t(text.key as TranslationKey, t(colourKey(text.colour) as TranslationKey))
          : text.n !== undefined
            ? t(text.key as TranslationKey, text.n)
            : t(text.key as TranslationKey)}
```
3. Directly after that prompt `<Text>` (before the choices `<View>`), add the reference block:

```tsx
      {activity.ask.type === 'proportion' ? (
        <View style={{ alignItems: 'center', gap: SPACE.xs }}>
          <ArtFigure figure={{ kind: 'rect', w: activity.ask.w, h: activity.ask.h }} width={NARROW} />
          <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption }}>{t('artReferenceLabel')}</Text>
        </View>
      ) : null}
```

4. Add a helper above the component:

```tsx
/** The words printed under a choice: a pair's two colours, and every swatch when the ask is about a colour's complement. */
function captionOf(figure: Figure, ask: Ask): ColourName[] {
  if (figure.kind === 'pair') return [figure.a, figure.b];
  if (ask.type === 'complement-of' && figure.kind === 'swatch') return [figure.colour];
  return [];
}
```
(import `type Ask, type ColourName, type Figure` from `@workspace/curriculum/art` alongside `answerIndex, type PickFigureActivity`.)

5. Inside each choice `Pressable`, after `<ArtFigure figure={figure} width={wide ? WIDE : NARROW} />` add:

```tsx
              {captionOf(figure, activity.ask).length > 0 ? (
                <Text style={{ color: colors.foreground, fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.caption, textAlign: 'center', paddingTop: SPACE.xs }}>
                  {captionOf(figure, activity.ask).map(c => t(colourKey(c) as TranslationKey)).join(' · ')}
                </Text>
              ) : null}
```

(`SPACE.xs` exists in `constants/theme.ts`. The reference text uses `colors.mutedForeground` like the rest of the room.)

- [ ] **Step 2: Typecheck and the guard suites**

```bash
cd /home/user/wt-art-g45 && pnpm run typecheck
cd artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/cornerTheme.test.ts services/__tests__/designScale.test.ts services/__tests__/typeFloor.test.ts services/__tests__/iconSystem.test.ts services/__tests__/artRouteKinds.test.ts
```
Expected: typecheck clean; all PASS.

- [ ] **Step 3: Commit**

```bash
cd /home/user/wt-art-g45
git add artifacts/mobile/components/art/PickFigureView.tsx
git diff --cached --stat
git commit -m "feat(art): the pick view shows a reference, captions and wide strips

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 5: Grade 4 activities (five lessons, 25 activities)

**Files:**
- Modify: `lib/curriculum/src/art/activitiesG45.ts`
- Modify: `lib/curriculum/src/art/__tests__/art.test.ts`

**Interfaces:**
- Consumes: the kit (`pick`, `sw`, `scene`, `row`, `tk`, `NEAR`, types) from `./activityKit.ts`; the new figure kinds and asks (Task 2).
- Produces: `ART_ACTIVITIES_G45` holding the Grade 4 activities (lessons 2–6, ids `g4-l<n>-pick-<i>`); Task 6 appends the Grade 5 ones to the same list.

- [ ] **Step 1: Update the expected counts first (the failing test)**

In `art.test.ts` change `const EXPECTED = { lessons: 18, activities: 90 } as const;` to `{ lessons: 23, activities: 115 }`, and append these content tests:

```ts
test('Grade 4 lessons 2-6 are the five drawable design-element lessons', () => {
  const g4 = ART_LESSONS.filter(l => l.gradeId === 'grade-4').map(l => l.lessonId);
  assert.deepEqual(g4, [2, 3, 4, 5, 6].map(n => `kbl-g4-arts-s1-nccd-u1_l${n}`));
});

test('a shadow-side activity offers shadows on both sides and the light on both sides', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'shadow-side') continue;
    assert.ok(a.choices.every(c => c.kind === 'shadow'), a.id);
  }
});

test('a strip has three to five swatches', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    for (const c of a.choices) if (c.kind === 'strip') assert.ok(c.swatches.length >= 3 && c.swatches.length <= 5, a.id);
  }
});
```

Run: `cd lib/curriculum && node --experimental-strip-types --test src/art/__tests__/art.test.ts`
Expected: FAIL (still 18 lessons).

- [ ] **Step 2: Write the Grade 4 activities**

Replace the body of `lib/curriculum/src/art/activitiesG45.ts` with the following (the `ART_ACTIVITIES_G45` array gets the Grade 5 entries in Task 6; leave the closing bracket where it is):

```ts
/**
 * The art room's Grades 4–5 activities (docs/superpowers/specs/2026-12-28-art-room-grades-4-5-design.md): the drawable design-element
 * lessons of unit 1. Hand-written from what each lesson's learning outcomes say, using only facts that hold everywhere; a key here
 * means "consistent with the figure", not "checked against the book's own exercises".
 */
import type { ColourName, Tone } from './colours.ts';
import type { Figure, Side, Token } from './figure.ts';
import { NEAR, pick, row, scene, tk, type ArtActivity } from './activityKit.ts';
import type { Ask } from './rules.ts';

// Asks, named once.
const RADIAL: Ask = { type: 'radial', value: true };
const NOT_RADIAL: Ask = { type: 'radial', value: false };
const radialCount = (n: number): Ask => ({ type: 'radial-count', n });
const DEPTH: Ask = { type: 'depth' };
const RECEDING: Ask = { type: 'receding' };
const MONO: Ask = { type: 'monochrome', value: true };
const NOT_MONO: Ask = { type: 'monochrome', value: false };
const SHADOW_SIDE: Ask = { type: 'shadow-side' };
const DOMINANT: Ask = { type: 'dominant', value: true };
const NO_DOMINANT: Ask = { type: 'dominant', value: false };

// Figures, named once.
const evenAngles = (n: number): number[] => Array.from({ length: n }, (_, i) => (360 / n) * i);
const radial = (token: Token, ...angles: number[]): Figure => ({ kind: 'radial', copies: angles.map(angle => ({ token, angle })) });
const radialEven = (token: Token, n: number): Figure => radial(token, ...evenAngles(n));
/** Evenly spaced copies, but the copy at `at` is a different token: not circular symmetry. */
const radialOneDifferent = (token: Token, other: Token, n: number, at: number): Figure => ({
  kind: 'radial',
  copies: evenAngles(n).map((angle, i) => ({ token: i === at ? other : token, angle })),
});
const road = (converge: boolean): Figure => ({ kind: 'road', converge });
const strip = (...swatches: Array<[ColourName, Tone]>): Figure => ({ kind: 'strip', swatches: swatches.map(([colour, tone]) => ({ colour, tone })) });
const tones = (colour: ColourName, ...ts: Tone[]): Figure => strip(...ts.map((t): [ColourName, Tone] => [colour, t]));
const shadow = (shape: Token['shape'], colour: ColourName, light: Side, height: 1 | 2 | 3, shadowSide: Side): Figure => ({
  kind: 'shadow', token: tk(shape, 2, colour), light, height, shadowSide,
});
/** Same shape and colour, sizes left to right: shrinking is going away. */
const going = (shape: Token['shape'], colour: ColourName, ...sizes: Array<1 | 2 | 3>): Figure => row(...sizes.map(s => tk(shape, s, colour)));
/** Five alike and one that differs at `at`. */
const standout = (base: Token, other: Token, at: number): Figure => row(...Array.from({ length: 6 }, (_, i) => (i === at ? other : base)));

const rc = tk('circle', 2, 'red');
const sq = tk('square', 2, 'blue');
const tg = tk('triangle', 2, 'green');
const bc = tk('circle', 2, 'blue');
const rcRed = tk('circle', 2, 'red');
const gs = tk('square', 2, 'green');

export const ART_ACTIVITIES_G45: readonly ArtActivity[] = [
  // Grade 4 — «التَّماثُلُ الدّائِرِيُّ»
  pick(4, 2, 1, RADIAL, radial(rc, 0, 40, 90, 200, 250, 320), radialEven(rc, 6)),
  pick(4, 2, 2, NOT_RADIAL, radial(tk('square', 2, 'blue'), 0, 30, 60, 200, 230, 260), radialEven(tk('square', 2, 'blue'), 8), radialEven(tk('square', 2, 'blue'), 4)),
  pick(4, 2, 3, radialCount(6), radialEven(tk('triangle', 2, 'green'), 4), radialEven(tk('triangle', 2, 'green'), 6), radialEven(tk('triangle', 2, 'green'), 8)),
  pick(4, 2, 4, radialCount(4), radialEven(tk('circle', 2, 'orange'), 6), radialEven(tk('circle', 2, 'orange'), 8), radialEven(tk('circle', 2, 'orange'), 4)),
  pick(4, 2, 5, RADIAL, radialEven(tk('circle', 2, 'purple'), 6), radialOneDifferent(tk('circle', 2, 'purple'), tk('circle', 2, 'yellow'), 6, 2)),
  // «فَنُّ المَنْظورِ»
  pick(4, 3, 1, DEPTH, road(false), road(true)),
  pick(4, 3, 2, DEPTH, road(true), road(false)),
  pick(4, 3, 3, RECEDING, going('circle', 'blue', 1, 1, 2, 2, 3, 3), going('circle', 'blue', 3, 3, 2, 2, 1, 1), going('circle', 'blue', 2, 2, 2, 2, 2, 2)),
  pick(4, 3, 4, NEAR, scene('circle', 'blue', 3, 0.85), scene('circle', 'blue', 1, 0.25)),
  pick(4, 3, 5, RECEDING, going('triangle', 'red', 3, 1, 2, 1, 3, 1), going('triangle', 'red', 1, 1, 1, 2, 3, 3), going('triangle', 'red', 3, 2, 2, 1, 1, 1)),
  // «الأَلْوانُ الأُحادِيَّةُ»
  pick(4, 4, 1, MONO, strip(['red', 2], ['blue', 2], ['green', 2], ['yellow', 2]), tones('blue', 0, 1, 2, 3, 4)),
  pick(4, 4, 2, NOT_MONO, tones('green', 0, 2, 3, 4), strip(['red', 1], ['blue', 1], ['orange', 1], ['purple', 1]), tones('red', 0, 1, 3, 4)),
  pick(4, 4, 3, MONO, tones('purple', 0, 1, 3, 4), strip(['green', 2], ['yellow', 2], ['red', 2], ['blue', 2]), strip(['orange', 1], ['blue', 3], ['green', 2], ['red', 4])),
  pick(4, 4, 4, NOT_MONO, strip(['blue', 0], ['blue', 1], ['orange', 2], ['blue', 3]), tones('orange', 0, 2, 3, 4)),
  pick(4, 4, 5, MONO, strip(['yellow', 2], ['purple', 2], ['blue', 2], ['red', 2]), tones('green', 1, 2, 3, 4), strip(['blue', 0], ['blue', 2], ['green', 3], ['blue', 4])),
  // «الظِّلُّ وَالنّورُ»
  pick(4, 5, 1, SHADOW_SIDE, shadow('circle', 'blue', 'left', 2, 'left'), shadow('circle', 'blue', 'left', 2, 'right')),
  pick(4, 5, 2, SHADOW_SIDE, shadow('square', 'red', 'right', 2, 'left'), shadow('square', 'red', 'right', 2, 'right')),
  pick(4, 5, 3, SHADOW_SIDE, shadow('triangle', 'green', 'left', 3, 'left'), shadow('triangle', 'green', 'right', 3, 'right'), shadow('triangle', 'green', 'left', 3, 'right')),
  pick(4, 5, 4, SHADOW_SIDE, shadow('circle', 'orange', 'right', 1, 'left'), shadow('circle', 'orange', 'right', 1, 'right')),
  pick(4, 5, 5, SHADOW_SIDE, shadow('square', 'purple', 'left', 2, 'left'), shadow('square', 'purple', 'right', 2, 'left'), shadow('square', 'purple', 'right', 2, 'right')),
  // «السِّيادَةُ في العَمَلِ الفَنِّيِّ»
  pick(4, 6, 1, DOMINANT, row(bc, bc, bc, bc, bc, bc), standout(bc, rcRed, 3)),
  pick(4, 6, 2, DOMINANT, row(bc, sq, bc, sq, bc, sq), standout(gs, tk('square', 3, 'green'), 4)),
  pick(4, 6, 3, NO_DOMINANT, standout(bc, tk('triangle', 2, 'blue'), 1), row(bc, sq, tg, bc, sq, tg)),
  pick(4, 6, 4, DOMINANT, row(bc, bc, rcRed, bc, rcRed, bc), row(bc, sq, tg, bc, sq, tg), standout(bc, tk('circle', 3, 'blue'), 2)),
  pick(4, 6, 5, NO_DOMINANT, row(gs, gs, tk('square', 3, 'green'), gs, gs, tk('square', 3, 'green')), standout(gs, tk('triangle', 2, 'green'), 0), standout(gs, tk('square', 2, 'orange'), 5)),
];
```

Then remove the unused constants `rc`… that the compiler flags (if `noUnusedLocals` objects, delete the unused ones: keep exactly those the array references).

- [ ] **Step 3: Run the tests**

Run: `cd lib/curriculum && node --experimental-strip-types --test src/art/__tests__/art.test.ts && pnpm test 2>&1 | grep -E "^# (tests|pass|fail)"`
Expected: PASS: 23 lessons, 115 activities, each with exactly one right answer; the existing "the answer is not always in the same place" test passes for every Grade 4 lesson (each lesson's five answers are not all in one slot; the table below is what the file encodes, check it if a test fails).

| Lesson | Answer slots (0-based) |
| --- | --- |
| 4-2 | 1, 0, 1, 2, 0 |
| 4-3 | 1, 0, 1, 0, 2 |
| 4-4 | 1, 1, 0, 0, 1 |
| 4-5 | 1, 0, 2, 0, 1 |
| 4-6 | 1, 1, 1, 2, 0 |

If a test reports two choices matching an ask (for example a "distractor" that also satisfies it), fix the choice, never the rule.

- [ ] **Step 4: Mobile checks over the new activities**

```bash
cd /home/user/wt-art-g45/artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artFigureLayout.test.ts services/__tests__/artAskText.test.ts services/__tests__/artRouteKinds.test.ts
cd ../.. && pnpm run typecheck
```
Expected: PASS (the layout bounds test and the ask-text test now run over every Grade 4 figure and ask).

- [ ] **Step 5: Commit**

```bash
cd /home/user/wt-art-g45
git add lib/curriculum/src/art/activitiesG45.ts lib/curriculum/src/art/__tests__/art.test.ts
git diff --cached --stat
git commit -m "feat(art): Grade 4 activities, five lessons of design elements

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 6: Grade 5 activities (six lessons, 30 activities)

**Files:**
- Modify: `lib/curriculum/src/art/activitiesG45.ts`
- Modify: `lib/curriculum/src/art/__tests__/art.test.ts`

**Interfaces:**
- Consumes: Task 5's `activitiesG45.ts` (its figure helpers and asks), the kit's `sw`, `ramp`, `sorting`, `DARKEST`, `LIGHTEST`, `GRADATION`, `poly` is NOT needed (the `space` helper reads `POLYS`).
- Produces: the full 55 new activities.

- [ ] **Step 1: Update the expected counts and add the content tests (failing)**

In `art.test.ts` change `EXPECTED` to `{ lessons: 29, activities: 145 }` and append:

```ts
test('Grade 5 lessons 1-6 are the six drawable design-element lessons', () => {
  const g5 = ART_LESSONS.filter(l => l.gradeId === 'grade-5').map(l => l.lessonId);
  assert.deepEqual(g5, [1, 2, 3, 4, 5, 6].map(n => `kbl-g5-arts-s1-nccd-u1_l${n}`));
});

test('a shadow-length activity offers only shadows that fall away from the light, so only the length differs', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'shadow-length') continue;
    for (const c of a.choices) {
      assert.equal(c.kind, 'shadow', a.id);
      if (c.kind === 'shadow') assert.notEqual(c.light, c.shadowSide, `${a.id}: a shadow on the lit side`);
    }
    const heights = a.choices.map(c => (c.kind === 'shadow' ? c.height : 0));
    assert.equal(new Set(heights).size, heights.length, `${a.id}: two choices have the same light height`);
  }
});

test('rectangles stay within ten units so they fit the drawing, and a proportion activity offers one scaled copy', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    for (const c of a.choices) if (c.kind === 'rect') assert.ok(c.w >= 1 && c.w <= 10 && c.h >= 1 && c.h <= 10, a.id);
    if (a.ask.type === 'proportion') {
      assert.ok(a.ask.w >= 1 && a.ask.w <= 10 && a.ask.h >= 1 && a.ask.h <= 10, `${a.id}: reference outside 1-10`);
      assert.ok(a.choices.every(c => c.kind === 'rect'), a.id);
    }
  }
});

test('a complement-of activity asks about a colour that has a complement and offers swatches', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'complement-of') continue;
    assert.ok(complementOf(a.ask.colour), `${a.id}: ${a.ask.colour} has no complement`);
    assert.ok(a.choices.every(c => c.kind === 'swatch'), a.id);
    assert.ok(!a.choices.some(c => c.kind === 'swatch' && c.colour === a.ask.colour), `${a.id}: the colour itself is offered`);
  }
});

test('hatch patches in one activity are told apart: no two have the same darkness unless the ask is about directions', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'hatch-dark') continue;
    const dark = a.choices.map(c => (c.kind === 'hatch' ? hatchDarkness(c.directions, c.spacing) : NaN));
    assert.equal(new Set(dark).size, dark.length, `${a.id}: two patches are equally dark`);
  }
});
```

Add `complementOf, hatchDarkness` to the file's import from `'../index.ts'`. Run the art test: expected FAIL (23 lessons, not 29).

- [ ] **Step 2: Write the Grade 5 activities**

In `lib/curriculum/src/art/activitiesG45.ts`:

(a) Extend the imports at the top:

```ts
import type { ColourName, Tone } from './colours.ts';
import { POLYS, type Figure, type HatchAngle, type Side, type Spacing, type Token } from './figure.ts';
import { DARKEST, GRADATION, LIGHTEST, NEAR, pick, ramp, row, scene, sorting, sw, tk, type ArtActivity } from './activityKit.ts';
import type { Ask } from './rules.ts';
```
(replacing the Task 5 import lines of the same modules).

(b) Add these asks and helpers after the Task 5 ones:

```ts
const HATCH_ONE: Ask = { type: 'hatch', directions: 'one' };
const HATCH_TWO: Ask = { type: 'hatch', directions: 'two' };
const HATCH_DARKEST: Ask = { type: 'hatch-dark', which: 'darkest' };
const HATCH_LIGHTEST: Ask = { type: 'hatch-dark', which: 'lightest' };
const POSITIVE: Ask = { type: 'space', which: 'positive' };
const NEGATIVE: Ask = { type: 'space', which: 'negative' };
const LONGEST: Ask = { type: 'shadow-length', which: 'longest' };
const SHORTEST: Ask = { type: 'shadow-length', which: 'shortest' };
const COMPLEMENTARY: Ask = { type: 'complementary', value: true };
const NOT_COMPLEMENTARY: Ask = { type: 'complementary', value: false };
const complementOfAsk = (colour: ColourName): Ask => ({ type: 'complement-of', colour });
const proportion = (w: number, h: number): Ask => ({ type: 'proportion', w, h });

const hatch = (spacing: Spacing, ...directions: HatchAngle[]): Figure => ({ kind: 'hatch', directions, spacing });
const space = (outline: keyof typeof POLYS, colour: ColourName, filled: 'shape' | 'around'): Figure => ({ kind: 'space', points: POLYS[outline], colour, filled });
/** A shadow that falls away from the light, so only its length differs between choices. */
const castAway = (shape: Token['shape'], colour: ColourName, light: Side, height: 1 | 2 | 3): Figure => ({
  kind: 'shadow', token: tk(shape, 2, colour), light, height, shadowSide: light === 'left' ? 'right' : 'left',
});
const pair = (a: ColourName, b: ColourName): Figure => ({ kind: 'pair', a, b });
const rect = (w: number, h: number): Figure => ({ kind: 'rect', w, h });
const swatch = (colour: ColourName, tone: Tone = 2): Figure => sw(colour, tone);
```

(c) Append these entries to the `ART_ACTIVITIES_G45` array (after the Grade 4 ones, before the closing `];`):

```ts
  // Grade 5 — «التَّهْشيرُ وَأَنْواعُهُ»
  pick(5, 1, 1, HATCH_ONE, hatch(2, 0, 90), hatch(2, 45)),
  pick(5, 1, 2, HATCH_TWO, hatch(2, 0, 90), hatch(2, 90)),
  pick(5, 1, 3, HATCH_ONE, hatch(2, 45, 135), hatch(2, 0, 90), hatch(2, 0)),
  pick(5, 1, 4, HATCH_DARKEST, hatch(3, 0), hatch(1, 0), hatch(2, 0)),
  pick(5, 1, 5, HATCH_LIGHTEST, hatch(1, 0, 90), hatch(3, 45), hatch(2, 45)),
  // «الفَراغُ (المِساحَةُ الإيجابِيَّةُ وَالمِساحَةُ السَّلْبِيَّةُ)»
  pick(5, 2, 1, POSITIVE, space('house', 'blue', 'around'), space('house', 'blue', 'shape')),
  pick(5, 2, 2, NEGATIVE, space('arrow', 'red', 'shape'), space('arrow', 'red', 'around')),
  pick(5, 2, 3, POSITIVE, space('diamond', 'purple', 'around'), space('house', 'purple', 'shape'), space('arrow', 'purple', 'around')),
  pick(5, 2, 4, NEGATIVE, space('house', 'green', 'shape'), space('tree', 'green', 'shape'), space('arrow', 'green', 'around')),
  pick(5, 2, 5, POSITIVE, space('tree', 'orange', 'shape'), space('tree', 'orange', 'around')),
  // «الظِّلُّ»
  pick(5, 3, 1, LONGEST, castAway('circle', 'red', 'left', 3), castAway('circle', 'red', 'left', 1)),
  pick(5, 3, 2, SHORTEST, castAway('square', 'blue', 'right', 3), castAway('square', 'blue', 'right', 1)),
  pick(5, 3, 3, LONGEST, castAway('triangle', 'green', 'left', 2), castAway('triangle', 'green', 'left', 3), castAway('triangle', 'green', 'left', 1)),
  pick(5, 3, 4, SHORTEST, castAway('circle', 'yellow', 'right', 2), castAway('circle', 'yellow', 'right', 1), castAway('circle', 'yellow', 'right', 3)),
  pick(5, 3, 5, LONGEST, castAway('square', 'purple', 'left', 1), castAway('square', 'purple', 'left', 2)),
  // «الأَلْوانُ المُتَكامِلَةُ»
  pick(5, 4, 1, COMPLEMENTARY, pair('red', 'blue'), pair('red', 'green')),
  pick(5, 4, 2, COMPLEMENTARY, pair('blue', 'orange'), pair('yellow', 'green')),
  pick(5, 4, 3, NOT_COMPLEMENTARY, pair('red', 'green'), pair('yellow', 'orange'), pair('purple', 'yellow')),
  pick(5, 4, 4, complementOfAsk('yellow'), swatch('blue'), swatch('purple'), swatch('orange')),
  pick(5, 4, 5, complementOfAsk('red'), swatch('green'), swatch('yellow'), swatch('blue')),
  // «القيمَةُ اللَّوْنِيَّةُ»
  pick(5, 5, 1, DARKEST, swatch('green', 2), swatch('green', 0), swatch('green', 4)),
  pick(5, 5, 2, LIGHTEST, swatch('orange', 0), swatch('orange', 4), swatch('orange', 2)),
  pick(5, 5, 3, GRADATION, ramp('purple', 0, 2, 1, 3), ramp('purple', 0, 1, 2, 3), ramp('purple', 3, 1, 2, 0)),
  sorting(5, 5, 4, { type: 'value' }, swatch('red', 0), swatch('red', 4), swatch('blue', 1), swatch('blue', 3)),
  sorting(5, 5, 5, { type: 'value' }, swatch('green', 3), swatch('green', 0), swatch('purple', 1), swatch('orange', 4), swatch('yellow', 0)),
  // «التَّناسُبُ الفَنِّيُّ»
  pick(5, 6, 1, proportion(4, 2), rect(8, 4), rect(8, 6), rect(4, 4)),
  pick(5, 6, 2, proportion(3, 3), rect(6, 3), rect(6, 6), rect(3, 6)),
  pick(5, 6, 3, proportion(6, 3), rect(3, 3), rect(2, 2), rect(2, 1)),
  pick(5, 6, 4, proportion(2, 4), rect(4, 6), rect(4, 8), rect(2, 2)),
  pick(5, 6, 5, proportion(5, 2), rect(10, 6), rect(8, 4), rect(10, 4)),
```

Check the answer slots (0-based) the file encodes, which the "not always in the same place" test relies on:

| Lesson | Answer slots |
| --- | --- |
| 5-1 | 1, 0, 2, 1, 1 |
| 5-2 | 1, 1, 1, 2, 0 |
| 5-3 | 1, 0, 2, 2, 0 |
| 5-4 | 1, 0, 1, 1, 0 |
| 5-5 | 2, 0, 1 (the three picks); the two sorts have no slot |
| 5-6 | 0, 1, 2, 1, 2 |

Remove any helper from Task 5 or from this task that the array no longer references.

- [ ] **Step 3: Run the tests**

```bash
cd /home/user/wt-art-g45/lib/curriculum && node --experimental-strip-types --test src/art/__tests__/art.test.ts && pnpm test 2>&1 | grep -E "^# (tests|pass|fail)" && pnpm run verify 2>&1 | tail -3
cd ../../artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artFigureLayout.test.ts services/__tests__/artAskText.test.ts services/__tests__/artRouteKinds.test.ts
cd ../.. && pnpm run typecheck
```
Expected: PASS: 29 lessons, 145 activities; `verify` reports 0 errors and the same gap count as `main`; layout bounds and ask-text over all 55 new activities pass. A "tone choices are far enough apart" failure on a colour-value pick means the tones are too close: widen them (never change the rule). If the `proportion` ask has two matching choices, change the choice.

- [ ] **Step 4: Commit**

```bash
cd /home/user/wt-art-g45
git add lib/curriculum/src/art/activitiesG45.ts lib/curriculum/src/art/__tests__/art.test.ts
git diff --cached --stat
git commit -m "feat(art): Grade 5 activities, six lessons of design elements

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```

---

### Task 7: The hub, the what's-new entry and the status log

**Files:**
- Modify: `artifacts/mobile/components/art/ArtRoom.tsx`
- Modify: `artifacts/mobile/services/locales/en.ts`, `artifacts/mobile/services/locales/ar.ts`
- Modify: `artifacts/mobile/services/whatsNew.ts`
- Modify: `artifacts/mobile/services/__tests__/artRouteKinds.test.ts`
- Modify: `docs/status-log.md`

**Interfaces:**
- Consumes: `isMakeGrade` from `@workspace/curriculum/art`; `ART_LESSONS` (now Grades 1–5); the existing `MakeShelf`.
- Produces: the shelf shown only for Grades 1–3; an updated grades note; the `art-grades-4-5` entry; a status-log section.

- [ ] **Step 1: Write the failing tests**

Append to `artifacts/mobile/services/__tests__/artRouteKinds.test.ts`:

```ts
test('the art hub shows the Make shelf only for grades that have toys', () => {
  const room = readFileSync(join(MOBILE, 'components', 'art', 'ArtRoom.tsx'), 'utf8');
  assert.ok(room.includes('isMakeGrade'), 'ArtRoom must gate the shelf on isMakeGrade, or Grades 4 and 5 link to a not-found page');
  assert.match(room, /isMakeGrade\(.*?\)\)\s*\?\s*<MakeShelf/s, 'the shelf is rendered under the gate');
});

test('the art room lists lessons for Grades 1 to 5', async () => {
  const { ART_LESSONS } = await import('@workspace/curriculum/art');
  assert.deepEqual([...new Set(ART_LESSONS.map(l => l.gradeId))].sort(), ['grade-1', 'grade-2', 'grade-3', 'grade-4', 'grade-5']);
});
```

Run (from `artifacts/mobile`): `node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artRouteKinds.test.ts`
Expected: the first new test FAILS (no gate yet).

- [ ] **Step 2: Gate the shelf and update the note**

In `artifacts/mobile/components/art/ArtRoom.tsx`: add `isMakeGrade` to the curriculum import (`import { ART_LESSONS, isMakeGrade, type ArtLesson } from '@workspace/curriculum/art';`) and replace the shelf line with

```tsx
      {isMakeGrade(gradeNumber(gradeId)) ? <MakeShelf gradeNumber={gradeNumber(gradeId)} made={ready ? progress.made : emptyMade()} /> : null}
```

In both locale files replace the whole `artGradesNote` line (read it first; it names Grades 1–3) with:

- `en.ts`: `  artGradesNote: 'Lessons are available for Grades 1 to 5 for now; more grades are coming.',`
- `ar.ts`: `  artGradesNote: 'الدروس المتاحة الآن للصفوف من الأول إلى الخامس، وستُضاف بقية الصفوف تباعًا.',`

Add the what's-new strings next to the other `whatsNewArt…` keys:

- `en.ts`: `  whatsNewArtGrades45Title: 'The Art Room now covers Grades 4 and 5',` and `  whatsNewArtGrades45Body: 'Eleven new lessons: circular symmetry, perspective, one-colour palettes, light and shadow, hatching, positive and negative space, complementary colours, colour value and proportion.',`
- `ar.ts`: `  whatsNewArtGrades45Title: 'غرفة الفن للصفين الرابع والخامس',` and `  whatsNewArtGrades45Body: 'أحد عشر درسًا جديدًا: التماثل الدائري، والمنظور، والألوان الأحادية، والظل والنور، والتهشير، والمساحتان الإيجابية والسلبية، والألوان المتكاملة، والقيمة اللونية، والتناسب.',`

In `artifacts/mobile/services/whatsNew.ts` insert a new entry at the **top** of the `WHATS_NEW` list (the list is newest first; `whatsNew.test.ts` checks the order). Use today's date (`date -u +%F`) and the same shape as the `art-make` entry:

```ts
  {
    id: 'art-grades-4-5',
    // The day it merges: re-date it if the PR lands on a later day (a future date stays hidden until it comes).
    date: '<today, YYYY-MM-DD>',
    roles: ['teacher', 'student'],
    titleKey: 'whatsNewArtGrades45Title',
    bodyKey: 'whatsNewArtGrades45Body',
    route: '/curriculum/arts',
  },
```
(Replace `<today, YYYY-MM-DD>` with the real date. If an existing entry is dated later than today, put the new one directly above the first entry that is not newer.)

- [ ] **Step 3: The status-log section**

At the TOP of `docs/status-log.md`, directly under the intro paragraph and above the newest section, add a section titled `## Art room slice 3: Grades 4–5 design elements — <today>` in the log's existing style. It states: **What** (eleven lessons, 55 activities, eight new figure kinds and thirteen new asks with derived keys, the pattern toy's letters now differ by shape, the Make shelf hidden on Grades 4–5); **Verified** (only what Tasks 1–7 ran, with the real counts you saw: curriculum suite, the art test counts 29 lessons / 145 activities, `verify`, typecheck, the mobile guard suites); **Not verified** (the real routes and the browser matrix, dark mode, Arabic/RTL, a phone — Task 8 updates the section); **Known limits** (keys «consistent with the figure», not checked against the book, whose pages are not in the repo, and nothing the book alone decides is asked; Arabic ask strings are a first draft for a native read; colour lessons depend on hue by nature and only complementary pairs carry colour names; device-only progress). No placeholders.

- [ ] **Step 4: Run the tests, typecheck, commit**

```bash
cd /home/user/wt-art-g45/artifacts/mobile && node --import ./scripts/registerTestAlias.mjs --import ./scripts/preloadAppHelp.mjs --import ./scripts/preloadNoMockLatency.mjs --experimental-strip-types --test services/__tests__/artRouteKinds.test.ts services/__tests__/whatsNew.test.ts services/__tests__/i18n.test.ts services/__tests__/cornerTheme.test.ts services/__tests__/designScale.test.ts services/__tests__/typeFloor.test.ts services/__tests__/iconSystem.test.ts
cd ../.. && pnpm run typecheck
git add artifacts/mobile/components/art/ArtRoom.tsx artifacts/mobile/services/locales/en.ts artifacts/mobile/services/locales/ar.ts artifacts/mobile/services/whatsNew.ts artifacts/mobile/services/__tests__/artRouteKinds.test.ts docs/status-log.md
git diff --cached --stat
git commit -m "feat(art): the hub for Grades 4-5, a what's-new entry and the status-log write-up

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Vikuhadh5drdWPNcH4Mowv"
```
Expected: PASS and typecheck clean.

---

### Task 8: Whole-branch verification in a real browser

**Files:** none modified except fixes found here (each with its own failing test first where the logic is pure) and the status-log «Verified» lines.

- [ ] **Step 1: Everything CI runs for this change**

```bash
cd /home/user/wt-art-g45 && pnpm run typecheck
cd lib/curriculum && pnpm test 2>&1 | grep -E "^# (tests|pass|fail)" && pnpm run verify 2>&1 | tail -3
cd ../../artifacts/mobile && pnpm test 2>&1 | grep -E "^# (tests|pass|fail|skipped)"
cd ../.. && git diff origin/main --stat -- artifacts/api-server lib/db | tail -2
git diff origin/main --stat | tail -30
```
Expected: typecheck clean; curriculum tests pass and `verify` shows 0 errors with the same gap count as `main` (record it); the mobile suite prints nothing for minutes, then 0 fail; the api-server/db diff is empty; the diff lists only this plan's files and no `Bin N -> M bytes`.

- [ ] **Step 2: Browser matrix with Playwright**

Run the web app (`MOBILE_PORT=8399 pnpm run dev:mobile:web`, not with `CI=1`, never read a `.env`). Get past the login wall the way the previous slices did: plant the demo teacher account of `e2e/fixtures/demoApi.mjs` in `localStorage` (see `e2e/` helpers for the intro-skip and language keys) and answer every `/api/**` request with an empty stub through Playwright route interception. Write the driver in the scratchpad, not in the repo; screenshots at deviceScaleFactor 1.

The driver must derive each answer from the curriculum package (run under `node --experimental-strip-types`): for every activity of the 11 new lessons (`activitiesForLesson` for `kbl-g4-arts-s1-nccd-u1_l2…6`, `kbl-g5-arts-s1-nccd-u1_l1…6`), at `/curriculum/arts/art/<lessonId>`: a pick → click the choice buttons (labelled «Picture N» / «الصورة N») at `answerIndex(ask, choices)`; a sort → click the bin button `binOf` says for each item. For each activity do (a) a wrong-first then right run and (b) a first-try run, and read the live text («Try again» / «Well done!»), `aria-disabled` on the wrong choice, and the stored stars (`@iqra_art_v1:<accountId>`: 2 after wrong-first, 3 first-try). Configurations: 390×844 light English, 390 dark Arabic, 390 light Arabic, 390 dark English, 1280×800 light English. Also check:

- the hub: Grade 4 and Grade 5 chips exist with real Arabic and English grade names; the lesson cards read «5 activities · 0 of 15 stars» and their real lesson titles; **the Make shelf is absent on Grade 4 and 5 and present on Grades 1–3**; the grades note names Grades 1 to 5;
- one rendering of each new figure kind looked at (read the screenshot) in light and dark: radial, road, strip, shadow (both sides, all heights), hatch (all four directions, all spacings), space (both fills), pair with its colour names, rect with its reference above the choices, the value sort's bins;
- the complementary-pair choices show the colour names; other asks show none;
- 320×640 for one wide choice set (strip and pair): no horizontal overflow (measure `scrollWidth` vs `clientWidth`);
- 0 console errors in every run; list any warning that names the new files.

Do not claim a configuration passed unless you drove it; record each configuration and result in a table.

- [ ] **Step 3: Fix anything found, then record the truth**

A real defect gets its own failing test first where the logic is pure (curriculum or `services/__tests__`), then the fix, then a commit. Then update the status-log «Verified» and «Not verified» text with exactly what Steps 1–2 ran (counts, the configurations actually driven, what was not looked at: a real phone, a screen reader, a native read of the Arabic). Commit only `docs/status-log.md` with the message `docs(art): record the Grades 4-5 verification in the status log` and the two trailer lines.

(The push and the draft PR are done by the controller after the final review; do not push.)
