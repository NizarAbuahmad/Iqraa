// Pins the art room's content: every activity names a real unit-1 lesson of the right grade, has exactly one right answer
// computed from its figures, and never offers choices that cannot be told apart. Computed checks only: they say the key is
// consistent with the figure, not that it matches the book.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART_ACTIVITIES, ART_LESSONS, activitiesForLesson, answerIndex, binOf, mix, luminance, toneHex, figuresEqual, complementOf, hatchDarkness, type Figure } from '../index.ts';
import { findG1CreativeArtsLessonByKbId } from '../../catalogs/g1CreativeArts.ts';
import { findG2CreativeArtsLessonByKbId } from '../../catalogs/g2CreativeArts.ts';
import { findG3CreativeArtsLessonByKbId } from '../../catalogs/g3CreativeArts.ts';

import { findG4CreativeArtsLessonByKbId } from '../../catalogs/g4CreativeArts.ts';
import { findG5CreativeArtsLessonByKbId } from '../../catalogs/g5CreativeArts.ts';
import { findG7CreativeArtsLessonByKbId } from '../../catalogs/g7CreativeArts.ts';
import { findG8CreativeArtsLessonByKbId } from '../../catalogs/g8CreativeArts.ts';

const FIND = {
  'grade-1': findG1CreativeArtsLessonByKbId, 'grade-2': findG2CreativeArtsLessonByKbId, 'grade-3': findG3CreativeArtsLessonByKbId,
  'grade-4': findG4CreativeArtsLessonByKbId, 'grade-5': findG5CreativeArtsLessonByKbId,
  'grade-7': findG7CreativeArtsLessonByKbId, 'grade-8': findG8CreativeArtsLessonByKbId,
} as const;

test('activity ids are unique and carry their grade and lesson', () => {
  const seen = new Set<string>();
  for (const a of ART_ACTIVITIES) {
    assert.ok(!seen.has(a.id), `duplicate id ${a.id}`);
    seen.add(a.id);
    const m = /^kbl-g(\d)-arts-s1-nccd-u1_l(\d+)$/.exec(a.lessonId);
    assert.ok(m, `${a.id}: lessonId ${a.lessonId} is not a creative-arts unit-1 lesson id`);
    assert.ok(a.id.startsWith(`g${m[1]}-l${m[2]}-`), `${a.id} does not say it is for ${a.lessonId}`);
  }
});

test('every lessonId is a real lesson in unit 1 (visual art) of its grade', () => {
  for (const lesson of ART_LESSONS) {
    const hit = FIND[lesson.gradeId](lesson.lessonId);
    assert.ok(hit, `${lesson.lessonId} is not in the ${lesson.gradeId} creative-arts book`);
    assert.match(hit.id, /^u1_l/, `${lesson.lessonId} is outside unit 1 (visual art)`);
  }
});

const EXPECTED = { lessons: 31, activities: 155 } as const;

test('every lesson has five activities, contiguous in the list', () => {
  assert.equal(ART_LESSONS.length, EXPECTED.lessons);
  assert.equal(ART_ACTIVITIES.length, EXPECTED.activities);
  for (const lesson of ART_LESSONS) assert.equal(lesson.activityIds.length, 5, lesson.lessonId);
  assert.deepEqual(ART_LESSONS.flatMap(l => l.activityIds), ART_ACTIVITIES.map(a => a.id));
});

test('a pick-figure has two to four distinct choices and exactly one right answer', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    assert.ok(a.choices.length >= 2 && a.choices.length <= 4, `${a.id}: ${a.choices.length} choices`);
    assert.notEqual(answerIndex(a.ask, a.choices), -1, `${a.id}: not exactly one choice matches ${JSON.stringify(a.ask)}`);
    a.choices.forEach((c, i) => a.choices.forEach((d, j) => i < j && assert.ok(!figuresEqual(c, d) || a.ask.type === 'odd', `${a.id}: choices ${i} and ${j} are the same`)));
  }
});

test('the right answer does not sit in the same place all five times in a lesson', () => {
  for (const lesson of ART_LESSONS) {
    const places = new Set(activitiesForLesson(lesson.lessonId).flatMap(a => (a.kind === 'pick-figure' ? [answerIndex(a.ask, a.choices)] : a.kind === 'colour-mix' ? [a.choices.indexOf(mix(a.a, a.b)!)] : [])));
    const picks = activitiesForLesson(lesson.lessonId).filter(a => a.kind !== 'sort').length;
    if (picks >= 3) assert.ok(places.size >= 2, `${lesson.lessonId}: the answer is always in place ${[...places][0]}`);
  }
});

test('a colour-mix has a real mix and exactly one choice that is it', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'colour-mix') continue;
    const answer = mix(a.a, a.b);
    assert.ok(answer, `${a.id}: ${a.a} + ${a.b} is not a mix the book teaches`);
    assert.equal(a.choices.filter(c => c === answer).length, 1, `${a.id}`);
    assert.equal(new Set(a.choices).size, a.choices.length, `${a.id}: repeated choice`);
    assert.ok(!a.choices.includes(a.a) && !a.choices.includes(a.b), `${a.id}: a choice is one of the colours being mixed`);
  }
});

test('a sort covers every item and uses both bins', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'sort') continue;
    const bins = a.items.map(i => binOf(a.rule, i));
    assert.ok(bins.every(b => b !== null), `${a.id}: an item the rule does not cover`);
    assert.ok(bins.includes(0) && bins.includes(1), `${a.id}: all items go in one bin`);
  }
});

