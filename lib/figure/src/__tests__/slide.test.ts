import assert from 'node:assert/strict';
import { test } from 'node:test';
import { figureAsks, isSlideFigureKind, resolveFigure, slideFigure } from '../index.ts';

const line = (unknown: boolean) => ({
  kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends',
  points: [{ at: 6, show: 'given' }, ...(unknown ? [{ at: 11, show: 'unknown', letter: '?' }] : [{ at: 9, show: 'given' }])],
});
const chart = (hidden: number[], shaded: number[]) => ({ kind: 'hundred-chart', startRow: 4, rows: 2, hidden, shaded });
const triangle = { kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' };
const counters = { kind: 'counters', mode: 'base-ten', tens: 3, ones: 4 };
const graph = { kind: 'function-graph', functions: [{ expr: 'x^2' }], x: [-3, 3] };

test('figureAsks: an unknown point, an empty cell and a fact triangle ask; given points, shading and counters do not', () => {
  assert.equal(figureAsks(resolveFigure(line(true))!), true);
  assert.equal(figureAsks(resolveFigure(line(false))!), false);
  assert.equal(figureAsks(resolveFigure(chart([46], []))!), true);
  assert.equal(figureAsks(resolveFigure(chart([], [45, 55]))!), false);
  assert.equal(figureAsks(resolveFigure(triangle)!), true);
  assert.equal(figureAsks(resolveFigure(counters)!), false);
});

test('a slide that asks takes any of the four kinds, bare or wrapped', () => {
  for (const raw of [line(true), chart([46], []), triangle, counters]) {
    const bare = slideFigure(raw, 'question');
    assert.ok(bare, JSON.stringify(raw));
    assert.deepEqual(slideFigure({ kind: 'figure', figure: raw }, 'question'), bare);
  }
});

test('a slide that teaches refuses a drawing with something left to find, and keeps a complete one', () => {
  assert.equal(slideFigure(line(true), 'teaching'), null);
  assert.equal(slideFigure(chart([46], []), 'teaching'), null);
  assert.equal(slideFigure(triangle, 'teaching'), null);
  assert.ok(slideFigure(line(false), 'teaching'));
  assert.ok(slideFigure(chart([], [45, 55]), 'teaching'));
  assert.ok(slideFigure(counters, 'teaching'));
});

test('a figure the gate refuses, or a kind a slide does not draw, is null in both roles', () => {
  for (const role of ['question', 'teaching'] as const) {
    assert.equal(slideFigure({ ...triangle, top: 10 }, role), null);
    assert.equal(slideFigure(graph, role), null);
    assert.equal(slideFigure({ kind: 'figure', figure: graph }, role), null);
    assert.equal(slideFigure(null, role), null);
    assert.equal(slideFigure('number-line', role), null);
    assert.equal(slideFigure({ kind: 'figure' }, role), null);
  }
  assert.equal(isSlideFigureKind('chart'), false);
  assert.equal(isSlideFigureKind('fact-triangle'), true);
});
