import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFigure, type Figure } from '@workspace/figure';
import { makeTopicItem } from '../topics.ts';
import type { Draft, Topic } from '../topicKit.ts';

const FIG: Figure = resolveFigure({
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
})!;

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
  it('one sentence with two different figures is two questions, one sentence with the same figure is one', () => {
    const other = { ...FIG, rays: [{ deg: 0, label: 'A' }, { deg: 70, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, given: 70 }, { from: 1, to: 2, unknown: 'x' }] } as Figure;
    const used = new Set<string>();
    const draws = [FIG, other];
    let i = 0;
    const t = topic(() => ({ eq: 'f', answer: '1', wrongs: ['2', '3', '4'], ar: 'في الشكل المجاور، ما قياس الزاوية BOC؟', en: 'q', visual: draws[i++ % 2]! }));
    const a = makeTopicItem(t, 7, 'easy', used);
    const b = makeTopicItem(t, 7, 'easy', used);
    assert.notDeepEqual(a.visual, b.visual, 'the second draw must not be thrown away as a repeat of the first');
  });
});
