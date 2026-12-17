import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildStudentReportHTML } from '../exportHtml.ts';
import type { StudentReport } from '@workspace/student-report';

const report = (over: Partial<StudentReport> = {}): StudentReport => ({
  student: { id: 's1', displayName: 'سلمى أحمد' },
  className: 'العاشر أ',
  semester: 1,
  marks: {
    exams: [{ evaluationId: 'e1', title: 'اختبار الوحدة', submittedAt: '2026-11-20T09:00:00.000Z', earned: 14, total: 20, percent: 70 }],
    earned: 14,
    total: 20,
    percent: 70,
    levelKey: 'proficient',
    competencies: [
      { key: 'knowledge', percent: 80, questionCount: 4, sufficient: true },
      { key: 'understanding', percent: null, questionCount: 1, sufficient: false },
      { key: 'application', percent: 60, questionCount: 3, sufficient: true },
      { key: 'critical_thinking', percent: null, questionCount: 0, sufficient: false },
    ],
    heldBackProvisional: 0,
  },
  understanding: {
    lessons: [
      {
        lessonId: 'L1', titleAr: 'حل النظام الخطي', state: 'level', levelKey: 'advanced', computedLevelKey: 'advanced',
        percent: 100, questionCount: 4, lastAt: '2026-11-20T09:00:00.000Z', objectives: [], supporting: { practiceAttempts: 0, gameAttempts: 0 },
      },
    ],
  },
  skills: { ratings: { teamwork: 3 }, responsibility: { trackable: true, due: 9, onTime: 8, late: 1, missing: 0 } },
  note: 'قادت المجموعة بثقة',
  ...over,
});
const date = (iso: string) => iso.slice(0, 10);
const raw = (r = report(), isAr = true) => buildStudentReportHTML(r, { className: r.className }, isAr, date);
/** `esc` wraps Latin runs in bidi isolates (U+2066..U+2069); the assertions read the text without them. */
const html = (r = report(), isAr = true) => raw(r, isAr).replace(/[⁦-⁩]/g, '');
/** The part of the document from a heading to the footer. */
const after = (h: string, heading: string) => h.slice(h.indexOf(heading), h.indexOf('class="footer"'));

