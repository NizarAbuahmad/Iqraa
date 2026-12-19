import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { QuizQuestion, WorksheetQuestion } from '../ai/AIService.ts';
import type { BankQuestion } from '../questionBank.ts';
import { quizQuestionFromBank, bankRowsToQuiz } from '../questionBankQuiz.ts';
import { bankRowsToWorksheet } from '../questionBankWorksheet.ts';
import { worksheetPaperInputs } from '../questionBankSavePaper.ts';
import {
  bankQuestionFromPaper,
  bankQuestionsFromPaper,
  type PaperQuestionInput,
  type BankSaveQuestion,
} from '../questionBankFromPaper.ts';

const quiz = (q: Partial<QuizQuestion>, tier: PaperQuestionInput['tier'] = 'medium'): PaperQuestionInput => ({
  kind: 'quiz',
  tier,
  question: { id: 'q1', type: 'short_answer', text: 'ما عاصمة الأردن؟', correctAnswer: 'عمّان', points: 2, explanation: '', ...q } as QuizQuestion,
});
const ws = (q: Partial<WorksheetQuestion>, extra: Partial<PaperQuestionInput> = {}): PaperQuestionInput => ({
  kind: 'worksheet',
  tier: 'medium',
  question: { text: 'ما عاصمة الأردن؟', answer: 'عمّان', points: 2, ...q },
  // The converter reads a worksheet's key from `answer` on the input (the screen's answer-key lookup), not from the question.
  answer: 'answer' in q ? q.answer : 'عمّان',
  ...extra,
});
const ok = (i: PaperQuestionInput): BankSaveQuestion => {
  const out = bankQuestionFromPaper(i);
  assert.ok(typeof out === 'object', `expected a question, got ${String(out)}`);
  return out;
};

test('multiple choice: id of the option equal to the answer', () => {
  const q = ok(quiz({ type: 'multiple_choice', text: 'سؤال', options: ['أ', 'ب', 'ج'], correctAnswer: 'ب' }));
  assert.equal(q.type, 'multiple_choice');
  assert.deepEqual(q.body, { stem: 'سؤال', options: [{ id: 'o1', text: 'أ' }, { id: 'o2', text: 'ب' }, { id: 'o3', text: 'ج' }] });
  assert.deepEqual(q.expectedAnswer, { optionIds: ['o2'] });
});

test('multiple choice skips: options, key', () => {
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: ['أ'], correctAnswer: 'أ' })), 'options');
  // the server needs three or more options
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: ['أ', 'ب'], correctAnswer: 'أ' })), 'options');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: ['صح', 'خطأ'], correctAnswer: 'صح' })), 'options');
  assert.equal(bankQuestionFromPaper(ws({ options: ['صح', 'خطأ'], answer: 'صح' }, { sectionType: 'multiple_choice' })), 'options');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: ['أ', 'أ'], correctAnswer: 'أ' })), 'options');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: ['أ', ''], correctAnswer: 'أ' })), 'options');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: ['أ', 'ب', 'ج'], correctAnswer: 'د' })), 'key');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: ['أ', 'ب', 'ج'], correctAnswer: '' })), 'key');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', text: ' ', options: ['أ', 'ب', 'ج'], correctAnswer: 'أ' })), 'text');
});

test('true/false: ar and en pairs', () => {
  const a = ok(quiz({ type: 'true_false', text: 'عبارة', options: ['صح', 'خطأ'], correctAnswer: 'خطأ' }));
  assert.deepEqual(a.body, { statement: 'عبارة' });
  assert.deepEqual(a.expectedAnswer, { value: false });
  assert.deepEqual(ok(quiz({ type: 'true_false', correctAnswer: 'True' })).expectedAnswer, { value: true });
  assert.equal(bankQuestionFromPaper(quiz({ type: 'true_false', correctAnswer: 'ربما' })), 'key');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'true_false', text: '', correctAnswer: 'صح' })), 'text');
});

test('fill blank: one underscore run becomes {{1}}', () => {
  const q = ok(quiz({ type: 'fill_blank', text: 'عاصمة الأردن هي ______.', correctAnswer: 'عمّان' }));
  assert.deepEqual(q.body, { template: 'عاصمة الأردن هي {{1}}.' });
  assert.deepEqual(q.expectedAnswer, { blanks: [{ accept: ['عمّان'] }] });
  assert.equal(ok(quiz({ type: 'fill_blank', text: 'x __________ y', correctAnswer: '3' })).body['template'], 'x {{1}} y');
});

