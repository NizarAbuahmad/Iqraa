import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertQuestions, markAtoms, type SourceQuestion } from '../bookPackConvert.ts';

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

test('a stem that points at a figure, table or earlier item it does not carry is dropped', () => {
  const stems = [
    'أجد مركبتي القوة كما في الشكل (21).',
    'ما العلاقة بينهما كما في النص المجاور؟',
    'باستخدام الجدول (3) الذي يمثل طاقات الروابط؛ أحسب ΔH.',
    'ما عدد الإلكترونات التي تشارك فيها كل من الذرات السابقة؟',
  ];
  assert.deepEqual(convertQuestions(stems.map((stem, i) => q({ id: `${i}`, stem }))).questions, []);
  // Words that only look like a reference stay.
  const kept = ['أصف الشكل الذي تتصخر فيه الرسوبيات.', 'ما ضرر السد على الأنظمة البيئية المجاورة؟', 'ما أنماط السلوك السابقة؟'];
  assert.equal(convertQuestions(kept.map((stem, i) => q({ id: `${i}`, stem }))).questions.length, 3);
});

test('charges and atomic numbers are marked so an Arabic line cannot move them', () => {
  assert.equal(markAtoms('أيون ₉F⁻ أم Na⁺؟'), 'أيون \u200E₉F⁻\u200E أم Na⁺\u200E؟');
  // Inside a formula, and in a unit's exponent, nothing is added.
  for (const s of ['H₂O و CO₂', '10⁻¹¹ m', 's⁻¹']) assert.equal(markAtoms(s), s);
});

test('a list of atoms keeps reading right to left', () => {
  assert.equal(markAtoms('₁₁Na ، ₁₂Mg'), '\u200E₁₁Na ،\u200F \u200E₁₂Mg');
});
