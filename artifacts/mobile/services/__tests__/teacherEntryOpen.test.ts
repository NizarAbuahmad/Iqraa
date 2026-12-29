/**
 * Opening a student's paper from the teacher's answer-entry screen.
 *
 * The screen used to start a paper as soon as it opened (find-or-create on
 * `POST /evaluations/:id/attempts`). On a live online exam that created a
 * teacher-entry paper for a student who had not started, and the student's own
 * link then answered «name taken»: one tap on the wrong row locked a child out
 * of the exam. `teacherEntryOpen` decides, before anything is written, whether
 * the screen may open or start the paper, or must ask the teacher first.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { teacherEntryAfterPress, teacherEntryOpen } from '../teacherEntryOpen.ts';

const digitalQ = { gradingMode: 'deterministic' as const, body: { stem: 'x' } };
const paperQ = { gradingMode: 'manual' as const, body: {} };
const row = (studentId: string, id = `a-${studentId}`) => ({ id, studentId });

describe('teacherEntryOpen', () => {
  it('opens the paper a student already has, whatever the exam state', () => {
    for (const status of ['published', 'closed'] as const) {
      assert.deepEqual(
        teacherEntryOpen({ status, shareCode: 'ABC123', questions: [digitalQ], attempts: [row('s1'), row('s2')], studentId: 's2' }),
        { kind: 'open', attemptId: 'a-s2' },
      );
    }
  });

  it('asks first when the online link is live and the student has not started', () => {
    assert.deepEqual(
      teacherEntryOpen({ status: 'published', shareCode: 'ABC123', questions: [digitalQ, paperQ], attempts: [row('s1')], studentId: 's2' }),
      { kind: 'confirm' },
    );
  });

  it('starts at once when no student could be sitting it online', () => {
    // Closed: the link is shut. A paper exam: nothing to answer online. No link: nothing to open.
    assert.deepEqual(teacherEntryOpen({ status: 'closed', shareCode: 'ABC123', questions: [digitalQ], attempts: [], studentId: 's2' }), { kind: 'start' });
    assert.deepEqual(teacherEntryOpen({ status: 'published', shareCode: 'ABC123', questions: [paperQ, paperQ], attempts: [], studentId: 's2' }), { kind: 'start' });
    assert.deepEqual(teacherEntryOpen({ status: 'published', shareCode: null, questions: [digitalQ], attempts: [], studentId: 's2' }), { kind: 'start' });
  });
});

describe('teacherEntryAfterPress', () => {
  it('types into the paper the press created', () => {
    assert.equal(teacherEntryAfterPress({ created: true }), 'enter');
  });

  it("says so when the student started from the link while the card was open, and never types over their paper", () => {
    // The find-or-create handed back the child's own live paper: the teacher
    // pressed «enter from paper» believing it was empty.
    assert.equal(teacherEntryAfterPress({ created: false }), 'student_started');
  });
});
