import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ISLAMIC_GRADE_OPTIONS, gradeIdOf, islamicGradeKey, parseGrade } from '../islamic/grade.ts';

test('the grade choice defaults to Grade 1 and only «2» selects Grade 2', () => {
  assert.equal(parseGrade(null), 1);
  assert.equal(parseGrade('1'), 1);
  assert.equal(parseGrade('2'), 2);
  assert.equal(parseGrade('3'), 1);
  assert.equal(parseGrade('garbage'), 1);
});

test('options are appended, Grade 1 first; the key is the corner\'s own and per account', () => {
  assert.deepEqual([...ISLAMIC_GRADE_OPTIONS], [1, 2]);
  assert.equal(gradeIdOf(1), 'grade-1');
  assert.equal(gradeIdOf(2), 'grade-2');
  assert.equal(islamicGradeKey('u1'), '@iqra_islamic_grade_v1:u1');
  assert.notEqual(islamicGradeKey('u1'), '@iqra_islamic_v1:u1');
});
