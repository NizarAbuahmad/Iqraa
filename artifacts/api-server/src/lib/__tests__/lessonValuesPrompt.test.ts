import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lessonPlanPromptAr, lessonPlanPromptEn } from '../prompts.ts';
import { isPlanValue, cleanLessonValues, normalizeLessonValues } from '../lessonValues.ts';

const body = (extra: object = {}) => ({ subject: 'الرياضيات', grade: 'العاشر', topic: 'المشتقة', duration: 45, ...extra });
const CANDS = [
  { value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book', page: 42 },
  { value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' },
];

test('without candidates the prompt is byte for byte what it was (no values clause, no values key)', () => {
  const p = lessonPlanPromptAr(body());
  assert.ok(!p.includes('"values"'));
  assert.ok(!p.includes('القيم والاتجاهات'));
  assert.equal(lessonPlanPromptAr(body({ lessonValues: [] })), p);
  assert.equal(lessonPlanPromptAr(body({ lessonValues: 'x' })), p);
  assert.equal(lessonPlanPromptAr(body({ lessonValues: [{ value: 5 }] })), p);
});

test('with candidates the prompt names them, tells the model to keep book values verbatim, and asks for "values"', () => {
  const p = lessonPlanPromptAr(body({ lessonValues: CANDS }));
  assert.ok(p.includes('الأمانة') && p.includes('التعاون'));
  assert.ok(p.includes('حرفيًا'));
  assert.ok(p.includes('"values"'));
  // the JSON shape stays well-formed: the homework line is followed by the values key
  assert.match(p, /"homework": "[^"]*",\n  "values": \[/);
});

test('the English prompt never carries values', () => {
  const p = lessonPlanPromptEn(body({ lessonValues: CANDS }));
  assert.ok(!p.includes('"values"'));
});

test('isPlanValue is strict', () => {
  assert.ok(isPlanValue(CANDS[0]));
  assert.ok(isPlanValue(CANDS[1]));
  assert.ok(!isPlanValue(null));
  assert.ok(!isPlanValue({ value: 'x', how: 'y', source: 'other' }));
  assert.ok(!isPlanValue({ value: '', how: 'y', source: 'list' }));
  assert.ok(!isPlanValue({ value: 'x', how: 5, source: 'list' }));
  assert.ok(!isPlanValue({ value: 'ا'.repeat(61), how: 'y', source: 'list' }));
  assert.ok(!isPlanValue({ value: 'x', how: 'ا'.repeat(301), source: 'list' }));
  assert.ok(!isPlanValue({ value: 'x', how: 'y', source: 'book', page: -1 }));
  assert.ok(!isPlanValue({ value: 'x', how: 'y', source: 'book', page: 'z' }));
});

test('a hostile body is capped at three candidates and cannot inflate the prompt', () => {
  const many = Array.from({ length: 50 }, (_, i) => ({ value: `قيمة${i}`, how: 'سأفعل.', source: 'list' }));
  assert.equal(cleanLessonValues(many).length, 3);
  const p = lessonPlanPromptAr(body({ lessonValues: many }));
  assert.ok(p.includes('قيمة2') && !p.includes('قيمة3'));
  assert.deepEqual(cleanLessonValues({ length: 99 }), []);
});

test('normalizeLessonValues drops invented names, keeps book words, and falls back to the candidates', () => {
  const result = { content: { title: 't', values: [
    { value: 'اختراع', how: 'سأخترع.' },
    { value: 'الأمانة', how: 'سأغيّر كلام الكتاب.' },
    { value: 'التعاون', how: 'سأطلب من كل مجموعة توزيع الأدوار.' },
  ] }, variantId: 'v1' };
  const out = normalizeLessonValues(result, { language: 'arabic', lessonValues: CANDS }) as typeof result;
  const vals = (out.content as any).values;
  assert.deepEqual(vals.map((v: any) => v.value), ['الأمانة', 'التعاون']);
  assert.equal(vals[0].how, CANDS[0].how);
  assert.equal(vals[0].source, 'book');
  assert.equal(vals[1].how, 'سأطلب من كل مجموعة توزيع الأدوار.');
  assert.equal(out.variantId, 'v1');

  const none = normalizeLessonValues({ content: { title: 't' } }, { lessonValues: CANDS }) as any;
  assert.equal(none.content.values.length, 2); // no reply values → candidates
});

test('normalizeLessonValues removes values when there are no candidates or the request is English', () => {
  const withVals = () => ({ content: { title: 't', values: [{ value: 'الأمانة', how: 'سأ' }] } });
  assert.ok(!('values' in (normalizeLessonValues(withVals(), {}) as any).content));
  assert.ok(!('values' in (normalizeLessonValues(withVals(), { language: 'english', lessonValues: CANDS }) as any).content));
  // non-object content is returned untouched
  assert.deepEqual(normalizeLessonValues({ content: 'x' }, {}), { content: 'x' });
});
