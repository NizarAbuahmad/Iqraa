import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arabicProgressKey } from '../arabic/progress.ts';
import { musicProgressKey } from '../music/progress.ts';

test('arabic progress has its own key per account, apart from the music room', () => {
  assert.equal(arabicProgressKey('u1'), '@iqra_arabic_v1:u1');
  assert.notEqual(arabicProgressKey('u1'), musicProgressKey('u1'));
});
