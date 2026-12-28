import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { badgeFor, examHeaderLine, formatMarks, outlineOf, questionMetaLine, reviewKindLabel, reviewKindOfPublished, reviewStatusLabel, staleLine, SEND_NOTICE_AR } from '../schoolReviewView.ts';

const rev = (o: Partial<{ sourceKind: string; sourceId: string; status: string; sourceUpdatedAt: string; createdAt: string }>) =>
  ({ sourceKind: 'saved_material', sourceId: 'm1', status: 'approved', sourceUpdatedAt: '2026-12-01T10:00:00.000Z', createdAt: '2026-12-01T11:00:00.000Z', ...o }) as never;

describe('labels', () => {
  it('names every kind and status in Arabic and English', () => {
    for (const k of ['evaluation', 'homework', 'saved_material', 'class_resource', 'teaching_plan'] as const) {
      assert.ok(reviewKindLabel(k, 'ar').length > 0);
      assert.ok(reviewKindLabel(k, 'en').length > 0);
    }
    assert.equal(reviewStatusLabel('approved', 'ar'), 'معتمد');
    assert.equal(reviewStatusLabel('pending', 'ar'), 'بانتظار المراجعة');
    assert.equal(reviewStatusLabel('commented', 'ar'), 'عليها ملاحظات');
  });
  it('maps a published item to the kind a review takes', () => {
    assert.equal(reviewKindOfPublished('exam'), 'evaluation');
    assert.equal(reviewKindOfPublished('material'), 'saved_material');
    assert.equal(reviewKindOfPublished('resource'), 'class_resource');
    assert.equal(reviewKindOfPublished('homework'), 'homework');
  });
  it('does not throw on a kind or status from a newer server', () => {
    assert.ok(reviewKindLabel('future_kind' as never, 'ar').length > 0);
    assert.ok(reviewKindLabel('future_kind' as never, 'en').length > 0);
    assert.ok(reviewStatusLabel('future_status' as never, 'ar').length > 0);
    assert.ok(reviewStatusLabel('future_status' as never, 'en').length > 0);
    assert.ok(reviewKindOfPublished('future' as never).length > 0);
  });
  it('keeps the confirmation the spec words', () => assert.equal(SEND_NOTICE_AR, 'ستبقى نسخة لدى المدرسة'));
});

describe('staleLine', () => {
  it('says nothing when it is current or cannot be told', () => {
    assert.equal(staleLine({ stale: false, status: 'approved' }, 'ar'), null);
    assert.equal(staleLine({ stale: null, status: 'pending' }, 'ar'), null);
  });
  it('an approved copy that changed reads as an earlier version; any other as edited since', () => {
    assert.equal(staleLine({ stale: true, status: 'approved' }, 'ar'), 'اعتُمدت نسخة سابقة');
    assert.equal(staleLine({ stale: true, status: 'pending' }, 'ar'), 'عدّل المعلم هذه المادة بعد هذه النسخة');
  });
});

describe('badgeFor', () => {
  it('shows «approved» for the newest approved review of that item', () => {
    assert.equal(badgeFor([rev({})], 'saved_material', 'm1', '2026-12-01T10:00:00.000Z'), 'approved');
  });
  it('shows «previous» when the item changed since the approved copy', () => {
    assert.equal(badgeFor([rev({})], 'saved_material', 'm1', '2026-12-03T10:00:00.000Z'), 'previous');
  });
  it('shows nothing for another item, a pending review, or an unapproved newer one', () => {
    assert.equal(badgeFor([rev({})], 'saved_material', 'other'), null);
    assert.equal(badgeFor([rev({ status: 'pending' })], 'saved_material', 'm1'), null);
    assert.equal(badgeFor([rev({}), rev({ status: 'pending', createdAt: '2026-12-02T00:00:00.000Z' })], 'saved_material', 'm1', '2026-12-01T10:00:00.000Z'), 'approved');
  });
});

