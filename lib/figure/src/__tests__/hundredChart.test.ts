import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIGURE_LIMITS, figureAnswerAgrees, figureLeaksAnswer, hundredChartAnswerAgrees, hundredChartLeaksAnswer,
  resolveFigure, resolveHundredChart, type HundredChartFigure,
} from '../index.ts';

const rs = (v: unknown) => resolveFigure(v);
const chart = (over: Record<string, unknown> = {}) => ({ kind: 'hundred-chart', startRow: 4, rows: 2, hidden: [46], shaded: [], ...over });
const fig = (raw: unknown): HundredChartFigure => {
  const f = resolveHundredChart(raw as Record<string, unknown>);
  assert.ok(f, JSON.stringify(raw));
  return f;
};

describe('resolveHundredChart: accepts', () => {
  it('a window with one blank cell resolves to itself, through its own gate and through resolveFigure', () => {
    const f = chart();
    assert.deepEqual(resolveHundredChart(f), f);
    assert.deepEqual(resolveFigure(f), f);
  });
  it('takes the whole chart, a one-row window, and a window at either end', () => {
    for (const f of [chart({ startRow: 0, rows: 10, hidden: [57] }), chart({ startRow: 9, rows: 1, hidden: [95] }), chart({ startRow: 0, rows: 1, hidden: [1] })]) {
      assert.deepEqual(rs(f), f);
    }
  });
  it('takes shaded cells with a blank one (a pattern to continue) and shaded cells alone', () => {
    assert.deepEqual(rs(chart({ shaded: [41, 51, 56], hidden: [46] })), chart({ shaded: [41, 51, 56], hidden: [46] }));
    assert.deepEqual(rs(chart({ shaded: [41, 42], hidden: [] })), chart({ shaded: [41, 42], hidden: [] }));
  });
  it('writes the lists in ascending order whatever order they came in', () => {
    const f = fig(chart({ hidden: [58, 41, 49], shaded: [60, 52] }));
    assert.deepEqual(f.hidden, [41, 49, 58]);
    assert.deepEqual(f.shaded, [52, 60]);
  });
  it('is rebuilt: the output holds the four data fields and the kind, nothing else', () => {
    assert.deepEqual(Object.keys(fig(chart())).sort(), ['hidden', 'kind', 'rows', 'shaded', 'startRow']);
  });
  it('takes the most blank and shaded cells the limits allow', () => {
    const hidden = Array.from({ length: FIGURE_LIMITS.hundredMaxHidden }, (_, i) => 41 + i);
    const shaded = Array.from({ length: FIGURE_LIMITS.hundredMaxShaded }, (_, i) => 61 + i);
    assert.ok(rs(chart({ startRow: 4, rows: 5, hidden, shaded })));
  });
});

