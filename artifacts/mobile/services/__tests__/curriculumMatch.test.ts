// artifacts/mobile/services/__tests__/curriculumMatch.test.ts
//
// The curriculum match card (docs/superpowers/specs/2027-01-01-curriculum-match-design.md) states FACTS about a
// generated quiz or worksheet: which lesson it was made for, how many questions came from the book or the bank, and
// how many of the lesson's key terms the text touches. It never scores, and it never says "verified": nothing here
// checks that a question's meaning matches the book. These tests pin the counting, the Arabic term matching (whole
// terms only, harakat / «ال» / ة-ه tolerated), and that a lesson without terms gives null, never "0 of 0".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCurriculumMatch,
  quizMatchQuestions,
  worksheetMatchQuestions,
  type MatchQuestion,
} from '../curriculumMatch.ts';

const q = (text: string, extra: Partial<MatchQuestion> = {}): MatchQuestion => ({ text, ...extra });

test('counts book/bank questions and the total', () => {
  const m = buildCurriculumMatch({
    questions: [q('a', { fromBank: true }), q('b'), q('c', { fromBank: true }), q('d')],
    scope: 'lesson',
    terms: [],
  });
  assert.equal(m.total, 4);
  assert.equal(m.bankCount, 2);
  assert.equal(m.scope, 'lesson');
});

test('a wide paper counts distinct per-question lesson ids', () => {
  const m = buildCurriculumMatch({
    questions: [q('a', { lessonId: 'l1' }), q('b', { lessonId: 'l2' }), q('c', { lessonId: 'l1' }), q('d')],
    scope: 'wide',
    terms: [],
  });
  assert.equal(m.lessonCount, 2);
});

test('a lesson with no terms gives null, never "0 of 0"', () => {
  const m = buildCurriculumMatch({ questions: [q('سؤال')], scope: 'lesson', terms: [] });
  assert.equal(m.termsTotal, null);
  assert.deepEqual(m.touched, []);
  assert.deepEqual(m.untouched, []);
});

test('blank and duplicate terms are ignored', () => {
  const m = buildCurriculumMatch({ questions: [q('الذرة')], scope: 'lesson', terms: ['', '  ', 'الذرة', 'الذرة'] });
  assert.equal(m.termsTotal, 1);
  assert.deepEqual(m.touched, ['الذرة']);
});

test('terms match whole words, tolerating harakat, «ال», ة/ه and hamza forms', () => {
  const m = buildCurriculumMatch({
    questions: [q('ما هي الذَرّة؟'), q('عرّف الأيون', { options: ['إلكترون', 'نواة'] })],
    scope: 'lesson',
    terms: ['ذرة', 'ايون', 'الكترون', 'مول'],
  });
  assert.deepEqual(m.touched.sort(), ['الكترون', 'ايون', 'ذرة'].sort());
  assert.deepEqual(m.untouched, ['مول']);
  assert.equal(m.termsTotal, 4);
});

test('a term does not match inside a longer word', () => {
  const m = buildCurriculumMatch({ questions: [q('المذرّة والتذرية')], scope: 'lesson', terms: ['ذرة'] });
  assert.deepEqual(m.touched, []);
  assert.deepEqual(m.untouched, ['ذرة']);
});

test('a multi-word term matches even when its second word carries «ال»', () => {
  const m = buildCurriculumMatch({
    questions: [q('اذكر خصائص الجدول الدوري')],
    scope: 'lesson',
    terms: ['الجدول الدوري'],
  });
  assert.deepEqual(m.touched, ['الجدول الدوري']);
});

test('English terms match case-insensitively on whole words', () => {
  const m = buildCurriculumMatch({
    questions: [q('Choose the correct Noun.', { options: ['verb', 'adjective'] })],
    scope: 'lesson',
    terms: ['noun', 'verb', 'adverb'],
  });
  assert.deepEqual(m.touched.sort(), ['noun', 'verb']);
  assert.deepEqual(m.untouched, ['adverb']);
});

