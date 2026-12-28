import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_ART_PROGRESS, artLessonStars, artProgressKey, emptyMade, parseArtProgress, recordArtStars } from '../art/progress.ts';

test('a broken store is unreadable, never done', () => {
  assert.deepEqual(parseArtProgress(null), EMPTY_ART_PROGRESS);
  assert.equal(parseArtProgress('not json'), 'unreadable');
  assert.equal(parseArtProgress('3'), 'unreadable');
  assert.deepEqual(parseArtProgress('{"stars":{"a":3,"b":9,"c":"x"}}'), { stars: { a: 3 }, made: emptyMade() });
});

test('a lower score never replaces a higher one', () => {
  let p = recordArtStars(EMPTY_ART_PROGRESS, 'a', 2);
  p = recordArtStars(p, 'a', 1);
  assert.equal(p.stars.a, 2);
  p = recordArtStars(p, 'a', 3);
  assert.equal(p.stars.a, 3);
});

test('recording does not change the value it was given', () => {
  const before = { stars: { a: 1 as const }, made: emptyMade() };
  recordArtStars(before, 'a', 3);
  assert.deepEqual(before, { stars: { a: 1 }, made: emptyMade() });
});

test('lesson totals and the key', () => {
  const p = recordArtStars(EMPTY_ART_PROGRESS, 'a', 3);
  assert.deepEqual(artLessonStars(p, ['a', 'b']), { earned: 3, possible: 6 });
  assert.equal(artProgressKey('u1'), '@iqra_art_v1:u1');
});
