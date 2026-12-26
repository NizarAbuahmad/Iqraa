import { test } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText, figureSvg, PICTURE_KINDS, resolveFigure } from '../index.ts';

const GOOD = [
  { kind: 'fraction', shape: 'circle', parts: 4, shaded: 1 },
  { kind: 'fraction', shape: 'bar', parts: 3, shaded: 2, wholes: 1 },
  { kind: 'clock', hour: 3, minute: 30 },
  { kind: 'money', items: [1, 5, 25, 100] },
  { kind: 'shapes', items: ['circle', 'square', 'hexagon'], numbered: true },
  { kind: 'solids', items: ['cube', 'cone', 'sphere', 'pyramid', 'prism', 'cylinder'] },
  { kind: 'net', of: 'cube' },
  { kind: 'venn', names: ['أ', 'ب'], a: [1, 2], both: [3], b: null },
  { kind: 'table', head: ['العدد', 'التكرار'], rows: [[1, 3], [2, null]] },
  { kind: 'plane', x: [-5, 5], y: [-5, 5], points: [{ at: [1, 2], label: 'أ' }], shapes: [{ points: [[0, 0], [2, 0], [2, 2]], closed: true }] },
  { kind: 'counters', mode: 'base-ten', hundreds: 2, tens: 3, ones: 4 },
  { kind: 'counters', mode: 'groups', shape: 'circle', paired: true, groups: [{ n: 11 }] },
];

test('every picture passes the gate unchanged and draws in both languages', () => {
  for (const raw of GOOD) {
    const figure = resolveFigure(raw);
    assert.deepEqual(figure, raw);
    for (const lang of ['ar', 'en'] as const) {
      const svg = figureSvg(figure!, { lang, width: 360, height: 240 });
      assert.ok(svg.startsWith('<svg') && !svg.includes('NaN') && !svg.includes('undefined'), `${raw.kind}: ${svg.slice(0, 200)}`);
      assert.ok(figureAltText(figure!, lang).length > 0);
    }
  }
  assert.ok(PICTURE_KINDS.every(k => GOOD.some(g => g.kind === k)), 'every picture kind has a sample');
});

test('bad pictures are refused whole', () => {
  const bad = [
    { kind: 'fraction', shape: 'circle', parts: 4, shaded: 5 },
    { kind: 'clock', hour: 13, minute: 0 },
    { kind: 'money', items: [3] },
    { kind: 'shapes', items: [] },
    { kind: 'table', head: ['<script>'], rows: [[1]] },
    { kind: 'table', head: ['a', 'b'], rows: [[1]] },
    { kind: 'plane', x: [-5, 5], y: [-5, 5], points: [{ at: [9, 0] }] },
    { kind: 'net', of: 'sphere' },
    { kind: 'venn', names: ['a', 'b'], a: [1], both: [1] },
    { kind: 'clock', hour: 1, minute: 0, answer: 1 },
  ];
  for (const raw of bad) assert.equal(resolveFigure(raw), null, JSON.stringify(raw));
});

test('alt text does not state the time, the fraction or the count', () => {
  assert.doesNotMatch(figureAltText(resolveFigure(GOOD[2])!, 'en'), /3|30/);
  assert.doesNotMatch(figureAltText(resolveFigure(GOOD[0])!, 'en'), /[0-9]/);
  assert.doesNotMatch(figureAltText(resolveFigure(GOOD[11])!, 'ar'), /11|١١/);
});
