import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { activityLine, isIdle, periodLabel, schoolWaitingLine, schoolWaitingTotal, type ActivityCounts } from '../schoolFollowUp.ts';

const c = (p: Partial<ActivityCounts>): ActivityCounts => ({
  examsPublished: 0, homeworkPosted: 0, materialsShared: 0, classResources: 0, teachingPlans: 0, minutes: 0, ...p,
});

describe('a teacher\'s activity, as a manager reads it', () => {
  it('names what was done, with counted nouns, skipping what was not', () => {
    assert.equal(activityLine(c({ examsPublished: 2, homeworkPosted: 3, minutes: 40 }), 'ar'), 'امتحانان · 3 واجبات · 40 دقيقة');
    assert.equal(activityLine(c({ examsPublished: 1, classResources: 1, minutes: 11 }), 'ar'), 'امتحان واحد · مادة واحدة · 11 دقيقة');
    assert.equal(activityLine(c({ teachingPlans: 2 }), 'ar'), 'خطتان');
    assert.equal(activityLine(c({ examsPublished: 2, homeworkPosted: 1, minutes: 40 }), 'en'), '2 exams · 1 homework · 40 min');
  });
  it('materials are the shared ones and the class resources together', () => {
    assert.equal(activityLine(c({ materialsShared: 2, classResources: 1 }), 'ar'), '3 مواد');
  });
  it('an idle teacher reads one grey line, never a zero count', () => {
    assert.equal(isIdle(c({})), true);
    assert.equal(isIdle(c({ minutes: 1 })), false);
    assert.equal(activityLine(c({}), 'ar'), 'لا نشاط في هذه الفترة');
    assert.equal(activityLine(c({}), 'en'), 'No activity in this period');
  });
  it('labels the periods', () => {
    assert.deepEqual(['week', 'month', 'semester'].map(p => periodLabel(p as never, 'ar')), ['هذا الأسبوع', 'هذا الشهر', 'هذا الفصل']);
  });
});

describe('the Today card line', () => {
  it('is nothing when nothing waits', () => {
    assert.equal(schoolWaitingLine(null, 'ar'), null);
    assert.equal(schoolWaitingLine(undefined, 'ar'), null);
    assert.equal(schoolWaitingLine({ joinRequests: 0, pendingReviews: 0 }, 'ar'), null);
  });
  it('counts the join requests', () => {
    assert.equal(schoolWaitingLine({ joinRequests: 1, pendingReviews: 0 }, 'ar'), 'مدرستي: طلب انضمام');
    assert.equal(schoolWaitingLine({ joinRequests: 2, pendingReviews: 0 }, 'ar'), 'مدرستي: طلبا انضمام');
    assert.equal(schoolWaitingLine({ joinRequests: 3, pendingReviews: 0 }, 'ar'), 'مدرستي: 3 طلبات انضمام');
    assert.equal(schoolWaitingLine({ joinRequests: 1, pendingReviews: 0 }, 'en'), 'My school: 1 request to join');
    assert.equal(schoolWaitingLine({ joinRequests: 4, pendingReviews: 0 }, 'en'), 'My school: 4 requests to join');
  });
});

it('schoolWaitingLine names reviews, requests, both, or nothing', () => {
  assert.equal(schoolWaitingLine({ joinRequests: 0, pendingReviews: 3 }, 'ar'), 'مدرستي: 3 بانتظار المراجعة');
  assert.equal(schoolWaitingLine({ joinRequests: 2, pendingReviews: 3 }, 'ar'), 'مدرستي: 3 بانتظار المراجعة · طلبا انضمام');
  assert.equal(schoolWaitingLine({ joinRequests: 0, pendingReviews: 2 }, 'en'), 'My school: 2 to review');
  assert.equal(schoolWaitingLine({ joinRequests: 1, pendingReviews: 2 }, 'en'), 'My school: 2 to review · 1 request to join');
  assert.equal(schoolWaitingLine({ joinRequests: 0, pendingReviews: 0 }, 'en'), null);
});

it('schoolWaitingTotal adds requests and reviews and tolerates missing data', () => {
  assert.equal(schoolWaitingTotal(null), 0);
  assert.equal(schoolWaitingTotal(undefined), 0);
  assert.equal(schoolWaitingTotal({ joinRequests: 2, pendingReviews: 3 }), 5);
  assert.equal(schoolWaitingTotal({ joinRequests: 0, pendingReviews: 4 }), 4);
  assert.equal(schoolWaitingTotal({ joinRequests: 2 } as never), 2);
  assert.equal(schoolWaitingTotal({} as never), 0);
});