describe('outlineOf', () => {
  it('flattens strings and numbers with depth, skipping ids and empty values', () => {
    const lines = outlineOf({ title: 'درس', id: 'abc', sections: [{ heading: 'مقدمة', items: ['أ', 'ب'], empty: '' }], marks: 2 });
    assert.deepEqual(lines.map(l => l.text), ['درس', 'مقدمة', 'أ', 'ب', '2']);
    assert.ok(lines.find(l => l.text === 'أ')!.depth > lines.find(l => l.text === 'درس')!.depth);
  });
  it('prints a plan value as its name and its sentence only, not the source or the page', () => {
    const lines = outlineOf({
      title: 'درس',
      values: [
        { value: 'التعاون', how: 'سأوزّع المهمة.', source: 'list' },
        { value: 'الأمانة', how: 'سأربط الأمانة بالتدقيق.', source: 'book', page: 12 },
      ],
    }).map(l => l.text);
    assert.deepEqual(lines, ['درس', 'التعاون', 'سأوزّع المهمة.', 'الأمانة', 'سأربط الأمانة بالتدقيق.']);
  });
  it('still prints a `source` or `page` field that is not on a plan value', () => {
    assert.deepEqual(outlineOf({ resources: [{ title: 'ت', source: 'وزارة', page: 3 }] }).map(l => l.text), ['ت', 'وزارة', '3']);
  });
  it('stops at the cap', () => assert.equal(outlineOf(Array.from({ length: 1000 }, (_, i) => `s${i}`), 50).length, 50));
  it('copes with null and primitives', () => {
    assert.deepEqual(outlineOf(null), []);
    assert.deepEqual(outlineOf('نص').map(l => l.text), ['نص']);
  });
});

describe('outlineOf booleans', () => {
  it('shows a boolean as yes/no with its label, and still hides share links', () => {
    const t = outlineOf({ requiresSubmission: true, other: false, url: 'https://x' }, 400, 'ar').map(l => l.text);
    assert.deepEqual(t, ['يتطلب تسليمًا: نعم', 'other: لا']);
    assert.deepEqual(outlineOf({ requiresSubmission: false }, 400, 'en').map(l => l.text), ['Requires submission: No']);
  });
});

describe('exam header and question meta', () => {
  it('reads marks, time and difficulty, and is empty without them', () => {
    assert.equal(examHeaderLine({ totalMarks: 20, timeLimitMin: 45, difficulty: 'advanced' }, 'en'), 'Total: 20 · Time: 45 min · Advanced');
    assert.equal(examHeaderLine({ totalMarks: '20.00', timeLimitMin: null }, 'ar'), 'المجموع: 20');
    assert.equal(examHeaderLine({ totalMarks: 20, timeLimitMin: null }, 'ar'), 'المجموع: 20');
    assert.equal(examHeaderLine({ totalMarks: '', timeLimitMin: 30 }, 'en'), 'Time: 30 min');
    assert.equal(examHeaderLine({}, 'ar'), '');
  });
  it('names a question type and difficulty', () => {
    assert.equal(questionMetaLine({ type: 'multiple_choice', difficulty: 'basic' }, 'en'), 'Multiple choice · Basic');
    assert.equal(questionMetaLine({ type: 'open_ended', difficulty: 'standard' }, 'ar'), 'سؤال مفتوح · متوسط');
    assert.equal(questionMetaLine({ type: 'mcq', difficulty: 'easy' }, 'en'), 'mcq · easy');
    assert.equal(questionMetaLine({}, 'ar'), '');
  });
});

describe('formatMarks', () => {
  it('trims numeric strings and rejects junk', () => {
    assert.equal(formatMarks('2.50'), '2.5');
    assert.equal(formatMarks('3.00'), '3');
    assert.equal(formatMarks(4), '4');
    assert.equal(formatMarks('abc'), null);
    assert.equal(formatMarks(undefined), null);
  });
});

import { reviewListMayBeIncomplete, REVIEW_LIST_LIMIT } from '../schoolReviewView.ts';
describe('reviewListMayBeIncomplete', () => {
  it('is true only when a list reached the server cap', () => {
    assert.equal(REVIEW_LIST_LIMIT, 200);
    assert.equal(reviewListMayBeIncomplete([]), false);
    assert.equal(reviewListMayBeIncomplete([199, 0, 3]), false);
    assert.equal(reviewListMayBeIncomplete([3, 200, 0]), true);
  });
});
