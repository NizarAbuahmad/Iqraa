/**
 * The pure half of the diagnosis card: what the bars say, the "11 of 26"
 * sentence, and when the area shows at all. The screen cannot load under bare
 * `node --test`, so everything decidable lives here.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { barsFor, diagnosisErrorKey, diagnosisReasonKey, objectiveState, shortStem, topSentence } from '../answerDiagnosis.ts';
import type { QuestionTally } from '../evaluations.ts';

const q = (over: Partial<QuestionTally> = {}): QuestionTally => ({
  questionId: 'q1',
  objectiveId: 'o1',
  type: 'multiple_choice',
  stem: 'ما حل المعادلة؟',
  sat: 26,
  unanswered: 2,
  correct: 9,
  other: 0,
  options: [
    { id: 'a', text: 'x = 2', count: 4, isKey: false },
    { id: 'b', text: 'x = 3', count: 9, isKey: true },
    { id: 'c', text: 'x = 4', count: 11, isKey: false },
  ],
  topDistractor: { id: 'c', text: 'x = 4', count: 11, isKey: false },
  candidate: true,
  pattern: true,
  ...over,
});

describe('barsFor', () => {
  it('sizes each bar by its share of those who sat, and marks the key and the top wrong option', () => {
    const bars = barsFor(q());
    assert.deepEqual(bars.map(b => b.widthPct), [15, 35, 42]);
    assert.deepEqual(bars.map(b => b.isKey), [false, true, false]);
    assert.deepEqual(bars.map(b => b.isTop), [false, false, true]);
  });
  it('has no NaN when nobody sat the question', () => {
    const bars = barsFor(q({ sat: 0, options: [{ id: 'a', text: 'A', count: 0, isKey: true }], topDistractor: null }));
    assert.deepEqual(bars.map(b => b.widthPct), [0]);
  });
});

describe('topSentence', () => {
  it('says how many of how many chose the top wrong option', () => {
    assert.deepEqual(topSentence(q()), { key: 'diagTopSentence', args: ['11', '26', 'x = 4'] });
  });
  it('names the key too for true/false', () => {
    const tf = q({
      type: 'true_false',
      options: [
        { id: 'true', text: 'صح', count: 3, isKey: true },
        { id: 'false', text: 'خطأ', count: 5, isKey: false },
      ],
      topDistractor: { id: 'false', text: 'خطأ', count: 5, isKey: false },
      sat: 8,
    });
    assert.deepEqual(topSentence(tf), { key: 'diagTopSentenceTf', args: ['5', '8', 'خطأ', 'صح'] });
  });
  it('is null when nobody chose a wrong option', () => {
    assert.equal(topSentence(q({ topDistractor: null })), null);
  });
});

describe('objectiveState', () => {
  it('is hidden with no candidate, small_class with candidates in a small class, ready with a pattern', () => {
    assert.equal(objectiveState(undefined, true), 'hidden');
    assert.equal(objectiveState([q({ candidate: false, pattern: false })], true), 'hidden');
    assert.equal(objectiveState([q({ pattern: false })], false), 'small_class');
    assert.equal(objectiveState([q()], true), 'ready');
  });
});

describe('shortStem', () => {
  it('leaves a short stem alone and trims a long one with an ellipsis', () => {
    assert.equal(shortStem('قصير'), 'قصير');
    const long = 'س'.repeat(200);
    const out = shortStem(long, 90);
    assert.equal(out.length, 91);
    assert.ok(out.endsWith('…'));
  });
});

describe('diagnosisErrorKey', () => {
  it('uses the existing spent-budget wording for a cap, and a generic one otherwise', () => {
    assert.equal(diagnosisErrorKey({ code: 'budget_exceeded' }), 'aiQuotaSpent');
    assert.equal(diagnosisErrorKey({ code: 'user_quota_exceeded' }), 'aiQuotaSpent');
    assert.equal(diagnosisErrorKey(new Error('x')), 'diagFailed');
    assert.equal(diagnosisErrorKey(null), 'diagFailed');
  });
});

describe('diagnosisReasonKey', () => {
  it('has its own message for the daily cap, none for no_pattern, and the generic one for every other reason', () => {
    assert.equal(diagnosisReasonKey('daily_cap'), 'diagDailyCap');
    assert.equal(diagnosisReasonKey('no_pattern'), null);
    for (const r of ['disabled', 'live_ai_off', 'too_few_papers', 'failed', 'bad_reply', 'something_new', undefined]) {
      assert.equal(diagnosisReasonKey(r), 'diagFailed', String(r));
    }
  });
});

describe('true/false labels', () => {
  const tf = q({
    type: 'true_false',
    options: [
      { id: 'true', text: 'صح', count: 3, isKey: true },
      { id: 'false', text: 'خطأ', count: 5, isKey: false },
    ],
    topDistractor: { id: 'false', text: 'خطأ', count: 5, isKey: false },
    sat: 8,
  });
  const en = { true: 'True', false: 'False' };
  it('labels the bars and the sentence by option id with the app words', () => {
    assert.deepEqual(barsFor(tf, en).map(b => b.text), ['True', 'False']);
    assert.deepEqual(topSentence(tf, en), { key: 'diagTopSentenceTf', args: ['5', '8', 'False', 'True'] });
  });
  it('leaves multiple-choice text alone even when labels are given', () => {
    assert.deepEqual(barsFor(q(), en).map(b => b.text), ['x = 2', 'x = 3', 'x = 4']);
  });
});
