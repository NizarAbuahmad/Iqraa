import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ambiguous, checkPattern, patternPuzzle, patternSolution, tokenKey } from '../make/pattern.ts';

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 6007 + 3);
const GRADES = [1, 2, 3] as const;
const UNIT_LENGTHS = { 1: [2], 2: [2, 3], 3: [3, 4] } as const;
const BLANKS = { 1: [2, 3], 2: [2, 4], 3: [3, 5] } as const;

const tok = (colour: 'red' | 'blue' | 'green') => ({ shape: 'circle' as const, size: 2 as const, colour });
const A = tok('red');
const B = tok('blue');
const C = tok('green');

test('the uniqueness guard fires on a period that would continue the row differently, and only then', () => {
  // Period 2 explains A,B,A,B, but would continue it A,B, not A,C.
  assert.equal(ambiguous([A, B, A, B], [A, C]), true);
  // Period 2 explains the row and agrees with the continuation.
  assert.equal(ambiguous([A, B, A, B], [A, B]), false);
  // Only the full period 3 explains A,B,C,A,B,C; period 1 and 2 do not fit.
  assert.equal(ambiguous([A, B, C, A, B, C], [A, B]), false);
});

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
