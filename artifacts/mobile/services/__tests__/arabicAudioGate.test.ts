import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arabicClipAudible, arabicClipUrl, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL } from '../arabic/audioGate.ts';

test('the corner ships silent: nothing is reviewed and no base URL is set', () => {
  assert.equal(ARABIC_AUDIO_REVIEWED.size, 0);
  assert.equal(ARABIC_AUDIO_BASE_URL, '');
  assert.equal(arabicClipAudible('a1234abcd', ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL), false);
});
test('a clip is audible only when it is reviewed and a base URL is set', () => {
  const rev = new Set(['aaaaaaaa']);
  assert.equal(arabicClipAudible('aaaaaaaa', rev, 'https://x.test/arabic-audio'), true);
  assert.equal(arabicClipAudible('bbbbbbbb', rev, 'https://x.test/arabic-audio'), false);
  assert.equal(arabicClipAudible('aaaaaaaa', rev, ''), false);
  assert.equal(arabicClipUrl('aaaaaaaa', 'https://x.test/arabic-audio'), 'https://x.test/arabic-audio/aaaaaaaa.mp3');
});
test('arabicClipUrl never doubles the slash', () => {
  assert.equal(arabicClipUrl('aaaaaaaa', 'https://x.test/arabic-audio/'), 'https://x.test/arabic-audio/aaaaaaaa.mp3');
  assert.equal(arabicClipUrl('aaaaaaaa', 'https://x.test/arabic-audio//'), 'https://x.test/arabic-audio/aaaaaaaa.mp3');
  assert.equal(arabicClipUrl('aaaaaaaa', 'https://x.test/arabic-audio'), 'https://x.test/arabic-audio/aaaaaaaa.mp3');
});