test('fill blank skips: none, several, no key, only a blank, too long', () => {
  assert.equal(bankQuestionFromPaper(quiz({ type: 'fill_blank', text: ' ______ ', correctAnswer: 'a' })), 'text');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'fill_blank', text: 'x'.repeat(4001) + ' ___', correctAnswer: 'a' })), 'text');
  assert.equal(bankQuestionFromPaper(quiz({ text: 'x'.repeat(4001) })), 'text');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: ['a'.repeat(501), 'b', 'c'], correctAnswer: 'b' })), 'text');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'fill_blank', text: 'لا فراغ', correctAnswer: 'a' })), 'blanks');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'fill_blank', text: '______ و ______', correctAnswer: 'a' })), 'blanks');
  assert.equal(bankQuestionFromPaper(quiz({ type: 'fill_blank', text: 'a ______', correctAnswer: ' ' })), 'key');
});

test('short answer', () => {
  const q = ok(quiz({}));
  assert.deepEqual(q.body, { prompt: 'ما عاصمة الأردن؟' });
  assert.deepEqual(q.expectedAnswer, { modelAnswer: 'عمّان', keyConcepts: ['عمّان'] });
  assert.equal(bankQuestionFromPaper(quiz({ text: '' })), 'text');
  assert.equal(bankQuestionFromPaper(quiz({ correctAnswer: '' })), 'key');
});

test('worksheet answer space is removed (ar, en, trailing spaces)', () => {
  const sp = {
    ar: '\n\nالإجابة:\n_________________________________\n_________________________________',
    en: '\n\nAnswer:\n_________________________________\n_________________________________',
  };
  for (const lang of ['ar', 'en'] as const) {
    for (const tail of ['', '  ', '\n']) {
      const q = ok(ws({ text: `ما هو ناتج 2x؟${sp[lang]}${tail}` }));
      assert.equal(q.type, 'short_answer');
      assert.deepEqual(q.body, { prompt: 'ما هو ناتج 2x؟' });
    }
  }
  // a maths item's own «الإجابة: ____» line is answer space too, not a blank
  const m = ok(ws({ text: 'احسب 3x + x.  الإجابة: ______', answer: '4x' }));
  assert.equal(m.type, 'short_answer');
  assert.deepEqual(m.body, { prompt: 'احسب 3x + x.' });
  // with the section type given, a fill_blank keeps its blank
  const f = ok(ws({ text: 'x + ___ = 10', answer: '3' }, { sectionType: 'fill_blank' }));
  assert.deepEqual(f.body, { template: 'x + {{1}} = 10' });
});

test('worksheet types are read from shape when no section type is passed', () => {
  assert.equal(ok(ws({ options: ['أ', 'ب', 'ج'], answer: 'ب' })).type, 'multiple_choice');
  assert.equal(bankQuestionFromPaper(ws({ options: ['أ', 'ب'], answer: 'ب' })), 'options');
  assert.equal(ok(ws({ options: ['صح', 'خطأ'], answer: 'صح' })).type, 'true_false');
  assert.equal(ok(ws({ options: ['True', 'False'], answer: 'False' })).type, 'true_false');
  assert.equal(ok(ws({ text: 'القلب هو ________', answer: 'عضلة' })).type, 'fill_blank');
  assert.equal(ok(ws({})).type, 'short_answer');
  assert.equal(bankQuestionFromPaper(ws({ text: 'a ____ b ____', answer: 'x' })), 'blanks');
});

test('unsupported types, figures and bank papers are skipped', () => {
  for (const t of ['match', 'order', 'spot_error', 'graph', 'draw']) {
    assert.equal(bankQuestionFromPaper(ws({}, { sectionType: t })), 'type');
  }
  assert.equal(bankQuestionFromPaper(quiz({ visual: { kind: 'x' } as never })), 'figure');
  assert.equal(bankQuestionFromPaper(ws({ visual: { kind: 'x' } as never })), 'figure');
  assert.equal(bankQuestionFromPaper(quiz({ id: 'bq-3' })), 'from_bank');
  assert.equal(bankQuestionFromPaper(ws({}, { fromBankPaper: true })), 'from_bank');
  // the offline bank's own marker is a different thing: a person-checked question is worth keeping
  assert.ok(typeof bankQuestionFromPaper(quiz({ fromBank: true })) === 'object');
});

