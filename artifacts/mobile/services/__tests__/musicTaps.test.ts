import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calibrationOffset, scoreEcho, scoreTaps, starsFor, starsForAttempts, toleranceFor } from '../music/taps.ts';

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

// A bar of four quarter notes at 500 ms, after a 2000 ms count-in.
const ECHO = { onsetsMs: [0, 500, 1000, 1500], countInMs: 2000 };

test('scoreEcho: perfect taps late by the latency are corrected to full marks', () => {
  const taps = ECHO.onsetsMs.map(o => ECHO.countInMs + o + 80);
  const r = scoreEcho({ ...ECHO, tapsMs: taps, latencyMs: 80 });
  assert.equal(r.score.hits, 4);
  assert.equal(r.score.extras, 0);
  assert.equal(r.score.meanAbsErrorMs, 0);
  assert.equal(r.stars, 3);
  // Without the subtraction the same taps are 80 ms off: positive latency means taps arrive late.
  assert.equal(scoreEcho({ ...ECHO, tapsMs: taps, latencyMs: 0 }).score.meanAbsErrorMs, 80);
});

test('scoreEcho: taps along with the count-in are ignored, but not an answer just before the first onset', () => {
  const count = [0, 500, 1000, 1500].map(x => x + 100); // all well inside the count-in
  const answer = ECHO.onsetsMs.map(o => ECHO.countInMs + o);
  const r = scoreEcho({ ...ECHO, tapsMs: [...count, ...answer], latencyMs: 0 });
  assert.equal(r.score.hits, 4);
  assert.equal(r.score.extras, 0);
  // 200 ms of slack: a tap 150 ms early survives the filter and still hits (tolerance is 150 ms here).
  const early = scoreEcho({ ...ECHO, tapsMs: [ECHO.countInMs - 150, 2500, 3000, 3500], latencyMs: 0 });
  assert.equal(early.score.hits, 4);
  // 250 ms early is dropped by the filter, so that onset is missed.
  const tooEarly = scoreEcho({ ...ECHO, tapsMs: [ECHO.countInMs - 250, 2500, 3000, 3500], latencyMs: 0 });
  assert.equal(tooEarly.score.hits, 3);
  assert.equal(tooEarly.score.misses, 1);
});

test('scoreEcho: a tap outside the tolerance is a miss and an extra', () => {
  const tolerance = toleranceFor(ECHO.onsetsMs); // 0.45 x 500 = 225, capped at 150
  assert.equal(tolerance, 150);
  const late = scoreEcho({ ...ECHO, tapsMs: [2000, 2500, 3000, 3500 + tolerance + 1], latencyMs: 0 });
  assert.equal(late.score.hits, 3);
  assert.equal(late.score.misses, 1);
  assert.equal(late.score.extras, 1);
  const edge = scoreEcho({ ...ECHO, tapsMs: [2000, 2500, 3000, 3500 + tolerance], latencyMs: 0 });
  assert.equal(edge.score.hits, 4);
});

test('scoreEcho: a doubled tap counts as an extra', () => {
  const r = scoreEcho({ ...ECHO, tapsMs: [2000, 2500, 2510, 3000, 3500], latencyMs: 0 });
  assert.equal(r.score.hits, 4);
  assert.equal(r.score.extras, 1);
  assert.ok(r.stars <= 3);
});
