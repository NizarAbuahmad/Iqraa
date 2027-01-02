import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  figureAltText, figureAnswerAgrees, figureLeaksAnswer, figureSvg, isSlideFigureKind, layoutColumnMult, resolveFigure, slideFigure,
} from '../index.ts';

const BOX = { w: 360, h: 240 };
const cm = (o: Record<string, unknown> = {}) => ({ kind: 'column-mult', a: 1263, b: 8, ...o });
const texts = (f: unknown, lang: 'ar' | 'en' = 'en') => layoutColumnMult(resolveFigure(f) as never, BOX, lang).prims.filter(p => p.t === 'text') as { s: string; at: { x: number; y: number }; tone: string }[];
const row = (ts: { s: string; at: { x: number; y: number } }[], y: number) => ts.filter(t => Math.abs(t.at.y - y) < 1).sort((p, q) => p.at.x - q.at.x).map(t => t.s.replace(/[\u2066\u2067\u2069]/g, '')).join('');
/** The distinct baselines, top to bottom, each as the text printed along it. */
const rows = (f: unknown, lang: 'ar' | 'en' = 'en') => {
  const ts = texts(f, lang);
  return [...new Set(ts.map(t => t.at.y))].sort((p, q) => p - q).map(y => row(ts, y));
};

describe('resolveFigure: column-mult accepts', () => {
  it('the book\'s own examples, solved or not, and keeps the canonical keys', () => {
    for (const f of [cm(), cm({ solved: true }), cm({ a: 325, b: 21 }), cm({ a: 325, b: 21, solved: true }), cm({ a: 3751, b: 3 }), cm({ a: 10, b: 2 }), cm({ a: 9999, b: 99, solved: true })]) {
      assert.deepEqual(resolveFigure(f), f);
    }
  });
});

describe('resolveFigure: column-mult refuses whole, never repairs', () => {
  const bad: [string, unknown][] = [
    ['an unknown key', cm({ product: 10104 })],
    ['solved: false (absent means unsolved)', cm({ solved: false })],
    ['solved as a string', cm({ solved: 'true' })],
    ['a one-digit multiplicand', cm({ a: 7 })],
    ['a five-digit multiplicand', cm({ a: 10000 })],
    ['a multiplier of 1', cm({ b: 1 })],
    ['a multiplier of 0', cm({ b: 0 })],
    ['a three-digit multiplier', cm({ b: 100 })],
    ['a multiplier ending in zero', cm({ b: 20 })],
    ['a fraction', cm({ a: 12.5 })],
    ['a negative', cm({ a: -125 })],
    ['negative zero', cm({ b: -0 })],
    ['NaN', cm({ a: NaN })],
    ['a numeric string', cm({ a: '1263' })],
  ];
  for (const [name, f] of bad) it(`refuses ${name}`, () => assert.equal(resolveFigure(f), null));
});

