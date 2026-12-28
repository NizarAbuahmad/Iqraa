import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VALUES_LIST } from '../valuesList.ts';
import { BOOK_VALUES } from '../bookValues.ts';
import { valuesForLesson, sanitizePlanValues, clampTeacherValues, valuesPromptBlockAr, valueTag, type PlanValue } from '../values.ts';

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
  assert.ok(block.includes('"value"') && block.includes('"how"'));
});

test('real titles of other subjects match nothing', () => {
  assert.deepEqual(valuesForLesson({ title: 'المجموعات', objectives: [] }), []);
  assert.deepEqual(valuesForLesson({ title: 'الجدول الدوري', objectives: [] }), []);
  assert.deepEqual(valuesForLesson({ title: 'تحليل المقدار الجبري إلى عوامل', objectives: [] }), []);
  assert.deepEqual(valuesForLesson({ title: 'أسماء العلماء وتحديد الموقع', objectives: [] }), []);
  for (const title of ['مقارنة الكسور', 'مراجعة الدرس', 'تجربة حرق الشمعة', 'قياس الزوايا', 'تقريب الأعداد', 'الزمن ومعدل التفاعل',
    'التزام بالقواعد', 'الالتزام بقواعد السلامة في المختبر', 'صدق العبارة', 'خطأ شائع في حل المعادلة']) {
    assert.deepEqual(valuesForLesson({ title, objectives: [] }), [], title);
  }
  assert.ok(valuesForLesson({ title: 'تدقيق المسألة', objectives: [] }).length <= 1);
});

test('a title naming a value yields exactly that value, with or without an Arabic prefix', () => {
  assert.deepEqual(valuesForLesson({ title: 'التعاون', objectives: [] }).map(v => v.value), ['التعاون']);
  assert.deepEqual(valuesForLesson({ title: 'تعاون', objectives: [] }).map(v => v.value), ['التعاون']);
  assert.deepEqual(valuesForLesson({ title: 'مهارات بالتعاون', objectives: [] }).map(v => v.value), ['التعاون']);
});

test('an empty book entry for the lesson falls back to the unit', () => {
  const lesson = '__t-lesson__', unit = '__t-unit__';
  (BOOK_VALUES as Record<string, unknown>)[lesson] = [];
  (BOOK_VALUES as Record<string, unknown>)[unit] = [{ value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', page: 7, source: 's' }];
  try {
    const out = valuesForLesson({ lessonId: lesson, unitId: unit, title: 'xyz', objectives: [] });
    assert.deepEqual(out, [{ value: 'الأمانة', how: 'سأربط الأمانة بتدقيق الناتج.', source: 'book', page: 7 }]);
  } finally { delete (BOOK_VALUES as Record<string, unknown>)[lesson]; delete (BOOK_VALUES as Record<string, unknown>)[unit]; }
});

test('sanitize keeps the candidate how when the model how is unusable', () => {
  const c: PlanValue[] = [{ value: 'التعاون', how: 'سأقسم الطلبة إلى مجموعات.', source: 'list' }];
  const bad: unknown[] = [
    '', 42, null, undefined,
    'اقسم الطلبة إلى مجموعات.',            // not «سأ»
    'سأطلب من الطلاب أن يتعاونوا.',          // banned wording
    'سأطلب من الطلبة اقرأ الدرس.',
    'سأفعل this, please look',               // banned «please »
    'سأ' + 'ب'.repeat(300),                  // over 300
  ];
  for (const how of bad) {
    const out = sanitizePlanValues([{ value: 'التعاون', how }], c);
    assert.deepEqual(out, c, `rejected: ${String(how).slice(0, 20)}`);
  }
  const ok = sanitizePlanValues([{ value: 'التعاون', how: '  سأطلب من كل مجموعة تقسيم المهام.  ' }], c);
  assert.equal(ok[0].how, 'سأطلب من كل مجموعة تقسيم المهام.');
});

test('sanitize de-duplicates, skips non-objects and caps at three', () => {
  const c: PlanValue[] = ['أ', 'ب', 'ج', 'د'].map(n => ({ value: n, how: `سأ${n}.`, source: 'list' as const }));
  const out = sanitizePlanValues([null, 5, { value: 'أ' }, { value: 'أ' }, { value: 'ب' }, { value: 'ج' }, { value: 'د' }], c);
  assert.deepEqual(out.map(v => v.value), ['أ', 'ب', 'ج']);
  assert.equal(sanitizePlanValues(undefined, c).length, 3);
});

test('a book value with no page drops the page segment', () => {
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'book' }, true), 'من الكتاب');
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'book', page: 0 }, true), 'من الكتاب');
  assert.equal(valueTag({ value: 'a', how: 'b', source: 'book' }, false), 'From the book');
});

test('list prompts hold no Latin letters or digits', () => {
  for (const v of VALUES_LIST) assert.ok(!/[A-Za-z0-9\u0660-\u0669]/.test(v.prompt), v.name);
});

test('clampTeacherValues keeps a teacher\'s own wording and never lets names, source or page change', () => {
  const cur: PlanValue[] = [
    { value: 'الأمانة', how: 'سأربط الأمانة بالناتج.', source: 'book', page: 42 },
    { value: 'التعاون', how: 'سأقسم الطلبة.', source: 'list' },
  ];
  const kept = clampTeacherValues([{ value: 'الأمانة', how: 'شيء آخر', source: 'list', page: 1 }], cur);
  assert.deepEqual(kept, [{ value: 'الأمانة', how: 'شيء آخر', source: 'book', page: 42 }]);
  const long = clampTeacherValues([{ value: 'التعاون', how: 'س'.repeat(400) }], cur);
  assert.equal(long[0].how.length, 300);
  assert.equal(clampTeacherValues([{ value: 'التعاون', how: '   ' }], cur)[0].how, 'سأقسم الطلبة.');
  const dropped = clampTeacherValues([{ value: 'غريبة', how: 'x' }, { value: 'التعاون', how: 'a' }, { value: 'التعاون', how: 'b' }, null, 5], cur);
  assert.deepEqual(dropped.map(v => v.how), ['a']);
  assert.deepEqual(clampTeacherValues([{ value: 'التعاون', how: 'a' }], cur).length, 1);
  assert.deepEqual(clampTeacherValues([], cur), []);
  assert.deepEqual(clampTeacherValues('x', cur), []);
});

test('safety words are not honesty: «الأمان» / «الأماني» do not give «الأمانة», an «الأمانة» title still does', () => {
  const names = (title: string) => valuesForLesson({ title, objectives: [] }).map(v => v.value);
  assert.ok(!names('قواعد الأمان في المختبر').includes('الأمانة'));
  assert.ok(!names('خِداعُ الأماني').includes('الأمانة'));
  assert.ok(!names('خداع الأماني').includes('الأمانة'));
  assert.ok(names('الأمانة').includes('الأمانة'));
  assert.ok(names('قيمة الأمانة في العمل').includes('الأمانة'));
});

test('vowel marks and tatweel in a title do not hide a keyword', () => {
  const names = (title: string) => valuesForLesson({ title, objectives: [] }).map(v => v.value);
  const plain = 'التعاون';
  const vowelled = 'ال\u064Eتَّعَاوُنُ';
  assert.deepEqual(names(vowelled), names(plain));
  assert.deepEqual(names('التعـــاون'), names(plain));
  assert.deepEqual(names('\u0627\u0644\u0623\u064E\u0645\u064E\u0627\u0646\u064E\u0629\u064F'), ['الأمانة']);
  assert.deepEqual(names('بالتَّعَاوُنِ'), ['التعاون']);
});
