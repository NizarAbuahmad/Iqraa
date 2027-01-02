import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLessonById } from '../knowledgeBase.ts';
import { lessonAbout } from '../art/lessonAbout.ts';

const G7 = 'kbl-g7-arts-s1-nccd-u1_l7';
const G8 = 'kbl-g8-arts-s1-nccd-u1_l7';

test('the knowledge base serves both perspective lessons, with a title and the book\'s outcome', () => {
  for (const id of [G7, G8]) {
    const k = getLessonById(id);
    assert.ok(k, `${id} is not served: the art room cannot show its title or card`);
    assert.ok(k.titleAr.trim().length > 0, `${id}: no Arabic title`);
    assert.ok(k.objectives.length >= 1, `${id}: no outcome`);
  }
  assert.match(getLessonById(G7)!.titleAr, /المنظور/);
  assert.match(getLessonById(G8)!.titleAr, /المنظور/);
});

test('the card names the grade and the unit and lesson, and never a term, for the single-book Grades 7 and 8', () => {
  const g7 = lessonAbout(G7, 'ar')!;
  assert.ok(g7, 'no card for Grade 7');
  assert.match(g7.position, /الصف السابع/);
  assert.match(g7.position, /الوحدة 1/);
  assert.match(g7.position, /الدرس 7/);
  assert.doesNotMatch(g7.position, /الفصل/);
  const g8 = lessonAbout(G8, 'en')!;
  assert.match(g8.position, /Grade 8/);
  assert.doesNotMatch(g8.position, /Term/);
  assert.match(lessonAbout(G8, 'ar')!.position, /الصف الثامن/);
  assert.equal(g7.outcomes.length >= 1, true);
});

test('Grades 1 to 5 still say their term', () => {
  assert.match(lessonAbout('kbl-g5-arts-s1-nccd-u1_l2', 'ar')!.position, /الفصل الأول/);
  assert.match(lessonAbout('kbl-g5-arts-s1-nccd-u1_l2', 'en')!.position, /Term 1/);
});
