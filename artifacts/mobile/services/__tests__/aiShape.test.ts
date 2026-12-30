import assert from 'node:assert/strict';
import test from 'node:test';

import { shapeLessonPlan, shapeSlides } from '../ai/aiShape.ts';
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
