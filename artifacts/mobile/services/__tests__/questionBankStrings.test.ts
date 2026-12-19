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

test('qbQuizSkipped is exact for every reason at 1, 2 and 5, and for the mixed line', () => {
  const s = (t: Record<string, unknown>, n: number, r: string | null) => (t.qbQuizSkipped as (n: number, r: string | null) => string)(n, r);
  const AR: Record<string, [string, string, string]> = {
    type: ['نوعه لا يدخل في الورقة', 'نوعهما لا يدخل في الورقة', 'نوعها لا يدخل في الورقة'],
    multi_select: ['فيه أكثر من إجابة صحيحة', 'فيهما أكثر من إجابة صحيحة', 'فيها أكثر من إجابة صحيحة'],
    options: ['خيارات الإجابة فيه ناقصة أو مكررة', 'خيارات الإجابة فيهما ناقصة أو مكررة', 'خيارات الإجابة فيها ناقصة أو مكررة'],
    key: ['مفتاح الإجابة فيه غير واضح', 'مفتاح الإجابة فيهما غير واضح', 'مفتاح الإجابة فيها غير واضح'],
    blanks: ['عدد الفراغات فيه ليس واحدًا', 'عدد الفراغات فيهما ليس واحدًا', 'عدد الفراغات فيها ليس واحدًا'],
    text: ['نصّه فارغ', 'نصّاهما فارغان', 'نصوصها فارغة'],
    marks: ['درجته غير صالحة', 'درجتاهما غير صالحتين', 'درجاتها غير صالحة'],
  };
  const heads = ['لن يدخل الورقةَ سؤال واحد من الأسئلة المختارة', 'لن يدخل الورقةَ سؤالان من الأسئلة المختارة', 'لن يدخل الورقةَ ٥ أسئلة من الأسئلة المختارة'];
  for (const [reason, why] of Object.entries(AR)) {
    [1, 2, 5].forEach((n, k) => assert.equal(s(ar, n, reason), `${heads[k]}: ${why[k]}.`, `ar ${reason} ${n}`));
  }
  assert.equal(s(ar, 12, 'text'), 'لن يدخل الورقةَ ١٢ سؤالًا من الأسئلة المختارة: نصوصها فارغة.');
  assert.equal(s(ar, 1, null), 'لن يدخل الورقةَ سؤال واحد من الأسئلة المختارة، لأن الورقة لا تقبله بصيغته الحالية.');
  assert.equal(s(ar, 2, null), 'لن يدخل الورقةَ سؤالان من الأسئلة المختارة، لأن الورقة لا تقبلهما بصيغتهما الحالية.');
  assert.equal(s(ar, 5, null), 'لن يدخل الورقةَ ٥ أسئلة من الأسئلة المختارة، لأن الورقة لا تقبلها بصيغتها الحالية.');
  const EN: Record<string, [string, string]> = {
    type: ['its type is not allowed on the paper', 'their type is not allowed on the paper'],
    multi_select: ['it has more than one correct answer', 'they have more than one correct answer'],
    options: ['its answer options are missing or repeated', 'their answer options are missing or repeated'],
    key: ['its answer key is unclear', 'their answer key is unclear'],
    blanks: ['it does not have exactly one blank', 'they do not have exactly one blank'],
    text: ['its question text is empty', 'their question text is empty'],
    marks: ['its marks are not valid', 'their marks are not valid'],
  };
  for (const [reason, why] of Object.entries(EN)) {
    assert.equal(s(en, 1, reason), `1 selected question can't go on the paper: ${why[0]}.`, `en ${reason} 1`);
    for (const n of [2, 5]) assert.equal(s(en, n, reason), `${n} selected questions can't go on the paper: ${why[1]}.`, `en ${reason} ${n}`);
  }
  assert.equal(s(en, 1, null), "1 selected question can't go on the paper as it is.");
  assert.equal(s(en, 5, null), "5 selected questions can't go on the paper as they are.");
});

