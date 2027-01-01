import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_ART_PROGRESS, cloneMade, emptyMade, parseArtProgress, recordArtStars, recordMade } from '../art/progress.ts';

test('a store with no tally is zeros, so nothing earned before the toys is lost', () => {
  const p = parseArtProgress('{"stars":{"a":3}}');
  assert.notEqual(p, 'unreadable');
  assert.deepEqual((p as { made: unknown }).made, emptyMade());
  assert.equal((p as { stars: Record<string, number> }).stars.a, 3);
});

test('a malformed tally entry is dropped to zero, the others are kept', () => {
  const raw = JSON.stringify({ stars: {}, made: { mirror: { solved: 4, firstTry: 3 }, pattern: { solved: 2, firstTry: 5 } } });
  const p = parseArtProgress(raw);
  assert.deepEqual((p as { made: unknown }).made, {
    mirror: { solved: 4, firstTry: 3 },
    pattern: { solved: 0, firstTry: 0 },
    spin: { solved: 0, firstTry: 0 },
    shade: { solved: 0, firstTry: 0 },
  });
  for (const bad of [{ solved: -1, firstTry: 0 }, { solved: 1.5, firstTry: 0 }, { solved: '2', firstTry: 0 }, { solved: 1 }, 7, null]) {
    const q = parseArtProgress(JSON.stringify({ stars: {}, made: { mirror: bad } }));
    assert.deepEqual((q as { made: { mirror: unknown } }).made.mirror, { solved: 0, firstTry: 0 });
  }
});

test('a store written before the Grade 4-5 toys loads with them at zero and keeps the old tallies', () => {
  const raw = JSON.stringify({ stars: { a: 2 }, made: { mirror: { solved: 4, firstTry: 3 }, pattern: { solved: 2, firstTry: 1 } } });
  const p = parseArtProgress(raw) as { made: unknown };
  assert.deepEqual(p.made, {
    mirror: { solved: 4, firstTry: 3 },
    pattern: { solved: 2, firstTry: 1 },
    spin: { solved: 0, firstTry: 0 },
    shade: { solved: 0, firstTry: 0 },
  });
});

test('a made field that is not an object is ignored, and a broken store is still unreadable', () => {
  assert.deepEqual((parseArtProgress('{"stars":{},"made":3}') as { made: unknown }).made, emptyMade());
  assert.equal(parseArtProgress('not json'), 'unreadable');
});

test('recording a solve counts it, and a first-try solve counts in both', () => {
  let p = recordMade(EMPTY_ART_PROGRESS, 'mirror', false);
  assert.deepEqual(p.made.mirror, { solved: 1, firstTry: 0 });
  p = recordMade(p, 'mirror', true);
  assert.deepEqual(p.made.mirror, { solved: 2, firstTry: 1 });
  assert.deepEqual(p.made.pattern, { solved: 0, firstTry: 0 });
});

test('recording changes neither the value it was given nor the shared empty store', () => {
  const before = recordMade(EMPTY_ART_PROGRESS, 'pattern', true);
  recordMade(before, 'pattern', true);
  assert.deepEqual(before.made.pattern, { solved: 1, firstTry: 1 });
  assert.deepEqual(EMPTY_ART_PROGRESS.made, emptyMade());
});

test('recording a star keeps the tally, and cloneMade is a copy', () => {
  const p = recordArtStars(recordMade(EMPTY_ART_PROGRESS, 'mirror', true), 'a', 2);
  assert.deepEqual(p.made.mirror, { solved: 1, firstTry: 1 });
  assert.equal(p.stars.a, 2);
  const c = cloneMade(p.made);
  c.mirror.solved = 99;
  assert.equal(p.made.mirror.solved, 1);
});
