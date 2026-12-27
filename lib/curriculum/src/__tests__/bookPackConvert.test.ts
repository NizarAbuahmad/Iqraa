import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertQuestions, type SourceQuestion } from '../bookPackConvert.ts';

const q = (over: Partial<SourceQuestion>): SourceQuestion => ({
  id: 'x', type: 'short_answer', stem: 'س', answer: 'ج', goals: [0], page: 3, part: 'check', ...over,
});

test('keeps only answered, unsuspected questions', () => {
  const out = convertQuestions([q({ id: 'a' }), q({ id: 'b', answer: ' ' }), q({ id: 'c', suspect: 'guide is wrong', stem: 'ث' })]);
  assert.deepEqual(out.questions.map(x => x.id), ['a']);
  assert.deepEqual(out.dropped.map(d => [d.id, d.reason]), [['b', 'no answer'], ['c', 'suspect']]);
});

test('a lettered choice answer becomes the option it names, or the item is dropped', () => {
  const options = ['الغرانيت', 'البازلت.'];
  const mc = (id: string, answer: string) => q({ id, stem: id, type: 'multiple_choice', options, answer });
  const out = convertQuestions([mc('a', 'أ. الغرانيت'), mc('b', 'ب- البازلت'), mc('c', 'ب) البازلت.'), mc('d', 'د. الرخام'),
    q({ id: 'e', stem: 'e', type: 'multiple_choice', options: undefined })]);
  assert.deepEqual(out.questions.map(x => x.answer), ['الغرانيت', 'البازلت.', 'البازلت.']);
  assert.deepEqual(out.dropped.map(d => [d.id, d.reason]), [['d', 'answer is not an option'], ['e', 'no options']]);
});

test('true/false gets the pair; anything else as its key is dropped', () => {
  const out = convertQuestions([q({ type: 'true_false', answer: 'خطأ' }), q({ id: 'y', stem: 'ص', type: 'true_false', answer: 'ربما' })]);
  assert.deepEqual(out.questions[0]!.options, ['صح', 'خطأ']);
  assert.equal(out.dropped[0]!.reason, 'answer is not an option');
});

test('the same stem twice in a lesson is kept once', () => {
  const out = convertQuestions([q({ id: 'a' }), q({ id: 'b', stem: 'س ' })]);
  assert.deepEqual(out.dropped.map(d => [d.id, d.reason]), [['b', 'repeated stem']]);
});

test('source-only fields do not reach the pack', () => {
  const [kept] = convertQuestions([q({ book: 'exercise', note: 'x' } as never)]).questions;
  assert.deepEqual(Object.keys(kept!).sort(), ['answer', 'book', 'goals', 'id', 'page', 'part', 'stem', 'type']);
});