test('the other quiz-action strings are exact', () => {
  assert.equal(ar.qbQuizNone, 'لا يمكن وضع أي من الأسئلة المختارة في ورقة اختبار أو ورقة عمل.');
  assert.equal(en.qbQuizNone, 'None of the selected questions can go on a quiz or a worksheet.');
  assert.equal(ar.qbQuizFailed, 'تعذّر إنشاء ورقة الاختبار. حاول مرة أخرى.');
  assert.equal(en.qbQuizFailed, 'Could not create the quiz. Try again.');
  assert.equal((ar.qbQuizTitle as (t: string) => string)('الاشتقاق'), 'اختبار: الاشتقاق');
  assert.equal((en.qbQuizTitle as (t: string) => string)('Derivatives'), 'Quiz: Derivatives');
});

test('the worksheet-action strings are exact, with the same arity in both languages', () => {
  const w = (t: Record<string, unknown>, k: string) => t[k] as (...a: unknown[]) => string;
  assert.equal(w(ar, 'qbWorksheetAction').length, 2);
  assert.equal(w(en, 'qbWorksheetAction').length, 2);
  assert.equal(w(ar, 'qbWorksheetTitle').length, 1);
  assert.equal(w(en, 'qbWorksheetTitle').length, 1);
  assert.equal(w(ar, 'qbWorksheetAction')(3, 3), 'ورقة عمل');
  assert.equal(w(ar, 'qbWorksheetAction')(7, 9), 'ورقة عمل (٧ من ٩)');
  assert.equal(w(ar, 'qbWorksheetAction')(0, 2), 'ورقة عمل (٠ من ٢)');
  assert.equal(w(en, 'qbWorksheetAction')(3, 3), 'Worksheet');
  assert.equal(w(en, 'qbWorksheetAction')(7, 9), 'Worksheet (7 of 9)');
  assert.equal(w(ar, 'qbWorksheetTitle')('الاشتقاق'), 'ورقة عمل: الاشتقاق');
  assert.equal(w(en, 'qbWorksheetTitle')('Derivatives'), 'Worksheet: Derivatives');
  assert.equal(ar.qbWorksheetInstructions, 'أجب عن الأسئلة الآتية.');
  assert.equal(en.qbWorksheetInstructions, 'Answer the following questions.');
  assert.equal(ar.qbWorksheetFailed, 'تعذّر إنشاء ورقة العمل. حاول مرة أخرى.');
  assert.equal(en.qbWorksheetFailed, 'Could not create the worksheet. Try again.');
});

test('the save-one strings are exact in both languages', () => {
  assert.equal(ar.qbSaveOneAction, 'احفظ في بنكي');
  assert.equal(en.qbSaveOneAction, 'Save to my bank');
  assert.equal(ar.qbSaveOneDone, 'حُفظ في بنكي');
  assert.equal(en.qbSaveOneDone, 'Saved to your bank');
  assert.equal(ar.qbSaveOneAlready, 'محفوظ في بنكي من قبل');
  assert.equal(en.qbSaveOneAlready, 'Already in your bank');
  assert.equal(ar.qbSaveOneCannot, 'لا يمكن وضع هذا السؤال في بنكي.');
  assert.equal(en.qbSaveOneCannot, "This question can't go in your bank.");
  assert.equal(ar.qbSaveOneFailed, 'تعذّر حفظ السؤال في بنكي. حاول مرة أخرى.');
  assert.equal(en.qbSaveOneFailed, 'Could not save the question to your bank. Try again.');
  for (const k of ['qbSaveOneAction', 'qbSaveOneDone', 'qbSaveOneAlready', 'qbSaveOneCannot', 'qbSaveOneFailed']) {
    assert.doesNotMatch(String(ar[k]) + String(en[k]), /تم التحقق|verified|checked/i);
  }
});