test('marks: rounded to 2 decimals, > 0 and <= 20, else skipped', () => {
  assert.equal(ok(quiz({ points: 1.456 })).marks, 1.46);
  assert.equal(ok(quiz({ points: 20 })).marks, 20);
  for (const points of [0, -1, 20.5, Number.NaN, 0.001]) assert.equal(bankQuestionFromPaper(quiz({ points })), 'marks');
  assert.equal(bankQuestionFromPaper(ws({ points: undefined as never })), 'marks');
});

test('difficulty follows the screen tier', () => {
  assert.equal(ok(quiz({}, 'easy')).difficulty, 'basic');
  assert.equal(ok(quiz({}, 'medium')).difficulty, 'standard');
  assert.equal(ok(quiz({}, 'hard')).difficulty, 'advanced');
});

test('the result holds exactly the five keys', () => {
  assert.deepEqual(Object.keys(ok(quiz({}))).sort(), ['body', 'difficulty', 'expectedAnswer', 'marks', 'type']);
});

test('bankQuestionsFromPaper keeps indexes and reasons', () => {
  const out = bankQuestionsFromPaper([quiz({}), quiz({ points: 0 }), ws({}, { sectionType: 'match' }), quiz({ id: 'bq-1' })]);
  assert.deepEqual(out.questions.map(q => q.index), [0]);
  assert.deepEqual(out.skipped, [{ index: 1, reason: 'marks' }, { index: 2, reason: 'type' }, { index: 3, reason: 'from_bank' }]);
});

// ---- round trips ----
let n = 0;
function row(partial: Partial<BankQuestion>): BankQuestion {
  n += 1;
  return {
    id: `r${n}`, lessonId: 'kbl-x', type: 'multiple_choice', body: {}, expectedAnswer: {}, rubric: null,
    difficulty: 'standard', marks: 3, gradingMode: 'auto', keyBasis: 'ai_unchecked', verification: null,
    origin: 'ai_batch', mine: false, ...partial,
  } as BankQuestion;
}
const rows: BankQuestion[] = [
  row({ type: 'multiple_choice', body: { stem: 'ما ناتج 2 + 2؟', options: [{ id: 'a', text: '3' }, { id: 'b', text: '4' }, { id: 'c', text: '5' }] }, expectedAnswer: { optionIds: ['b'] } }),
  row({ type: 'true_false', body: { statement: 'الأرض كروية' }, expectedAnswer: { value: true } }),
  row({ type: 'fill_blank', body: { template: 'عاصمة الأردن {{1}}' }, expectedAnswer: { blanks: [{ accept: ['عمّان'] }] } }),
  row({ type: 'short_answer', body: { prompt: 'عرّف الذرة' }, expectedAnswer: { modelAnswer: 'أصغر وحدة' } }),
];
// Compare by meaning: the bank's own reading of a body.
const meaning = (b: Pick<BankSaveQuestion, 'type' | 'body' | 'expectedAnswer' | 'marks'>) => {
  const o = b.body['options'] as { id: string; text: string }[] | undefined;
  const ids = (b.expectedAnswer['optionIds'] as string[] | undefined) ?? [];
  return JSON.stringify({
    type: b.type,
    text: b.body['stem'] ?? b.body['statement'] ?? b.body['template'] ?? b.body['prompt'],
    options: o?.map(x => x.text),
    correct: o ? o.filter(x => ids.includes(x.id)).map(x => x.text) : undefined,
    value: b.expectedAnswer['value'],
    accept: (b.expectedAnswer['blanks'] as { accept: string[] }[] | undefined)?.[0]?.accept,
    model: b.expectedAnswer['modelAnswer'],
    marks: b.marks,
  });
};

test('round trip bank -> quiz -> bank', () => {
  for (const r of rows) {
    const q = quizQuestionFromBank(r, 'ar');
    assert.ok(typeof q === 'object');
    const back = ok({ kind: 'quiz', tier: 'medium', question: q });
    assert.equal(meaning(back), meaning({ type: r.type, body: r.body, expectedAnswer: r.expectedAnswer, marks: r.marks }));
  }
});

