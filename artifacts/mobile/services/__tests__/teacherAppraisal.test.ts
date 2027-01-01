import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  APPRAISAL_CRITERIA, APPRAISAL_SCALE, appraisalLine, averageRating, replacementText, canFinalise, criterionLabel, ratingLabel, setNote, setRating, toPayload,
} from '../teacherAppraisal.ts';

const API = readFileSync(join(import.meta.dirname, '..', '..', '..', 'api-server', 'src', 'lib', 'appraisalCriteria.ts'), 'utf8');

test('the app and the API carry the same criteria ids in the same order', () => {
  const m = /APPRAISAL_CRITERIA_IDS\s*=\s*\[([^\]]*)\]/.exec(API);
  assert.ok(m, 'the API constant is readable');
  const ids = [...m[1]!.matchAll(/"([a-z]+)"/g)].map(x => x[1]);
  assert.deepEqual(ids, APPRAISAL_CRITERIA.map(c => c.id));
});

test('the scale is 1 to 4 and the API agrees on the bounds', () => {
  assert.deepEqual(APPRAISAL_SCALE.map(s => s.value), [1, 2, 3, 4]);
  assert.match(API, /RATING_MIN\s*=\s*1\b/);
  assert.match(API, /RATING_MAX\s*=\s*4\b/);
  assert.match(API, /NOTE_MAX\s*=\s*500\b/);
  assert.match(API, /COMMENT_MAX\s*=\s*2000\b/);
});

test('every criterion and every level has Arabic and English text', () => {
  for (const c of APPRAISAL_CRITERIA) { assert.ok(c.ar.trim()); assert.ok(c.en.trim()); }
  for (const s of APPRAISAL_SCALE) { assert.ok(s.ar.trim() && s.en.trim() && s.meaningAr.trim() && s.meaningEn.trim()); }
});

test('the wording never says official, Ministry, or uses the banned words', () => {
  const all = JSON.stringify([APPRAISAL_CRITERIA, APPRAISAL_SCALE]);
  assert.doesNotMatch(all, /طلاب|تم التحقق|Iqraa|منزلي|Ministry|وزارة/);
});

test('labels look up by id and value', () => {
  assert.equal(criterionLabel('planning', 'ar'), APPRAISAL_CRITERIA[0]!.ar);
  assert.equal(criterionLabel('classroom', 'en'), 'Classroom management');
  assert.equal(ratingLabel(3, 'en'), 'Meets expectations');
  assert.equal(ratingLabel(9, 'en'), '');
});

test('average is the mean to one decimal, null for none', () => {
  assert.equal(averageRating([]), null);
  assert.equal(averageRating([4, 3, 3, 3, 3, 3]), 3.2);
  assert.equal(averageRating([1, 2]), 1.5);
});

test('canFinalise needs all six criteria rated', () => {
  const six = APPRAISAL_CRITERIA.map(c => ({ criterion: c.id, rating: 3, note: '' }));
  assert.equal(canFinalise(six), true);
  assert.equal(canFinalise(six.slice(1)), false);
  assert.equal(canFinalise([]), false);
});

test('setRating adds or replaces one criterion and keeps the display order', () => {
  let l = setRating([], 'methods', 2);
  l = setRating(l, 'planning', 4);
  assert.deepEqual(l.map(x => x.criterion), ['planning', 'methods']);
  l = setRating(l, 'planning', 1);
  assert.equal(l.find(x => x.criterion === 'planning')!.rating, 1);
  assert.equal(l.length, 2);
});

test('setNote only touches a criterion that is already rated, and clips at 500', () => {
  const l = setRating([], 'planning', 3);
  assert.equal(setNote(l, 'planning', 'ملاحظة')[0]!.note, 'ملاحظة');
  assert.deepEqual(setNote(l, 'methods', 'x'), l);
  assert.equal(setNote(l, 'planning', 'ا'.repeat(600))[0]!.note.length, 500);
});

test('toPayload sends only criterion, rating and trimmed note', () => {
  const l = setNote(setRating([], 'planning', 3), 'planning', '  ملاحظة ');
  assert.deepEqual(toPayload(l), [{ criterion: 'planning', rating: 3, note: 'ملاحظة' }]);
});

test('appraisalLine joins status, day and average, and marks a replaced or former one', () => {
  const base = { status: 'final' as const, average: 3.2, former: false, supersededById: null };
  assert.equal(appraisalLine(base, 'en', '3 Jan'), 'Final · 3 Jan · Average 3.2');
  assert.equal(appraisalLine({ ...base, status: 'draft', average: null }, 'ar', '3 كانون الثاني'), 'مسودة · 3 كانون الثاني');
  assert.match(appraisalLine({ ...base, supersededById: 'x' }, 'en', 'd'), /Replaced by a newer appraisal/);
  assert.match(appraisalLine({ ...base, former: true }, 'ar', 'd'), /معلم سابق/);
});

test('a replacement still being written is not called a newer appraisal', () => {
  const base = { status: 'final' as const, average: 3.2, former: false, supersededById: 'x', supersededByStatus: 'draft' as const };
  assert.match(appraisalLine(base, 'ar', 'd'), /بدأت كتابة تقييم بديل/);
  assert.doesNotMatch(appraisalLine(base, 'ar', 'd'), /حلّ محله/);
  assert.match(appraisalLine(base, 'en', 'd'), /A replacement is in progress/);
  assert.match(appraisalLine({ ...base, supersededByStatus: 'final' }, 'ar', 'd'), /حلّ محله تقييم أحدث/);
  assert.equal(replacementText({ supersededById: null, supersededByStatus: null }, 'ar'), null);
  assert.equal(replacementText(base, 'en'), 'A replacement is in progress');
  assert.equal(replacementText({ ...base, supersededByStatus: 'final' }, 'en'), 'A newer appraisal replaces this one.');
});

test('the teacher’s list line drops «نهائي» and the average; the manager’s keeps both', () => {
  const base = { status: 'final' as const, average: 3.2, former: false, supersededById: null };
  assert.equal(appraisalLine(base, 'ar', '3 كانون الثاني', { forTeacher: true }), '3 كانون الثاني');
  assert.equal(appraisalLine(base, 'en', '3 Jan', { forTeacher: true }), '3 Jan');
  assert.match(appraisalLine(base, 'ar', 'd'), /نهائي/);
  assert.match(appraisalLine(base, 'ar', 'd'), /المتوسط 3\.2/);
});
