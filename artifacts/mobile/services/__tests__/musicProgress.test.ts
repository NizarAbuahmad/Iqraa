import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_PROGRESS, clearLatency, lessonStars, musicProgressKey, parseProgress, recordStars, withLatency, MAX_LATENCY_MS, isUsableLatency } from '../music/progress.ts';

test('a broken store is unreadable, never done', () => {
  assert.deepEqual(parseProgress(null), EMPTY_PROGRESS);
  assert.equal(parseProgress('not json'), 'unreadable');
  assert.equal(parseProgress('3'), 'unreadable');
  assert.deepEqual(parseProgress('{"stars":{"a":3,"b":9,"c":"x"},"latencyMs":80}'), { stars: { a: 3 }, latencyMs: 80 });
});

test('a lower score never replaces a higher one', () => {
  let p = recordStars(EMPTY_PROGRESS, 'a', 2);
  p = recordStars(p, 'a', 1);
  assert.equal(p.stars.a, 2);
  p = recordStars(p, 'a', 3);
  assert.equal(p.stars.a, 3);
});

test('latency and lesson totals', () => {
  const p = recordStars(EMPTY_PROGRESS, 'a', 3);
  assert.equal(withLatency(p, 120).latencyMs, 120);
  assert.deepEqual(lessonStars(p, ['a', 'b']), { earned: 3, possible: 6 });
  assert.equal(musicProgressKey('u1'), '@iqra_music_v1:u1');
});

test('a latency outside 0..300 ms is ignored, the boundaries are kept', () => {
  const p = withLatency(EMPTY_PROGRESS, 100);
  assert.equal(MAX_LATENCY_MS, 300);
  assert.equal(withLatency(p, -1).latencyMs, 100);
  assert.equal(withLatency(p, 301).latencyMs, 100);
  assert.equal(withLatency(p, Number.NaN).latencyMs, 100);
  assert.equal(withLatency(p, 0).latencyMs, 0);
  assert.equal(withLatency(p, 300).latencyMs, 300);
  assert.equal(isUsableLatency(-0.5), false);
  assert.equal(isUsableLatency(300), true);
  assert.equal(isUsableLatency(300.5), false);
  assert.deepEqual(withLatency(EMPTY_PROGRESS, 999), EMPTY_PROGRESS);
});

test('a stored latency outside the range is dropped on read', () => {
  assert.deepEqual(parseProgress('{"stars":{"a":2},"latencyMs":900}'), { stars: { a: 2 } });
  assert.deepEqual(parseProgress('{"stars":{},"latencyMs":-5}'), { stars: {} });
});

test('clearLatency forgets the latency and keeps the stars', () => {
  const p = withLatency(recordStars(EMPTY_PROGRESS, 'a', 2), 120);
  const cleared = clearLatency(p);
  assert.equal('latencyMs' in cleared, false);
  assert.deepEqual(cleared.stars, { a: 2 });
  assert.deepEqual(clearLatency(EMPTY_PROGRESS), EMPTY_PROGRESS);
});
