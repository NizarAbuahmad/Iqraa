import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VALUES_LIST } from '../valuesList.ts';
import { BOOK_VALUES } from '../bookValues.ts';
import { valuesForLesson, sanitizePlanValues, valuesPromptBlockAr, valueTag, type PlanValue } from '../values.ts';

const BANNED = [/طلاب/, /اقرأ/, /Iqraa/i, /IQRA\b/, /roster/i, /guardian/i, /رمز الصف/, /منزلي/, /please /i, /تم التحقق/];

test('the list has twelve distinct values, each with a first-person future prompt and keywords', () => {
  assert.equal(VALUES_LIST.length, 12);
  assert.equal(new Set(VALUES_LIST.map(v => v.name)).size, 12);
  for (const v of VALUES_LIST) {
    assert.ok(v.prompt.startsWith('سأ'), `${v.name}: prompt must be first person future`);
    assert.ok(v.keywords.length >= 3, `${v.name}: needs keywords`);
    for (const re of BANNED) assert.ok(!re.test(`${v.name} ${v.prompt}`), `${v.name}: banned wording ${re}`);
  }
});

test('a lesson with no keyword match and no book values gets none (never padded)', () => {
  assert.deepEqual(valuesForLesson({ title: 'xyz', objectives: [] }), []);
});

test('list values are matched by keyword, tagged list, at most three, deterministic', () => {
  const input = { title: 'التعاون والعمل الجماعي والأمانة في الإنجاز', objectives: ['يحترم الوقت ويلتزم بالمواعيد'] };
  const a = valuesForLesson(input);
  const b = valuesForLesson(input);
  assert.deepEqual(a, b);
  assert.ok(a.length >= 1 && a.length <= 3);
  for (const v of a) { assert.equal(v.source, 'list'); assert.equal(v.page, undefined); assert.ok(v.how.length > 0); }
});

test('book values win over the list and keep their words and page', () => {
  const key = '__test-lesson__';
  (BOOK_VALUES as Record<string, unknown>)[key] = [{ value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', page: 42, source: 'g10-math-s1-teacher-guide' }];
  try {
    const out = valuesForLesson({ lessonId: key, title: 'التعاون', objectives: [] });
    assert.deepEqual(out, [{ value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book', page: 42 }]);
  } finally { delete (BOOK_VALUES as Record<string, unknown>)[key]; }
});

test('sanitize keeps only candidate names, keeps book words and source, edits only `how` for list values', () => {
  const candidates: PlanValue[] = [
    { value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book', page: 42 },
    { value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' },
  ];
  const out = sanitizePlanValues([
    { value: 'الأمانة', how: 'نص آخر من النموذج', source: 'list', page: 1 },   // book wins, model cannot relabel
    { value: 'التعاون', how: 'سأطلب من كل مجموعة تقسيم المهام.', source: 'book', page: 9 }, // list value cannot become book
    { value: 'قيمة مخترعة', how: 'سأفعل شيئًا.', source: 'list' },          // invented → dropped
  ], candidates);
  assert.deepEqual(out, [
    { value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book', page: 42 },
    { value: 'التعاون', how: 'سأطلب من كل مجموعة تقسيم المهام.', source: 'list' },
  ]);
});

test('sanitize falls back to the candidates when the reply is not an array or holds none valid', () => {
  const c: PlanValue[] = [{ value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' }];
  assert.deepEqual(sanitizePlanValues(undefined, c), c);
  assert.deepEqual(sanitizePlanValues([{ value: 'x', how: 'y' }], c), c);
  assert.deepEqual(sanitizePlanValues([], []), []);
});

test('tags: book shows the page in Arabic-Indic digits, list shows «مقترحة»', () => {
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'book', page: 42 }, true), 'من الكتاب · ص٤٢');
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'list' }, true), 'مقترحة');
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'book', page: 42 }, false), 'From the book · p. 42');
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'list' }, false), 'Suggested');
});

test('prompt block is empty without candidates and states the rules with them', () => {
  assert.equal(valuesPromptBlockAr([]), '');
  const block = valuesPromptBlockAr([{ value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' }]);
  assert.ok(block.includes('التعاون'));
  assert.ok(block.includes('"values"'));
});
