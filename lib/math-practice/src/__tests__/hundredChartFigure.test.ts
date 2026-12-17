import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAnswerAgrees, figureLeaksAnswer, hundredChartAnswerAgrees, resolveFigure, type HundredChartFigure } from '@workspace/figure';
import { HUNDRED_FAMILIES, hundredChartDraft, type HundredFamily } from '../hundredChartFigure.ts';
import { TIERS, seeded } from './earlyGolden.ts';
import type { Draft } from '../topicKit.ts';

const N = 300;
const draws = (family: HundredFamily) => Array.from({ length: N }, (_, i) => hundredChartDraft(seeded(i * 104729 + 11), TIERS[i % 3]!, family));
const BY_FAMILY = Object.fromEntries(HUNDRED_FAMILIES.map(f => [f, draws(f)])) as Record<HundredFamily, Draft[]>;
const ALL: Array<{ family: HundredFamily; d: Draft }> = HUNDRED_FAMILIES.flatMap(f => BY_FAMILY[f].map(d => ({ family: f, d })));

const BARE = /^\d+$/;
const ARABIC_INDIC = /[٠-٩۰-۹]/;
const ARABIC_SCRIPT = /[؀-ۿ]/;
const fig = (d: Draft) => d.visual as HundredChartFigure;
const rowOf = (n: number) => Math.floor((n - 1) / 10);
const printed = (f: HundredChartFigure) => {
  const out: number[] = [];
  for (let n = f.startRow * 10 + 1; n <= (f.startRow + f.rows) * 10; n++) if (!f.hidden.includes(n)) out.push(n);
  return out;
};

/** The answer, worked out again from the figure's own cells (never from the generator's variables). */
function recompute(family: HundredFamily, f: HundredChartFigure): string {
  assert.equal(f.hidden.length, 1, 'one empty cell');
  const blank = f.hidden[0]!;
  if (family === 'blank_one') {
    assert.equal(f.shaded.length, 0);
    return String(blank);
  }
  if (family === 'blank_pattern') {
    // the coloured cells step by one constant, and the empty cell is the next of them
    const s = f.shaded;
    assert.ok(s.length >= 3);
    const step = s[1]! - s[0]!;
    for (let i = 1; i < s.length; i++) assert.equal(s[i]! - s[i - 1]!, step);
    return String(s[s.length - 1]! + step);
  }
  assert.equal(f.shaded.length, 1);
  return String(blank);
}

