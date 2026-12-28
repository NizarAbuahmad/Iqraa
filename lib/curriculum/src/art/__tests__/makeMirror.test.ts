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
