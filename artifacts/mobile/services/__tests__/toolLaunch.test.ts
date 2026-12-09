// The params a tool opens with. Three sources, one rule: a class decides the
// scope when the teacher came from one; otherwise the lesson Create is showing;
// otherwise the saved pick. An explicit `routeParams.topic` wins whole — the
// lesson's grade must not ride along with someone else's topic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toolLaunchParams } from '../toolLaunch.ts';

const pick = { topic: 'Pick', gradeIdx: '0', subjectIdx: '0' };
const today = { topic: 'Today', gradeIdx: '0', subjectIdx: '1' };

test('a class decides the scope, and the lesson is not read at all', () => {
  const out = toolLaunchParams({
    forClass: { classId: 'c1', gradeIdx: '2', subjectIdx: '1' },
    lessonParams: today,
    pickParams: pick,
  });
  assert.deepEqual(out, { classId: 'c1', gradeIdx: '2', subjectIdx: '1' });
});

test('with no class, the lesson Create is showing wins over the saved pick', () => {
  assert.deepEqual(toolLaunchParams({ forClass: null, lessonParams: today, pickParams: pick }), today);
});

test('with neither, the saved pick is used', () => {
  assert.deepEqual(toolLaunchParams({ forClass: null, lessonParams: null, pickParams: pick }), pick);
});

test('explicit route params win over the lesson, key by key', () => {
  const out = toolLaunchParams({ routeParams: { mode: 'x', subjectIdx: '9' }, forClass: null, lessonParams: today, pickParams: pick });
  assert.deepEqual(out, { topic: 'Today', gradeIdx: '0', subjectIdx: '9', mode: 'x' });
});

test('an explicit topic carries no lesson with it', () => {
  const out = toolLaunchParams({ routeParams: { topic: 'Mine' }, forClass: null, lessonParams: today, pickParams: pick });
  assert.deepEqual(out, { topic: 'Mine' });
});

test('explicit route params still win over a class', () => {
  const out = toolLaunchParams({ routeParams: { subjectIdx: '5' }, forClass: { classId: 'c1', subjectIdx: '1' }, lessonParams: null, pickParams: {} });
  assert.deepEqual(out, { classId: 'c1', subjectIdx: '5' });
});
