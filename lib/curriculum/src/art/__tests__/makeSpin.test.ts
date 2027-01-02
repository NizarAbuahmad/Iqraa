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
