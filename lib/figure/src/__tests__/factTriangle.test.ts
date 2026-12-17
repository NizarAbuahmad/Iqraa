import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FIGURE_LIMITS as L, figureAltText, figureAnswerAgrees, figureLeaksAnswer, resolveFigure } from '../index.ts';

const ADD = { kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' };
const MUL = { kind: 'fact-triangle', top: 24, left: 4, right: 6, op: 'mul', hidden: 'left' };

describe('the fact-triangle gate', () => {
  it('returns a valid triangle unchanged, for each operation and each hidden corner', () => {
    for (const hidden of ['top', 'left', 'right']) {
      assert.deepEqual(resolveFigure({ ...ADD, hidden }), { ...ADD, hidden });
      assert.deepEqual(resolveFigure({ ...MUL, hidden }), { ...MUL, hidden });
    }
  });
  it('refuses a triangle that hides no corner, or an unknown corner', () => {
    const { hidden: _h, ...none } = ADD;
    assert.equal(resolveFigure(none), null);
    for (const hidden of ['middle', 'Top', '', null, 0, ['top'], undefined]) assert.equal(resolveFigure({ ...ADD, hidden }), null, String(hidden));
  });
  it('requires the operation, and only add or mul', () => {
    const { op: _o, ...noOp } = ADD;
    assert.equal(resolveFigure(noOp), null);
    for (const op of ['sub', 'div', 'plus', 'ADD', '', null, 1]) assert.equal(resolveFigure({ ...ADD, op }), null, String(op));
  });
  it('refuses numbers that do not obey the operation', () => {
    assert.equal(resolveFigure({ ...ADD, top: 10 }), null);
    assert.equal(resolveFigure({ ...ADD, left: 5, right: 5 }), null);
    assert.equal(resolveFigure({ ...MUL, top: 25 }), null);
    assert.equal(resolveFigure({ ...MUL, op: 'add' }), null, 'a product is not a sum');
    assert.equal(resolveFigure({ ...ADD, op: 'mul' }), null, 'a sum is not a product');
  });
  it('a multiplication triangle needs both bottom corners at least 1; an addition one may hold 0', () => {
    assert.equal(resolveFigure({ kind: 'fact-triangle', top: 0, left: 0, right: 7, op: 'mul', hidden: 'top' }), null);
    assert.deepEqual(resolveFigure({ kind: 'fact-triangle', top: 7, left: 0, right: 7, op: 'add', hidden: 'top' }), { kind: 'fact-triangle', top: 7, left: 0, right: 7, op: 'add', hidden: 'top' });
  });
  it('refuses non-integers, negatives, -0, numbers past the limit and non-numbers', () => {
    for (const bad of [1.5, -1, -0, L.triangleMax + 1, '4', null, NaN, Infinity]) {
      assert.equal(resolveFigure({ ...ADD, left: bad }), null, String(bad));
      assert.equal(resolveFigure({ ...ADD, top: bad }), null, String(bad));
    }
    assert.equal(resolveFigure({ kind: 'fact-triangle', top: L.triangleMax, left: 50, right: 50, op: 'add', hidden: 'top' })?.kind, 'fact-triangle');
  });
  it('refuses an unknown key, a prototype key and a missing corner', () => {
    assert.equal(resolveFigure({ ...ADD, note: '9' }), null);
    assert.equal(resolveFigure({ ...ADD, answer: 9 }), null);
    const proto = Object.defineProperty({ ...ADD }, '__proto__', { value: { x: 1 }, enumerable: true, configurable: true, writable: true });
    assert.equal(resolveFigure(proto), null);
    const { left: _l, ...noLeft } = ADD;
    assert.equal(resolveFigure(noLeft), null);
  });
});

describe('the fact-triangle answer key', () => {
  const f = (raw: object) => resolveFigure(raw)!;
  it('is exactly the hidden corner, in Latin or Arabic-Indic digits', () => {
    assert.equal(figureAnswerAgrees(f(ADD), '9'), true);
    assert.equal(figureAnswerAgrees(f(ADD), '٩'), true);
    assert.equal(figureAnswerAgrees(f(MUL), '4'), true);
    assert.equal(figureAnswerAgrees(f({ ...MUL, hidden: 'right' }), '6'), true);
  });
  it('is not a printed corner, the other operation or any other number', () => {
    assert.equal(figureAnswerAgrees(f(ADD), '4'), false);
    assert.equal(figureAnswerAgrees(f(ADD), '5'), false);
    assert.equal(figureAnswerAgrees(f(ADD), '20'), false);
    assert.equal(figureAnswerAgrees(f(MUL), '24'), false);
    assert.equal(figureAnswerAgrees(f(MUL), '10'), false);
  });
  it('a key in words cannot be judged and passes', () => {
    assert.equal(figureAnswerAgrees(f(ADD), 'تسعة'), true);
    assert.equal(figureAnswerAgrees(f(ADD), 'nine'), true);
  });
  it('a double is fine: the same number printed in another corner is not a leak', () => {
    const dbl = f({ kind: 'fact-triangle', top: 6, left: 3, right: 3, op: 'add', hidden: 'left' });
    assert.equal(figureAnswerAgrees(dbl, '3'), true);
    assert.equal(figureLeaksAnswer(dbl, '3'), false);
    assert.equal(figureLeaksAnswer(f(ADD), '9'), false);
  });
});

describe('the fact-triangle alt text', () => {
  const f = (raw: object) => resolveFigure(raw)!;
  const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const latin = (s: string) => s.replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));
  it('names the two printed corners and the operation, and never the hidden number', () => {
    for (const lang of ['ar', 'en'] as const) {
      const t = latin(figureAltText(f(ADD), lang));
      assert.ok(/\b4\b/.test(t) && /\b5\b/.test(t), `${lang}: ${t}`);
      assert.ok(!/\b9\b/.test(t), `${lang}: ${t}`);
      const m = latin(figureAltText(f(MUL), lang));
      assert.ok(/\b6\b/.test(m) && /\b24\b/.test(m) && !/\b4\b/.test(m), `${lang}: ${m}`);
    }
  });
  it('says which corner is empty, and which operation it is', () => {
    assert.match(figureAltText(f(ADD), 'en'), /top corner is empty/);
    assert.match(figureAltText(f({ ...MUL, hidden: 'right' }), 'en'), /bottom-right corner is empty/);
    assert.match(figureAltText(f(ADD), 'en'), /addition/);
    assert.match(figureAltText(f(MUL), 'en'), /multiplication/);
    assert.match(figureAltText(f(ADD), 'ar'), /العليا فارغة/);
    assert.match(figureAltText(f(ADD), 'ar'), /للجمع/);
    assert.match(figureAltText(f(MUL), 'ar'), /للضرب/);
  });
});
