import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  cellLabel,
  levelFillOpacity,
  lessonEvidenceLine,
  marksLine,
  noteCounter,
  percentText,
  responsibilityHintText,
  skillLabel,
  supportingLine,
  withConfirmed,
  withRating,
} from '../studentReportView.ts';
import type { ReportLesson } from '@workspace/student-report';

describe('cellLabel', () => {
  it('names a level, and says «لم يُقيَّم بعد» for an unrated cell, never a default', () => {
    assert.equal(cellLabel(3, true), 'متمكّن');
    assert.equal(cellLabel(1, false), 'Needs support');
    assert.equal(cellLabel(null, true), 'لم يُقيَّم بعد');
    assert.equal(cellLabel(null, false), 'Not rated yet');
  });
});

describe('skillLabel', () => {
  it('reads from the shared list in either language', () => {
    assert.equal(skillLabel('leadership', true), 'القيادة والمبادرة');
    assert.equal(skillLabel('teamwork', false), 'Teamwork');
  });
});

describe('levelFillOpacity', () => {
  it('grows with the level and is zero for unrated', () => {
    const o = [null, 1, 2, 3, 4].map(l => levelFillOpacity(l as 1 | 2 | 3 | 4 | null));
    assert.equal(o[0], 0);
    for (let i = 1; i < o.length; i++) assert.ok(o[i] > o[i - 1], `level ${i}`);
    assert.ok(o[4] <= 1);
  });
});

describe('responsibilityHintText', () => {
  it('is empty when no homework has fallen due, so no hint is drawn', () => {
    assert.equal(responsibilityHintText({ trackable: true, due: 0, onTime: 0, late: 0, missing: 0 }, true), '');
  });

  it('says how many were handed in on time out of those due, in Arabic digits for Arabic', () => {
    const h = { trackable: true, due: 9, onTime: 8, late: 1, missing: 0 };
    assert.equal(responsibilityHintText(h, true), 'الواجبات في وقتها: ٨ من ٩');
    assert.equal(responsibilityHintText(h, false), 'Homework on time: 8 of 9');
  });

  it('puts words between the numbers, never a slash the bidi algorithm can reorder', () => {
    const h = { trackable: true, due: 12, onTime: 3, late: 4, missing: 5 };
    assert.ok(!responsibilityHintText(h, true).includes('/'));
    assert.ok(!responsibilityHintText(h, false).includes('/'));
    assert.match(responsibilityHintText(h, true), /٣ من ١٢/);
  });
});

describe('responsibilityHintText when the child cannot be tracked', () => {
  it('gives a neutral line, never counts or the word late or missing', () => {
    const h = { trackable: false, due: 0, onTime: 0, late: 0, missing: 0 };
    assert.equal(responsibilityHintText(h, true), 'لا يمكن متابعة الواجبات: لا يوجد حساب مرتبط بالطالب');
    assert.equal(responsibilityHintText(h, false), 'Homework cannot be tracked: no student account is linked');
  });
});

describe('lessonEvidenceLine', () => {
  const lesson = (over: Partial<ReportLesson> = {}): ReportLesson => ({
    lessonId: 'L1',
    titleAr: 'الدرس الأول',
    state: 'level',
    levelKey: 'proficient',
    computedLevelKey: 'proficient',
    percent: 75,
    questionCount: 4,
    lastAt: '2026-11-20T09:00:00.000Z',
    objectives: [],
    supporting: { practiceAttempts: 0, gameAttempts: 0 },
    ...over,
  });
  const date = (iso: string) => iso.slice(0, 10);

  it('gives the question count and the date of the last attempt', () => {
    assert.equal(lessonEvidenceLine(lesson(), false, date), '4 questions · last attempt 2026-11-20');
    assert.match(lessonEvidenceLine(lesson(), true, date), /٤ أسئلة · آخر محاولة 2026-11-20/);
  });

  it('uses the singular for one question', () => {
    assert.match(lessonEvidenceLine(lesson({ questionCount: 1 }), true, date), /^سؤال واحد/);
  });
});

describe('supportingLine', () => {
  it('is empty with no practice or games, and lists what exists otherwise', () => {
    assert.equal(supportingLine({ practiceAttempts: 0, gameAttempts: 0 }, true), '');
    assert.equal(supportingLine({ practiceAttempts: 4, gameAttempts: 0 }, false), '4 practice attempts');
    // Exactly two takes the Arabic dual, which carries no digit.
    assert.equal(supportingLine({ practiceAttempts: 4, gameAttempts: 2 }, true), '٤ محاولات تدريب · محاولتا لعب');
  });
});

describe('withRating (the optimistic update)', () => {
  it('sets, replaces and clears one skill without touching the others or the input', () => {
    const before = { teamwork: 2 as const };
    const set = withRating(before, 'leadership', 3);
    assert.deepEqual(set, { teamwork: 2, leadership: 3 });
    assert.deepEqual(before, { teamwork: 2 });
    assert.deepEqual(withRating(set, 'teamwork', null), { leadership: 3 });
    assert.deepEqual(withRating(set, 'teamwork', 4), { teamwork: 4, leadership: 3 });
  });
});

describe('withConfirmed (what the PDF prints)', () => {
  it('prints the confirmed ratings and note, never the optimistic ones, on a copy', () => {
    const report = {
      skills: { ratings: { teamwork: 4 as const, leadership: 2 as const }, responsibility: 'kept' },
      note: 'saved',
      other: 1,
    };
    const confirmed: Record<string, 1 | 2 | 3 | 4 | null | undefined> = { teamwork: 3, leadership: null, communication: 1 };
    const out = withConfirmed(report, k => confirmed[k], 'from the lane');
    // teamwork: the optimistic 4 failed, the server holds 3; leadership: the server holds none.
    assert.deepEqual(out.skills.ratings, { teamwork: 3, communication: 1 });
    assert.equal(out.note, 'from the lane');
    assert.equal(out.skills.responsibility, 'kept');
    assert.equal(out.other, 1);
    assert.deepEqual(report.skills.ratings, { teamwork: 4, leadership: 2 }, 'the screen keeps its own report');
    assert.equal(report.note, 'saved');
  });

  it('keeps the report note when the lane has nothing confirmed', () => {
    const out = withConfirmed({ skills: { ratings: {} }, note: 'n' }, () => undefined, undefined);
    assert.equal(out.note, 'n');
    assert.deepEqual(out.skills.ratings, {});
  });
});

describe('numbers on the report', () => {
  it('turn Arabic only at display time, with at most one decimal', () => {
    assert.equal(percentText(90, true), '٩٠٪');
    assert.equal(percentText(66.666, false), '66.7%');
    assert.equal(marksLine({ earned: 17.5, total: 20, percent: 87.5 }, true), '١٧٫٥ من ٢٠ · ٨٧٫٥٪');
    assert.equal(marksLine({ earned: 18, total: 20, percent: 90 }, false), '18 of 20 · 90%');
  });

  it('count the note in words, never with a slash', () => {
    assert.equal(noteCounter(120, 600, true), '١٢٠ من ٦٠٠ حرف');
    assert.equal(noteCounter(0, 600, false), '0 of 600 characters');
  });
});
