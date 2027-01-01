/**
 * Found on production 2026-12-17: a broken exam link in an English app said
 * «هذا الرابط غير متاح.» The take page stored `t(...)` output in state inside
 * a callback that captured the first render's `t`, before the saved language
 * had loaded. It now stores the message KEY and translates at render, so a
 * later language switch re-renders the message too.
 *
 * The screen imports react-native, which the bare test runner cannot load, so
 * this reads its source (as paperOrder.test.ts does for the quiz picker).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(import.meta.dirname, '..', '..', 'app', 'take', '[code].tsx'), 'utf8');

describe('take page error language', () => {
  it('never stores translated text as the error', () => {
    assert.doesNotMatch(src, /setError\(\s*t\(/);
  });

  it('keeps the error as a translation key and translates it at render', () => {
    assert.match(src, /useState<TranslationKey \| ''>\(''\)/);
    assert.match(src, /const error = errorKey \? t\(errorKey\) : ''/);
  });
});
