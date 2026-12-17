import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GOAL_TARGETS, DEFAULT_GOAL, goalIndex, goalState, normalizeStudentGoals, normalizeTeacherGoal } from '../classGoal.ts';

describe('targets', () => {
  it('lists the six targets in order and defaults to 80', () => {
    assert.deepEqual([...GOAL_TARGETS], [50, 60, 70, 80, 90, 100]);
    assert.equal(DEFAULT_GOAL, 80);
  });
  it('finds a target\'s index, -1 for none or unknown', () => {
    assert.equal(goalIndex(80), 3);
    assert.equal(goalIndex(null), -1);
    assert.equal(goalIndex(75), -1);
  });
});

describe('normalizeTeacherGoal', () => {
  const week = { weekStart: '2026-12-13', done: 36, possible: 48, percent: 75, reached: false };
  it('reads a well-formed body', () => {
    const g = normalizeTeacherGoal({ target: 80, thisWeek: week, lastWeek: { ...week, weekStart: '2026-12-06' } });
    assert.equal(g.target, 80);
    assert.equal(g.thisWeek?.done, 36);
    assert.equal(g.lastWeek?.weekStart, '2026-12-06');
  });
  it('treats an older server\'s empty or broken body as no goal', () => {
    for (const raw of [undefined, null, 'x', {}, { target: 75 }, { target: 80, thisWeek: 'x' }]) {
      const g = normalizeTeacherGoal(raw);
      assert.equal(g.target === null || g.target === 80, true);
      if (g.target !== 80) assert.equal(g.thisWeek, null);
    }
  });
});

describe('normalizeStudentGoals', () => {
  const ok = { classGroupId: 'c1', name: 'Class', nameAr: 'الصف', target: 80, thisWeek: { weekStart: '2026-12-13', percent: 63, reached: false }, lastWeek: { weekStart: '2026-12-06', percent: 72 } };
  it('flattens a well-formed goal', () => {
    assert.deepEqual(normalizeStudentGoals({ goals: [ok] }), [{ classGroupId: 'c1', name: 'Class', nameAr: 'الصف', target: 80, percent: 63, reached: false, lastPercent: 72 }]);
  });
  it('drops anything malformed and survives a missing list', () => {
    assert.deepEqual(normalizeStudentGoals(undefined), []);
    assert.deepEqual(normalizeStudentGoals({ goals: 'x' }), []);
    assert.deepEqual(normalizeStudentGoals({ goals: [{ ...ok, target: 75 }, { ...ok, classGroupId: 5 }, null] }), []);
  });
});

describe('goalState', () => {
  it('is none without a target', () => assert.equal(goalState(null, { percent: 90, reached: true }), 'none'));
  it('is noHomework when the week has no percent', () => {
    assert.equal(goalState(80, { percent: null, reached: false }), 'noHomework');
    assert.equal(goalState(80, null), 'noHomework');
  });
  it('is reached or progress otherwise', () => {
    assert.equal(goalState(80, { percent: 80, reached: true }), 'reached');
    assert.equal(goalState(80, { percent: 63, reached: false }), 'progress');
  });
});
