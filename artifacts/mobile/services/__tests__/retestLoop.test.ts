/**
 * The re-check loop's teacher-side rules: what is pre-ticked, when the button shows,
 * what a refusal says, and what the before/after card prints (and refuses to print).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RETEST_MAX_OBJECTIVES,
  defaultRetestSelection,
  deltaTone,
  offersRetest,
  retestCandidates,
  retestCard,
  retestFailureKey,
  suggestedRetestDate,
  toggleRetestObjective,
  type RetestBlock,
} from '../retestLoop.ts';
import translations from '../i18n.ts';

const g = (objectiveId: string, percent: number, marksLost: number) => ({ objectiveId, percent, marksLost });

describe('which gaps a re-check offers', () => {
  const scores = [g('fine', 85, 3), g('small', 50, 4), g('big', 20, 16), g('edge', 60, 8), g('mid', 40, 9)];

  it('takes only objectives under the line, most marks lost first', () => {
    assert.deepEqual(retestCandidates(scores).map(s => s.objectiveId), ['big', 'mid', 'small']);
  });

  it('ticks at most three', () => {
    const many = [g('a', 10, 5), g('b', 10, 6), g('c', 10, 7), g('d', 10, 8)];
    assert.deepEqual(defaultRetestSelection(many), ['d', 'c', 'b']);
    assert.equal(defaultRetestSelection(many).length, RETEST_MAX_OBJECTIVES);
  });

  it('ticks nothing when the class has no gap', () => {
    assert.deepEqual(defaultRetestSelection([g('a', 90, 1)]), []);
  });

  it('does not reorder the caller\'s list', () => {
    const copy = scores.map(s => s.objectiveId);
    retestCandidates(scores);
    assert.deepEqual(scores.map(s => s.objectiveId), copy);
  });
});

describe('ticking rows', () => {
  it('unticks a ticked row, and ticks another while there is room', () => {
    assert.deepEqual(toggleRetestObjective(['a', 'b'], 'a'), ['b']);
    assert.deepEqual(toggleRetestObjective(['a'], 'b'), ['a', 'b']);
  });

  it('refuses a fourth, but still lets one be unticked at the cap', () => {
    assert.deepEqual(toggleRetestObjective(['a', 'b', 'c'], 'd'), ['a', 'b', 'c']);
    assert.deepEqual(toggleRetestObjective(['a', 'b', 'c'], 'c'), ['a', 'b']);
  });
});

describe('when the results screen offers a re-check', () => {
  const ordinary = { status: 'published' as const, candidateCount: 2, isRetest: false, sourceIsRetest: null, stillBelow: null };

  it('offers it on a sat exam with a gap', () => {
    assert.equal(offersRetest(ordinary), true);
    assert.equal(offersRetest({ ...ordinary, status: 'closed' }), true);
  });

  it('does not offer it with no gap, or on a draft', () => {
    assert.equal(offersRetest({ ...ordinary, candidateCount: 0 }), false);
    assert.equal(offersRetest({ ...ordinary, status: 'draft' }), false);
  });

  it('offers a second re-check only while someone is under the line and the chain is one deep', () => {
    const retest = { ...ordinary, isRetest: true, sourceIsRetest: false, stillBelow: 3 };
    assert.equal(offersRetest(retest), true);
    assert.equal(offersRetest({ ...retest, stillBelow: 0 }), false, 'nobody left to re-check');
    assert.equal(offersRetest({ ...retest, sourceIsRetest: true }), false, 'a third paper is a conversation');
  });

  it('does not offer from a re-check whose depth or remaining gap is unknown', () => {
    const retest = { ...ordinary, isRetest: true };
    assert.equal(offersRetest({ ...retest, sourceIsRetest: null, stillBelow: 3 }), false);
    assert.equal(offersRetest({ ...retest, sourceIsRetest: false, stillBelow: null }), false);
  });
});

describe('the suggested sitting date', () => {
  it('is three days after today, across a month end', () => {
    assert.equal(suggestedRetestDate('2026-12-06'), '2026-12-09');
    assert.equal(suggestedRetestDate('2026-12-30'), '2027-01-02');
  });
});

describe('what a refused re-check says', () => {
  const err = (code: string) => Object.assign(new Error('x'), { status: 409, code });

  it('names each refusal the server can send', () => {
    assert.equal(retestFailureKey(err('source_not_sat')), 'retestFailNotSat');
    assert.equal(retestFailureKey(err('no_marked_papers')), 'retestFailNoMarked');
    assert.equal(retestFailureKey(err('no_gaps')), 'retestFailNoGaps');
    assert.equal(retestFailureKey(err('no_self_marking_types')), 'retestFailNoTypes');
  });

  it('falls back to the generic line for anything else', () => {
    for (const e of [err('unknown_objective'), new Error('network'), 'boom', null, undefined]) {
      assert.equal(retestFailureKey(e), 'retestFailGeneric', String(e));
    }
  });

  for (const lang of ['ar', 'en'] as const) {
    it(`has a line for every refusal in ${lang}`, () => {
      const table = (translations as unknown as Record<string, Record<string, unknown>>)[lang];
      for (const key of ['retestFailNotSat', 'retestFailNoMarked', 'retestFailNoGaps', 'retestFailNoTypes', 'retestFailGeneric']) {
        assert.equal(typeof table[key], 'string', `${lang}.${key}`);
        assert.ok((table[key] as string).length > 0);
      }
    });
  }
});

describe('the before/after card', () => {
  const block = (over: Partial<RetestBlock> = {}): RetestBlock => ({
    sourceId: 's',
    sourceTitle: 'Unit test',
    sourceTitleAr: 'اختبار الوحدة',
    audience: 'class',
    paired: 12,
    tooFew: false,
    objectives: [
      { objectiveId: 'a', title: 'Factoring', titleAr: 'التحليل', before: 27.78, after: 80.4, delta: 52.62, belowBefore: 9, belowAfter: 2, students: 12 },
      { objectiveId: 'b', title: 'Roots', titleAr: '', before: 55, after: 56, delta: 1, belowBefore: 6, belowAfter: 6, students: 12 },
    ],
    stillBelow: 4,
    ...over,
  });

  it('rounds to whole points and says which way each objective moved', () => {
    const card = retestCard(block(), 'ar');
    assert.equal(card.kind, 'figures');
    if (card.kind !== 'figures') return;
    assert.deepEqual(card.rows.map(r => [r.before, r.after, r.tone]), [[28, 80, 'up'], [55, 56, 'flat']]);
    assert.equal(card.stillBelow, 4);
    assert.equal(card.paired, 12);
  });

  it('titles in the teacher\'s language, falling back to the other, then the id', () => {
    const rows = (retestCard(block(), 'ar') as { rows: { title: string }[] }).rows;
    assert.deepEqual(rows.map(r => r.title), ['التحليل', 'Roots']);
    const en = (retestCard(block(), 'en') as { rows: { title: string }[] }).rows;
    assert.deepEqual(en.map(r => r.title), ['Factoring', 'Roots']);
  });

  it('prints the head-count only, never a figure, when too few students sat both', () => {
    const card = retestCard(block({ tooFew: true, paired: 3, objectives: [] }), 'ar');
    assert.deepEqual(card, { kind: 'too_few', paired: 3 });
  });

  it('does not invent figures when the server sent none', () => {
    assert.equal(retestCard(block({ objectives: [] }), 'en').kind, 'too_few');
  });

  it('calls a drop a drop', () => {
    assert.equal(deltaTone(-12), 'down');
    assert.equal(deltaTone(-4.9), 'flat');
    assert.equal(deltaTone(5), 'up');
  });
});