describe('layoutColumnMult: the stacked layout the book draws', () => {
  it('unsolved: the problem and its rule, nothing else', () => {
    assert.deepEqual(rows(cm({ a: 3751, b: 3 })), ['3751', '\u00d73']);
  });

  it('a one-digit multiplier: carries over the next digit, the product under the rule (book p.38)', () => {
    // 1263 x 8: the carries 2, 5, 2 sit over 6, 2 and 1; the product is 10104.
    assert.deepEqual(rows(cm({ solved: true })), ['252', '1263', '\u00d78', '10104']);
  });

  it('a two-digit multiplier: both partial products, the second shifted a place, then the sum (book p.39)', () => {
    assert.deepEqual(rows(cm({ a: 325, b: 21, solved: true })), ['325', '\u00d721', '325', '+6500', '6825']);
  });

  it('digits line up in columns: every row ends at the same right edge', () => {
    const ts = texts(cm({ a: 325, b: 21, solved: true }));
    const right = (y: number) => Math.max(...ts.filter(t => Math.abs(t.at.y - y) < 1).map(t => t.at.x));
    const ys = [...new Set(ts.map(t => t.at.y))];
    for (const y of ys) assert.ok(Math.abs(right(y) - right(ys[0]!)) < 1, `row ${y}`);
  });

  it('carries are in the accent tone and smaller; every other digit is ink', () => {
    const ts = layoutColumnMult(resolveFigure(cm({ solved: true })) as never, BOX, 'en').prims.filter(p => p.t === 'text') as { s: string; tone: string; size?: number }[];
    const carries = ts.filter(t => t.tone === 'accent');
    const digits = ts.filter(t => t.tone === 'ink');
    assert.equal(carries.length, 3);
    assert.ok(carries.every(c => (c.size ?? 14) < Math.min(...digits.map(d => d.size ?? 14))));
  });

  it('Arabic: the same Latin digits in the same order, the sign unmirrored', () => {
    assert.deepEqual(rows(cm({ solved: true }), 'ar'), rows(cm({ solved: true }), 'en'));
  });

  it('draws one rule under the multiplier, and one more under a two-row sum; they sit inside the box', () => {
    const lines = (f: unknown) => layoutColumnMult(resolveFigure(f) as never, BOX, 'en').prims.filter(p => p.t === 'line');
    assert.equal(lines(cm()).length, 1);
    assert.equal(lines(cm({ solved: true })).length, 1);
    assert.equal(lines(cm({ a: 325, b: 21, solved: true })).length, 2);
    for (const f of [cm({ a: 9999, b: 99, solved: true }), cm({ a: 10, b: 2 })]) {
      for (const p of layoutColumnMult(resolveFigure(f) as never, BOX, 'en').prims) {
        const pts = p.t === 'line' ? [p.a, p.b] : p.t === 'text' ? [p.at] : [];
        for (const q of pts) assert.ok(q.x >= 0 && q.x <= BOX.w && q.y >= 0 && q.y <= BOX.h, JSON.stringify(q));
      }
    }
  });

  it('an unsolved drawing prints no digit of the product or of a partial product', () => {
    const printed = rows(cm({ a: 325, b: 21 })).join(' ');
    for (const hidden of ['6825', '6500', '650']) assert.equal(printed.includes(hidden), false, hidden);
  });
});

describe('column-mult as a question or a teaching slide', () => {
  it('is a slide kind; an unsolved one asks, so only a question slide may carry it', () => {
    assert.equal(isSlideFigureKind('column-mult'), true);
    assert.ok(slideFigure(cm(), 'question'));
    assert.equal(slideFigure(cm(), 'teaching'), null);
    assert.ok(slideFigure(cm({ solved: true }), 'teaching'));
    assert.ok(slideFigure({ kind: 'figure', figure: cm({ solved: true }) }, 'teaching'));
  });

  it('the answer key must be the product (or a partial product); words pass', () => {
    const f = resolveFigure(cm({ a: 325, b: 21 }))!;
    for (const ok of ['6825', '\u0666\u0668\u0662\u0665', 'x = 6825', '325', '6500', 'ستة آلاف وثمانمئة', 'الناتج 6825 كغم']) assert.equal(figureAnswerAgrees(f, ok), true, ok);
    for (const bad of ['6826', '600', '68250']) assert.equal(figureAnswerAgrees(f, bad), false, bad);
  });

  it('a solved drawing prints the product, so a key equal to it leaks; an unsolved one never does', () => {
    const solved = resolveFigure(cm({ a: 325, b: 21, solved: true }))!;
    const asks = resolveFigure(cm({ a: 325, b: 21 }))!;
    assert.equal(figureLeaksAnswer(solved, '6825'), true);
    assert.equal(figureLeaksAnswer(solved, '12'), false);
    assert.equal(figureLeaksAnswer(asks, '6825'), false);
  });

  it('alt text names the problem and never the product', () => {
    for (const f of [cm({ a: 325, b: 21 }), cm({ a: 325, b: 21, solved: true })]) {
      const g = resolveFigure(f)!;
      assert.match(figureAltText(g, 'en'), /^Vertical multiplication: 325 \u00d7 21/);
      assert.match(figureAltText(g, 'ar'), /325 \u00d7 21/);
      assert.equal(/6825/.test(figureAltText(g, 'en') + figureAltText(g, 'ar')), false);
    }
    assert.match(figureAltText(resolveFigure(cm({ solved: true }))!, 'en'), /working shown/);
  });

  it('draws to an svg that says it reads left to right, with the alt as its label', () => {
    const svg = figureSvg(resolveFigure(cm({ solved: true }))!, { lang: 'ar', width: BOX.w, height: BOX.h });
    assert.match(svg, /^<svg/);
    assert.match(svg, /direction/i);
    assert.match(svg, /aria-label=/);
  });
});
