import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLessonPlanText } from '../exportText.ts';
import { buildLessonPlanHTML } from '../exportHtml.ts';

const base = { title: 't', grade: 'العاشر', subject: 'الرياضيات', duration: 45, objectives: ['a'], materials: ['m'], introduction: 'i', mainActivity: 'm', guidedPractice: 'g', independentPractice: 'p', closure: 'c', assessment: 'a', differentiation: 'd', homework: 'h' };
const values = [
  { value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book' as const, page: 42 },
  { value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' as const },
];
const meta = { subject: 'الرياضيات', grade: 'العاشر', duration: 45 };

test('text export prints the section with tags when values exist and nothing when absent', () => {
  const withV = formatLessonPlanText({ ...base, values }, 't', meta, true);
  assert.ok(withV.includes('القيم والاتجاهات'));
  assert.ok(withV.includes('الأمانة') && withV.includes('من الكتاب · ص٤٢'));
  assert.ok(withV.includes('التعاون') && withV.includes('مقترحة'));
  assert.ok(!formatLessonPlanText(base, 't', meta, true).includes('القيم والاتجاهات'));
});

test('print html carries the same lines, black-and-white safe (no colour-only meaning)', () => {
  const html = buildLessonPlanHTML({ ...base, values }, 't', meta, true);
  assert.ok(html.includes('القيم والاتجاهات') && html.includes('من الكتاب · ص٤٢') && html.includes('مقترحة'));
  assert.ok(!buildLessonPlanHTML(base, 't', meta, true).includes('القيم والاتجاهات'));
});
