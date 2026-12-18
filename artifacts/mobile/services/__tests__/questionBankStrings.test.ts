// Pins the question bank's strings: every badge label the helper can return, and every qb* key, exists in both
// languages with the same shape (text or function of the same arity).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import translations from '../i18n.ts';
import { keyBasisBadge, type BankKeyBasis } from '../questionBank.ts';

const ar = translations.ar as Record<string, unknown>;
const en = translations.en as Record<string, unknown>;
const qbKeys = (t: Record<string, unknown>) => Object.keys(t).filter(k => k.startsWith('qb')).sort();

test('every label keyBasisBadge can return exists in both languages', () => {
  const bases: BankKeyBasis[] = ['verified', 'computed', 'book-key', 'admin_approved_ai', 'ai_unchecked', 'teacher'];
  const labels = new Set(bases.map(b => keyBasisBadge(b).labelKey));
  assert.deepEqual([...labels].sort(), ['qbBadgeApproved', 'qbBadgeBookKey', 'qbBadgeChecked', 'qbBadgeComputed', 'qbBadgeOwned', 'qbBadgeUnchecked']);
  for (const k of labels) {
    assert.equal(typeof ar[k], 'string', `ar ${k}`);
    assert.equal(typeof en[k], 'string', `en ${k}`);
  }
});

test('the helper\'s label union is the six literals, no more', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'questionBank.ts'), 'utf8');
  const m = src.match(/export type BankBadgeLabelKey = ([^;]+);/);
  assert.ok(m);
  assert.equal([...m![1]!.matchAll(/'(qb\w+)'/g)].length, 6);
});

test('every qb* key exists in both languages with the same kind and arity', () => {
  assert.deepEqual(qbKeys(ar), qbKeys(en));
  assert.ok(qbKeys(ar).length >= 35, `only ${qbKeys(ar).length} qb keys`);
  for (const k of qbKeys(ar)) {
    assert.equal(typeof ar[k], typeof en[k], k);
    if (typeof ar[k] === 'function') assert.equal((ar[k] as Function).length, (en[k] as Function).length, `${k} arity`);
    else assert.ok((ar[k] as string).length > 0 && (en[k] as string).length > 0, k);
  }
});

test('the required keys are all there, one error string per failure kind', () => {
  const need = ['qbTitle', 'qbSubtitle', 'qbScopeAll', 'qbScopeCatalog', 'qbScopeMine', 'qbTypeAll', 'qbDifficultyAll',
    'qbPickLesson', 'qbEmpty', 'qbEmptyMine', 'qbSelectedCount', 'qbAddToEvaluation', 'qbAddToThisEvaluation',
    'qbPickEvaluation', 'qbNoDraftEvaluations', 'qbAdded', 'qbSaveToMyBank', 'qbSaved', 'qbAlreadySaved', 'qbFromBank',
    'qbRetire', 'qbRetireConfirm', 'qbLoadMore', 'qbUnavailable', 'qbErrDisabled', 'qbErrNotFound', 'qbErrNotDraft',
    'qbErrObjective', 'qbErrCompetency', 'qbErrTooMany', 'qbErrRate', 'qbErrOffline', 'qbErrOther',
    'qbEmptyAll', 'qbLoadFailed', 'qbBadgeBookKey', 'qbErrPaperFull', 'qbScopeLabel', 'qbChooseObjectiveTitle', 'qbChooseObjectiveOther', 'qbChooseCompetencyTitle', 'qbChooseAdd', 'qbChooseCancel'];
  for (const k of need) assert.ok(k in ar && k in en, k);
  assert.equal(ar.qbTitle, 'بنك الأسئلة');
  assert.equal(ar.qbBadgeOwned, 'سؤالي');
  assert.equal(en.qbBadgeOwned, 'Mine');
  assert.equal(ar.qbBadgeBookKey, 'مفتاح من دليل المعلم');
  assert.equal(en.qbBadgeBookKey, 'Teacher-guide key');
  assert.equal(ar.qbErrPaperFull, 'التقييم ممتلئ — لا يتسع لهذه الأسئلة.');
});

test('count strings are exact for 1, 2, 5 and 12, in both languages', () => {
  const f = (t: Record<string, unknown>, k: string) => t[k] as (n: number) => string;
  const got = (t: Record<string, unknown>, k: string) => [1, 2, 5, 12].map(n => f(t, k)(n));
  assert.deepEqual(got(ar, 'qbSelectedCount'), ['سؤال واحد مختار', 'سؤالان مختاران', '٥ أسئلة مختارة', '١٢ سؤالًا مختارًا']);
  assert.deepEqual(got(ar, 'qbAdded'), ['أُضيف سؤال واحد إلى التقييم', 'أُضيف سؤالان إلى التقييم', 'أُضيفت ٥ أسئلة إلى التقييم', 'أُضيف ١٢ سؤالًا إلى التقييم']);
  assert.deepEqual(got(en, 'qbSelectedCount'), ['1 question selected', '2 questions selected', '5 questions selected', '12 questions selected']);
  assert.deepEqual(got(en, 'qbAdded'), ['1 question added to the evaluation', '2 questions added to the evaluation', '5 questions added to the evaluation', '12 questions added to the evaluation']);
});

