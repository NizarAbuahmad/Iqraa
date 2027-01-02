import test from 'node:test';
import assert from 'node:assert/strict';
import { ARABIC_GRADE_OPTIONS, arabicGradeKey, gradeIdOf, parseGrade } from '../arabic/grade.ts';
import { allClipsAudible, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL, arabicClipAudible } from '../arabic/audioGate.ts';
import { ARABIC_ALL_LESSONS, clipsForLesson } from '@workspace/curriculum/arabic';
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

test('gradeHasAudibleClip is false for an empty set and for a set holding no clip of that grade (fake sets)', () => {
  assert.equal(gradeHasAudibleClip('grade-2', new Set(), 'https://x.test'), false);
  assert.equal(gradeHasAudibleClip('grade-2', new Set(['a0000000']), 'https://x.test'), false);
  assert.equal(gradeHasAudibleClip('grade-1', new Set(), 'https://x.test'), false);
});

test('with the real gate, Grade 2 is audible iff some planned Grade 2 clip is reviewed', () => {
  const planned = new Set<string>();
  for (const l of ARABIC_ALL_LESSONS) if (l.gradeId === 'grade-2') for (const s of clipsForLesson(l.lessonId)) planned.add(s);
  assert.ok(planned.size > 0);
  const expected = [...planned].some(s => ARABIC_AUDIO_REVIEWED.has(s));
  assert.equal(gradeHasAudibleClip('grade-2', ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL), expected);
  assert.equal(gradeHasAudibleClip('grade-2', new Set(), ARABIC_AUDIO_BASE_URL), false);
  assert.equal(arabicClipAudible([...planned][0]!, new Set(), ARABIC_AUDIO_BASE_URL), false);
});
