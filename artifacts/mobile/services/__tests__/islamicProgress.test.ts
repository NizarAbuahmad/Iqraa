import { test } from 'node:test';
import assert from 'node:assert/strict';
import { islamicProgressKey, recordStars, EMPTY_PROGRESS } from '../islamic/progress.ts';
import { arabicProgressKey } from '../arabic/progress.ts';

test('the Islamic corner keeps its own stars, apart from the Arabic corner', () => {
  assert.equal(islamicProgressKey('u1'), '@iqra_islamic_v1:u1');
  assert.notEqual(islamicProgressKey('u1'), arabicProgressKey('u1'));
});

test('a lower score never replaces a higher one', () => {
  const a = recordStars(EMPTY_PROGRESS, 'g1-isl-x', 3);
  assert.equal(recordStars(a, 'g1-isl-x', 1).stars['g1-isl-x'], 3);
});
