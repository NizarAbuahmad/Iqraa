import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PASS_PERCENT, GAP_PERCENT, levelOf, summarizeClass, classResultCounts, classResultBasis, classResultUnmarked,
} from '../classResult.ts';
import type { SupportGroup } from '../supportGroups.ts';

const student = (studentId: string, percent: number) => ({
  studentId, displayName: studentId, attemptCount: 1, percent, objectiveScores: [],
});

const mastery = (percents: number[], evaluationCount = 2) => ({
  evaluationCount,
  studentCount: percents.length,
  mastery: { percent: 0, earnedMarks: 0, totalMarks: 0, objectiveScores: [], gaps: [], strengths: [] },
  students: percents.map((p, i) => student(`s${i}`, p)),
});

const group = (over: Partial<SupportGroup> = {}): SupportGroup => ({
  objectiveId: 'o1', titleAr: 'هدف', lessonId: 'kbl-math-s1-nccd-u1_l1', lessonTitleAr: 'درس', classPercent: 40,
  members: [{ studentId: 's0', displayName: 'أحمد', percent: 30 }], latestCheck: null, ...over,
});

describe('levelOf', () => {
  it('uses the same 60 and 80 lines as the support groups and the lesson unlock', () => {
    assert.equal(GAP_PERCENT, 60);
    assert.equal(PASS_PERCENT, 80);
  });
  it('puts the boundaries on the upper level', () => {
    assert.equal(levelOf(59.99), 'support');
    assert.equal(levelOf(60), 'onTrack');
    assert.equal(levelOf(79.99), 'onTrack');
    assert.equal(levelOf(80), 'mastered');
    assert.equal(levelOf(100), 'mastered');
    assert.equal(levelOf(0), 'support');
  });
});

describe('summarizeClass', () => {
  it('counts each level and orders the squares weakest first', () => {
    const s = summarizeClass(mastery([90, 50, 70, 85, 10]), [], 5)!;
    assert.deepEqual(s.counts, { mastered: 2, onTrack: 1, support: 2, unmarked: 0 });
    assert.deepEqual(s.squares, ['support', 'support', 'onTrack', 'mastered', 'mastered']);
  });

  it('draws roster students with no marked paper as empty squares, never as weak', () => {
    const s = summarizeClass(mastery([90, 50]), [], 5)!;
    assert.equal(s.counts.unmarked, 3);
    assert.equal(s.counts.support, 1);
    assert.deepEqual(s.squares.slice(-3), ['unmarked', 'unmarked', 'unmarked']);
  });

  it('never reports a negative unmarked count when the roster is smaller than the results', () => {
    const s = summarizeClass(mastery([90, 50, 70]), [], 2)!;
    assert.equal(s.counts.unmarked, 0);
    assert.equal(s.squares.length, 3);
  });

  it('is null when nothing has been marked: the card then stays away', () => {
    assert.equal(summarizeClass(mastery([], 0), [], 30), null);
    assert.equal(summarizeClass(mastery([80], 0), [], 30), null);
  });

  it('carries how many evaluations the picture rests on', () => {
    assert.equal(summarizeClass(mastery([80], 3), [], 1)!.evaluationCount, 3);
  });

  it('takes the first support group as the top one (the server sorts by most under the line)', () => {
    const first = group({ objectiveId: 'a' });
    const second = group({ objectiveId: 'b' });
    const s = summarizeClass(mastery([10]), [first, second], 1)!;
    assert.equal(s.top?.objectiveId, 'a');
    assert.equal(s.top?.memberCount, 1);
    assert.equal(s.top?.titleAr, 'هدف');
  });

  it('has no top group when nobody is under the line on one objective', () => {
    assert.equal(summarizeClass(mastery([90]), [], 1)!.top, null);
  });

  it('hands the worksheet action through only when the group has a lesson to open', () => {
    const withLesson = summarizeClass(mastery([10]), [group()], 1)!;
    assert.equal(withLesson.top?.worksheet?.pathname, '/ai-tools/worksheet');
    const without = summarizeClass(mastery([10]), [group({ lessonId: null })], 1)!;
    assert.equal(without.top?.worksheet, null);
  });
});

describe('classResultCounts', () => {
  it('spells the three counts for a screen reader, leaving out an empty level', () => {
    const s = summarizeClass(mastery([90, 50, 70, 85, 10]), [], 5)!;
    assert.equal(classResultCounts(s.counts, 'en'), '2 need support · 1 on the way · 2 mastered');
    // Students with no marked paper are not part of the level counts: they have a line of their own.
    assert.equal(classResultCounts({ ...s.counts, onTrack: 0, unmarked: 3 }, 'en'), '2 need support · 2 mastered');
    // Arabic agrees with the number: one, two, 3–10, 11 and up.
    assert.equal(classResultCounts({ support: 1, onTrack: 0, mastered: 0, unmarked: 0 }, 'ar'), 'طالب واحد يحتاج دعمًا');
    assert.equal(classResultCounts({ support: 2, onTrack: 0, mastered: 0, unmarked: 0 }, 'ar'), 'طالبان يحتاجان دعمًا');
    assert.equal(classResultCounts({ support: 7, onTrack: 8, mastered: 17, unmarked: 0 }, 'ar'), '7 طلبة يحتاجون دعمًا · 8 في الطريق · 17 متقن');
    assert.equal(classResultCounts({ support: 12, onTrack: 0, mastered: 0, unmarked: 0 }, 'ar'), '12 طالبًا يحتاجون دعمًا');
  });
});

describe('classResultBasis', () => {
  it('agrees with the number in Arabic and English', () => {
    assert.equal(classResultBasis(1, 'ar'), 'بناءً على اختبار واحد مصحَّح');
    assert.equal(classResultBasis(2, 'ar'), 'بناءً على اختبارين مصحَّحين');
    assert.equal(classResultBasis(6, 'ar'), 'بناءً على 6 اختبارات مصحَّحة');
    assert.equal(classResultBasis(12, 'ar'), 'بناءً على 12 اختبارًا مصحَّحة');
    assert.equal(classResultBasis(1, 'en'), 'Based on 1 marked test');
    assert.equal(classResultBasis(3, 'en'), 'Based on 3 marked tests');
  });
});

describe('classResultUnmarked', () => {
  it('is empty for nobody, and agrees with the number', () => {
    assert.equal(classResultUnmarked(0, 'ar'), '');
    assert.equal(classResultUnmarked(1, 'ar'), 'طالب واحد لم تُصحَّح ورقته بعد');
    assert.equal(classResultUnmarked(2, 'ar'), 'طالبان لم تُصحَّح ورقتاهما بعد');
    assert.equal(classResultUnmarked(5, 'ar'), '5 طلبة لم تُصحَّح أوراقهم بعد');
    assert.equal(classResultUnmarked(1, 'en'), '1 student has no marked paper yet');
    assert.equal(classResultUnmarked(4, 'en'), '4 students have no marked paper yet');
  });
});