test('the save-paper strings are exact, with the same arity in both languages', () => {
  const done = (t: Record<string, unknown>) => t['qbSavePaperDone'] as (...a: number[]) => string;
  assert.equal(done(ar).length, 4);
  assert.equal(done(en).length, 4);
  assert.equal(ar.qbSavePaperAction, 'احفظ أسئلة الورقة في بنكي');
  assert.equal(en.qbSavePaperAction, "Save this paper's questions to my bank");
  assert.equal(ar.qbSavePaperNone, 'لا يمكن وضع أي سؤال من هذه الورقة في بنكي.');
  assert.equal(en.qbSavePaperNone, "None of this paper's questions can go in your bank.");
  assert.equal(ar.qbSavePaperFailed, 'تعذّر حفظ أسئلة الورقة في بنكي، وقد يكون بعضها قد حُفظ. حاول مرة أخرى.');
  assert.equal(en.qbSavePaperFailed, "Could not save the paper's questions to your bank, and some may have been saved. Try again.");
  // Arabic: every part agrees with its own count, and zero parts are left out.
  assert.equal(done(ar)(1, 0, 0), 'حُفظ في بنكي سؤال واحد.');
  assert.equal(done(ar)(2, 0, 0), 'حُفظ في بنكي سؤالان.');
  assert.equal(done(ar)(5, 0, 0), 'حُفظت في بنكي ٥ أسئلة.');
  assert.equal(done(ar)(12, 0, 0), 'حُفظ في بنكي ١٢ سؤالًا.');
  assert.equal(done(ar)(5, 2, 1), 'حُفظت في بنكي ٥ أسئلة، وسؤالان في بنكي من قبل، وسؤال واحد لا يمكن حفظه في بنكي.');
  assert.equal(done(ar)(0, 1, 2), 'سؤال واحد في بنكي من قبل، وسؤالان لا يمكن حفظهما في بنكي.');
  assert.equal(done(ar)(1, 0, 4), 'حُفظ في بنكي سؤال واحد، و٤ أسئلة لا يمكن حفظها في بنكي.');
  assert.equal(done(ar)(0, 1, 12, 0), 'سؤال واحد في بنكي من قبل، و١٢ سؤالًا لا يمكن حفظه في بنكي.');
  assert.equal(done(ar)(0, 1, 7, 0), 'سؤال واحد في بنكي من قبل، و٧ أسئلة لا يمكن حفظها في بنكي.');
  assert.equal(done(ar)(2, 0, 0, 1), 'حُفظ في بنكي سؤالان، وسؤال واحد لم يُحفظ. حاول مرة أخرى.');
  assert.equal(done(ar)(0, 1, 0, 2), 'سؤال واحد في بنكي من قبل، وسؤالان لم يُحفظا. حاول مرة أخرى.');
  assert.equal(done(ar)(1, 0, 1, 5), 'حُفظ في بنكي سؤال واحد، وسؤال واحد لا يمكن حفظه في بنكي، و٥ أسئلة لم تُحفظ. حاول مرة أخرى.');
  assert.equal(done(ar)(1, 0, 0, 12), 'حُفظ في بنكي سؤال واحد، و١٢ سؤالًا لم يُحفظ. حاول مرة أخرى.');
  assert.equal(done(en)(2, 0, 0, 1), 'Saved 2 questions to your bank, 1 question could not be saved. Try again.');
  assert.equal(done(en)(1, 0, 0), 'Saved 1 question to your bank.');
  assert.equal(done(en)(5, 2, 1), "Saved 5 questions to your bank, 2 questions already in your bank, 1 question can't go in your bank.");
  assert.equal(done(en)(0, 3, 0), '3 questions already in your bank.');
  // Saving to the bank never claims a check.
  for (const text of [done(ar)(3, 1, 1, 1), done(en)(3, 1, 1, 1), ar.qbSavePaperFailed, en.qbSavePaperFailed, ar.qbSavePaperNone, en.qbSavePaperNone] as string[]) {
    assert.doesNotMatch(text, /تم التحقق|verified|checked/i);
  }
});
