import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFigure } from '../gate.ts';

const Q = { early: 'question' } as const;
const T = { early: 'teaching' } as const;

describe('resolveFigure: early kinds are opt-in', () => {
  it('refuses all four without { early } (exams stay graphs and vectors)', () => {
    for (const raw of [
      { kind: 'number-line', from: 0, to: 10, step: 1 },
      { kind: 'ten-frame', frames: [{ filled: 3, added: 0 }] },
      { kind: 'hundred-chart', startRow: 0, rows: 1, hidden: [], shaded: [], arrows: [] },
      { kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add' },
    ]) assert.equal(resolveFigure(raw), null, String((raw as { kind: string }).kind));
  });
});

describe('resolveFigure: number-line', () => {
  const line = (over: Record<string, unknown> = {}) => ({ kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }], ...over });
  it('accepts a chained line', () => {
    assert.deepEqual(resolveFigure(line({ jumps: [{ from: 5, by: 3 }, { from: 8, by: 4 }] }), Q), {
      kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }, { from: 8, by: 4 }],
    });
  });
  it('takes the first jump as the start when none is given', () => {
    assert.equal((resolveFigure(line({ start: undefined }), Q) as { start: number }).start, 5);
  });
  it('refuses a bad span, step, tick or jump', () => {
    for (const bad of [
      line({ to: 4 }), line({ to: 30 }), line({ step: 3 }), line({ to: 25, step: 2 }), line({ from: -1 }), line({ to: 120, from: 0, step: 10 }),
      line({ start: 25 }), line({ start: 2.5 }),
      line({ jumps: [{ from: 5, by: 20 }] }), line({ jumps: [{ from: 5, by: 0 }] }),
      line({ jumps: [{ from: 6, by: 3 }] }), // does not start at `start`
      line({ jumps: [{ from: 5, by: 3 }, { from: 9, by: 1 }] }), // not chained
      line({ jumps: Array.from({ length: 11 }, () => ({ from: 5, by: 0 })) }),
      line({ from: Number.NaN }), line({ to: Infinity }),
    ]) assert.equal(resolveFigure(bad, Q), null, JSON.stringify(bad));
  });
  it('accepts step 10 up to 100', () => {
    assert.notEqual(resolveFigure({ kind: 'number-line', from: 0, to: 100, step: 10, start: 30, jumps: [{ from: 30, by: 20 }] }, Q), null);
  });
});

describe('resolveFigure: ten-frame', () => {
  it('accepts one or two frames', () => {
    assert.deepEqual(resolveFigure({ kind: 'ten-frame', frames: [{ filled: 6, added: 0 }] }, Q), { kind: 'ten-frame', frames: [{ filled: 6, added: 0 }] });
    assert.notEqual(resolveFigure({ kind: 'ten-frame', frames: [{ filled: 10, added: 0 }, { filled: 3, added: 4 }] }, Q), null);
  });
  it('refuses 0 or 3 frames, an overfull frame, negatives and fractions', () => {
    for (const frames of [[], [1, 2, 3].map(() => ({ filled: 1, added: 0 })), [{ filled: 6, added: 5 }], [{ filled: -1, added: 0 }], [{ filled: 2.5, added: 0 }], [{ filled: 1 }]]) {
      assert.equal(resolveFigure({ kind: 'ten-frame', frames }, Q), null, JSON.stringify(frames));
    }
  });
});

describe('resolveFigure: hundred-chart', () => {
  const chart = (over: Record<string, unknown> = {}) => ({ kind: 'hundred-chart', startRow: 2, rows: 2, hidden: [], shaded: [], arrows: [{ from: 23, by: 10 }], ...over });
  it('accepts a window with an arrow', () => {
    assert.notEqual(resolveFigure(chart(), Q), null);
  });
  it('defaults the lists to empty', () => {
    const f = resolveFigure({ kind: 'hundred-chart', startRow: 0, rows: 1 }, Q) as { hidden: number[]; shaded: number[]; arrows: unknown[] };
    assert.deepEqual([f.hidden, f.shaded, f.arrows], [[], [], []]);
  });
  it('refuses a cell or arrow outside the window, a bad move, duplicates and too many', () => {
    for (const bad of [
      chart({ startRow: 9, rows: 2 }), chart({ rows: 0 }), chart({ hidden: [5] }), chart({ shaded: [41] }),
      chart({ hidden: [25, 25] }), chart({ arrows: [{ from: 23, by: 5 }] }), chart({ arrows: [{ from: 33, by: 10 }] }),
      chart({ hidden: Array.from({ length: 11 }, (_, i) => 21 + i) }), chart({ shaded: Array.from({ length: 21 }, (_, i) => 21 + (i % 20)).concat([99]) }),
      chart({ arrows: Array.from({ length: 7 }, () => ({ from: 23, by: 1 })) }),
    ]) assert.equal(resolveFigure(bad, Q), null, JSON.stringify(bad));
  });
});

describe('resolveFigure: fact-triangle', () => {
  it('accepts a sum and a product', () => {
    assert.notEqual(resolveFigure({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' }, Q), null);
    assert.notEqual(resolveFigure({ kind: 'fact-triangle', top: 12, left: 3, right: 4, op: 'mul', hidden: 'left' }, Q), null);
  });
  it('defaults op to add', () => {
    assert.equal((resolveFigure({ kind: 'fact-triangle', top: 9, left: 4, right: 5, hidden: 'top' }, Q) as { op: string }).op, 'add');
  });
  it('refuses a triangle that does not add up, a bad corner, and a negative', () => {
    for (const bad of [
      { top: 10, left: 4, right: 5, op: 'add' }, { top: 12, left: 3, right: 5, op: 'mul' },
      { top: 9, left: 4, right: 5, op: 'add', hidden: 'middle' }, { top: -1, left: -3, right: 2, op: 'add' },
      { top: 9, left: 4, right: 5, op: 'div' }, { top: 0, left: 0, right: 0, op: 'mul' },
    ]) assert.equal(resolveFigure({ kind: 'fact-triangle', ...bad }, T), null, JSON.stringify(bad));
  });
  it('a question needs exactly one hidden corner; a teaching figure may have none', () => {
    const open = { kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add' };
    assert.equal(resolveFigure(open, Q), null);
    assert.notEqual(resolveFigure(open, T), null);
  });
});

describe('resolveFigure: a key the gate does not know refuses the figure whole', () => {
  it('a misspelt «hidden» cannot slip a blank cell through as an unblanked chart', () => {
    assert.equal(resolveFigure({ kind: 'hundred-chart', startRow: 2, rows: 1, hide: [27] }, Q), null);
    assert.ok(resolveFigure({ kind: 'hundred-chart', startRow: 2, rows: 1, hidden: [27] }, Q));
  });
  it('refuses an extra key on each kind and on their entries', () => {
    for (const raw of [
      { kind: 'number-line', from: 0, to: 10, step: 1, answer: 8 },
      { kind: 'number-line', from: 0, to: 10, step: 1, start: 2, jumps: [{ from: 2, by: 3, label: 'x' }] },
      { kind: 'ten-frame', frames: [{ filled: 3, added: 0, total: 10 }] },
      { kind: 'ten-frame', frames: [{ filled: 3, added: 0 }], title: 'x' },
      { kind: 'hundred-chart', startRow: 0, rows: 1, arrows: [{ from: 1, by: 1, label: 'x' }] },
      { kind: 'fact-triangle', top: 9, left: 4, right: 5, hidden: 'top', missing: 'top' },
    ]) assert.equal(resolveFigure(raw, T), null, JSON.stringify(raw));
  });
});
