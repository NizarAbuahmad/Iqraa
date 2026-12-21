import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSummaryRows, chunkIds } from '../lessonSummaryList.ts';

test('chunkIds splits into parts of at most the size and keeps order', () => {
  const ids = Array.from({ length: 250 }, (_, i) => `kbl-${i}`);
  const parts = chunkIds(ids);
  assert.deepEqual(parts.map(p => p.length), [100, 100, 50]);
  assert.deepEqual(parts.flat(), ids);
  assert.deepEqual(chunkIds([]), []);
});

test('rows keep book order, are titled in the language, and mark availability', () => {
  const lessons = [
    { id: 'a', titleAr: 'أ', titleEn: 'A' },
    { id: 'b', titleAr: 'ب', titleEn: '' },
  ];
  assert.deepEqual(buildSummaryRows(lessons, new Set(['b']), 'ar'), [
    { id: 'a', title: 'أ', available: false },
    { id: 'b', title: 'ب', available: true },
  ]);
  // An empty English title falls back to the Arabic one rather than a blank row.
  assert.equal(buildSummaryRows(lessons, new Set(), 'en')[1]!.title, 'ب');
});
