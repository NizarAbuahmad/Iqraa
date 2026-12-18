import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUIZ_TYPE_ORDER } from '@workspace/exam-paper';
import type { BankQuestion } from '../questionBank.ts';
import { bankRowsToQuiz } from '../questionBankQuiz.ts';
import { bankRowsToWorksheet } from '../questionBankWorksheet.ts';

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

const opts = [
  { id: 'a', text: 'أ' },
  { id: 'b', text: 'ب' },
  { id: 'c', text: 'ج' },
];
const mcRow = (stem = 'سؤال', extra: Partial<BankQuestion> = {}) =>
  row({ type: 'multiple_choice', body: { stem, options: opts }, expectedAnswer: { optionIds: ['b'] }, ...extra });
const tfRow = (value = true, extra: Partial<BankQuestion> = {}) =>
  row({ type: 'true_false', body: { statement: 'عبارة' }, expectedAnswer: { value }, ...extra });
const fbRow = (extra: Partial<BankQuestion> = {}) =>
  row({ type: 'fill_blank', body: { template: 'الناتج {{1}}' }, expectedAnswer: { blanks: [{ accept: ['٤'] }] }, ...extra });
const saRow = (extra: Partial<BankQuestion> = {}) =>
  row({ type: 'short_answer', body: { prompt: 'اشرح' }, expectedAnswer: { modelAnswer: 'شرح' }, ...extra });

const O: { pairLang: 'ar' | 'en'; lang: 'ar' | 'en'; title: string; instructions: string } = {
  pairLang: 'ar', lang: 'ar', title: 'T', instructions: 'I',
};

test('reuses the quiz rules: same skipped ids and reasons', () => {
  const rows = [
    mcRow(),
    row({ type: 'matching', body: {}, expectedAnswer: {} }),
    mcRow('s', { marks: 0 }),
    tfRow(),
    row({ type: 'multiple_choice', body: { stem: 's', options: opts, multiSelect: true }, expectedAnswer: { optionIds: ['a', 'b'] } }),
  ];
  const ws = bankRowsToWorksheet(rows, O);
  const quiz = bankRowsToQuiz(rows, { lang: 'ar', title: 'T' });
  assert.deepEqual(ws.skipped, quiz.skipped);
  assert.ok(ws.skipped.length >= 3);
  assert.equal(ws.eligible, quiz.eligible);
});

test('sections follow QUIZ_TYPE_ORDER, stable within a type; titles by place (ar)', () => {
  const ws = bankRowsToWorksheet(
    [tfRow(true), saRow(), mcRow('m1', { marks: 1 }), fbRow(), mcRow('m2', { marks: 3 })],
    O,
  ).worksheet!;
  assert.deepEqual(ws.sections.map(s => s.type), [...QUIZ_TYPE_ORDER]);
  assert.deepEqual(ws.sections.map(s => s.type), ['multiple_choice', 'true_false', 'fill_blank', 'short_answer']);
  assert.deepEqual(ws.sections.map(s => s.title), [
    'أولًا – اختيار متعدد [4 نقطة]',
    'ثانيًا – صح أو خطأ [2 نقطة]',
    'ثالثًا – إكمال الفراغات [2 نقطة]',
    'رابعًا – إجابة قصيرة [2 نقطة]',
  ]);
  assert.deepEqual(ws.sections[0]!.questions.map(q => q.text), ['m1', 'm2']);
});

test('ordinals and letters follow the place, not the type (no MC)', () => {
  const ar = bankRowsToWorksheet([tfRow(), fbRow()], O).worksheet!;
  assert.deepEqual(ar.sections.map(s => s.type), ['true_false', 'fill_blank']);
  assert.equal(ar.sections[0]!.title, 'أولًا – صح أو خطأ [2 نقطة]');
  assert.equal(ar.sections[1]!.title, 'ثانيًا – إكمال الفراغات [2 نقطة]');
  const en = bankRowsToWorksheet([tfRow(), fbRow()], { ...O, lang: 'en', pairLang: 'en' }).worksheet!;
  assert.equal(en.sections[0]!.title, 'Section A – True or False [2 pts]');
  assert.equal(en.sections[1]!.title, 'Section B – Fill in the Blanks [2 pts]');
});

test('english titles for all four types', () => {
  const en = bankRowsToWorksheet([mcRow(), saRow(), fbRow(), tfRow()], { ...O, lang: 'en', pairLang: 'en' }).worksheet!;
  assert.deepEqual(en.sections.map(s => s.title), [
    'Section A – Multiple Choice [2 pts]',
    'Section B – True or False [2 pts]',
    'Section C – Fill in the Blanks [2 pts]',
    'Section D – Short Answer [2 pts]',
  ]);
});

