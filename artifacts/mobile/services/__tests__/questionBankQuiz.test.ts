import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUIZ_TYPE_ORDER } from '@workspace/exam-paper';
import type { BankQuestion } from '../questionBank.ts';
import {
  bankRowsToQuiz,
  dominantSkipReason,
  quizDurationMinutes,
  quizLanguageForRows,
  quizQuestionFromBank,
  uniformSkipReason,
  type QuizSkip,
} from '../questionBankQuiz.ts';

let n = 0;
function row(partial: Partial<BankQuestion>): BankQuestion {
  n += 1;
  return {
    id: `r${n}`,
    lessonId: 'kbl-x',
    type: 'multiple_choice',
    body: {},
    expectedAnswer: {},
    rubric: null,
    difficulty: 'standard',
    marks: 2,
    gradingMode: 'auto',
    keyBasis: 'ai_unchecked',
    verification: null,
    origin: 'ai_batch',
    mine: false,
    ...partial,
  } as BankQuestion;
}

const mc = (body: Record<string, unknown>, expectedAnswer: Record<string, unknown>, extra: Partial<BankQuestion> = {}) =>
  row({ type: 'multiple_choice', body, expectedAnswer, ...extra });
const opts = [
  { id: 'a', text: 'أ' },
  { id: 'b', text: 'ب' },
  { id: 'c', text: 'ج' },
];
const okMc = () => mc({ stem: 'سؤال', options: opts }, { optionIds: ['b'] });

test('multiple choice converts', () => {
  const q = quizQuestionFromBank(okMc(), 'ar');
  assert.ok(typeof q === 'object');
  assert.equal(q.type, 'multiple_choice');
  assert.equal(q.text, 'سؤال');
  assert.deepEqual(q.options, ['أ', 'ب', 'ج']);
  assert.equal(q.correctAnswer, 'ب');
  assert.equal(q.points, 2);
  assert.equal(q.explanation, '');
  assert.equal(q.id, '');
});

test('multiple choice skips', () => {
  const skip = (r: BankQuestion) => quizQuestionFromBank(r, 'ar');
  assert.equal(skip(mc({ stem: 's', options: opts, multiSelect: true }, { optionIds: ['a', 'b'] })), 'multi_select');
  assert.equal(skip(mc({ stem: 's', options: [opts[0]] }, { optionIds: ['a'] })), 'options');
  assert.equal(skip(mc({ stem: 's', options: [opts[0], { id: 'z', text: ' أ ' }] }, { optionIds: ['a'] })), 'options');
  assert.equal(skip(mc({ stem: 's', options: opts }, { optionIds: ['a', 'b'] })), 'key');
  assert.equal(skip(mc({ stem: 's', options: opts }, { optionIds: ['zz'] })), 'key');
  assert.equal(skip(mc({ stem: '  ', options: opts }, { optionIds: ['a'] })), 'text');
});

test('true/false', () => {
  const tf = (value: unknown) => row({ type: 'true_false', body: { statement: 'عبارة' }, expectedAnswer: { value } });
  const t = quizQuestionFromBank(tf(true), 'ar');
  const f = quizQuestionFromBank(tf(false), 'ar');
  assert.ok(typeof t === 'object' && typeof f === 'object');
  assert.deepEqual(t.options, ['صح', 'خطأ']);
  assert.equal(t.correctAnswer, 'صح');
  assert.equal(f.correctAnswer, 'خطأ');
  assert.equal(quizQuestionFromBank(tf('true'), 'ar'), 'key');
  const en = quizQuestionFromBank(tf(false), 'en');
  assert.ok(typeof en === 'object');
  assert.deepEqual(en.options, ['True', 'False']);
  assert.equal(en.correctAnswer, 'False');
  assert.equal(quizQuestionFromBank(row({ type: 'true_false', body: { statement: '' }, expectedAnswer: { value: true } }), 'ar'), 'text');
});

test('fill blank', () => {
  const fb = (template: string, blanks: unknown) =>
    row({ type: 'fill_blank', body: { template }, expectedAnswer: { blanks } });
  const q = quizQuestionFromBank(fb('ناتج {{1}} هو', [{ accept: [' ٤ ', '4'] }]), 'ar');
  assert.ok(typeof q === 'object');
  assert.ok(q.text.includes('______'));
  assert.ok(!q.text.includes('{{'));
  assert.equal(q.correctAnswer, '٤');
  assert.equal(quizQuestionFromBank(fb('{{1}} و {{2}}', [{ accept: ['a'] }, { accept: ['b'] }]), 'ar'), 'blanks');
  assert.equal(quizQuestionFromBank(fb('لا فراغ', [{ accept: ['a'] }]), 'ar'), 'blanks');
  assert.equal(quizQuestionFromBank(fb('{{1}}', [{ accept: [] }]), 'ar'), 'key');
  assert.equal(quizQuestionFromBank(fb('{{1}}', []), 'ar'), 'key');
});

