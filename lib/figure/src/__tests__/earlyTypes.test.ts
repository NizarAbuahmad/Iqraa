import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isEarlyFigure } from '../early.ts';
import type { Figure } from '../types.ts';

describe('isEarlyFigure', () => {
  it('tells the four new kinds from graphs and vectors', () => {
    const line: Figure = { kind: 'number-line', from: 0, to: 10, step: 1 };
    const graph: Figure = { kind: 'function-graph', functions: [{ expr: 'x' }], x: [-1, 1] };
    assert.equal(isEarlyFigure(line), true);
    assert.equal(isEarlyFigure(graph), false);
  });
});
