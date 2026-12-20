// Pins the admin review screen's strings: both locales, same arity, the fixed Arabic, plural agreement, and that
// none of them says «تم التحقق» (only the existing qbBadgeChecked may).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import translations from '../i18n.ts';

const ar = translations.ar as Record<string, unknown>;
const en = translations.en as Record<string, unknown>;
const keys = (t: Record<string, unknown>) => Object.keys(t).filter(k => k.startsWith('qbAdmin')).sort();

test('every qbAdmin* key exists in both locales with the same kind and arity', () => {
  assert.deepEqual(keys(ar), keys(en));
  assert.ok(keys(ar).length >= 37, `only ${keys(ar).length}`);
  for (const k of keys(ar)) {
    assert.equal(typeof ar[k], typeof en[k], k);
    if (typeof ar[k] === 'function') assert.equal((ar[k] as Function).length, (en[k] as Function).length, `${k} arity`);
    else assert.ok((ar[k] as string).length > 0 && (en[k] as string).length > 0, k);
  }
});

test('the fixed Arabic is exact', () => {
  assert.equal(ar.qbAdminTitle, 'بنك الأسئلة — المراجعة');
  assert.equal(ar.qbAdminKeyLabel, 'المفتاح');
  assert.equal(ar.qbAdminVerdictVerified, 'دقّق مدقّق الرياضيات هذا المفتاح');
  assert.equal(ar.qbAdminVerdictNone, 'لم يدقّقه مدقّق');
  assert.equal(ar.qbAdminVerdictNoKey, 'لا يوجد مفتاح قابل للفحص');
  assert.equal(ar.qbAdminChemNoVerifier, 'لا يوجد مدقّق للكيمياء — اقرَأ المفتاح بنفسك');
  assert.equal(ar.qbAdminApprove, 'اعتمد المحدد');
  assert.equal(ar.qbAdminRetire, 'اسحب المحدد');
  assert.equal(ar.qbAdminDashboardTile, 'مراجعة بنك الأسئلة');
  assert.equal(en.qbAdminDashboardTile, 'Question bank review');
});

test('qbAdminSelected agrees with the number', () => {
  const f = ar.qbAdminSelected as (n: number) => string;
  assert.deepEqual([0, 1, 2, 3, 11, 100].map(f), [
    'لم تحدد شيئًا بعد', 'سؤال واحد محدد', 'سؤالان محددان', '٣ أسئلة محددة', '١١ سؤالًا محددًا', '١٠٠ سؤالًا محددًا',
  ]);
});

test('the counted messages agree and say what a partial result means', () => {
  const a = ar.qbAdminApproved as (d: number, r: number) => string;
  assert.equal(a(1, 1), 'اعتُمد سؤال واحد');
  assert.equal(a(2, 2), 'اعتُمد سؤالان');
  assert.equal(a(5, 5), 'اعتُمدت ٥ أسئلة');
  assert.equal(a(12, 12), 'اعتُمد ١٢ سؤالًا');
  assert.match(a(3, 5), /٣ من ٥/);
  assert.match(a(0, 2), /لم يُعتمد/);
  for (const n of [1, 2, 5]) assert.match(a(0, n), /حالة المحدد/, `approve zero of ${n}`);
  for (const n of [1, 2, 5]) assert.doesNotMatch(a(0, n), /حالتها/);
  const r = ar.qbAdminRetired as (d: number, r: number) => string;
  assert.equal(r(1, 1), 'سُحب سؤال واحد');
  assert.equal(r(4, 4), 'سُحبت ٤ أسئلة');
  assert.match(r(1, 3), /١ من ٣/);
  for (const n of [1, 2, 5]) assert.match(r(0, n), /حالة المحدد/, `retire zero of ${n}`);
  const c = ar.qbAdminRetireConfirm as (n: number) => string;
  assert.match(c(1), /منه وُضعت/);
  assert.match(c(7), /منها وُضعت/);
  assert.match(c(7), /٧ أسئلة/);
  assert.match(c(7), /تبقى كما هي/);
  assert.match((en.qbAdminRetireConfirm as (n: number) => string)(2), /already placed in an exam stays/);
  assert.equal((ar.qbAdminMarks as (n: number) => string)(2), 'علامتان');
  assert.equal((ar.qbAdminPage as (a: number, b: number, c: number) => string)(1, 50, 120), '١–٥٠ من ١٢٠');
});