describe('buildStudentReportHTML', () => {
  it('prints all three lenses in order, with the student, class and semester', () => {
    const h = html();
    for (const s of ['سلمى أحمد', 'العاشر أ', 'التحصيل', 'الإتقان', 'المهارات', 'حل النظام الخطي', 'الفصل الأول']) {
      assert.ok(h.includes(s), s);
    }
    assert.ok(h.indexOf('التحصيل') < h.indexOf('الإتقان') && h.indexOf('الإتقان') < h.indexOf('المهارات'));
    assert.ok(html(report({ semester: 2 })).includes('الفصل الثاني'));
  });

  it('prints «لم يُقيَّم بعد» for every unrated skill and never drops a skill row', () => {
    const h = html();
    for (const label of ['التواصل', 'العمل الجماعي', 'القيادة والمبادرة', 'تحمّل المسؤولية والالتزام', 'التفكير الإبداعي وحل المشكلات']) {
      assert.ok(h.includes(label), label);
    }
    assert.equal((h.match(/لم يُقيَّم بعد/g) ?? []).length, 4, 'four of the five skills are unrated');
    assert.ok(after(h, 'المهارات').includes('متمكّن'), 'the one rated skill says its level');
  });

  it('prints every skill unrated, never a default level, when nothing is rated', () => {
    const h = html(report({ skills: { ratings: {}, responsibility: report().skills.responsibility } }));
    assert.equal((h.match(/لم يُقيَّم بعد/g) ?? []).length, 5);
    const skills = after(h, 'المهارات');
    for (const level of ['يحتاج إلى دعم', 'في تقدّم', 'متمكّن', 'متميّز']) assert.ok(!skills.includes(level), level);
  });

  it('prints «غير كافٍ» for a competency without enough evidence, not 0%', () => {
    const h = html();
    assert.ok(h.includes('غير كافٍ'));
    assert.ok(!h.includes('>0%<') && !/(^|[^٠-٩])٠٪/.test(h));
  });

  it('prints «أدلة غير كافية» for a lesson with too little evidence and «تجاوز المعلّم» with the evidence for an override', () => {
    const base = report().understanding.lessons[0];
    const h = html(report({ understanding: { lessons: [
      { ...base, lessonId: 'L2', titleAr: 'درس أ', state: 'insufficient', levelKey: null, computedLevelKey: null, questionCount: 1 },
      { ...base, lessonId: 'L3', titleAr: 'درس ب', state: 'override', levelKey: null, computedLevelKey: 'beginner' },
    ] } }));
    assert.ok(h.includes('أدلة غير كافية'));
    assert.ok(h.includes('تجاوز المعلّم'));
    assert.ok(h.includes('مبتدئ'), 'the override keeps what the evidence computed');
  });

  it('shows the marks with Arabic digits and words between them, never a slash', () => {
    const h = html();
    assert.ok(h.includes('١٤ من ٢٠ · ٧٠٪'));
    assert.ok(h.includes('٨٠٪'));
    assert.ok(!/\d+\/\d+/.test(after(h, 'التحصيل')), 'no latin n/m');
    assert.ok(!/[٠-٩]+\s*\/\s*[٠-٩]+/.test(h), 'no Arabic n/m');
  });

  it('never prints an overall number or average across the lenses', () => {
    for (const isAr of [true, false]) {
      const h = html(report(), isAr);
      for (const w of ['المعدل', 'المتوسط', 'المجموع العام', 'الدرجة الكلية', 'Overall', 'overall', 'Average', 'average', 'GPA']) {
        assert.ok(!h.includes(w), `${isAr ? 'ar' : 'en'}: ${w}`);
      }
      // The skills lens is words only: no percentage or score appears in it.
      const skills = after(h, isAr ? 'المهارات' : '>Skills<').replace(/<[^>]*>/g, ' '); // text, not `width:100%`
      assert.ok(!/[%٪]/.test(skills), 'no percentage in the skills lens');
    }
  });

  it('escapes the teacher note and every name, so markup in them stays text', () => {
    const base = report();
    const h = html(report({
      note: '<script>alert(1)</script>',
      student: { id: 's', displayName: '<b>x</b>' },
      className: '"><img src=x>',
      marks: { ...base.marks, exams: [{ ...base.marks.exams[0], title: '<i>exam</i>' }] },
      understanding: { lessons: [{ ...base.understanding.lessons[0], titleAr: '<u>lesson</u>' }] },
    }));
    for (const raw of ['<script>alert(1)</script>', '<b>x</b>', '<img src=x>', '<i>exam</i>', '<u>lesson</u>']) {
      assert.ok(!h.includes(raw), raw);
    }
    assert.ok(h.includes('&lt;script&gt;'));
  });

  it('shows no note block at all when there is no note', () => {
    assert.ok(!html(report({ note: '' })).includes('ملاحظة المعلّم'));
    assert.ok(html().includes('ملاحظة المعلّم'));
    assert.ok(html().includes('قادت المجموعة بثقة'));
  });

  it('never re-reverses a row inside the already-RTL document', () => {
    assert.ok(!html().includes('row-reverse'));
  });

  it('says there are no marked papers, instead of 0%, when the semester has none', () => {
    const empty = report().marks;
    const h = html(report({ marks: { ...empty, exams: [], earned: 0, total: 0, percent: null, levelKey: null } }));
    assert.ok(h.includes('لا أوراق مصحّحة في هذا الفصل بعد.'));
    assert.ok(!h.includes('٠ من ٠'));
  });

  it('notes provisional papers held back from the sums', () => {
    assert.ok(!html().includes('مؤقتة'));
    const h = html(report({ marks: { ...report().marks, heldBackProvisional: 2 } }));
    assert.ok(h.includes('أوراق مؤقتة لم تُحتسب بعد: ٢'));
    assert.ok(html(report({ marks: { ...report().marks, heldBackProvisional: 2 } }), false).includes('Provisional papers not counted yet: 2'));
  });

  it('prints the neutral untrackable line, never late or missing, when no student account can tick homework', () => {
    const h = html(report({ skills: { ratings: {}, responsibility: { trackable: false, due: 0, onTime: 0, late: 0, missing: 0 } } }));
    assert.ok(h.includes('لا يمكن متابعة الواجبات: لا يوجد حساب مرتبط بالطالب'));
    assert.ok(!h.includes('في وقتها'));
    assert.ok(html().includes('الواجبات في وقتها: ٨ من ٩'));
  });

  it('is English left-to-right when asked, with English skill and level words and latin digits', () => {
    const h = html(report(), false);
    assert.ok(h.includes('Teamwork') && h.includes('Proficient') && h.includes('Not rated yet'));
    assert.ok(h.includes('<html lang="en" dir="ltr">'));
    assert.ok(h.includes('14 of 20 · 70%'));
    assert.ok(h.includes('Semester 1') && h.includes('Marks') && h.includes('Understanding') && h.includes('Skills'));
    assert.ok(!/[٠-٩]/.test(after(h, '>Marks<')), 'no Arabic digits in the English report body');
    assert.ok(html().includes('<html lang="ar" dir="rtl">'));
  });

  it('isolates the Arabic lesson title and lets the note take its own direction, in both languages', () => {
    for (const isAr of [false, true]) {
      const h = html(report(), isAr);
      assert.ok(h.includes('<bdi>حل النظام الخطي</bdi>'), `lesson title isolated (isAr=${isAr})`);
      // `text-align:start`: the body sets an explicit side, so without it an Arabic note in the English
      // report would take RTL order but still sit on the left.
      assert.ok(
        h.includes('<div dir="auto" style="text-align:start">قادت المجموعة بثقة</div>'),
        `note in a dir=auto box aligned to its own start (isAr=${isAr})`,
      );
    }
    // The Arabic report keeps the same words in the same order around them.
    const ar = html();
    assert.ok(ar.indexOf('ملاحظة المعلّم') < ar.indexOf('<div dir="auto" style="text-align:start">قادت المجموعة بثقة'));
    assert.ok(ar.indexOf('<bdi>حل النظام الخطي</bdi>') < ar.indexOf('المهارات'));
    // Still escaped inside the isolates.
    const base = report();
    const esc = html(report({
      note: '<b>n</b>',
      understanding: { lessons: [{ ...base.understanding.lessons[0], titleAr: '<u>t</u>' }] },
    }), false);
    assert.ok(esc.includes('<bdi>&lt;u&gt;t&lt;/u&gt;</bdi>'));
    assert.ok(esc.includes('<div dir="auto" style="text-align:start">&lt;b&gt;n&lt;/b&gt;</div>'));
  });

  it('writes the brand as Iqrra, never Iqraa, in the footer', () => {
    const h = html(report(), false);
    assert.ok(!/Iqraa/.test(h));
    assert.ok(h.includes('Iqrra'));
    assert.ok(html().includes('إقرأ'));
  });
});