test('shade choices are far enough apart in lightness to tell at a glance', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'tone') continue;
    const lum = a.choices.map((c: Figure) => (c.kind === 'swatch' ? luminance(toneHex(c.colour, c.tone)) : NaN)).sort((x, y) => x - y);
    for (let i = 1; i < lum.length; i++) assert.ok(lum[i]! - lum[i - 1]! >= 0.05, `${a.id}: two shades are only ${(lum[i]! - lum[i - 1]!).toFixed(3)} apart`);
  }
});

test('a row of tokens has the six it needs for a pattern', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    for (const c of a.choices) if (c.kind === 'row') assert.equal(c.tokens.length, 6, a.id);
  }
});

test('Grade 4 lessons 2-6 are the five drawable design-element lessons', () => {
  const g4 = ART_LESSONS.filter(l => l.gradeId === 'grade-4').map(l => l.lessonId);
  assert.deepEqual(g4, [2, 3, 4, 5, 6].map(n => `kbl-g4-arts-s1-nccd-u1_l${n}`));
});

test('a shadow-side activity offers only shadows', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'shadow-side') continue;
    assert.ok(a.choices.every(c => c.kind === 'shadow'), a.id);
  }
});

test('a strip has three to five swatches', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    for (const c of a.choices) if (c.kind === 'strip') assert.ok(c.swatches.length >= 3 && c.swatches.length <= 5, a.id);
  }
});

test('Grade 5 lessons 1-6 are the six drawable design-element lessons', () => {
  const g5 = ART_LESSONS.filter(l => l.gradeId === 'grade-5').map(l => l.lessonId);
  assert.deepEqual(g5, [1, 2, 3, 4, 5, 6].map(n => `kbl-g5-arts-s1-nccd-u1_l${n}`));
});

test('a shadow-length activity offers only shadows that fall away from the light, so only the length differs', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'shadow-length') continue;
    for (const c of a.choices) {
      assert.equal(c.kind, 'shadow', a.id);
      if (c.kind === 'shadow') assert.notEqual(c.light, c.shadowSide, `${a.id}: a shadow on the lit side`);
    }
    const heights = a.choices.map(c => (c.kind === 'shadow' ? c.height : 0));
    assert.equal(new Set(heights).size, heights.length, `${a.id}: two choices have the same light height`);
  }
});

test('rectangles stay within ten units so they fit the drawing, and a proportion activity offers one scaled copy', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure') continue;
    for (const c of a.choices) if (c.kind === 'rect') assert.ok(c.w >= 1 && c.w <= 10 && c.h >= 1 && c.h <= 10, a.id);
    if (a.ask.type === 'proportion') {
      assert.ok(a.ask.w >= 1 && a.ask.w <= 10 && a.ask.h >= 1 && a.ask.h <= 10, `${a.id}: reference outside 1-10`);
      assert.ok(a.choices.every(c => c.kind === 'rect'), a.id);
    }
  }
});

test('a complement-of activity asks about a colour that has a complement and offers swatches', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'complement-of') continue;
    const asked = a.ask.colour;
    assert.ok(complementOf(asked), `${a.id}: ${asked} has no complement`);
    assert.ok(a.choices.every(c => c.kind === 'swatch'), a.id);
    assert.ok(!a.choices.some(c => c.kind === 'swatch' && c.colour === asked), `${a.id}: the colour itself is offered`);
  }
});

test('hatch patches in one activity are told apart: no two have the same darkness unless the ask is about directions', () => {
  for (const a of ART_ACTIVITIES) {
    if (a.kind !== 'pick-figure' || a.ask.type !== 'hatch-dark') continue;
    const dark = a.choices.map(c => (c.kind === 'hatch' ? hatchDarkness(c.directions, c.spacing) : NaN));
    assert.equal(new Set(dark).size, dark.length, `${a.id}: two patches are equally dark`);
  }
});

test('Grades 7 and 8 each have one perspective lesson, with five different pick-figure activities', () => {
  for (const [lessonId, grade] of [['kbl-g7-arts-s1-nccd-u1_l7', 7], ['kbl-g8-arts-s1-nccd-u1_l7', 8]] as const) {
    const acts = activitiesForLesson(lessonId);
    assert.equal(acts.length, 5, lessonId);
    assert.deepEqual(acts.map(a => a.id), [1, 2, 3, 4, 5].map(i => `g${grade}-l7-pick-${i}`));
    for (const a of acts) assert.equal(a.kind, 'pick-figure');
    const keys = acts.map(a => JSON.stringify([a.kind === 'pick-figure' ? a.ask : null, a.kind === 'pick-figure' ? a.choices : null]));
    assert.equal(new Set(keys).size, 5, `${lessonId}: two activities are the same ask on the same pictures`);
  }
});

test('the perspective activities use the new asks and figures, and the right answer is never the same place twice in a row', () => {
  const seen = new Set<string>();
  for (const lessonId of ['kbl-g7-arts-s1-nccd-u1_l7', 'kbl-g8-arts-s1-nccd-u1_l7']) {
    let last = -2;
    for (const a of activitiesForLesson(lessonId)) {
      if (a.kind !== 'pick-figure') continue;
      seen.add(a.ask.type);
      if (a.ask.type !== 'receding') assert.ok(a.choices.every(c => c.kind === 'persp'), `${a.id}: a perspective ask needs perspective pictures`);
      const at = answerIndex(a.ask, a.choices);
      assert.notEqual(at, last, `${a.id}: the right answer sits where the last one did`);
      last = at;
    }
  }
  for (const t of ['converge', 'vp-on-horizon', 'vp-side', 'receding']) assert.ok(seen.has(t), `no perspective activity asks «${t}»`);
});