describe('hundredChartDraft', () => {
  it('draws every family', () => {
    assert.deepEqual([...HUNDRED_FAMILIES].sort(), ['blank_one', 'blank_pattern', 'blank_step']);
  });

  it('every figure passes the gate unchanged', () => {
    for (const { d } of ALL) assert.deepEqual(resolveFigure(d.visual), d.visual, d.en);
  });

  it('the answer is recomputed from the figure, separately from the generator', () => {
    for (const { family, d } of ALL) assert.equal(d.answer, recompute(family, fig(d)), `${family}: ${JSON.stringify(d.visual)}`);
  });

  it('the answer is the empty cell: it is printed nowhere on the chart', () => {
    for (const { d } of ALL) assert.ok(!printed(fig(d)).includes(Number(d.answer)), d.en);
  });

  it('a bare-number answer is a number the figure determines, and nothing leaks', () => {
    for (const { d } of ALL) {
      assert.match(d.answer, BARE);
      assert.equal(hundredChartAnswerAgrees(fig(d), d.answer), true, d.en);
      assert.equal(figureAnswerAgrees(fig(d), d.answer), true, d.en);
      assert.equal(figureLeaksAnswer(fig(d), d.answer), false, d.en);
    }
  });

  it('the answer is among the options once, and no wrong option equals it', () => {
    for (const { d } of ALL) {
      assert.equal(d.wrongs.length, 3, d.en);
      assert.ok(!d.wrongs.includes(d.answer), d.en);
      assert.equal(new Set([d.answer, ...d.wrongs]).size, 4, `options are distinct: ${d.en}`);
    }
  });

  it('every option is a Grade 1 number: 1 to 99', () => {
    for (const { d } of ALL) for (const o of [d.answer, ...d.wrongs]) assert.ok(Number(o) >= 1 && Number(o) <= 99, `${o}: ${d.en}`);
  });

  it('no window prints a number past 90, so no draw hands a Grade 1 child a 100', () => {
    for (const { d } of ALL) {
      const f = fig(d);
      assert.ok((f.startRow + f.rows) * 10 <= 90, JSON.stringify(f));
    }
  });

  it('a stem has no digit at all: the numbers are in the picture, the relation is in words', () => {
    for (const { d } of ALL) {
      assert.doesNotMatch(d.ar, /\d/, d.ar);
      assert.doesNotMatch(d.en, /\d/, d.en);
      assert.doesNotMatch(d.ar, ARABIC_INDIC, d.ar);
      assert.doesNotMatch(d.en, ARABIC_SCRIPT, d.en);
    }
  });

  it('the stems are the ones the brief wrote', () => {
    assert.equal(BY_FAMILY.blank_one[0]!.ar, 'في لوحة الأعداد المرسومة، ما العدد الذي يجب أن يُكتب في الخانة الفارغة؟');
    assert.equal(BY_FAMILY.blank_one[0]!.en, 'On the number chart shown, which number belongs in the empty cell?');
    assert.equal(BY_FAMILY.blank_pattern[0]!.ar, 'الأعداد الملوّنة في لوحة الأعداد تكوّن نمطًا. ما العدد الذي يكمل النمط في الخانة الفارغة؟');
  });

  it('blank_step: the empty cell is one or ten away from the coloured one, and the stem says which way and how far', () => {
    const seen = new Set<string>();
    for (const d of BY_FAMILY.blank_step) {
      const f = fig(d);
      const diff = f.hidden[0]! - f.shaded[0]!;
      assert.ok([1, -1, 10, -10].includes(diff), JSON.stringify(f));
      const word = diff === 1 ? 'one more than' : diff === -1 ? 'one less than' : diff === 10 ? 'ten more than' : 'ten less than';
      assert.ok(d.en.includes(word), `${diff}: ${d.en}`);
      if (Math.abs(diff) === 1) assert.equal(rowOf(f.hidden[0]!), rowOf(f.shaded[0]!), 'a one-step move stays in its row');
      seen.add(word);
    }
    assert.equal(seen.size, 4, 'all four moves are drawn');
  });

  it('blank_pattern: 3 or 4 coloured numbers, counted on by 2, 5 or 10', () => {
    const steps = new Set<number>();
    for (const d of BY_FAMILY.blank_pattern) {
      const f = fig(d);
      assert.ok(f.shaded.length === 3 || f.shaded.length === 4, JSON.stringify(f));
      steps.add(f.shaded[1]! - f.shaded[0]!);
    }
    assert.deepEqual([...steps].sort((a, b) => a - b), [2, 5, 10]);
  });

  it('an easy blank_pattern counts by 5 or 10 only', () => {
    for (let i = 0; i < 200; i++) {
      const f = hundredChartDraft(seeded(i + 9000), 'easy', 'blank_pattern').visual as HundredChartFigure;
      assert.ok([5, 10].includes(f.shaded[1]! - f.shaded[0]!));
    }
  });

  it('eq is one string per parameter set: the same eq is the same figure, and different figures differ', () => {
    for (const f of HUNDRED_FAMILIES) {
      const byEq = new Map<string, string>();
      for (const d of BY_FAMILY[f]) {
        const v = JSON.stringify(d.visual);
        const prev = byEq.get(d.eq);
        if (prev !== undefined) assert.equal(prev, v, `${f}: one eq, two figures`);
        byEq.set(d.eq, v);
      }
      assert.ok(byEq.size > 20, `${f}: only ${byEq.size} different draws in ${N}`);
    }
  });
});
