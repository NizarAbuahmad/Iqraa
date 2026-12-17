import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_RUN_STEP_IDS, firstRunSteps, shouldShowFirstRun, hasPublishedQuiz, firstRunClosedKey, demoClassSummary,
  type FirstRunInputs,
} from '../firstRun.ts';

const none: FirstRunInputs = { hasAssignments: false, hasMaterial: false, hasClass: false, hasPublishedQuiz: false };
const all: FirstRunInputs = { hasAssignments: true, hasMaterial: true, hasClass: true, hasPublishedQuiz: true };

describe('firstRunSteps', () => {
  it('lists the four steps in the order the card shows them', () => {
    assert.deepEqual(FIRST_RUN_STEP_IDS, ['assignments', 'material', 'class', 'quiz']);
    assert.deepEqual(firstRunSteps(none).steps.map(s => s.id), [...FIRST_RUN_STEP_IDS]);
  });

  it('starts with nothing done and the first step next', () => {
    const r = firstRunSteps(none);
    assert.equal(r.doneCount, 0);
    assert.equal(r.next, 'assignments');
    assert.equal(r.allDone, false);
  });

  it('each step is done only by its own input', () => {
    const keys: [keyof FirstRunInputs, string][] = [
      ['hasAssignments', 'assignments'], ['hasMaterial', 'material'], ['hasClass', 'class'], ['hasPublishedQuiz', 'quiz'],
    ];
    for (const [key, id] of keys) {
      const r = firstRunSteps({ ...none, [key]: true });
      assert.equal(r.doneCount, 1, id);
      assert.deepEqual(r.steps.filter(s => s.done).map(s => s.id), [id]);
    }
  });

  it('does not force an order: next is the first step not done, whatever else is', () => {
    // A class before a material: the next thing is the material, not the quiz.
    const r = firstRunSteps({ ...none, hasAssignments: true, hasClass: true });
    assert.equal(r.doneCount, 2);
    assert.equal(r.next, 'material');
    // Only the quiz missing.
    assert.equal(firstRunSteps({ ...all, hasPublishedQuiz: false }).next, 'quiz');
  });

  it('is all done with no next step when everything is', () => {
    const r = firstRunSteps(all);
    assert.equal(r.doneCount, 4);
    assert.equal(r.next, null);
    assert.equal(r.allDone, true);
  });
});

describe('shouldShowFirstRun', () => {
  const base = { isTeacher: true, resultShown: false, closed: false, tourActive: false };

  it('shows for a teacher with no result, not closed, no tour', () => {
    assert.equal(shouldShowFirstRun(base), true);
  });

  it('hides for each reason on its own', () => {
    assert.equal(shouldShowFirstRun({ ...base, isTeacher: false }), false, 'not a teacher');
    assert.equal(shouldShowFirstRun({ ...base, resultShown: true }), false, 'a class has a marked paper: the result card takes the slot');
    assert.equal(shouldShowFirstRun({ ...base, closed: true }), false, 'closed on this device');
    assert.equal(shouldShowFirstRun({ ...base, tourActive: true }), false, 'the tour is on screen');
  });

  it('does not show while the closed flag has not been read yet', () => {
    // `closed: null` is "not read": a closed card must never flash back for a frame.
    assert.equal(shouldShowFirstRun({ ...base, closed: null }), false);
  });
});

describe('hasPublishedQuiz', () => {
  it('is false with no evaluations or only drafts', () => {
    assert.equal(hasPublishedQuiz([]), false);
    assert.equal(hasPublishedQuiz([{ status: 'draft' }, { status: 'draft' }]), false);
  });

  it('is true for a published or a closed one (it has been sent to students)', () => {
    assert.equal(hasPublishedQuiz([{ status: 'draft' }, { status: 'published' }]), true);
    assert.equal(hasPublishedQuiz([{ status: 'closed' }]), true);
  });
});

describe('firstRunClosedKey', () => {
  it('is per account, so a second teacher on the same device still sees the card', () => {
    assert.notEqual(firstRunClosedKey('u1'), firstRunClosedKey('u2'));
    assert.match(firstRunClosedKey('u1'), /^@iqra_first_run_closed_v1:u1$/);
  });
});

describe('demoClassSummary', () => {
  it('is a full class map: 32 squares, 17 mastered, 8 on the way, 7 need support, none unmarked', () => {
    const d = demoClassSummary();
    assert.equal(d.squares.length, 32);
    assert.deepEqual(d.counts, { support: 7, onTrack: 8, mastered: 17, unmarked: 0 });
  });

  it('has a weakest objective but no worksheet to open (the preview is inert)', () => {
    const d = demoClassSummary();
    assert.ok(d.top);
    assert.equal(d.top.memberCount, 7);
    assert.equal(d.top.worksheet, null);
  });

  it('squares are drawn weakest first, like the real card', () => {
    const d = demoClassSummary();
    assert.equal(d.squares[0], 'support');
    assert.equal(d.squares[d.squares.length - 1], 'mastered');
  });
});
