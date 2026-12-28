import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ISLAMIC_AUDIO_PLAN, ISLAMIC_ACTIVITIES, ISLAMIC_ROWS, islamicSlug, islamicClipsForActivity, islamicClipsForLesson, lessonIdOf,
} from '../islamic/index.ts';

test('slugs are ASCII, stable, start with i, and differ per text', () => {
  assert.equal(islamicSlug('عامَ الْفيلِ'), islamicSlug('عامَ الْفيلِ'));
  assert.notEqual(islamicSlug('عامَ الْفيلِ'), islamicSlug('عامَ الْفيلُ'));
  assert.match(islamicSlug('عامَ الْفيلِ'), /^i[0-9a-f]{8}$/);
});

test('every spoken string of every activity has a clip, and no clip is planned that nothing speaks', () => {
  const have = new Set(ISLAMIC_AUDIO_PLAN.map(c => c.slug));
  for (const a of ISLAMIC_ACTIVITIES) for (const s of islamicClipsForActivity(a)) assert.ok(have.has(s), `${a.id}: ${s}`);
  const used = new Set(ISLAMIC_ROWS.flatMap(r => islamicClipsForLesson(lessonIdOf(r))));
  assert.deepEqual([...used].sort(), ISLAMIC_AUDIO_PLAN.map(c => c.slug).sort());
});

test('the plan is sorted by slug, slugs are unique and match their text', () => {
  const slugs = ISLAMIC_AUDIO_PLAN.map(c => c.slug);
  assert.deepEqual(slugs, [...slugs].sort());
  assert.equal(new Set(slugs).size, slugs.length);
  for (const c of ISLAMIC_AUDIO_PLAN) {
    assert.equal(islamicSlug(c.text), c.slug);
    assert.equal(c.kind, 'word');
  }
});

test('the cloze sentence is spoken only as a whole, with its three words', () => {
  const a = ISLAMIC_ACTIVITIES.find(x => x.kind === 'cloze')!;
  if (a.kind !== 'cloze') throw new Error('unreachable');
  assert.deepEqual(islamicClipsForActivity(a), [a.clause, ...a.choices].map(islamicSlug));
});

test('every lesson has clips', () => {
  for (const r of ISLAMIC_ROWS) assert.ok(islamicClipsForLesson(lessonIdOf(r)).length >= 6, r.key);
});
