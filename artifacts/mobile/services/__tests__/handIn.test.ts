/**
 * Handing in a paper on `/take/CODE` when not every answer reached the server.
 *
 * A student whose clock ran out offline was stuck: the forced hand-in failed on
 * the network and was never tried again, every save then came back «time up»
 * so the queue could never empty, and the «تسليم» button refused for ever with
 * «answers not saved yet». Only a reload got them out — and the answers that
 * never reached the teacher were then wiped without a word.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { autoHandInNow, handInPlan, retryForcedHandIn } from '../handIn.ts';

describe('handInPlan', () => {
  it('hands in when every answer is saved', () => {
    assert.equal(handInPlan({ saved: true, sittingOver: false }), 'submit');
  });

  it('asks the student to wait while saves can still land', () => {
    assert.equal(handInPlan({ saved: false, sittingOver: false }), 'refuse');
  });

  it('hands in what reached the server once the sitting is over', () => {
    // Time is up or the exam closed: no save can land any more, so waiting
    // for one is waiting for ever.
    assert.equal(handInPlan({ saved: false, sittingOver: true }), 'submit');
    assert.equal(handInPlan({ saved: false, sittingOver: false, force: true }), 'submit');
  });
});

describe('retryForcedHandIn', () => {
  it('tries a forced hand-in again after a network failure', () => {
    assert.equal(retryForcedHandIn(new TypeError('Network request failed')), true);
    assert.equal(retryForcedHandIn(Object.assign(new Error('x'), { status: 503 })), true);
  });

  it('does not retry an answer the server gave', () => {
    assert.equal(retryForcedHandIn(Object.assign(new Error('x'), { status: 409 })), false);
    assert.equal(retryForcedHandIn(Object.assign(new Error('x'), { status: 401 })), false);
  });
});

describe('autoHandInNow', () => {
  const base = { timeUp: true, inPaper: true, alreadyTried: false, busy: false };

  it('hands in once the sitting is over and the paper is open', () => {
    assert.equal(autoHandInNow(base), true);
  });

  it('waits while a hand-in is running, so the automatic one is not swallowed by it', () => {
    // The student pressed «تسليم» just as the teacher closed the exam: the
    // refusal arrives mid-hand-in. Claiming the automatic hand-in now would
    // spend it on a call that returns at once; wait, and try when it ends.
    assert.equal(autoHandInNow({ ...base, busy: true }), false);
  });

  it('does nothing before time is up, off the paper, or once already tried', () => {
    assert.equal(autoHandInNow({ ...base, timeUp: false }), false);
    assert.equal(autoHandInNow({ ...base, inPaper: false }), false);
    assert.equal(autoHandInNow({ ...base, alreadyTried: true }), false);
  });
});
