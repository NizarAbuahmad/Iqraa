import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART_LESSONS } from '@workspace/curriculum/art';
import translations from '../i18n.ts';
import { lessonAbout } from '../art/lessonAbout.ts';

test('every lesson with activities has a card: a title, a book position and the book\'s own summary', () => {
  for (const l of ART_LESSONS) {
    for (const lang of ['ar', 'en'] as const) {
      const a = lessonAbout(l.lessonId, lang);
      assert.ok(a, `${l.lessonId} ${lang}: no card`);
      assert.ok(a.title.trim().length > 0, `${l.lessonId}: empty title`);
      assert.ok(a.summary.trim().length > 0, `${l.lessonId}: empty summary`);
      assert.ok(a.outcomes.every(o => o.trim().length > 0), `${l.lessonId}: an empty outcome`);
    }
  }
});

test('the position names the grade, the term, the unit and the lesson of the book', () => {
  const ar = lessonAbout('kbl-g5-arts-s1-nccd-u1_l2', 'ar')!;
  assert.match(ar.position, /الصف الخامس/);
  assert.match(ar.position, /الفصل الأول/);
  assert.match(ar.position, /الوحدة 1/);
  assert.match(ar.position, /الدرس 2/);
  const en = lessonAbout('kbl-g5-arts-s1-nccd-u1_l2', 'en')!;
  assert.match(en.position, /Grade 5/);
  assert.match(en.position, /Term 1/);
  assert.match(en.position, /Unit 1/);
  assert.match(en.position, /Lesson 2/);
});

test('Grades 4 and 5 carry the book\'s outcomes, word for word; Grades 1 to 3 have none to show', () => {
  const g5 = lessonAbout('kbl-g5-arts-s1-nccd-u1_l2', 'ar')!;
  assert.equal(g5.outcomes.length, 3);
  assert.ok(g5.outcomes[0]!.includes('أُعَرِّفُ'));
  assert.deepEqual(lessonAbout('kbl-g1-arts-s1-nccd-u1_l1', 'ar')!.outcomes, []);
});

test('an unknown lesson has no card, and the labels exist in both languages', () => {
  assert.equal(lessonAbout('nope', 'ar'), null);
  for (const k of ['artAboutLesson', 'artAboutLearn', 'artAboutBookNote']) assert.ok(k in translations.en && k in translations.ar, k);
});
