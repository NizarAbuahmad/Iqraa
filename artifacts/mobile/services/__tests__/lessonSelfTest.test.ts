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

test('book answers are the clean typed key, never the guide text layer\'s flattened fractions', () => {
  const seen = new Map<string, string>();
  for (const id of ['kbl-math-s1-nccd-u1_l1', 'kbl-math-s1-nccd-u1_l2', 'kbl-math-s2-nccd-u6_l2']) {
    const lesson = maths.find(l => l.id === id);
    assert.ok(lesson, id);
    for (let k = 0; k < 40; k++) {
      for (const p of pickSelfTest(lesson, 'ar', { rng: () => k / 40 })) {
        if (p.source === 'book') seen.set(p.id, p.answer);
      }
    }
  }
  assert.ok(seen.size > 0);
  for (const [id, answer] of seen) assert.doesNotMatch(answer, /\d \d/, `${id}: ${answer}`);
  // The guide prints item 11 as «c < - 1 3»; it is reachable and served as c < −1/3.
  assert.equal(seen.get('book:bi-math-s1-teacher-guide-u1l2-11'), 'c < \u22121/3');
});

test('book items come first across the whole list, and a computed key carries the caveat', () => {
  for (const lesson of maths) {
    const picks = pickSelfTest(lesson, 'ar', { rng: () => 0.5 });
    const firstGenerated = picks.findIndex(p => p.source === 'generated');
    if (firstGenerated >= 0) assert.ok(picks.slice(firstGenerated).every(p => p.source === 'generated'), lesson.id);
    for (const p of picks.filter(x => x.source === 'book')) {
      const item = bookItemsForLesson(lesson.id).find(b => `book:${b.id}` === p.id)!;
      assert.equal(p.caveat !== null, item.status === 'computed', p.id);
    }
  }
});

test('chemistry draws only generated items (never book items); undetected family gets nothing', () => {
  for (const lesson of chem) {
    const picks = pickSelfTest(lesson, 'ar');
    assert.ok(picks.every(p => p.source === 'generated'), lesson.id);
    if (detectChemFamily(lessonTextBlob(lesson.titleAr || lesson.titleEn, lesson)) === 'general_chem') {
      assert.deepEqual(picks, [], lesson.id);
    }
  }
});

test('a chemistry lesson whose family cannot be detected gets nothing, not maths and not the general bank', () => {
  const real = chem[0]!;
  // Same id (so its own subject is still chemistry), with every word the detector reads removed.
  const stripped = { ...real, titleAr: '', titleEn: '', objectives: [], keyConceptsAr: [], keyConceptsEn: [] } as typeof real;
  assert.equal(detectChemFamily(lessonTextBlob('', stripped)), 'general_chem');
  assert.deepEqual(pickSelfTest(stripped, 'ar'), []);
  assert.deepEqual(pickSelfTest(stripped, 'en'), []);
});
