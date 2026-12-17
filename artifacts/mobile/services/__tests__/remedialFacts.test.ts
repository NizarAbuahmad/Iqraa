import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { remedialFactsFor, encodeRemedialParam, parseRemedialParam, remedialApplies } from '../remedialFacts.ts';
import type { ClassDistractors, QuestionTally } from '../evaluations.ts';

const q = (over: Partial<QuestionTally> & { id: string }): QuestionTally => ({
  questionId: over.id, objectiveId: 'o1', type: 'multiple_choice', stem: `stem ${over.id}`,
  sat: 10, unanswered: 0, correct: 3, other: 0,
  options: [], topDistractor: { id: 'b', text: 'wrong b', count: 5, isKey: false },
  candidate: true, pattern: true, ...over,
});
const dist = (qs: QuestionTally[], over: Partial<ClassDistractors> = {}): ClassDistractors => ({
  classPapers: 12, classBigEnough: true, aiAvailable: false, byObjective: { o1: qs }, ...over,
});

describe('remedialFactsFor', () => {
  it('takes missed questions (under half right, at least 3 sat), worst first', () => {
    const r = remedialFactsFor(dist([
      q({ id: 'a', correct: 4 }), q({ id: 'b', correct: 1 }), q({ id: 'c', correct: 8 }), q({ id: 'd', sat: 2, correct: 0 }),
    ]), 'o1', 'ar');
    assert.deepEqual(r.map(i => i.stem), ['stem b', 'stem a']);
  });

  it('exactly half right is not missed', () => {
    assert.deepEqual(remedialFactsFor(dist([q({ id: 'a', correct: 5 })]), 'o1', 'ar'), []);
  });

  it('caps at 4 and cuts to 300 characters', () => {
    const qs = Array.from({ length: 7 }, (_, i) => q({ id: String(i), stem: 'س'.repeat(500), correct: i % 3 }));
    const r = remedialFactsFor(dist(qs), 'o1', 'ar');
    assert.equal(r.length, 4);
    assert.ok(r.every(i => i.stem.length <= 300 && (i.wrongChoice?.length ?? 0) <= 300));
  });

  it('names the wrong choice only for a candidate pattern', () => {
    const [a] = remedialFactsFor(dist([q({ id: 'a', correct: 1 })]), 'o1', 'ar');
    assert.equal(a!.wrongChoice, 'wrong b');
    const [b] = remedialFactsFor(dist([q({ id: 'a', correct: 1, candidate: false })]), 'o1', 'ar');
    assert.equal(b!.wrongChoice, undefined);
    const [c] = remedialFactsFor(dist([q({ id: 'a', correct: 1, topDistractor: null })]), 'o1', 'ar');
    assert.equal(c!.wrongChoice, undefined);
  });

  it('says True / False in English for a true/false question', () => {
    const [a] = remedialFactsFor(dist([q({ id: 'a', correct: 1, type: 'true_false', topDistractor: { id: 'false', text: 'خطأ', count: 6, isKey: false } })]), 'o1', 'en');
    assert.equal(a!.wrongChoice, 'False');
    const [b] = remedialFactsFor(dist([q({ id: 'a', correct: 1, type: 'true_false', topDistractor: { id: 'true', text: 'صح', count: 6, isKey: false } })]), 'o1', 'ar');
    assert.equal(b!.wrongChoice, 'صح');
  });

  it('gives nothing for a class too small to call a pattern, no tally, or another objective', () => {
    assert.deepEqual(remedialFactsFor(dist([q({ id: 'a', correct: 1 })], { classBigEnough: false }), 'o1', 'ar'), []);
    assert.deepEqual(remedialFactsFor(undefined, 'o1', 'ar'), []);
    assert.deepEqual(remedialFactsFor(dist([q({ id: 'a', correct: 1 })]), 'o2', 'ar'), []);
  });

  it('carries nothing but stem and wrongChoice (no id, name or count)', () => {
    const [a] = remedialFactsFor(dist([q({ id: 'secret-question-id', stem: 'ما ناتج 2+3؟', correct: 1 })]), 'o1', 'ar');
    assert.deepEqual(Object.keys(a!).sort(), ['stem', 'wrongChoice']);
    assert.ok(!JSON.stringify(a).includes('secret-question-id'));
  });
});

describe('the route param', () => {
  const items = [{ stem: 'س', wrongChoice: 'ص' }, { stem: 'ع' }];

  it('round-trips', () => {
    assert.deepEqual(parseRemedialParam(encodeRemedialParam(items)), items);
  });

  it('is undefined for nothing', () => {
    assert.equal(encodeRemedialParam([]), undefined);
  });

  it('reads junk, a repeated param and over-long input safely', () => {
    for (const bad of [undefined, '', 'not json', '{"stem":"a"}', '[1,2]', '[{"stem":5}]']) assert.deepEqual(parseRemedialParam(bad), []);
    assert.deepEqual(parseRemedialParam(['[{"stem":"a"}]', 'ignored']), [{ stem: 'a' }]);
    const many = JSON.stringify(Array.from({ length: 9 }, () => ({ stem: 'x'.repeat(900) })));
    const r = parseRemedialParam(many);
    assert.equal(r.length, 4);
    assert.ok(r.every(i => i.stem.length === 300));
  });
});

describe('remedialApplies', () => {
  it('applies on the lesson the facts arrived with, on a single-lesson scope', () => {
    assert.equal(remedialApplies({ factsLessonId: 'L1', pickedLessonId: 'L1', wide: false }), true);
  });
  it('does not apply once another lesson is picked', () => {
    assert.equal(remedialApplies({ factsLessonId: 'L1', pickedLessonId: 'L2', wide: false }), false);
  });
  it('does not apply on a wide scope, even for the same lesson', () => {
    assert.equal(remedialApplies({ factsLessonId: 'L1', pickedLessonId: 'L1', wide: true }), false);
  });
  it('does not apply when either id is missing', () => {
    assert.equal(remedialApplies({ factsLessonId: undefined, pickedLessonId: 'L1', wide: false }), false);
    assert.equal(remedialApplies({ factsLessonId: 'L1', pickedLessonId: undefined, wide: false }), false);
    assert.equal(remedialApplies({ factsLessonId: undefined, pickedLessonId: undefined, wide: false }), false);
  });
});