test('round trip bank -> worksheet -> bank (section type and shape-only)', () => {
  const sheet = bankRowsToWorksheet(rows, { pairLang: 'ar', lang: 'ar', title: 't', instructions: 'i' }).worksheet!;
  const originals = [...rows].sort((a, b) => ['multiple_choice', 'true_false', 'fill_blank', 'short_answer'].indexOf(a.type) - ['multiple_choice', 'true_false', 'fill_blank', 'short_answer'].indexOf(b.type));
  for (const withSection of [true, false]) {
    // The inputs the screen builds: the answer comes from the answer key by position, not from the question.
    worksheetPaperInputs(sheet, 'medium', false).forEach(input => {
      const out = ok(withSection ? input : { ...input, sectionType: undefined });
      const orig = originals.find(r => r.type === out.type)!;
      assert.equal(meaning(out), meaning({ type: orig.type, body: orig.body, expectedAnswer: orig.expectedAnswer, marks: orig.marks }));
    });
  }
});

test('a paper from bankRowsToQuiz is recognised as from the bank', () => {
  const { quiz: made } = bankRowsToQuiz(rows, { lang: 'ar', title: 't' });
  for (const question of made!.questions) assert.equal(bankQuestionFromPaper({ kind: 'quiz', tier: 'easy', question }), 'from_bank');
});

test('source pin: pure, and claims nothing about the key', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'questionBankFromPaper.ts'), 'utf8');
  for (const bad of ["'react-native", "'expo", 'apiClient', 'palette']) {
    assert.ok(!src.includes(bad), `questionBankFromPaper.ts must not mention ${bad}`);
  }
  // Assignments and keys, not words: the comments may talk about them.
  for (const bad of [/\borigin\s*:/, /\bkeyBasis\b/, /\bkey_basis\b/, /\bverified\s*:/, /\bcomputed\s*:/, /\bverification\s*:/]) {
    assert.ok(!bad.test(src), `questionBankFromPaper.ts must not set ${bad}`);
  }
});

test('a worksheet question is keyed by the input answer only; its own answer field is never read', () => {
  assert.equal(bankQuestionFromPaper({ ...ws({ answer: 'خطأ قديم' }), answer: undefined }), 'key');
  const out = ok({ ...ws({ answer: 'خطأ قديم' }), answer: 'عمّان' });
  assert.deepEqual(out.expectedAnswer, { modelAnswer: 'عمّان', keyConcepts: ['عمّان'] });
});

test('skips what the server would refuse: answers and accepted answers over 500 characters, more than 12 options', () => {
  const long = 'ب'.repeat(501);
  assert.equal(bankQuestionFromPaper(quiz({ correctAnswer: long })), 'text');
  assert.equal(bankQuestionFromPaper(quiz({ correctAnswer: 'ب'.repeat(500) })) !== 'text', true);
  assert.equal(bankQuestionFromPaper(quiz({ type: 'fill_blank', text: 'x + ______ = 3', correctAnswer: long })), 'text');
  const many = Array.from({ length: 13 }, (_, i) => `خيار ${i}`);
  assert.equal(bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: many, correctAnswer: many[0] })), 'options');
  const twelve = many.slice(0, 12);
  assert.equal(typeof bankQuestionFromPaper(quiz({ type: 'multiple_choice', options: twelve, correctAnswer: twelve[0] })), 'object');
});

test('a half-solved question is a scaffold, and ordinary questions are not', () => {
  const scaffolds = [
    'Find the derivative of f(x) = 5x.\n\nComplete the solution:\n1) Power rule: the derivative of x is 1\n2) __________\n3) __________',
    'أوجد مشتقة f(x) = x + 7.\n\nأكمل الحل:\n١) نشتق كل حد على حدة\n٢) __________\n٣) __________',
    'حل 2x+3=7\n1) 2x = 4\n2) __________',
    'حل المعادلة\nأكمل الحل:\n1) ____',
  ];
  for (const text of scaffolds) assert.equal(bankQuestionFromPaper(quiz({ text })), 'scaffold', text);
  const ordinary = [
    'ما عاصمة الأردن؟',
    'Fill: 1) 2 + 3 = ___ 2) 4 + 5 = ___',
    'احسب المشتقة.\n\nالإجابة:\n____\n____',
    '1) ما هو المشتق؟\n2) اشرح',
  ];
  for (const text of ordinary) assert.notEqual(bankQuestionFromPaper(quiz({ text })), 'scaffold', text);
});

test('a prior-review question is another lesson\'s', () => {
  assert.equal(bankQuestionFromPaper({ ...ws({}), priorReview: true }), 'other_lesson');
});