test('short answer', () => {
  const sa = (prompt: string, modelAnswer: unknown) =>
    row({ type: 'short_answer', body: { prompt }, expectedAnswer: { modelAnswer } });
  const q = quizQuestionFromBank(sa('اشرح', 'لأن'), 'ar');
  assert.ok(typeof q === 'object');
  assert.equal(q.text, 'اشرح');
  assert.equal(q.correctAnswer, 'لأن');
  assert.equal(quizQuestionFromBank(sa('اشرح', ''), 'ar'), 'key');
  assert.equal(quizQuestionFromBank(sa('', 'x'), 'ar'), 'text');
});

test('other types are skipped as type', () => {
  for (const type of ['matching', 'open_ended', 'problem_solving', 'practical_task'] as const) {
    assert.equal(quizQuestionFromBank(row({ type }), 'ar'), 'type');
  }
});

test('bankRowsToQuiz orders by QUIZ_TYPE_ORDER and totals', () => {
  const rows = [
    row({ type: 'short_answer', body: { prompt: 'p' }, expectedAnswer: { modelAnswer: 'm' }, marks: 4 }),
    mc({ stem: 's', options: opts }, { optionIds: ['a'] }, { marks: 1 }),
    row({ type: 'fill_blank', body: { template: 'x {{1}}' }, expectedAnswer: { blanks: [{ accept: ['y'] }] }, marks: 3 }),
    row({ type: 'true_false', body: { statement: 't' }, expectedAnswer: { value: true }, marks: 2 }),
  ];
  const { quiz, eligible, skipped } = bankRowsToQuiz(rows, { lang: 'ar', title: 'ورقة' });
  assert.ok(quiz);
  assert.equal(eligible, 4);
  assert.deepEqual(skipped, []);
  const want = QUIZ_TYPE_ORDER.filter(t => rows.some(r => r.type === t));
  assert.deepEqual(want, ['multiple_choice', 'true_false', 'fill_blank', 'short_answer']);
  assert.deepEqual(quiz.questions.map(q => q.type), want);
  assert.deepEqual(quiz.questions.map(q => q.id), ['bq-1', 'bq-2', 'bq-3', 'bq-4']);
  assert.deepEqual(quiz.questions.map(q => q.points), [1, 2, 3, 4]);
  assert.equal(quiz.totalPoints, 10);
  assert.equal(quiz.title, 'ورقة');
  assert.equal(quiz.duration, 10);
});

test('stable within a type', () => {
  const a = mc({ stem: 'one', options: opts }, { optionIds: ['a'] });
  const b = mc({ stem: 'two', options: opts }, { optionIds: ['a'] });
  const { quiz } = bankRowsToQuiz([a, b], { lang: 'ar', title: 't' });
  assert.deepEqual(quiz?.questions.map(q => q.text), ['one', 'two']);
});

test('quizDurationMinutes', () => {
  const got = [1, 5, 6, 10, 11, 20].map(quizDurationMinutes);
  assert.deepEqual(got, [10, 10, 15, 20, 25, 40]);
});

test('visual carried; no provenance fields', () => {
  const visual = { kind: 'angles', a: 1 };
  const withV = quizQuestionFromBank(mc({ stem: 's', options: opts, visual }, { optionIds: ['a'] }), 'ar');
  const without = quizQuestionFromBank(okMc(), 'ar');
  assert.ok(typeof withV === 'object' && typeof without === 'object');
  assert.deepEqual(withV.visual, visual);
  assert.equal('visual' in without, false);
  for (const q of [withV, without]) {
    assert.equal('fromBank' in q, false);
    assert.equal('lessonId' in q, false);
    assert.equal('lesson' in q, false);
  }
});

test('nothing converts', () => {
  const rows = [row({ type: 'matching' }), row({ type: 'open_ended' })];
  const r = bankRowsToQuiz(rows, { lang: 'ar', title: 't' });
  assert.equal(r.quiz, null);
  assert.equal(r.eligible, 0);
  assert.deepEqual(r.skipped, rows.map(x => ({ id: x.id, reason: 'type' })));
});

test('dominantSkipReason', () => {
  const s = (...reasons: QuizSkip['reason'][]): QuizSkip[] => reasons.map((reason, i) => ({ id: `${i}`, reason }));
  assert.equal(dominantSkipReason([]), null);
  assert.equal(dominantSkipReason(s('key', 'text', 'text')), 'text');
  assert.equal(dominantSkipReason(s('text', 'key')), 'key');
  assert.equal(dominantSkipReason(s('blanks', 'type', 'blanks', 'type')), 'type');
});

test('marks must be a positive finite number (the API returns a number, so a string is refused)', () => {
  for (const marks of [0, -1, NaN, Infinity, '1']) {
    assert.equal(quizQuestionFromBank({ ...okMc(), marks: marks as unknown as number }, 'ar'), 'marks', String(marks));
  }
});