const arSpace = '\n\nالإجابة:\n_________________________________\n_________________________________';
const enSpace = '\n\nAnswer:\n_________________________________\n_________________________________';

test('answer space on short answer only; never MC, true/false, or a stem that has its blank', () => {
  const ar = bankRowsToWorksheet([mcRow(), saRow(), fbRow(), tfRow()], O).worksheet!;
  const [mc, tf, fb, sa] = ar.sections.map(s => s.questions[0]!);
  assert.equal(mc!.text, 'سؤال');
  assert.equal(tf!.text, 'عبارة');
  assert.equal(sa!.text, 'اشرح' + arSpace);
  assert.equal(fb!.text, 'الناتج ______');
  const en = bankRowsToWorksheet([saRow()], { ...O, lang: 'en' }).worksheet!;
  assert.ok(en.sections[0]!.questions[0]!.text.endsWith(enSpace));
});

test('the guard: an existing blank or answer line suppresses the box', () => {
  const sa = (prompt: string) => saRow({ body: { prompt } });
  const texts = (rows: BankQuestion[], o = O) => bankRowsToWorksheet(rows, o).worksheet!.sections[0]!.questions.map(q => q.text);
  assert.deepEqual(texts([sa('احسب ___ هنا')]), ['احسب ___ هنا']);
  assert.deepEqual(texts([sa('ما الناتج؟\nالإجابة: ____')]), ['ما الناتج؟\nالإجابة: ____']);
  assert.deepEqual(texts([sa('Solve.\nAnswer: ____  ')], { ...O, lang: 'en' }), ['Solve.\nAnswer: ____']);
  assert.deepEqual(texts([sa('اشرح __')]), ['اشرح __' + arSpace]);
  // a fill-blank whose template has no gap token is skipped by the quiz rules, so it never reaches here
  assert.equal(bankRowsToWorksheet([fbRow({ body: { template: 'بلا فراغ' } })], O).worksheet, null);
});

test('lang drives titles and answer space; pairLang drives the true/false pair', () => {
  const rows = [tfRow(true), saRow()];
  const a = bankRowsToWorksheet(rows, { ...O, lang: 'ar', pairLang: 'en' }).worksheet!;
  assert.equal(a.sections[0]!.title, 'أولًا – صح أو خطأ [2 نقطة]');
  assert.deepEqual(a.sections[0]!.questions[0]!.options, ['True', 'False']);
  assert.equal(a.sections[0]!.questions[0]!.answer, 'True');
  assert.ok(a.sections[1]!.questions[0]!.text.endsWith(arSpace));
  const b = bankRowsToWorksheet(rows, { ...O, lang: 'en', pairLang: 'ar' }).worksheet!;
  assert.equal(b.sections[0]!.title, 'Section A – True or False [2 pts]');
  assert.deepEqual(b.sections[0]!.questions[0]!.options, ['صح', 'خطأ']);
  assert.equal(b.sections[0]!.questions[0]!.answer, 'صح');
  assert.ok(b.sections[1]!.questions[0]!.text.endsWith(enSpace));
});

test('three of one type: one section, summed points, keys 1..3; fractional totals print as is', () => {
  const ws = bankRowsToWorksheet([mcRow('a'), mcRow('b'), mcRow('c')], O).worksheet!;
  assert.equal(ws.sections.length, 1);
  assert.equal(ws.sections[0]!.questions.length, 3);
  assert.equal(ws.sections[0]!.title, 'أولًا – اختيار متعدد [6 نقطة]');
  assert.deepEqual(ws.answerKey.map(k => k.num), [1, 2, 3]);
  const frac = bankRowsToWorksheet([mcRow('a', { marks: 1.5 }), mcRow('b', { marks: 0.5 }), mcRow('c', { marks: 0.5 })], O).worksheet!;
  assert.equal(frac.sections[0]!.title, 'أولًا – اختيار متعدد [2.5 نقطة]');
});