test('an empty result does not crash and touches nothing', () => {
  const m = buildCurriculumMatch({ questions: [], scope: 'none', terms: ['ذرة'] });
  assert.equal(m.total, 0);
  assert.equal(m.bankCount, 0);
  assert.equal(m.scope, 'none');
  assert.deepEqual(m.touched, []);
});

test('the output has no score-like field', () => {
  const m = buildCurriculumMatch({ questions: [q('a')], scope: 'lesson', terms: ['x'] });
  for (const key of Object.keys(m)) assert.doesNotMatch(key, /score|percent|pass|verified|match(ed)?$/i, key);
});

test('adapters flatten a quiz and a worksheet into match questions', () => {
  const quiz = quizMatchQuestions({
    questions: [{ text: 'q1', options: ['a', 'b'], fromBank: true, lessonId: 'l1' }, { text: 'q2' }],
  });
  assert.deepEqual(quiz, [
    { text: 'q1', options: ['a', 'b'], fromBank: true, lessonId: 'l1' },
    { text: 'q2', options: undefined, fromBank: undefined, lessonId: undefined },
  ]);
  const ws = worksheetMatchQuestions({
    sections: [{ questions: [{ text: 'w1' }, { text: 'w2', fromBank: true }] }, { questions: [{ text: 'w3' }] }],
  });
  assert.deepEqual(ws.map(x => x.text), ['w1', 'w2', 'w3']);
  assert.equal(ws[1].fromBank, true);
});

test('a term whose words are split across two questions is untouched', () => {
  const m = buildCurriculumMatch({
    questions: [q('ما هو الجدول'), q('الدوري هو')],
    scope: 'lesson',
    terms: ['الجدول الدوري'],
  });
  assert.deepEqual(m.touched, []);
  assert.deepEqual(m.untouched, ['الجدول الدوري']);
});

test('the same multi-word term inside ONE question is touched', () => {
  const m = buildCurriculumMatch({
    questions: [q('ما هو الجدول الدوري؟'), q('عرّف الذرة')],
    scope: 'lesson',
    terms: ['الجدول الدوري'],
  });
  assert.deepEqual(m.touched, ['الجدول الدوري']);
});

test('a term split between a question text and its first option is untouched', () => {
  const m = buildCurriculumMatch({
    questions: [q('ما هو الجدول', { options: ['الدوري', 'نواة'] })],
    scope: 'lesson',
    terms: ['الجدول الدوري'],
  });
  assert.deepEqual(m.touched, []);
  assert.deepEqual(m.untouched, ['الجدول الدوري']);
});

test('a term followed by «،» or «.» still matches', () => {
  const m = buildCurriculumMatch({
    questions: [q('اذكر الذرة، ثم النواة.')],
    scope: 'lesson',
    terms: ['الذرة', 'النواة'],
  });
  assert.deepEqual(m.touched.sort(), ['الذرة', 'النواة'].sort());
  assert.deepEqual(m.untouched, []);
});

test('ى and ي are the same letter for matching', () => {
  const m = buildCurriculumMatch({
    questions: [q('ما المعنى الحرفي؟')],
    scope: 'lesson',
    terms: ['معني'],
  });
  assert.deepEqual(m.touched, ['معني']);
  assert.equal(m.termsTotal, 1);
});

test('a punctuation-only term gives termsTotal null', () => {
  const m = buildCurriculumMatch({ questions: [q('سؤال')], scope: 'lesson', terms: ['؟', '.', '،'] });
  assert.equal(m.termsTotal, null);
  assert.deepEqual(m.touched, []);
  assert.deepEqual(m.untouched, []);
});

test('lessonCount is 0 for a lesson scope with no per-question lessonId', () => {
  const m = buildCurriculumMatch({ questions: [q('a'), q('b')], scope: 'lesson', terms: [] });
  assert.equal(m.scope, 'lesson');
  assert.equal(m.lessonCount, 0);
});
