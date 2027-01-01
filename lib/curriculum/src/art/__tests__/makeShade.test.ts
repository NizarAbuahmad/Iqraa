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
