import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calibrationOffset, scoreTaps, starsFor, starsForAttempts, toleranceFor } from '../music/taps.ts';

test('scoreTaps: exact, early, late, extra and missed', () => {
  const expected = [0, 500, 1000, 1500];
  assert.deepEqual(scoreTaps(expected, [0, 500, 1000, 1500], 100), { total: 4, hits: 4, misses: 0, extras: 0, meanAbsErrorMs: 0 });
  const off = scoreTaps(expected, [30, 470, 1000, 1700], 100);
  assert.equal(off.hits, 3);
  assert.equal(off.misses, 1);
  assert.equal(off.extras, 1);
  assert.equal(off.meanAbsErrorMs, 20);
  assert.deepEqual(scoreTaps(expected, [], 100), { total: 4, hits: 0, misses: 4, extras: 0, meanAbsErrorMs: 0 });
});

test('scoreTaps: the tolerance is inclusive, and a tap is used once', () => {
  assert.equal(scoreTaps([500], [600], 100).hits, 1);
  assert.equal(scoreTaps([500], [601], 100).hits, 0);
  const two = scoreTaps([500, 560], [530], 100);
  assert.equal(two.hits, 1);
  assert.equal(two.misses, 1);
});

test('toleranceFor never lets two windows overlap and never exceeds 150 ms', () => {
  assert.equal(toleranceFor([0, 500, 1000]), 150);
  assert.equal(toleranceFor([0, 150, 300]), 67);
  assert.equal(toleranceFor([0]), 150);
  assert.ok(2 * toleranceFor([0, 150]) < 150);
});

test('stars', () => {
  const tol = 100;
  assert.equal(starsFor({ total: 4, hits: 4, misses: 0, extras: 0, meanAbsErrorMs: 30 }, tol), 3);
  assert.equal(starsFor({ total: 4, hits: 4, misses: 0, extras: 0, meanAbsErrorMs: 70 }, tol), 2);
  assert.equal(starsFor({ total: 4, hits: 4, misses: 0, extras: 4, meanAbsErrorMs: 10 }, tol), 1);
  assert.equal(starsFor({ total: 4, hits: 1, misses: 3, extras: 0, meanAbsErrorMs: 10 }, tol), 0);
  assert.equal(starsFor({ total: 0, hits: 0, misses: 0, extras: 0, meanAbsErrorMs: 0 }, tol), 0);
  assert.deepEqual([1, 2, 3, 9].map(starsForAttempts), [3, 2, 1, 1]);
});

test('calibrationOffset is the median lateness, and null when too few taps land', () => {
  // Lateness 90, 110, 100, 90: the median of the two middle values is 95.
  assert.equal(calibrationOffset([0, 500, 1000, 1500], [90, 610, 1100, 1590]), 95);
  assert.equal(calibrationOffset([0, 500, 1000, 1500], [90, 610]), null);
  assert.equal(calibrationOffset([0, 500, 1000, 1500], [900, 1900, 2900, 3900]), null);
});
