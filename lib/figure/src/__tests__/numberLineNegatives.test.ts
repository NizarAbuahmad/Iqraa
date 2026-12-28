import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FIGURE_LIMITS, figureAltText, layoutNumberLine, lineNumber, resolveFigure } from '../index.ts';

const BOX = { w: 480, h: 120 };
const OPPOSITES = { kind: 'number-line', from: -5, to: 5, step: 1, labels: 'every', points: [{ at: -3, show: 'given' }, { at: 3, show: 'given' }] };
const texts = (f: unknown, lang: 'ar' | 'en') =>
  layoutNumberLine(resolveFigure(f) as never, BOX, lang).prims.filter(p => p.t === 'text').map(p => (p as { s: string }).s.replace(/[\u2066\u2067\u2069]/g, ''));

describe('a number line may run through zero (Grade 5-6 integers)', () => {
  it('accepts a window that starts below zero, and one with a jump across zero', () => {
    assert.deepEqual(resolveFigure(OPPOSITES), OPPOSITES);
    const jump = { kind: 'number-line', from: -5, to: 5, step: 1, labels: 'every', jumps: [{ from: 2, to: -1 }] };
    assert.deepEqual(resolveFigure(jump), jump);
    const wide = { kind: 'number-line', from: -20, to: 20, step: 5, labels: 'every', points: [{ at: -10, show: 'given' }] };
    assert.deepEqual(resolveFigure(wide), wide);
  });

  it('still refuses what was refused: negative zero, a start below the limit, a point or jump off the window', () => {
    assert.equal(resolveFigure({ ...OPPOSITES, from: -0, to: 10 }), null);
    assert.equal(resolveFigure({ ...OPPOSITES, from: FIGURE_LIMITS.minLineValue - 1, to: 0, step: 5, points: [{ at: -5, show: 'given' }] }), null);
    assert.equal(resolveFigure({ ...OPPOSITES, points: [{ at: -6, show: 'given' }] }), null);
    assert.equal(resolveFigure({ ...OPPOSITES, points: undefined, jumps: [{ from: 2, to: -6 }] }), null);
    assert.equal(resolveFigure({ ...OPPOSITES, from: -5, to: 5, step: 5, points: [{ at: -3, show: 'given' }] }), null);
  });

  it('keeps the unknown-never-on-an-end rule below zero too', () => {
    assert.equal(resolveFigure({ kind: 'number-line', from: -5, to: 5, step: 1, labels: 'ends', points: [{ at: -5, show: 'unknown', letter: '?' }] }), null);
    assert.ok(resolveFigure({ kind: 'number-line', from: -5, to: 5, step: 1, labels: 'ends', points: [{ at: -2, show: 'unknown', letter: '?' }] }));
  });
});

describe('a negative number is written with the minus sign, in both languages', () => {
  it('lineNumber: U+2212 before the digits, nothing before a positive or zero', () => {
    assert.equal(lineNumber(-3), '\u22123');
    assert.equal(lineNumber(0), '0');
    assert.equal(lineNumber(7), '7');
  });

  it('prints every tick, minus signs included, in Arabic and English, digits 0-9 in order left to right', () => {
    for (const lang of ['ar', 'en'] as const) {
      const t = texts(OPPOSITES, lang);
      for (const want of ['\u22125', '\u22123', '\u22121', '0', '1', '3', '5']) assert.ok(t.includes(want), `${lang}: ${want} in ${t.join(' ')}`);
      assert.equal(t.some(s => s.includes('-')), false, 'no ASCII hyphen as a minus');
    }
  });

  it('the line is drawn to scale: -5 at the left end, 0 in the middle, 5 at the right', () => {
    const d = layoutNumberLine(resolveFigure(OPPOSITES) as never, BOX, 'en');
    const at = (s: string) => (d.prims.find(p => p.t === 'text' && (p as { s: string }).s.replace(/[\u2066\u2067\u2069]/g, '') === s) as { at: { x: number } }).at.x;
    assert.ok(at('\u22125') < at('\u22123') && at('\u22123') < at('0') && at('0') < at('3') && at('3') < at('5'));
    assert.ok(Math.abs(at('0') - (at('\u22125') + at('5')) / 2) < 1);
  });

  it('the alt text says «from −5 to 5» with the real minus sign, and names the given points', () => {
    assert.match(figureAltText(resolveFigure(OPPOSITES)!, 'en'), /^Number line from \u22125 to 5, with given points at \u22123 and 3$/);
    assert.match(figureAltText(resolveFigure(OPPOSITES)!, 'ar'), /من \u22125 إلى 5/);
  });
});
