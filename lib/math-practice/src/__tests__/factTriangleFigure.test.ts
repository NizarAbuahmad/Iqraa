import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAnswerAgrees, figureLeaksAnswer, resolveFigure, type FactTriangleFigure } from '@workspace/figure';
import { factTriangleDraft } from '../factTriangleFigure.ts';
import { TIERS, seeded } from './earlyGolden.ts';
import type { Draft } from '../topicKit.ts';

const N = 400;
const draws = (op: 'add' | 'mul') => Array.from({ length: N }, (_, i) => factTriangleDraft(seeded(i * 104729 + 7), TIERS[i % 3]!, op));
const BY_OP = { add: draws('add'), mul: draws('mul') };
const ALL: Array<{ op: 'add' | 'mul'; d: Draft }> = (['add', 'mul'] as const).flatMap(op => BY_OP[op].map(d => ({ op, d })));
const fig = (d: Draft) => d.visual as FactTriangleFigure;

const BARE = /^\d+$/;
const ARABIC_INDIC = /[٠-٩۰-۹]/;
const ARABIC_SCRIPT = /[؀-ۿ]/;

/** The answer, worked out again from the figure's two printed corners (never from the generator's variables). */
function recompute(f: FactTriangleFigure): number {
  const g = (['top', 'left', 'right'] as const).filter(c => c !== f.hidden).map(c => f[c]);
  const [x, y] = g as [number, number];
  if (f.hidden === 'top') return f.op === 'add' ? x + y : x * y;
  // a bottom corner is missing: the top is printed, and the other bottom corner
  const top = f.top;
  const other = f.hidden === 'left' ? f.right : f.left;
  return f.op === 'add' ? top - other : top / other;
}

describe('factTriangleDraft', () => {
  it('every figure passes the gate unchanged and hides exactly one corner', () => {
    for (const { d } of ALL) {
      assert.deepEqual(resolveFigure(d.visual), d.visual, d.eq);
      assert.ok(['top', 'left', 'right'].includes(fig(d).hidden));
    }
  });
  it('the answer is recomputed from the figure, separately from the generator', () => {
    for (const { d } of ALL) assert.equal(d.answer, String(recompute(fig(d))), d.eq);
  });
  it('the answer is the hidden corner, and it is a whole number', () => {
    for (const { d } of ALL) {
      assert.equal(d.answer, String(fig(d)[fig(d).hidden]), d.eq);
      assert.match(d.answer, BARE);
      assert.equal(figureAnswerAgrees(fig(d), d.answer), true, d.eq);
      assert.equal(figureLeaksAnswer(fig(d), d.answer), false, d.eq);
    }
  });
  it('the answer is never a number the triangle prints in another corner', () => {
    for (const { d } of ALL) {
      const f = fig(d);
      const printed = (['top', 'left', 'right'] as const).filter(c => c !== f.hidden).map(c => f[c]);
      assert.ok(!printed.includes(Number(d.answer)), d.eq);
    }
  });
  it('Grade 1 draws addition within 20, Grade 3 multiplication of single digits', () => {
    for (const d of BY_OP.add) { assert.equal(fig(d).op, 'add'); assert.ok(fig(d).top <= 18, d.eq); }
    for (const d of BY_OP.mul) { assert.equal(fig(d).op, 'mul'); assert.ok(fig(d).top <= 81 && fig(d).left <= 9 && fig(d).right <= 9, d.eq); }
  });
  it('draws every hidden corner and both bottom orders', () => {
    for (const op of ['add', 'mul'] as const) {
      assert.deepEqual([...new Set(BY_OP[op].map(d => fig(d).hidden))].sort(), ['left', 'right', 'top']);
      assert.ok(BY_OP[op].some(d => fig(d).left < fig(d).right) && BY_OP[op].some(d => fig(d).left > fig(d).right));
    }
  });
  it('an easy triangle uses numbers up to 5, a hard one up to 9', () => {
    for (let i = 0; i < 200; i++) {
      const e = factTriangleDraft(seeded(i + 31), 'easy', 'mul').visual as FactTriangleFigure;
      assert.ok(e.left <= 5 && e.right <= 5, JSON.stringify(e));
    }
    assert.ok(Array.from({ length: 200 }, (_, i) => factTriangleDraft(seeded(i + 31), 'hard', 'mul').visual as FactTriangleFigure).some(f => f.left > 5 || f.right > 5));
  });
  it('the answer is among the options once, no wrong option equals it, and every option is 0 to 99', () => {
    for (const { d } of ALL) {
      assert.equal(d.wrongs.length, 3, d.eq);
      assert.ok(!d.wrongs.includes(d.answer), d.eq);
      assert.equal(new Set([d.answer, ...d.wrongs]).size, 4, `options are distinct: ${d.eq}`);
      for (const o of [d.answer, ...d.wrongs]) assert.ok(Number(o) >= 0 && Number(o) <= 99, `${o}: ${d.eq}`);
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
  it('the stem names the operation of its triangle, and the empty corner for a bottom one', () => {
    for (const { op, d } of ALL) {
      assert.match(d.en, op === 'add' ? /sum/ : /product/);
      assert.match(d.ar, op === 'add' ? /مجموع/ : /ناتج ضرب/);
      assert.match(d.en, fig(d).hidden === 'top' ? /Which number goes/ : /Which missing number goes/);
    }
  });
  it('eq is one string per parameter set: the same eq is the same figure, and many draws differ', () => {
    for (const op of ['add', 'mul'] as const) {
      const byEq = new Map<string, string>();
      for (const d of BY_OP[op]) {
        const v = JSON.stringify(d.visual);
        const prev = byEq.get(d.eq);
        if (prev !== undefined) assert.equal(prev, v, `${op}: one eq, two figures`);
        byEq.set(d.eq, v);
      }
      assert.ok(byEq.size > 20, `${op}: only ${byEq.size} different draws in ${N}`);
    }
  });
});