test('no admin string claims a check, and none uses a banned word', () => {
  for (const [lang, t] of [['ar', ar], ['en', en]] as const) {
    for (const k of keys(t)) {
      const v = t[k];
      const text = typeof v === 'function' ? [0, 1, 2, 3, 11].map(n => (v as (...a: number[]) => string)(n, n, n)).join('\n') : String(v);
      assert.doesNotMatch(text, /تم التحقق/, `${lang}.${k}`);
      assert.doesNotMatch(text, /طلاب/, `${lang}.${k}`);
      assert.doesNotMatch(text, /please /i, `${lang}.${k}`);
      assert.doesNotMatch(text, /roster/i, `${lang}.${k}`);
      assert.doesNotMatch(text, /Iqraa/, `${lang}.${k}`);
    }
  }
});

const REPORT_KEYS = [
  'qbReportAction', 'qbReportTitle', 'qbReportHint', 'qbReportReasonLabel', 'qbReportSend', 'qbReportCancel',
  'qbReportSent', 'qbReportSentState', 'qbReportGone', 'qbReportFailed',
  'qbAdminTabDrafts', 'qbAdminTabReports', 'qbAdminReportsEmpty', 'qbAdminReportApprove', 'qbAdminReportDismiss',
  'qbAdminReportBy', 'qbAdminReportReason', 'qbAdminReportNoReason', 'qbAdminReportOpenCount', 'qbAdminReportRetired',
  'qbAdminReportResolvedApproved', 'qbAdminReportResolvedDismissed', 'qbAdminReportAlreadyResolved',
  'qbAdminReportApproveConfirmTitle', 'qbAdminReportApproveConfirmBody',
  'qbAdminReportStatusOpen', 'qbAdminReportStatusApproved', 'qbAdminReportStatusDismissed',
  'qbAdminReportsLoadFailed',
];
const textOf = (v: unknown) => (typeof v === 'function' ? [0, 1, 2, 3, 11].map(n => (v as (...a: unknown[]) => string)('س', n, n)).join('\n') : String(v));

test('every report key exists in both locales, the same kind and arity', () => {
  for (const k of REPORT_KEYS) {
    assert.ok(k in ar && k in en, k);
    assert.equal(typeof ar[k], typeof en[k], k);
    if (typeof ar[k] === 'function') assert.equal((ar[k] as Function).length, (en[k] as Function).length, `${k} arity`);
    else assert.ok((ar[k] as string).length > 0 && (en[k] as string).length > 0, k);
  }
});

test('report strings pass the terminology bans and never claim a check', () => {
  for (const [lang, t] of [['ar', ar], ['en', en]] as const) {
    for (const k of REPORT_KEYS) {
      const text = textOf(t[k]);
      assert.doesNotMatch(text, /تم التحقق/, `${lang}.${k}`);
      assert.doesNotMatch(text, /طلاب/, `${lang}.${k}`);
      assert.doesNotMatch(text, /اقرأ/, `${lang}.${k}`);
      assert.doesNotMatch(text, /رمز الصف|منزلي/, `${lang}.${k}`);
      assert.doesNotMatch(text, /please |Iqraa/i, `${lang}.${k}`);
    }
  }
});

test('the approve button and its confirmation say the question leaves the bank', () => {
  assert.match(ar.qbAdminReportApprove as string, /من البنك/);
  assert.match(en.qbAdminReportApprove as string, /from the bank/);
  assert.match(ar.qbAdminReportApproveConfirmBody as string, /جميع المعلمين/);
  assert.match(ar.qbAdminReportApproveConfirmBody as string, /البلاغات المفتوحة/);
  assert.match(en.qbAdminReportApproveConfirmBody as string, /every teacher/);
  assert.match(en.qbAdminReportApproveConfirmBody as string, /other open reports/);
});

test('fixed report Arabic reads as intended', () => {
  assert.equal((ar.qbAdminReportBy as (n: string) => string)('سارة'), 'بلاغ من سارة');
  assert.equal(ar.qbReportCancel, 'إلغاء');
});

test('qbAdminReportOpenCount agrees with the number', () => {
  const f = ar.qbAdminReportOpenCount as (n: number) => string;
  assert.equal(f(1), 'بلاغ واحد مفتوح');
  assert.equal(f(2), 'بلاغان مفتوحان');
  assert.equal(f(5), '٥ بلاغات مفتوحة');
  assert.equal(f(12), '١٢ بلاغًا مفتوحًا');
});
