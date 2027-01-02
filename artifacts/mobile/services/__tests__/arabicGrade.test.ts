import test from 'node:test';
import assert from 'node:assert/strict';
import { ARABIC_GRADE_OPTIONS, arabicGradeKey, gradeIdOf, parseGrade } from '../arabic/grade.ts';
import { allClipsAudible } from '../arabic/audioGate.ts';
import { gradeHasAudibleClip } from '../arabic/gradeAudio.ts';

test('the grade options are appended, never reordered', () => {
  assert.deepEqual([...ARABIC_GRADE_OPTIONS], [1, 2]);
});

test('the stored grade parses to 1 unless it is exactly "2"', () => {
  assert.equal(parseGrade('2'), 2);
  assert.equal(parseGrade('1'), 1);
  assert.equal(parseGrade(null), 1);
  assert.equal(parseGrade('3'), 1);
  assert.equal(parseGrade(''), 1);
});

test('the key is per account and versioned; the grade ids map', () => {
  assert.equal(arabicGradeKey('u1'), '@iqra_arabic_grade_v1:u1');
  assert.equal(gradeIdOf(1), 'grade-1');
  assert.equal(gradeIdOf(2), 'grade-2');
});

test('allClipsAudible is all-or-none and false for an empty list', () => {
  const rev = new Set(['aaaaaaaa', 'bbbbbbbb']);
  assert.equal(allClipsAudible(['aaaaaaaa', 'bbbbbbbb'], rev, 'https://x.test'), true);
  assert.equal(allClipsAudible(['aaaaaaaa', 'cccccccc'], rev, 'https://x.test'), false);
  assert.equal(allClipsAudible([], rev, 'https://x.test'), false);
  assert.equal(allClipsAudible(['aaaaaaaa'], rev, ''), false);
});

test('a grade with no reviewed clip is silent; Grade 2 is silent while the gate holds only Grade 1 clips', () => {
  assert.equal(gradeHasAudibleClip('grade-2', new Set(), 'https://x.test'), false);
  assert.equal(gradeHasAudibleClip('grade-2', new Set(['a00000000']), 'https://x.test'), false);
  assert.equal(gradeHasAudibleClip('grade-1', new Set(), 'https://x.test'), false);
});
