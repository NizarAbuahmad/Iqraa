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

const exerciseItems = (lessonId: string) => bookItemsForLesson(lessonId).filter(b => b.kind === 'exercise');

test('book items come first, are cited, and the same rng gives the same book picks', () => {
  const lesson = maths.find(l => exerciseItems(l.id).length > 0);
  assert.ok(lesson, 'expected a Grade 10 maths lesson with served exercise items');
  const a = pickSelfTest(lesson, 'ar', { rng: () => 0 });
  const b = pickSelfTest(lesson, 'ar', { rng: () => 0 });
  assert.equal(a[0]!.source, 'book');
  assert.match(a[0]!.label ?? '', /ص/);
  assert.deepEqual(a.filter(p => p.source === 'book').map(p => p.id), b.filter(p => p.source === 'book').map(p => p.id));
});

test('a generated item is labelled by the screen, not here, and carries no book caveat', () => {
  for (const lesson of [...maths, ...chem]) {
    for (const p of pickSelfTest(lesson, 'ar')) {
      if (p.source === 'generated') assert.deepEqual([p.label, p.caveat], [null, null], p.id);
    }
  }
});

test('book answers and stems are the clean typed form, never the guide text layer\'s flattened fractions', () => {
  const seen = new Map<string, { question: string; answer: string }>();
  for (const id of ['kbl-math-s1-nccd-u1_l1', 'kbl-math-s1-nccd-u1_l2', 'kbl-math-s2-nccd-u6_l2']) {
    const lesson = maths.find(l => l.id === id);
    assert.ok(lesson, id);
    for (let k = 0; k < 40; k++) {
      for (const p of pickSelfTest(lesson, 'ar', { rng: () => k / 40 })) {
        if (p.source === 'book') seen.set(p.id, { question: p.question, answer: p.answer });
      }
    }
  }
  assert.ok(seen.size > 0);
  for (const [id, { question, answer }] of seen) {
    assert.doesNotMatch(answer, /\d \d/, `${id}: ${answer}`);
    assert.doesNotMatch(question, /\d \d|\^/, `${id}: ${question}`);
  }
});

test('the end-of-unit test is never served: every book pick is an `exercise` item, whatever the lesson or seed', () => {
  // The unit test's answers are printed in the teacher's guide only. The item that
  // used to be the regression for flattened fractions (u1l2-11, «c < - 1 3») is a
  // unit-test item, so it can no longer be reached; this sweeps every Grade 10
  // maths lesson instead, and the flattened-fraction check above runs on exercises.
  const unitTest = new Set(maths.flatMap(l => bookItemsForLesson(l.id).filter(b => b.kind !== 'exercise').map(b => `book:${b.id}`)));
  assert.ok(unitTest.size > 0, 'expected unit-test items in the data, or this proves nothing');
  assert.ok(unitTest.has('book:bi-math-s1-teacher-guide-u1l2-11'));
  let books = 0;
  for (const lesson of maths) {
    for (let k = 0; k < 20; k++) {
      for (const lang of ['ar', 'en'] as const) {
        for (const p of pickSelfTest(lesson, lang, { rng: () => k / 20 })) {
          assert.equal(unitTest.has(p.id), false, `${lesson.id}: ${p.id}`);
          assert.doesNotMatch(`${p.label ?? ''} ${p.question}`, /اختبار نهاية الوحدة|end-of-unit|unit test/i, `${lesson.id}: ${p.id}`);
          if (p.source === 'book') {
            books++;
            assert.doesNotMatch(p.answer, /\d \d/, `${lesson.id}: ${p.id}`);
          }
        }
      }
    }
  }
  assert.ok(books > 0, 'expected book exercises to be served somewhere');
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
