import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { arcSpan, figureAnswerAgrees, parseLinear, resolveFigure, type AnglesFigure } from '@workspace/figure';
import { anglesFigureDraft } from '../anglesFigure.ts';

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
const TIERS = ['easy', 'medium', 'hard'] as const;
const drafts = Array.from({ length: 900 }, (_, i) => anglesFigureDraft(seeded(i * 7919 + 3), TIERS[i % 3]!));

describe('anglesFigureDraft', () => {
  it('every figure passes the gate unchanged', () => {
    for (const d of drafts) assert.deepEqual(resolveFigure(d.visual), d.visual, d.ar);
  });

  it('every stem points at the figure and prints neither the answer nor a given measure', () => {
    for (const d of drafts) {
      assert.match(d.ar, /في الشكل المجاور/, d.ar);
      assert.doesNotMatch(d.ar, /\d/, `no number in the stem: ${d.ar}`);
      assert.match(d.en, /figure/i, d.en);
    }
  });

  it('a question about x names the letter its Arabic figure prints (س), and the English one x', () => {
    // The figure draws the unknown as «س» in an Arabic paper, so an Arabic stem asking «ما قيمة x؟» next to it
    // would name a letter that is not on the page (found by looking at the printed worksheet, 2026-12-06).
    let asked = 0;
    for (const d of drafts) {
      const fig = d.visual as AnglesFigure;
      if (!fig.arcs.some(a => a.expr !== undefined)) continue;
      asked++;
      assert.match(d.ar, /ما قيمة س؟/, d.ar);
      assert.doesNotMatch(d.ar, /\bx\b/, d.ar);
      assert.match(d.en, /value of x\?/, d.en);
    }
    assert.ok(asked > 50, `x questions drawn: ${asked}`);
  });

  it('the answer is recomputed from the figure, separately from the generator', () => {
    for (const d of drafts) {
      const fig = d.visual as AnglesFigure;
      const degs = fig.rays.map(r => r.deg);
      const unknown = fig.arcs.find(a => a.unknown !== undefined);
      const exprs = fig.arcs.filter(a => a.expr !== undefined);
      if (unknown) {
        assert.equal(d.answer, `${arcSpan(degs, unknown)}°`, d.ar);
      } else {
        // an «x» question: the answer is the x both expressions solve to
        const lins = exprs.map(a => ({ lin: parseLinear(a.expr!)!, span: arcSpan(degs, a) }));
        const xs = lins.map(({ lin, span }) => (span - lin.b) / lin.a);
        assert.ok(xs.every(x => x === xs[0]), d.ar);
        assert.equal(d.answer, String(xs[0]), d.ar);
      }
      assert.equal(figureAnswerAgrees(fig, d.answer), true, d.ar);
    }
  });

  it('no wrong option equals the answer, and the options are distinct', () => {
    for (const d of drafts) {
      assert.ok(!d.wrongs.includes(d.answer), d.ar);
      assert.equal(new Set(d.wrongs).size, d.wrongs.length, d.ar);
    }
  });

  it('draws every kind, and tiers keep their kinds', () => {
    const seen = (tier: string, pred: (f: AnglesFigure) => boolean) =>
      drafts.some((d, i) => TIERS[i % 3] === tier && pred(d.visual as AnglesFigure));
    const cross = (f: AnglesFigure) => f.rays.length === 4;
    const right = (f: AnglesFigure) => f.arcs.some(a => a.right);
    const line = (f: AnglesFigure) => f.rays.length === 3 && !right(f);
    const expr = (f: AnglesFigure) => f.arcs.some(a => a.expr !== undefined);
    for (const p of [cross, right, line]) assert.ok(seen('easy', p));
    assert.ok(!seen('easy', expr), 'no algebra on an easy paper');
    assert.ok(seen('medium', expr));
    assert.ok(seen('hard', f => cross(f) && expr(f)), 'x from two vertical angles is hard-tier');
  });

  it('is never labelled verified: a draft has no check and no verification fields', () => {
    for (const d of drafts) {
      assert.ok(!('check' in d) && !('verified' in d) && !('verificationSource' in d));
    }
  });

  it('is deterministic for a seed, varied across seeds', () => {
    const a = anglesFigureDraft(seeded(1), 'medium');
    const b = anglesFigureDraft(seeded(1), 'medium');
    assert.deepEqual(a, b);
    assert.ok(new Set(drafts.map(d => JSON.stringify(d.visual))).size > 100);
  });
});
