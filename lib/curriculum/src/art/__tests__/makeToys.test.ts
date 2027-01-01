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
