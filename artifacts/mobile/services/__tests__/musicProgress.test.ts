import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_PROGRESS, lessonStars, musicProgressKey, parseProgress, recordStars, withLatency } from '../music/progress.ts';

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