test('qbErrTooMany takes the cap, so the number is never hardcoded', () => {
  assert.equal((ar.qbErrTooMany as Function).length, 1);
  assert.equal((en.qbErrTooMany as Function).length, 1);
  assert.match((en.qbErrTooMany as (n: number) => string)(20), /\b20\b/);
  assert.match((en.qbErrTooMany as (n: number) => string)(7), /\b7\b/);
});

test('the quiz-action strings exist in both languages with the same arity', () => {
  const arity: Record<string, number> = { qbQuizAction: 2, qbQuizSkipped: 2, qbQuizTitle: 1 };
  for (const k of ['qbQuizAction', 'qbQuizSkipped', 'qbQuizNone', 'qbQuizFailed', 'qbQuizTitle']) {
    assert.equal(typeof ar[k], typeof en[k], k);
    if (k in arity) {
      assert.equal((ar[k] as Function).length, arity[k], `ar ${k}`);
      assert.equal((en[k] as Function).length, arity[k], `en ${k}`);
    } else {
      assert.ok((ar[k] as string).length > 0 && (en[k] as string).length > 0, k);
    }
  }
});

test('qbQuizAction is plain when everything ticked converts, and counts otherwise', () => {
  const a = (t: Record<string, unknown>, e: number, n: number) => (t.qbQuizAction as (e: number, n: number) => string)(e, n);
  assert.equal(a(ar, 3, 3), 'ورقة اختبار');
  assert.equal(a(ar, 7, 9), 'ورقة اختبار (٧ من ٩)');
  assert.equal(a(ar, 0, 2), 'ورقة اختبار (٠ من ٢)');
  assert.equal(a(en, 3, 3), 'Quiz');
  assert.equal(a(en, 7, 9), 'Quiz (7 of 9)');
  assert.equal(a(en, 0, 2), 'Quiz (0 of 2)');
});

test('qbQuizSkipped has a line per reason and handles 1, 2, 5 and 12', () => {
  const s = (t: Record<string, unknown>, n: number, r: string) => (t.qbQuizSkipped as (n: number, r: string) => string)(n, r);
  assert.deepEqual([1, 2, 5, 12].map(n => s(ar, n, 'type')), [
    'تركنا سؤالًا واحدًا من الأسئلة المحددة: هذا النوع لا يدخل في ورقة الاختبار.',
    'تركنا سؤالين من الأسئلة المحددة: هذا النوع لا يدخل في ورقة الاختبار.',
    'تركنا ٥ أسئلة من الأسئلة المحددة: هذا النوع لا يدخل في ورقة الاختبار.',
    'تركنا ١٢ سؤالًا من الأسئلة المحددة: هذا النوع لا يدخل في ورقة الاختبار.',
  ]);
  assert.deepEqual([1, 2, 5, 12].map(n => s(en, n, 'type')), [
    '1 selected question was left out: this type cannot go in a quiz.',
    '2 selected questions were left out: this type cannot go in a quiz.',
    '5 selected questions were left out: this type cannot go in a quiz.',
    '12 selected questions were left out: this type cannot go in a quiz.',
  ]);
  assert.equal(s(ar, 2, 'multi_select'), 'تركنا سؤالين من الأسئلة المحددة: ورقة الاختبار تقبل إجابة صحيحة واحدة فقط.');
  assert.equal(s(ar, 2, 'options'), 'تركنا سؤالين من الأسئلة المحددة: خيارات الإجابة فيها ناقصة أو مكررة.');
  assert.equal(s(ar, 2, 'key'), 'تركنا سؤالين من الأسئلة المحددة: مفتاح الإجابة فيها غير واضح.');
  assert.equal(s(ar, 2, 'blanks'), 'تركنا سؤالين من الأسئلة المحددة: ورقة الاختبار تقبل فراغًا واحدًا في السؤال.');
  assert.equal(s(ar, 2, 'text'), 'تركنا سؤالين من الأسئلة المحددة: نص السؤال فيها فارغ.');
  assert.equal(s(en, 2, 'multi_select'), '2 selected questions were left out: a quiz takes one correct answer only.');
  assert.equal(s(en, 2, 'options'), '2 selected questions were left out: the answer options are missing or repeated.');
  assert.equal(s(en, 2, 'key'), '2 selected questions were left out: the answer key is unclear.');
  assert.equal(s(en, 2, 'blanks'), '2 selected questions were left out: a quiz question takes exactly one blank.');
  assert.equal(s(en, 2, 'text'), '2 selected questions were left out: the question text is empty.');
});

test('the other quiz-action strings are exact', () => {
  assert.equal(ar.qbQuizNone, 'لا يمكن وضع أي من الأسئلة المحددة في ورقة اختبار.');
  assert.equal(en.qbQuizNone, 'None of the selected questions can go in a quiz.');
  assert.equal(ar.qbQuizFailed, 'تعذّر إنشاء ورقة الاختبار. حاول مرة أخرى.');
  assert.equal(en.qbQuizFailed, 'Could not create the quiz. Try again.');
  assert.equal((ar.qbQuizTitle as (t: string) => string)('الاشتقاق'), 'اختبار: الاشتقاق');
  assert.equal((en.qbQuizTitle as (t: string) => string)('Derivatives'), 'Quiz: Derivatives');
});
