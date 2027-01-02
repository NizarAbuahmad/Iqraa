import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARABIC_AUDIO_PLAN, ARABIC_ACTIVITIES, clipsForActivity, clipsForLesson, audioSlug, ARABIC_ROWS, ARABIC_ALL_LESSONS } from '../arabic/index.ts';

test('slugs are ASCII, stable and unique per text', () => {
  assert.equal(audioSlug('بَيْتٌ'), audioSlug('بَيْتٌ'));
  assert.notEqual(audioSlug('بَيْتٌ'), audioSlug('بَيْتٍ'));
  assert.match(audioSlug('بَيْتٌ'), /^a[0-9a-f]{8}$/);
  assert.equal(new Set(ARABIC_AUDIO_PLAN.map(c => c.slug)).size, ARABIC_AUDIO_PLAN.length);
});

test('every spoken string of every activity has a clip in the plan', () => {
  const have = new Set(ARABIC_AUDIO_PLAN.map(c => c.slug));
  for (const a of ARABIC_ACTIVITIES) for (const s of clipsForActivity(a)) assert.ok(have.has(s), `${a.id}: ${s}`);
});

test('clipsForLesson covers its six activities and no clip is planned that nothing speaks', () => {
  const used = new Set(ARABIC_ALL_LESSONS.flatMap(l => clipsForLesson(l.lessonId)));
  assert.deepEqual([...used].sort(), ARABIC_AUDIO_PLAN.map(c => c.slug).sort());
});

test('the plan is sorted by slug and no two different texts share a slug', () => {
  const slugs = ARABIC_AUDIO_PLAN.map(c => c.slug);
  assert.deepEqual(slugs, [...slugs].sort());
  const seen = new Map<string, string>();
  for (const c of ARABIC_AUDIO_PLAN) {
    assert.equal(audioSlug(c.text), c.slug);
    assert.ok(!seen.has(c.slug) || seen.get(c.slug) === c.text, `slug collision: ${c.slug}`);
    seen.set(c.slug, c.text);
  }
});

test('every shadda-pick choice has a clip in the plan', () => {
  const have = new Set(ARABIC_AUDIO_PLAN.map(c => c.slug));
  const picks = ARABIC_ACTIVITIES.filter(a => a.kind === 'shadda-pick');
  assert.ok(picks.length > 0);
  for (const a of picks) for (const c of a.choices) assert.ok(have.has(audioSlug(c)), `${a.id}: ${c}`);
});
