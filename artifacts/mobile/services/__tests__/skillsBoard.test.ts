/** The Skills Corner board's rules (services/skillsBoard.ts). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { FIND_AI_MISTAKE_ID, getSkillRoutine } from '@workspace/curriculum/skills';
import { bumpCount, clockText, secondsLeft, sortScore, stepVerdict, voteShares } from '../skillsBoard.ts';

describe('finding the mistake', () => {
  it('never calls a step after the mistake right', () => {
    assert.equal(stepVerdict(2, 2), 'found');
    assert.equal(stepVerdict(0, 2), 'sound');
    assert.equal(stepVerdict(3, 2), 'after');
  });

  it('has exactly one step to find in every shipped example', () => {
    for (const e of getSkillRoutine(FIND_AI_MISTAKE_ID)!.examples) {
      const s = e.aiSolution!;
      assert.equal(s.stepsAr.filter((_, i) => stepVerdict(i, s.wrongStep) === 'found').length, 1);
    }
  });
});

describe('the show of hands', () => {
  it('counts up and down, never below zero', () => {
    assert.deepEqual(bumpCount([0, 3], 1, 1), [0, 4]);
    assert.deepEqual(bumpCount([0, 3], 0, -1), [0, 3]);
  });

  it('shares the hands out, with no division by zero before the first vote', () => {
    assert.deepEqual(voteShares([0, 0]), [0, 0]);
    assert.deepEqual(voteShares([5, 15]), [0.25, 0.75]);
  });
});

describe('the sort', () => {
  it('scores only items in the right box', () => {
    const items = [{ bin: 0 }, { bin: 1 }, { bin: 0 }];
    assert.equal(sortScore([null, null, null], items), 0);
    assert.equal(sortScore([0, 0, null], items), 1);
    assert.equal(sortScore([0, 1, 0], items), 3);
  });
});

describe('the clock', () => {
  it('reads what is left from the wall clock and stops at zero', () => {
    assert.equal(secondsLeft(60_000, 0), 60);
    assert.equal(secondsLeft(60_000, 59_100), 1);
    assert.equal(secondsLeft(60_000, 90_000), 0);
  });

  it('prints minutes and seconds', () => {
    assert.equal(clockText(180), '3:00');
    assert.equal(clockText(65), '1:05');
    assert.equal(clockText(0), '0:00');
  });
});
