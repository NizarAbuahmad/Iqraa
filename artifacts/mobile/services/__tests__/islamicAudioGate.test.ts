import { test } from 'node:test';
import assert from 'node:assert/strict';
import { islamicClipAudible, islamicClipUrl, ISLAMIC_AUDIO_REVIEWED, ISLAMIC_AUDIO_BASE_URL } from '../islamic/audioGate.ts';

test('a clip is audible only when it is reviewed and a base URL is set', () => {
  const rev = new Set(['iaaaaaaaa']);
  assert.equal(islamicClipAudible('iaaaaaaaa', rev, 'https://x.test/islamic-audio'), true);
  assert.equal(islamicClipAudible('ibbbbbbbb', rev, 'https://x.test/islamic-audio'), false);
  assert.equal(islamicClipAudible('iaaaaaaaa', rev, ''), false);
});

test('islamicClipUrl never doubles the slash', () => {
  assert.equal(islamicClipUrl('iaaaaaaaa', 'https://x.test/islamic-audio'), 'https://x.test/islamic-audio/iaaaaaaaa.mp3');
  assert.equal(islamicClipUrl('iaaaaaaaa', 'https://x.test/islamic-audio//'), 'https://x.test/islamic-audio/iaaaaaaaa.mp3');
});

test('every reviewed clip is a plan clip with a file and a manifest entry, and the base URL is set', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { ISLAMIC_AUDIO_PLAN } = await import('@workspace/curriculum/islamic');
  const dir = join(import.meta.dirname, '..', '..', 'public', 'islamic-audio');
  const plan = new Set(ISLAMIC_AUDIO_PLAN.map((c: { slug: string }) => c.slug));
  const manifest = existsSync(join(dir, '_manifest.json')) ? JSON.parse(readFileSync(join(dir, '_manifest.json'), 'utf8')) : {};
  for (const slug of ISLAMIC_AUDIO_REVIEWED) {
    assert.ok(plan.has(slug), slug + ' is not in the plan');
    assert.ok(existsSync(join(dir, slug + '.mp3')), slug + ' has no clip file');
    assert.ok(manifest[slug], slug + ' has no manifest entry');
  }
  assert.ok(ISLAMIC_AUDIO_BASE_URL !== '', 'base URL is empty');
  assert.ok(ISLAMIC_AUDIO_REVIEWED.size > 0, 'nothing is reviewed');
});

test('the reviewed set is exactly the plan: every clip the activities need is reviewed', async () => {
  const { ISLAMIC_AUDIO_PLAN } = await import('@workspace/curriculum/islamic');
  const plan = new Set(ISLAMIC_AUDIO_PLAN.map((c: { slug: string }) => c.slug));
  const missing = [...plan].filter(s => !ISLAMIC_AUDIO_REVIEWED.has(s));
  assert.deepEqual(missing, [], 'plan clips not in the reviewed gate');
  assert.equal(ISLAMIC_AUDIO_REVIEWED.size, plan.size);
});

test('every lesson has clips to prefetch', async () => {
  const { islamicClipsForLesson, ISLAMIC_LESSONS } = await import('@workspace/curriculum/islamic');
  for (const l of ISLAMIC_LESSONS) assert.ok(islamicClipsForLesson(l.lessonId).length > 0, l.lessonId);
});