describe('resolveHundredChart: refuses whole, never repairs', () => {
  const bad: [string, unknown][] = [
    ['an unknown key', chart({ answer: 46 })],
    ['a misspelt key', { kind: 'hundred-chart', startRow: 4, rows: 2, hiden: [46], shaded: [] }],
    ['a missing hidden list', { kind: 'hundred-chart', startRow: 4, rows: 2, shaded: [41] }],
    ['a missing shaded list', { kind: 'hundred-chart', startRow: 4, rows: 2, hidden: [46] }],
    ['nothing hidden and nothing shaded (a bare chart asks nothing)', chart({ hidden: [], shaded: [] })],
    ['a negative start row', chart({ startRow: -1 })],
    ['a start row of 10', chart({ startRow: 10, rows: 1, hidden: [101] })],
    ['zero rows', chart({ rows: 0 })],
    ['a window past row 10', chart({ startRow: 9, rows: 2, hidden: [95] })],
    ['a fractional row count', chart({ rows: 1.5 })],
    ['a string row count', chart({ rows: '2' })],
    ['a hidden cell outside the window', chart({ hidden: [30] })],
    ['a hidden cell of 0', chart({ startRow: 0, rows: 1, hidden: [0] })],
    ['a hidden cell past 100', chart({ startRow: 9, rows: 1, hidden: [101] })],
    ['a repeated hidden cell', chart({ hidden: [46, 46] })],
    ['a shaded cell outside the window', chart({ shaded: [20] })],
    ['a repeated shaded cell', chart({ shaded: [41, 41] })],
    ['a cell both hidden and shaded', chart({ hidden: [46], shaded: [46] })],
    ['a non-integer cell', chart({ hidden: [46.5] })],
    ['a numeric string as a cell', chart({ hidden: ['46'] })],
    ['negative zero as a cell', chart({ startRow: 0, rows: 1, hidden: [-0] })],
    ['too many hidden cells', chart({ startRow: 0, rows: 10, hidden: Array.from({ length: FIGURE_LIMITS.hundredMaxHidden + 1 }, (_, i) => 1 + i) })],
    ['too many shaded cells', chart({ startRow: 0, rows: 10, hidden: [100], shaded: Array.from({ length: FIGURE_LIMITS.hundredMaxShaded + 1 }, (_, i) => 1 + i) })],
    ['a hidden list that is not a list', chart({ hidden: 46 })],
    ['null', null],
  ];
  for (const [name, raw] of bad) {
    it(name, () => assert.equal(rs(raw), null));
  }
  it('does not touch its input', () => {
    const raw = chart({ hidden: [58, 41] });
    const before = JSON.stringify(raw);
    resolveFigure(raw);
    assert.equal(JSON.stringify(raw), before);
  });
});

describe('hundredChartAnswerAgrees', () => {
  const f = fig(chart({ startRow: 4, rows: 2, hidden: [46], shaded: [41, 51, 56] }));
  it('accepts a blank cell, a shaded cell, and each count', () => {
    for (const a of ['46', '41', '51', '56', '1', '3']) assert.equal(hundredChartAnswerAgrees(f, a), true, a);
  });
  it('accepts a neighbour of a blank or shaded cell (one more, one less, ten more, ten less)', () => {
    for (const a of ['47', '45', '36', '40', '42', '31', '52', '61']) assert.equal(hundredChartAnswerAgrees(f, a), true, a);
  });
  it('refuses a number nothing in the figure determines', () => {
    for (const a of ['7', '99', '48', '70']) assert.equal(hundredChartAnswerAgrees(f, a), false, a);
  });
  it('reads Arabic-Indic digits', () => assert.equal(hundredChartAnswerAgrees(f, '٤٦'), true));
  it('cannot judge words, so lets them pass', () => assert.equal(hundredChartAnswerAgrees(f, 'ستة وأربعون'), true));
  it('is the same answer through figureAnswerAgrees', () => {
    assert.equal(figureAnswerAgrees(f, '46'), true);
    assert.equal(figureAnswerAgrees(f, '99'), false);
  });
});

describe('hundredChartLeaksAnswer', () => {
  it('flags a key that is a number the chart already prints', () => {
    const f = fig(chart({ hidden: [46] }));
    assert.equal(hundredChartLeaksAnswer(f, '47'), true);
    assert.equal(figureLeaksAnswer(f, '47'), true);
  });
  it('does not flag the blank cell, a count, or a number off the window', () => {
    const f = fig(chart({ hidden: [46, 47] }));
    assert.equal(hundredChartLeaksAnswer(f, '46'), false);
    assert.equal(hundredChartLeaksAnswer(f, '2'), false);
    assert.equal(hundredChartLeaksAnswer(f, '99'), false);
  });
  it('cannot flag words', () => assert.equal(hundredChartLeaksAnswer(fig(chart()), 'ستة وأربعون'), false));
  it('flags nothing when nothing is blank (a shaded-only chart asks about what is printed)', () => {
    const f = fig(chart({ hidden: [], shaded: [41, 42] }));
    assert.equal(hundredChartLeaksAnswer(f, '43'), false);
  });
});
