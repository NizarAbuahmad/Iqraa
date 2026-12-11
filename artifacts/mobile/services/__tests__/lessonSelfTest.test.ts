import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookItemsForLesson } from '@workspace/curriculum/bookItems';
import { lessonTextBlob } from '@workspace/math-practice';
import { getLessonsInScope } from '../knowledgeBase.ts';
import { detectChemFamily } from '../ai/chemPractice.ts';
import { pickSelfTest, SELF_TEST_COUNT } from '../lessonSelfTest.ts';

const maths = getLessonsInScope('grade-10', 'mathematics');
const chem = getLessonsInScope('grade-10', 'chemistry');

test('the Grade 10 catalogs are present (the rest of this file is vacuous otherwise)', () => {
  assert.ok(maths.length > 0 && chem.length > 0);
});

test('at most three items, each with a question and an answer, ids unique', () => {
  for (const lesson of [...maths, ...chem]) {
    const picks = pickSelfTest(lesson, 'ar');
    assert.ok(picks.length <= SELF_TEST_COUNT, lesson.id);
    assert.equal(new Set(picks.map(p => p.id)).size, picks.length, lesson.id);
    for (const p of picks) {
      assert.ok(p.question.trim() && p.answer.trim(), `${lesson.id}: ${p.id}`);
    }
  }
});

test('nothing on screen claims verification, in either language', () => {
  for (const lang of ['ar', 'en'] as const) {
    for (const lesson of [...maths, ...chem]) {
      const text = JSON.stringify(pickSelfTest(lesson, lang));
      assert.doesNotMatch(text, /تم التحقق|verified/i, lesson.id);
    }
  }
});

test('book items come first, are cited, and the same rng gives the same book picks', () => {
  const lesson = maths.find(l => bookItemsForLesson(l.id).length > 0);
  assert.ok(lesson, 'expected a Grade 10 maths lesson with served book items');
  const a = pickSelfTest(lesson, 'ar', { rng: () => 0 });
  const b = pickSelfTest(lesson, 'ar', { rng: () => 0 });
  assert.equal(a[0]!.source, 'book');
  assert.match(a[0]!.label ?? '', /ص|اختبار/);
  assert.deepEqual(a.filter(p => p.source === 'book').map(p => p.id), b.filter(p => p.source === 'book').map(p => p.id));
});

test('a generated item is labelled by the screen, not here, and carries no book caveat', () => {
  for (const lesson of [...maths, ...chem]) {
    for (const p of pickSelfTest(lesson, 'ar')) {
      if (p.source === 'generated') assert.deepEqual([p.label, p.caveat], [null, null], p.id);
    }
  }
});

test('chemistry never draws book items or maths, and a lesson whose family is undetected gets nothing', () => {
  for (const lesson of chem) {
    const picks = pickSelfTest(lesson, 'ar');
    assert.ok(picks.every(p => p.source === 'generated'), lesson.id);
    if (detectChemFamily(lessonTextBlob(lesson.titleAr || lesson.titleEn, lesson)) === 'general_chem') {
      assert.deepEqual(picks, [], lesson.id);
    }
  }
});
