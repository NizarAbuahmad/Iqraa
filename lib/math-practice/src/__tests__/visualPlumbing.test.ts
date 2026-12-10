import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFigure, type Figure } from '@workspace/figure';
import { formatConcreteItem } from '../index.ts';
import { makeTopicItem } from '../topics.ts';
import type { Draft, Topic } from '../topicKit.ts';

const FIG: Figure = resolveFigure({
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
})!;

const OTHER = { ...FIG, rays: [{ deg: 0, label: 'A' }, { deg: 70, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, given: 70 }, { from: 1, to: 2, unknown: 'x' }] } as Figure;
const SENTENCE = 'في الشكل المجاور، ما قياس الزاوية BOC؟';

const topic = (draft: () => Draft): Topic => ({ id: 'test_fig', match: /./, grades: [7, 7], make: draft });

describe('a bank item carries its figure', () => {
  it('makeTopicItem copies the draft’s visual onto the item', () => {
    const item = makeTopicItem(topic(() => ({ eq: 'f', answer: '130°', wrongs: ['50°', '40°', '90°'], ar: 'ما قياس الزاوية BOC؟', en: 'What is angle BOC?', visual: FIG })), 7, 'easy', new Set());
    assert.deepEqual(item.visual, FIG);
  });
  it('an item with no figure has no visual key at all', () => {
    const item = makeTopicItem(topic(() => ({ eq: 'f', answer: '1', wrongs: ['2', '3', '4'], ar: 'سؤال', en: 'q' })), 7, 'easy', new Set());
    assert.ok(!('visual' in item));
  });
  it('one sentence with two different figures is two questions', () => {
    const used = new Set<string>();
    const draws = [FIG, OTHER];
    let i = 0;
    const t = topic(() => ({ eq: 'f', answer: '1', wrongs: ['2', '3', '4'], ar: SENTENCE, en: 'q', visual: draws[i++ % 2]! }));
    const a = makeTopicItem(t, 7, 'easy', used);
    const b = makeTopicItem(t, 7, 'easy', used);
    assert.deepEqual(a.visual, FIG);
    assert.deepEqual(b.visual, OTHER, 'the second figure must not be thrown away as a repeat of the first');
  });
  it('one sentence with the same figure is one question: the repeated draw is skipped for a fresh one', () => {
    const used = new Set<string>();
    // First item takes FIG. The second item is offered FIG again (a repeat), then OTHER (fresh),
    // then FIG for every draw after; only a figure-aware key can tell FIG from OTHER and settle on OTHER.
    let calls = 0;
    const t = topic(() => ({ eq: 'f', answer: '1', wrongs: ['2', '3', '4'], ar: SENTENCE, en: 'q', visual: ++calls === 3 ? OTHER : FIG }));
    const a = makeTopicItem(t, 7, 'easy', used);
    const b = makeTopicItem(t, 7, 'easy', used);
    assert.deepEqual(a.visual, FIG);
    assert.deepEqual(b.visual, OTHER);
  });
});

describe('a figure survives formatting into a question', () => {
  const base = { id: 'x', family: 'topic' as const, diff: 'easy' as const, eq: 'f', answer: '130°', wrongs: ['50°', '40°', '90°'], promptAr: 'ما قياس الزاوية BOC؟', promptEn: 'What is angle BOC?' };
  for (const type of ['multiple_choice', 'short_answer', 'fill_blank', 'true_false', 'word_problem'] as const) {
    it(`${type}: the figure reaches the formatted question`, () => {
      assert.deepEqual(formatConcreteItem({ ...base, visual: FIG }, 'ar', type).visual, FIG);
    });
    it(`${type}: no figure, no visual key`, () => {
      assert.ok(!('visual' in formatConcreteItem(base, 'ar', type)));
    });
  }
});
