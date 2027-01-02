import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { graphMarksIntersection } from '../graphIntersection.ts';
import { resolveFigure } from '../gate.ts';

const two = (points?: unknown) => ({
  kind: 'function-graph',
  functions: [{ expr: 'x - 1', label: 'f' }, { expr: '-2*x + 5', label: 'g' }],
  x: [-2, 6],
  ...(points ? { points } : {}),
});

describe('graphMarksIntersection: a system question must not print its own answer', () => {
  it('is true when a labelled point sits where two drawn lines meet (x = 2)', () => {
    const f = resolveFigure(two([{ at: 2, label: 'P' }]));
    assert.ok(f);
    assert.equal(graphMarksIntersection(f), true);
  });

  it('is true whichever of the two lines carries the point', () => {
    const f = resolveFigure(two([{ at: 2, label: 'P', on: 1 }]));
    assert.ok(f);
    assert.equal(graphMarksIntersection(f), true);
  });

  it('is false for a point elsewhere on a line, so a given point is still allowed', () => {
    const f = resolveFigure(two([{ at: 0, label: 'A' }]));
    assert.ok(f);
    assert.equal(graphMarksIntersection(f), false);
  });

  it('is false with no points, with one function, and for a vectors figure', () => {
    assert.equal(graphMarksIntersection(resolveFigure(two())!), false);
    const one = resolveFigure({ kind: 'function-graph', functions: [{ expr: 'x^2', label: 'f' }], x: [-2, 2], points: [{ at: 1, label: 'A' }] });
    assert.equal(graphMarksIntersection(one!), false);
    const v = resolveFigure({ kind: 'vectors', vectors: [{ from: [0, 0], to: [3, 2], label: 'u' }] });
    assert.equal(graphMarksIntersection(v!), false);
  });

  it('judges a curve against a line too (the Grade 10 line-and-parabola systems)', () => {
    const f = resolveFigure({
      kind: 'function-graph',
      functions: [{ expr: 'x^2', label: 'f' }, { expr: 'x + 2', label: 'g' }],
      x: [-3, 3],
      points: [{ at: 2, label: 'P' }],
    });
    assert.ok(f);
    assert.equal(graphMarksIntersection(f), true);
  });
});
