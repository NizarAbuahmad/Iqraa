// Pins the music room's content: every activity names a real music lesson of the
// right grade, every bar adds up to its time signature, and a listen-and-pick
// question never has two choices that sound the same. Computed checks only:
// they say the key is consistent with the activity, not that it matches the book.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSIC_ACTIVITIES, MUSIC_LESSONS, barFits, soundKey, sounded, activitiesForLesson } from '../music/index.ts';
import { findG1CreativeArtsLessonByKbId } from '../catalogs/g1CreativeArts.ts';
import { findG4CreativeArtsLessonByKbId } from '../catalogs/g4CreativeArts.ts';
import { findG5CreativeArtsLessonByKbId } from '../catalogs/g5CreativeArts.ts';

const FIND = { 'grade-1': findG1CreativeArtsLessonByKbId, 'grade-4': findG4CreativeArtsLessonByKbId, 'grade-5': findG5CreativeArtsLessonByKbId } as const;

test('activity ids are unique and carry their grade and lesson', () => {
  const seen = new Set<string>();
  for (const a of MUSIC_ACTIVITIES) {
    assert.ok(!seen.has(a.id), `duplicate id ${a.id}`);
    seen.add(a.id);
    const m = /^kbl-g(\d+)-arts-s1-nccd-u2_l(\d+)$/.exec(a.lessonId);
    assert.ok(m, `${a.id}: lessonId ${a.lessonId} is not a creative-arts music lesson id`);
    assert.ok(a.id.startsWith(`g${m[1]}-l${m[2]}-`), `${a.id} does not say it is for ${a.lessonId}`);
  }
});

test('every lessonId is a real lesson in the music unit of its grade', () => {
  for (const lesson of MUSIC_LESSONS) {
    const hit = FIND[lesson.gradeId](lesson.lessonId);
    assert.ok(hit, `${lesson.lessonId} is not in the ${lesson.gradeId} creative-arts book`);
    assert.match(hit.id, /^u2_l/, `${lesson.lessonId} is outside unit 2 (music)`);
  }
});

test('every lesson with activities has at least two', () => {
  for (const lesson of MUSIC_LESSONS) assert.ok(lesson.activityIds.length >= 2, `${lesson.lessonId} has ${lesson.activityIds.length}`);
  assert.deepEqual(MUSIC_LESSONS.flatMap(l => l.activityIds), MUSIC_ACTIVITIES.map(a => a.id), 'lessons must be contiguous in the list');
});

test('tempo is slow enough for a child to tap', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind === 'sound-contrast') continue; // nothing is tapped
    assert.ok(a.tempo >= 60 && a.tempo <= 100, `${a.id}: tempo ${a.tempo}`);
  }
});

test('every written bar adds up to its time signature', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind === 'rhythm-echo') {
      assert.ok(barFits(a.bar, a.sig), `${a.id}: bar does not fill ${a.sig.beats}/${a.sig.unit}`);
      assert.ok(sounded(a.bar).length >= 1, `${a.id}: nothing to tap`);
    }
    if (a.kind === 'rhythm-read') {
      a.choices.forEach((c, i) => assert.ok(barFits(c, a.sig), `${a.id}: choice ${i} does not fill ${a.sig.beats}/${a.sig.unit}`));
    }
  }
});

test('a rhythm-read has three or four choices that all sound different, and a valid answer', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'rhythm-read') continue;
    assert.ok(a.choices.length === 3 || a.choices.length === 4, `${a.id}: ${a.choices.length} choices`);
    assert.ok(Number.isInteger(a.answer) && a.answer >= 0 && a.answer < a.choices.length, `${a.id}: answer ${a.answer}`);
    const keys = a.choices.map(soundKey);
    assert.equal(new Set(keys).size, keys.length, `${a.id}: two choices sound the same`);
  }
});

test('a meter-id is for two, three or four beats', () => {
  for (const a of MUSIC_ACTIVITIES) if (a.kind === 'meter-id') assert.ok([2, 3, 4].includes(a.beats), `${a.id}`);
});

test('activitiesForLesson returns a lesson in list order', () => {
  const lesson = MUSIC_LESSONS[1]!;
  assert.deepEqual(activitiesForLesson(lesson.lessonId).map(a => a.id), lesson.activityIds);
});

import { CONTRAST_POLES } from '../music/index.ts';

const CONTRAST = MUSIC_ACTIVITIES.filter(a => a.kind === 'sound-contrast');
const G1_CONTRAST_LESSONS = ['u2_l4', 'u2_l5', 'u2_l6', 'u2_l7', 'u2_l8', 'u2_l9'].map(l => `kbl-g1-arts-s1-nccd-${l}`);

test('Grade 1 has four sound-contrast activities for each of the six contrast lessons', () => {
  assert.equal(CONTRAST.length, 24);
  for (const lessonId of G1_CONTRAST_LESSONS) {
    assert.equal(CONTRAST.filter(a => a.lessonId === lessonId).length, 4, lessonId);
  }
});

test('each contrast lesson teaches one contrast, asks both poles twice, and uses both card positions', () => {
  for (const lessonId of G1_CONTRAST_LESSONS) {
    const own = CONTRAST.filter(a => a.lessonId === lessonId);
    assert.equal(new Set(own.map(a => a.kind === 'sound-contrast' && a.contrast)).size, 1, `${lessonId}: more than one contrast`);
    const asks = own.map(a => a.kind === 'sound-contrast' && a.ask);
    assert.equal(asks.filter(x => x === 0).length, 2, `${lessonId}: pole 0 not asked twice`);
    assert.equal(asks.filter(x => x === 1).length, 2, `${lessonId}: pole 1 not asked twice`);
    const answers = own.map(a => a.kind === 'sound-contrast' && a.answer);
    assert.ok(answers.includes(0) && answers.includes(1), `${lessonId}: the right card is always the same one`);
    for (let i = 2; i < answers.length; i++) {
      assert.ok(!(answers[i] === answers[i - 1] && answers[i] === answers[i - 2]), `${lessonId}: the right card is the same three times running`);
    }
  }
});

test('every contrast names two poles and its ask/answer are 0 or 1', () => {
  for (const a of CONTRAST) {
    if (a.kind !== 'sound-contrast') continue;
    assert.equal(CONTRAST_POLES[a.contrast].length, 2, a.id);
    assert.ok(a.ask === 0 || a.ask === 1, `${a.id}: ask`);
    assert.ok(a.answer === 0 || a.answer === 1, `${a.id}: answer`);
  }
});
