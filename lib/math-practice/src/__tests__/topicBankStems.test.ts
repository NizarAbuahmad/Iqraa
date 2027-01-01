/**
 * A topic generator never serves a sentence the bank already holds. A paper can
 * draw from both, and then one question prints twice (found 2026-12-29:
 * `g10_inverse` drew `if-m3`'s «أوجد f⁻¹(7)», which failed CI at random).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { TOPICS, makeTopicItem } from '../topics.ts';
import type { Topic } from '../topicKit.ts';
import { MATH_BANK, CHEM_BANK, itemStem, type ConcreteItem } from '../index.ts';

const ALL = [...MATH_BANK, ...CHEM_BANK];
const BANK_STEMS = new Set(ALL.flatMap(i => [itemStem(i, true), itemStem(i, false)]));
const bankItem = (id: string) => {
  const i = ALL.find(x => x.id === id);
  assert.ok(i, `no bank item ${id}`);
  return i;
};
const printsBankStem = (i: ConcreteItem) => BANK_STEMS.has(itemStem(i, true)) || BANK_STEMS.has(itemStem(i, false));

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** [generator, bank item, grade, level, a seed whose first draw is that item's sentence] */
const COLLISIONS: Array<[string, string, number, 'easy', number]> = [
  ['powers', 'exp-p1', 6, 'easy', 45],
  ['powers', 'exp-p2', 6, 'easy', 49],
  ['eq_mixed', 'a-e1', 6, 'easy', 259],
  ['solve_eq', 'a-e2', 7, 'easy', 34627],
  ['fn_eval', 'f-e2', 9, 'easy', 52555],
  ['fn_eval', 'f-e1', 9, 'easy', 20723],
  ['g10_inverse', 'f-m2', 10, 'easy', 452],
  ['g10_inverse', 'if-m3', 10, 'easy', 2599],
];

describe('a topic generator never serves a bank sentence', () => {
  for (const [topicId, itemId, grade, diff, seed] of COLLISIONS) {
    it(`${topicId} does not repeat ${itemId}`, () => {
      const topic = TOPICS.find(t => t.id === topicId);
      assert.ok(topic, `no generator ${topicId}`);
      const item = bankItem(itemId);
      // Without this the case would pass for nothing once the generator's draws change.
      const first = topic.make({ rng: seeded(seed), diff, grade });
      assert.ok(first.ar === itemStem(item, true) || first.en === itemStem(item, false), `seed ${seed} no longer draws ${itemId}: find a new one`);
      const got = makeTopicItem(topic, grade, diff, new Set(), seeded(seed));
      assert.ok(!printsBankStem(got), got.promptAr);
    });
  }

  /** A generator whose draws are the given sentences in turn, the last one repeating. */
  const scripted = (stems: Array<[string, string]>): Topic => {
    let n = 0;
    return {
      id: 'scripted', match: /./, grades: [10, 10],
      make: () => {
        const [ar, en] = stems[Math.min(n++, stems.length - 1)]!;
        return { eq: ar, answer: '1', wrongs: ['2', '3', '4'], ar, en };
      },
    };
  };
  const taken = bankItem('if-m3');
  const bankDraw: [string, string] = [itemStem(taken, true), itemStem(taken, false)];

  it('holds when every other draw was already served in this pass', () => {
    const used = new Set(['stem:سؤال']);
    const got = makeTopicItem(scripted([['سؤال', 'q'], bankDraw]), 10, 'easy', used, seeded(1));
    assert.equal(got.promptAr, 'سؤال');
  });

  it('keeps drawing past a long run of bank sentences', () => {
    const run = Array.from({ length: 100 }, () => bankDraw);
    const got = makeTopicItem(scripted([...run, ['سؤال', 'q']]), 10, 'easy', new Set(), seeded(1));
    assert.equal(got.promptAr, 'سؤال');
  });

  it('refuses a generator that writes nothing but bank sentences', () => {
    assert.throws(() => makeTopicItem(scripted([bankDraw]), 10, 'easy', new Set(), seeded(1)), /scripted/);
  });
});
