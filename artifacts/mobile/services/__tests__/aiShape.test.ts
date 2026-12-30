import assert from 'node:assert/strict';
import test from 'node:test';

import { shapeActivity, shapeInfographic, shapeLessonPlan, shapeQuiz, shapeSlides, shapeWorksheet } from '../ai/aiShape.ts';
import { buildRevisionDeck } from '../lessonSlides.ts';
import { buildScopeRequest } from '../wideScopeRequest.ts';

// A live reply can be «successful» and still hold a list or an object where the app reads text. The slide builder
// called `.trim()` on it and the teacher got «تعذّر إتمام العملية» for that lesson every time, the pool serving the
// same reply again.

test('a plan field that arrives as a list or an object is read as lines of text', () => {
  const plan = shapeLessonPlan({
    homework: ['حل السؤال 1', 'حل السؤال 2'],
    differentiation: { low: 'دعم', high: 'إثراء' },
    closure: 'تلخيص',
    objectives: 'أوضح الطفو',
    materials: [{ name: 'كأس' }],
  } as never);
  assert.equal(plan.homework, 'حل السؤال 1\nحل السؤال 2');
  assert.equal(plan.differentiation, 'دعم\nإثراء');
  assert.equal(plan.closure, 'تلخيص');
  assert.deepEqual(plan.objectives, ['أوضح الطفو']);
  assert.deepEqual(plan.materials, ['كأس']);
  assert.equal('priorReview' in plan, false);
});

test('slides that are missing, not a list, or hold broken entries never reach the deck builder as they are', () => {
  assert.deepEqual(shapeSlides(undefined), []);
  assert.deepEqual(shapeSlides({ a: 1 }), []);
  const [slide, ...rest] = shapeSlides([
    null,
    { type: 'question', title: 't', content: ['سطر 1', 'سطر 2'], options: 'x', graphCommands: [null, 'y=x'] },
  ]);
  assert.equal(rest.length, 0);
  assert.equal(slide!.content, 'سطر 1\nسطر 2');
  assert.equal(slide!.options, undefined);
  assert.deepEqual(slide!.graphCommands, ['y=x']);
});

test('a whole-book deck builds from a badly shaped reply', () => {
  const { units } = buildScopeRequest({ kind: 'book', gradeId: 'grade-10', subjectId: 'physics' } as never, 'ar')!;
  const deck = buildRevisionDeck(true, {
    units, phrase: 'الكتاب كاملًا', subject: 'الفيزياء', grade: 'الصف العاشر', includePractice: true,
    plan: shapeLessonPlan({ introduction: ['a'], homework: ['b'], guidedPractice: {} } as never),
    checks: shapeSlides([{ type: 'question', title: 't', content: ['c'] }]),
  });
  assert.ok(deck.slides.length > 4);
});

test('a worksheet with objects for text, a null question and a broken key reads as text', () => {
  const sheet = shapeWorksheet({
    title: { a: 'ورقة' }, instructions: ['أ', 'ب'],
    sections: [null, { type: 'short_answer', title: ['قسم'], questions: [null, { text: { q: 'سؤال' }, options: 'x', points: '2' }] }],
    answerKey: [null, { num: '1', answer: ['ج'], solution: 'خطوة' }],
  } as never);
  assert.equal(sheet.title, 'ورقة');
  assert.equal(sheet.instructions, 'أ\nب');
  assert.equal(sheet.sections.length, 1);
  assert.deepEqual(sheet.sections[0]!.questions, [{ text: 'سؤال', points: 2 }]);
  assert.deepEqual(sheet.answerKey, [{ num: 1, answer: 'ج', solution: ['خطوة'] }]);
});

test('a quiz and an activity get their lists even when the reply holds something else', () => {
  const quiz = shapeQuiz({ title: ['t'], questions: [null, { id: 1, text: { a: 'س' }, correctAnswer: ['ص'], options: [null, { a: 'خ' }] }] } as never);
  assert.equal(quiz.questions.length, 1);
  assert.equal(quiz.questions[0]!.text, 'س');
  assert.deepEqual(quiz.questions[0]!.options, ['خ']);
  const activity = shapeActivity({ title: 't', materials: 'ورق', steps: [null, { title: { a: 'خطوة' }, durationMin: '5' }] } as never);
  assert.deepEqual(activity.materials, ['ورق']);
  assert.deepEqual(activity.teacherTips, []);
  assert.deepEqual(activity.steps, [{ title: 'خطوة', durationMin: 5 }]);
  const info = shapeInfographic({ title: 't', keyFacts: 'x', sections: [{ heading: ['ع'] }], takeaway: ['خ'] } as never);
  assert.deepEqual(info.keyFacts, []);
  assert.deepEqual(info.sections, [{ heading: 'ع', points: [] }]);
});

test('a reply with nothing to show in it is refused, so it is not drawn as an empty paper', () => {
  assert.throws(() => shapeWorksheet({ title: 't', sections: 'نص' } as never));
  assert.throws(() => shapeQuiz({ title: 't', questions: [null] } as never));
  assert.throws(() => shapeActivity({ title: 't', steps: {} } as never));
});
