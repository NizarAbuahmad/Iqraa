/**
 * «مسارك»: what a student's path says about each lesson. The rules that matter:
 * only a passed quiz makes a lesson done, practice never changes a state, a lesson
 * with no quiz is plain "open" and never blocks, and a gate that is off or a read
 * that failed draws no progress at all (it fails open, like the lock).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { NO_PROGRESS, type MasteryProgress } from '../lessonLock.ts';
import {
  blockingLessonId,
  cleanPractice,
  leadNode,
  orderSubjectIds,
  pathCounts,
  pathGradeId,
  pathNodes,
  pathStyle,
  pickUnitId,
  showsPathCard,
} from '../studentPath.ts';

const LESSONS = ['l1', 'l2', 'l3', 'l4'];

function progress(over: Partial<MasteryProgress> = {}): MasteryProgress {
  return { enabled: true, passedLessonIds: [], awaitingLessonIds: [], quizLessonIds: [], retakeEvaluationIds: [], ...over };
}
const states = (nodes: ReturnType<typeof pathNodes>) => nodes.map(n => n.state);

describe('pathNodes', () => {
  it('marks the first unpassed quiz lesson next, the ones after it locked, earlier passed ones done', () => {
    const p = progress({ quizLessonIds: ['l1', 'l2', 'l4'], passedLessonIds: ['l1'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['done', 'next', 'locked', 'locked']);
  });

  it('draws a handed-in quiz as awaiting, and keeps what follows locked', () => {
    const p = progress({ quizLessonIds: ['l2'], awaitingLessonIds: ['l2'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['open', 'awaiting', 'locked', 'locked']);
  });

  it('marks the last lesson next when it holds the only unpassed quiz (nothing after it is locked)', () => {
    assert.deepEqual(states(pathNodes(LESSONS, progress({ quizLessonIds: ['l4'] }), [])), ['open', 'open', 'open', 'next']);
    const done = progress({ quizLessonIds: ['l3', 'l4'], passedLessonIds: ['l3'] });
    assert.deepEqual(states(pathNodes(LESSONS, done, [])), ['open', 'open', 'done', 'next']);
  });

  it('leaves a lesson with no quiz open, and it never blocks the next one', () => {
    assert.deepEqual(states(pathNodes(LESSONS, progress(), [])), ['open', 'open', 'open', 'open']);
    const p = progress({ quizLessonIds: ['l3'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['open', 'open', 'next', 'locked']);
  });

  it('draws everything done once every quiz is passed', () => {
    const p = progress({ quizLessonIds: ['l1', 'l2'], passedLessonIds: ['l1', 'l2'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['done', 'done', 'open', 'open']);
  });

  it('counts a lesson the server lists as passed (a teacher override is already inside that list)', () => {
    const p = progress({ quizLessonIds: ['l2'], passedLessonIds: ['l1'] });
    assert.deepEqual(states(pathNodes(LESSONS, p, [])), ['done', 'next', 'locked', 'locked']);
  });

  it('draws no progress while the gate is off or the read failed', () => {
    const off = { ...progress({ quizLessonIds: ['l1'], passedLessonIds: ['l2'] }), enabled: false };
    assert.deepEqual(states(pathNodes(LESSONS, off, [])), ['open', 'open', 'open', 'open']);
    assert.deepEqual(states(pathNodes(LESSONS, NO_PROGRESS, [])), ['open', 'open', 'open', 'open']);
  });

  it('attaches a practice score to its lesson and never lets it change a state', () => {
    const p = progress({ quizLessonIds: ['l1'] });
    const practice = [{ lessonId: 'l1', correct: 10, total: 10 }, { lessonId: 'l3', correct: 9, total: 10 }];
    const withScores = pathNodes(LESSONS, p, practice);
    const without = pathNodes(LESSONS, p, []);
    assert.deepEqual(states(withScores), states(without));
    assert.deepEqual(withScores[0]!.practice, { lessonId: 'l1', correct: 10, total: 10 });
    assert.equal(withScores[1]!.practice, null);
    assert.equal(withScores[2]!.practice?.correct, 9);
    assert.equal(withScores[0]!.state, 'next');
  });

  it('does not mutate its inputs', () => {
    const p = progress({ quizLessonIds: ['l1'] });
    const frozen = JSON.stringify(p);
    pathNodes(LESSONS, p, []);
    assert.equal(JSON.stringify(p), frozen);
  });
});

describe('blockingLessonId', () => {
  it('is the first quiz lesson not passed, even when it is the last lesson', () => {
    assert.equal(blockingLessonId(LESSONS, progress({ quizLessonIds: ['l2', 'l4'] })), 'l2');
    assert.equal(blockingLessonId(LESSONS, progress({ quizLessonIds: ['l2', 'l4'], passedLessonIds: ['l2'] })), 'l4');
  });

  it('is null with every quiz passed, with no quiz, and while the gate is off', () => {
    assert.equal(blockingLessonId(LESSONS, progress({ quizLessonIds: ['l1'], passedLessonIds: ['l1'] })), null);
    assert.equal(blockingLessonId(LESSONS, progress()), null);
    assert.equal(blockingLessonId(LESSONS, NO_PROGRESS), null);
  });
});

describe('leadNode', () => {
  it('is the first next or awaiting node, or null', () => {
    const p = progress({ quizLessonIds: ['l2'] });
    assert.equal(leadNode(pathNodes(LESSONS, p, []))?.lessonId, 'l2');
    const a = progress({ quizLessonIds: ['l2'], awaitingLessonIds: ['l2'] });
    assert.equal(leadNode(pathNodes(LESSONS, a, []))?.state, 'awaiting');
    assert.equal(leadNode(pathNodes(LESSONS, progress(), [])), null);
  });
});

describe('pathCounts', () => {
  it('counts quiz lessons only: passed over passed-plus-waiting', () => {
    const p = progress({ quizLessonIds: ['l2', 'l3'], passedLessonIds: ['l1'] });
    assert.deepEqual(pathCounts(LESSONS, p), { done: 1, total: 3 });
  });

  it('is 0 of 0 with no quiz, and while the gate is off', () => {
    assert.deepEqual(pathCounts(LESSONS, progress()), { done: 0, total: 0 });
    assert.deepEqual(pathCounts(LESSONS, NO_PROGRESS), { done: 0, total: 0 });
  });

  it('ignores a quiz for a lesson outside this unit', () => {
    assert.deepEqual(pathCounts(LESSONS, progress({ quizLessonIds: ['elsewhere'] })), { done: 0, total: 0 });
  });
});

describe('pickUnitId', () => {
  const units = [
    { id: 'u1', subjectId: 'mathematics', lessonIds: ['a1', 'a2'] },
    { id: 'u2', subjectId: 'mathematics', lessonIds: ['b1', 'b2'] },
    { id: 'u3', subjectId: 'science', lessonIds: ['c1', 'c2'] },
  ];

  it('is the first unit that holds a blocking quiz lesson, in any subject', () => {
    assert.equal(pickUnitId(units, progress({ quizLessonIds: ['c1'] })), 'u3');
    assert.equal(pickUnitId(units, progress({ quizLessonIds: ['b2', 'c1'] })), 'u2');
  });

  it('finds a unit whose only unpassed quiz is its last lesson', () => {
    assert.equal(pickUnitId(units, progress({ quizLessonIds: ['c2'] })), 'u3');
    assert.equal(pickUnitId(units, progress({ quizLessonIds: ['a2', 'c2'], passedLessonIds: ['a2'] })), 'u3');
  });

  it('skips a unit whose quizzes are all passed', () => {
    const p = progress({ quizLessonIds: ['a1', 'b1'], passedLessonIds: ['a1'] });
    assert.equal(pickUnitId(units, p), 'u2');
  });

  it('falls back to the first unit when nothing blocks, the gate is off, or there are no units', () => {
    assert.equal(pickUnitId(units, progress()), 'u1');
    assert.equal(pickUnitId(units, NO_PROGRESS), 'u1');
    assert.equal(pickUnitId([], progress()), null);
  });
});

describe('grade rules', () => {
  it('draws nodes for Grades 5–9, the list for Grade 10, and nothing for the rest', () => {
    for (const g of ['grade-5', 'grade-6', 'grade-7', 'grade-8', 'grade-9']) assert.equal(pathStyle(g), 'nodes', g);
    assert.equal(pathStyle('grade-10'), 'list');
    for (const g of ['grade-1', 'grade-4', 'grade-11', 'tawjihi', '']) assert.equal(pathStyle(g), null, g);
  });

  it('takes the first Grade 5–10 among a student\'s grades', () => {
    assert.equal(pathGradeId(['grade-3', 'grade-6', 'grade-10']), 'grade-6');
    assert.equal(pathGradeId(['grade-3']), null);
    assert.equal(pathGradeId(undefined), null);
    assert.equal(pathGradeId([]), null);
  });

  it('shows the card to a student in Grade 5–10 only', () => {
    assert.equal(showsPathCard({ role: 'student', gradeIds: ['grade-7'] }), true);
    assert.equal(showsPathCard({ role: 'student', gradeIds: ['grade-4'] }), false);
    assert.equal(showsPathCard({ role: 'student', gradeIds: [] }), false);
    assert.equal(showsPathCard({ role: 'parent', gradeIds: ['grade-7'] }), false);
    assert.equal(showsPathCard({ role: 'teacher', gradeIds: ['grade-7'] }), false);
    assert.equal(showsPathCard(null), false);
    assert.equal(showsPathCard(undefined), false);
  });
});

describe('orderSubjectIds', () => {
  it('puts mathematics first, then the rest in their given order', () => {
    assert.deepEqual(orderSubjectIds(['arabic', 'english', 'mathematics', 'science']), ['mathematics', 'arabic', 'english', 'science']);
  });

  it('puts the student\'s own subjects before mathematics, in their order', () => {
    assert.deepEqual(
      orderSubjectIds(['arabic', 'mathematics', 'science'], ['science', 'arabic']),
      ['science', 'arabic', 'mathematics'],
    );
  });

  it('ignores a preferred subject that has no book, and keeps an empty list empty', () => {
    assert.deepEqual(orderSubjectIds(['arabic', 'mathematics'], ['chemistry']), ['mathematics', 'arabic']);
    assert.deepEqual(orderSubjectIds([]), []);
  });
});

describe('cleanPractice', () => {
  it('keeps well-formed scores and drops anything else', () => {
    const raw = [
      { lessonId: 'a', correct: 8, total: 10 },
      { lessonId: 'b', correct: 11, total: 10 },
      { lessonId: 'c', correct: 1, total: 0 },
      { lessonId: 'd', correct: -1, total: 5 },
      { lessonId: 'e', correct: 1.5, total: 5 },
      { correct: 1, total: 2 },
      null,
      'x',
    ];
    assert.deepEqual(cleanPractice(raw), [{ lessonId: 'a', correct: 8, total: 10 }]);
  });

  it('answers [] for anything that is not a list', () => {
    for (const raw of [undefined, null, {}, 'a', 3]) assert.deepEqual(cleanPractice(raw), []);
  });
});