test('titles and answer space are the generator\'s own wording (read from generators.ts)', () => {
  const gen = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'ai', 'generators.ts'), 'utf8');
  for (const w of ['اختيار متعدد', 'إجابة قصيرة', 'إكمال الفراغات', 'صح أو خطأ', ' – Multiple Choice', ' – Short Answer', ' – Fill in the Blanks', ' – True or False']) {
    assert.ok(gen.includes(w), w);
  }
  for (const o of ['أولًا', 'ثانيًا', 'ثالثًا', 'رابعًا', 'Section A', 'Section B', 'Section C', 'Section D']) assert.ok(gen.includes(o), o);
  assert.ok(gen.includes('[${pts} نقطة]') && gen.includes('[${pts} pts]'));
  assert.ok(gen.includes("'\\n\\nالإجابة:\\n_________________________________\\n_________________________________'"));
  assert.ok(gen.includes("'\\n\\nAnswer:\\n_________________________________\\n_________________________________'"));
});

test('answer is the quiz correctAnswer; options kept for MC and true/false', () => {
  const ws = bankRowsToWorksheet([mcRow(), tfRow(false), saRow(), fbRow()], O).worksheet!;
  const [mc, tf, fb, sa] = ws.sections.map(s => s.questions[0]!);
  assert.equal(mc!.answer, 'ب');
  assert.deepEqual(mc!.options, ['أ', 'ب', 'ج']);
  assert.equal(tf!.answer, 'خطأ');
  assert.deepEqual(tf!.options, ['صح', 'خطأ']);
  assert.equal(sa!.answer, 'شرح');
  assert.equal(fb!.answer, '٤');
  assert.equal('options' in sa!, false);
  assert.equal('options' in fb!, false);
  const en = bankRowsToWorksheet([tfRow(true)], { ...O, pairLang: 'en', lang: 'en' }).worksheet!;
  assert.deepEqual(en.sections[0]!.questions[0]!.options, ['True', 'False']);
  assert.equal(en.sections[0]!.questions[0]!.answer, 'True');
});

test('answer key is numbered across sections and equals each answer', () => {
  const ws = bankRowsToWorksheet([tfRow(), mcRow('a'), mcRow('b'), saRow()], O).worksheet!;
  const all = ws.sections.flatMap(s => s.questions);
  assert.equal(all.length, 4);
  assert.deepEqual(ws.answerKey, all.map((q, i) => ({ num: i + 1, answer: q.answer })));
  for (const k of ws.answerKey) assert.deepEqual(Object.keys(k).sort(), ['answer', 'num']);
});

test('points and visual are carried', () => {
  const visual = { kind: 'angles', a: 1 };
  const ws = bankRowsToWorksheet(
    [row({ type: 'multiple_choice', marks: 3, body: { stem: 's', options: opts, visual }, expectedAnswer: { optionIds: ['a'] } }), mcRow('p')],
    O,
  ).worksheet!;
  const [withV, without] = ws.sections[0]!.questions;
  assert.equal(withV!.points, 3);
  assert.deepEqual(withV!.visual, visual);
  assert.equal('visual' in without!, false);
});

test('only title, instructions, sections, answerKey; no forbidden fields', () => {
  const ws = bankRowsToWorksheet([mcRow(), tfRow(), fbRow(), saRow()], O).worksheet!;
  assert.deepEqual(Object.keys(ws).sort(), ['answerKey', 'instructions', 'sections', 'title']);
  assert.equal(ws.title, 'T');
  assert.equal(ws.instructions, 'I');
  const bad = ['fromBank', 'lessonId', 'lesson', 'workedExample', 'shortfall', 'sources', 'lab', 'solution'];
  const json = JSON.stringify(ws);
  for (const f of bad) assert.equal(json.includes(`"${f}"`), false, f);
  for (const q of ws.sections.flatMap(s => s.questions)) {
    assert.deepEqual(Object.keys(q).filter(k => !['text', 'options', 'answer', 'points', 'visual'].includes(k)), []);
  }
});

test('nothing converts: null worksheet, eligible 0', () => {
  const rows = [row({ type: 'matching', body: {}, expectedAnswer: {} }), mcRow('s', { marks: 0 })];
  const r = bankRowsToWorksheet(rows, O);
  assert.equal(r.worksheet, null);
  assert.equal(r.eligible, 0);
  assert.equal(r.skipped.length, 2);
  assert.deepEqual(bankRowsToWorksheet([], O), { worksheet: null, skipped: [], eligible: 0 });
});

test('source pin', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'questionBankWorksheet.ts'), 'utf8');
  // `expo` as a bare substring would match the `export` keyword, so match imports of expo packages.
  assert.equal(/from\s+['"](react-native|expo)(-[\w-]*)?(\/[^'"]*)?['"]/.test(src), false, 'react-native / expo import');
  for (const bad of ['apiClient', 'palette', 'fromBank']) {
    assert.equal(src.includes(bad), false, bad);
  }
});