test('option with a missing or empty id skips as options', () => {
  const noId = mc({ stem: 's', options: [{ text: 'أ' }, { id: 'b', text: 'ب' }] }, { optionIds: ['b'] });
  const emptyId = mc({ stem: 's', options: [{ id: '', text: 'أ' }, { id: 'b', text: 'ب' }] }, { optionIds: [''] });
  assert.equal(quizQuestionFromBank(noId, 'ar'), 'options');
  assert.equal(quizQuestionFromBank(emptyId, 'ar'), 'options');
});

// Intended order (plan): multi_select, options, key, text for multiple choice; text before key for the others;
// blanks before key for fill_blank. Each row below has TWO faults, so reordering the checks fails a test.
test('skip precedence with two faults per row', () => {
  const one = [opts[0]];
  assert.equal(
    quizQuestionFromBank(mc({ stem: 's', options: one, multiSelect: true }, { optionIds: ['a'] }), 'ar'),
    'multi_select',
  );
  assert.equal(quizQuestionFromBank(mc({ stem: 's', options: one }, { optionIds: ['a', 'b'] }), 'ar'), 'options');
  assert.equal(quizQuestionFromBank(mc({ stem: '', options: opts }, { optionIds: ['a', 'b'] }), 'ar'), 'key');
  assert.equal(
    quizQuestionFromBank(row({ type: 'true_false', body: { statement: '' }, expectedAnswer: { value: 'true' } }), 'ar'),
    'text',
  );
  assert.equal(
    quizQuestionFromBank(
      row({ type: 'fill_blank', body: { template: '{{1}} {{2}}' }, expectedAnswer: { blanks: [{ accept: [] }] } }),
      'ar',
    ),
    'blanks',
  );
});

test('source stays pure', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'questionBankQuiz.ts'), 'utf8');
  for (const bad of ['fromBank', 'react-native', 'apiClient', 'palette']) {
    assert.equal(src.includes(bad), false, bad);
  }
  // Only import / require specifiers: the word "export" must not trip it.
  const specifiers = [...src.matchAll(/(?:from\s+|import\s+|require\()\s*['"]([^'"]+)['"]/g)].map(m => m[1]!);
  assert.ok(specifiers.length > 0);
  for (const spec of specifiers) assert.equal(/(^|[^@\w])expo/.test(spec), false, spec);
});

test('uniformSkipReason is the shared reason, or null when mixed or empty', () => {
  const s = (...reasons: QuizSkip['reason'][]): QuizSkip[] => reasons.map((reason, i) => ({ id: `${i}`, reason }));
  assert.equal(uniformSkipReason([]), null);
  assert.equal(uniformSkipReason(s('marks')), 'marks');
  assert.equal(uniformSkipReason(s('type', 'type', 'type')), 'type');
  assert.equal(uniformSkipReason(s('type', 'key')), null);
  assert.equal(uniformSkipReason(s('blanks', 'type', 'blanks')), null);
});

test('quizLanguageForRows picks the true/false pair: Arabic, English, mixed, empty, notation, fallback', () => {
  const q = (text: string) => mc({ stem: text, options: opts }, { optionIds: ['a'] });
  assert.equal(quizLanguageForRows([], 'en'), 'en');
  assert.equal(quizLanguageForRows([], 'ar'), 'ar');
  assert.equal(quizLanguageForRows([q('ما قيمة س؟'), q('احسب المشتقة')], 'en'), 'ar');
  assert.equal(quizLanguageForRows([q('What is x?'), q('Differentiate f(x)')], 'ar'), 'en');
  // exactly half Arabic counts as Arabic; fewer than half does not
  assert.equal(quizLanguageForRows([q('ما قيمة س؟'), q('What is x?')], 'en'), 'ar');
  assert.equal(quizLanguageForRows([q('ما قيمة س؟'), q('What a'), q('Is it b')], 'ar'), 'en');
  assert.equal(quizLanguageForRows([q('أجد قيمة f(x) = x^2 - 4x + 3 عند x = 2')], 'en'), 'ar');
  // pure notation abstains: it neither tips a paper nor counts against it
  assert.equal(quizLanguageForRows([q('2^3 = 8'), q('f(x)=x^2'), q('ما قيمة س؟')], 'en'), 'ar');
  assert.equal(quizLanguageForRows([q('2^3 = 8'), q('f(x)=x^2'), q('What is x?')], 'ar'), 'en');
  assert.equal(quizLanguageForRows([q('2^3 = 8'), q('f(x)=x^2')], 'ar'), 'ar');
  assert.equal(quizLanguageForRows([q('2^3 = 8'), q('f(x)=x^2')], 'en'), 'en');
  // each type reads its own main field
  assert.equal(quizLanguageForRows([row({ type: 'true_false', body: { statement: 'العبارة صحيحة' }, expectedAnswer: { value: true } })], 'en'), 'ar');
  assert.equal(quizLanguageForRows([row({ type: 'fill_blank', body: { template: 'الناتج {{1}}' }, expectedAnswer: {} })], 'en'), 'ar');
  assert.equal(quizLanguageForRows([row({ type: 'short_answer', body: { prompt: 'Explain' }, expectedAnswer: {} })], 'ar'), 'en');
});
