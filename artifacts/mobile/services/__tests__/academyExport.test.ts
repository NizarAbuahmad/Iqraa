/**
 * The website's Academy pages are the app's own copy (spec §2). Run:
 *   node --import ./scripts/registerTestAlias.mjs --experimental-strip-types --test \
 *     services/__tests__/academyExport.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMY_LESSONS, ACADEMY_TRACKS } from '../academy.ts';
import { academyExport } from '../academyExport.ts';
import { acceptNext } from '../pendingDestination.ts';

const out = academyExport('ar');

test('every lesson and track is exported, in course order', () => {
  assert.deepEqual(out.lessons.map(l => l.id), ACADEMY_LESSONS.map(l => l.id));
  assert.deepEqual(out.tracks.map(t => t.id), ACADEMY_TRACKS.map(t => t.id));
});

test('no exported text is a bare translation key (a missing Arabic string)', () => {
  const texts = [
    ...out.tracks.map(t => t.title),
    ...out.lessons.flatMap(l => [l.title, l.summary, ...l.steps, ...l.tips]),
  ];
  for (const s of texts) {
    assert.ok(s.trim().length > 0);
    assert.doesNotMatch(s, /^academy[A-Z]\w*$/, s);
  }
});

test('every try path is one the app accepts, or home', () => {
  for (const l of out.lessons) {
    assert.ok(l.tryPath === '/' || acceptNext(l.tryPath) === l.tryPath, `${l.id}: ${l.tryPath}`);
  }
});

test('steps and tips keep their counts', () => {
  for (const l of out.lessons) {
    const src = ACADEMY_LESSONS.find(s => s.id === l.id)!;
    assert.equal(l.steps.length, src.stepKeys.length);
    assert.equal(l.tips.length, src.tipKeys.length);
  }
});
