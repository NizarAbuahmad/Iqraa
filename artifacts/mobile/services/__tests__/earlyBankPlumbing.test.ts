import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFigure } from '@workspace/figure';
import { lineVisual, plainLineVisual, frameVisual, chartMoveVisual, triangleVisual } from '@workspace/math-practice';

const ok = (raw: unknown) => resolveFigure(raw, { early: 'question' });

describe('bank figure builders all pass the gate', () => {
  it('number line: window 0..10 or 0..20, forwards and backwards', () => {
    assert.deepEqual(lineVisual(2, 3), { kind: 'number-line', from: 0, to: 10, step: 1, start: 2, jumps: [{ from: 2, by: 3 }] });
    assert.equal((lineVisual(12, 5) as unknown as { to: number }).to, 20);
    for (const [s, b] of [[2, 3], [7, 3], [12, 8], [19, -8], [6, -3], [10, -5]] as const) assert.ok(ok(lineVisual(s, b)), `${s}${b}`);
  });
  it('plain line marks a point with no jump', () => {
    const f = ok(plainLineVisual(30, 40, 34))!;
    assert.equal(f.kind, 'number-line');
    assert.equal('jumps' in f, false);
  });
  it('ten frame, chart move and triangle', () => {
    for (let n = 0; n <= 10; n++) assert.ok(ok(frameVisual(n)), String(n));
    for (const [n, by] of [[23, 10], [88, -10], [41, 1], [57, -1], [95, 1], [11, -1]] as const) assert.ok(ok(chartMoveVisual(n, by)), `${n}${by}`);
    assert.ok(ok(triangleVisual(9, 4, 5, 'top')));
    assert.ok(ok(triangleVisual(12, 3, 4, 'left', 'mul')));
  });
});
