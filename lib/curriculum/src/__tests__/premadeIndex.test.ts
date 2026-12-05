/**
 * The pre-made sheets' index is a projection of the manifest, nothing more.
 *
 * The app's lists read the small index (`premadeIndex()`) and load the whole
 * manifest only when a sheet is opened, because the manifest alone was 3.25 MiB
 * of the web entry bundle and pushed it past Cloudflare Pages' 25 MiB file
 * limit (every web deploy from 2026-12-04 failed on it). Two files that say the
 * same thing drift; this is where a rebuilt manifest with a stale index fails.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { allPremade } from '../premade.ts';
import { premadeIndex, summarizePremade } from '../premadeIndex.ts';

describe('premadeIndex', () => {
  it('is exactly the manifest, summarised, in the same order', () => {
    assert.deepEqual(premadeIndex(), allPremade().map(summarizePremade));
  });

  it('counts every question of every section', () => {
    const sheet = allPremade()[0];
    assert.ok(sheet, 'the manifest is empty');
    const expected = sheet.content.sections.reduce((n, s) => n + s.questions.length, 0);
    assert.ok(expected > 0);
    assert.equal(summarizePremade(sheet).questionCount, expected);
  });

  it('carries no sheet content', () => {
    for (const summary of premadeIndex()) {
      assert.equal('content' in summary, false, `${summary.id} carries its content`);
    }
  });
});
