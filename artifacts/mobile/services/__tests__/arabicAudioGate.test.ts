import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arabicClipAudible, arabicClipUrl, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL } from '../arabic/audioGate.ts';

test('every reviewed clip is a plan clip with a file and a manifest entry, and a base URL is set only then', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { ARABIC_AUDIO_PLAN } = await import('@workspace/curriculum/arabic');
  const dir = join(import.meta.dirname, '..', '..', 'public', 'arabic-audio');
  const manifest = JSON.parse(readFileSync(join(dir, '_manifest.json'), 'utf8'));
  const plan = new Set(ARABIC_AUDIO_PLAN.map((c: { slug: string }) => c.slug));
  for (const slug of ARABIC_AUDIO_REVIEWED) {
    assert.ok(plan.has(slug), slug + ' is not in the plan');
    assert.ok(existsSync(join(dir, slug + '.mp3')), slug + ' has no clip file');
    assert.ok(manifest[slug], slug + ' has no manifest entry');
  }
  assert.equal(ARABIC_AUDIO_BASE_URL !== '', ARABIC_AUDIO_REVIEWED.size > 0);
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
