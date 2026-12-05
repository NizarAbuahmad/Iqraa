// The library screens list pre-made sheets from `data/premade_index.json`, not
// from the full manifest (which would put ~3.4 MB back in the web entry file).
// The index is written by `scripts/build-premade-sheets.ts`; these tests fail
// when it no longer matches the manifest, e.g. after a hand edit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allPremade } from '../premade.ts';
import { loadPremadeSheet, premadeIndex, summarizePremade } from '../premadeIndex.ts';

test('the index is exactly the manifest, summarized, in the same order', () => {
  assert.deepEqual(premadeIndex(), allPremade().map(summarizePremade));
});

test('the index holds no questions', () => {
  for (const entry of premadeIndex()) {
    assert.equal('content' in entry, false, entry.id);
    assert.ok(entry.questionCount > 0, `${entry.id} lists no questions`);
  }
});

test('loadPremadeSheet returns the full sheet, and undefined for an unknown id', async () => {
  const first = premadeIndex()[0];
  const sheet = await loadPremadeSheet(first.id);
  assert.equal(sheet?.id, first.id);
  assert.ok(sheet?.content.sections.length);
  assert.equal(await loadPremadeSheet('pw-no-such-sheet'), undefined);
});
