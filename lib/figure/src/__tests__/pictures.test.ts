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
  { kind: 'lines', items: [{ type: 'segment', from: [1, 1], to: [9, 9] }, { type: 'curve', from: [0, 5], to: [10, 5] }, { type: 'point', from: [3, 8] }] },
  { kind: 'counters', mode: 'base-ten', hundreds: 2, tens: 3, ones: 4 },
  { kind: 'counters', mode: 'groups', shape: 'circle', paired: true, groups: [{ n: 11 }] },
  { kind: 'objects', items: [{ icon: '🐘', name: 'فيل' }, { icon: '🐭' }], start: true },
  { kind: 'objects', items: [{ icon: '★', n: 27 }, { icon: '○', n: 3, marked: true }] },
  { kind: 'length', items: [{ size: 8, name: 'قلم' }, { size: 5, icon: '✏️', units: [{ of: 'cube', n: 5 }, { of: 'clip', n: 3 }] }] },
  { kind: 'balance', left: { icon: '⚽' }, right: { cubes: 8 }, tilt: 'left' },
  { kind: 'containers', items: [{ type: 'bottle', w: 1, h: 3 }, { type: 'jug', w: 2, h: 3 }, { type: 'bowl', w: 3, h: 1 }, { type: 'mug', w: 1, h: 1 }] },
  { kind: 'cut', shape: 'square', cols: 2, rows: 2, shaded: [0, 3] },
  { kind: 'cut', shape: 'rectangle', diagonals: 2, shaded: [1] },
  { kind: 'cubes', columns: [{ n: 4 }, { n: 4, extra: 1 }] },
  { kind: 'frames', filled: [8, 5], crossed: [2, 0] },
  { kind: 'bond', whole: 13, parts: [10, null] },
  { kind: 'tens', groups: [{ tens: 5, ones: 8, crossedTens: 2 }, { tens: 1, ones: 0 }], plus: true },
  { kind: 'scene', object: '🐱', ref: 'table', place: 'behind' },
  { kind: 'moves', startRow: 2, rows: 3, from: 34, steps: [1, -10], hidden: [25] },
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
    { kind: 'objects', items: [{ icon: 'a' }] },
    { kind: 'cut', shape: 'square', cols: 2, shaded: [2] },
    { kind: 'frames', filled: [3, 0], crossed: [4, 0] },
    { kind: 'balance', left: {}, right: {}, tilt: 'up' },
  ];
  for (const raw of bad) assert.equal(resolveFigure(raw), null, JSON.stringify(raw));
});

test('both hands show at 12:00: the hour hand is drawn over the minute hand', () => {
  const svg = figureSvg({ kind: 'clock', hour: 12, minute: 0 }, { lang: 'ar' });
  assert.ok(svg.lastIndexOf('stroke="#DC2626"') > svg.lastIndexOf('stroke="#2563EB"'));
});

test('a long cell stays between its own column lines', () => {
  const rows = [['ليس أسود', '3 مثلثات', 'مستطيل وخماسي ودائرة'], ['زوجي', '10 12 14 16 18', '11 13 15 17 19 21']];
  for (const width of [280, 318, 518]) for (const row of rows) {
    const svg = figureSvg({ kind: 'table', head: ['اللون', 'مثلث', 'ليس مثلثا'], rows: [row] }, { lang: 'ar', width, height: 238 });
    const xs = [...svg.matchAll(/<line x1="([^"]+)" y1="[^"]+" x2="\1"/g)].map(m => Number(m[1])).sort((a, b) => a - b);
    assert.ok(xs[0]! >= 0 && xs[3]! <= width);
    for (const [, x, size, s] of svg.matchAll(/<text x="([^"]+)"[^>]*font-size="([^"]+)"[^>]*>([^<]+)</g)) {
      const half = (s!.replace(/[\u2066-\u2069]/g, '').length * Number(size) * 0.5) / 2;
      const k = xs.findIndex((l, i) => l <= Number(x) && Number(x) <= xs[i + 1]!);
      assert.ok(Number(x) - half >= xs[k]! && Number(x) + half <= xs[k + 1]!, `${width}: ${s}`);
    }
  }
  assert.match(figureSvg({ kind: 'table', head: ['أ', 'ب'], rows: [['3 مثلثات', 1]] }, { lang: 'ar' }), /\u20673 مثلثات\u2069/);
});

test('alt text does not state the time, the fraction or the count', () => {
  assert.doesNotMatch(figureAltText(resolveFigure(GOOD[2])!, 'en'), /3|30/);
  assert.doesNotMatch(figureAltText(resolveFigure(GOOD[0])!, 'en'), /[0-9]/);
  assert.doesNotMatch(figureAltText(resolveFigure(GOOD[11])!, 'ar'), /11|١١/);
});

test('lines: segments, rays and lines pass; a line needs two ends and the alt never names the type', () => {
  const good = { kind: 'lines', items: [{ type: 'line', from: [0, 5], to: [10, 5] }, { type: 'ray', from: [5, 5], to: [5, 10] }], right: [5, 5] };
  assert.deepEqual(resolveFigure(good), good);
  assert.ok(figureSvg(resolveFigure(good)!, { lang: 'ar', width: 360, height: 240 }).startsWith('<svg'));
  for (const bad of [
    { kind: 'lines', items: [{ type: 'ray', from: [0, 0] }] },
    { kind: 'lines', items: [{ type: 'point', from: [1, 1], to: [2, 2] }] },
    { kind: 'lines', items: [{ type: 'segment', from: [1, 1], to: [1, 1] }] },
    { kind: 'lines', items: [{ type: 'line', from: [0, 0], to: [11, 0] }] },
  ]) assert.equal(resolveFigure(bad), null);
  assert.ok(!/شعاع|قطعة|مستقيم/.test(figureAltText(resolveFigure(good)!, 'ar')));
});

test('the gate keeps the flags the books need', () => {
  for (const f of [
    { kind: 'table', head: ['a', 'b'], rows: [[1, 2]], ltr: true },
    { kind: 'plane', x: [0, 3], y: [0, 2], bare: true },
    { kind: 'fraction', shape: 'bar', parts: 3, shaded: 2, more: [{ parts: 9, shaded: 6 }] },
    { kind: 'counters', mode: 'groups', shape: 'circle', groups: [{ n: 2 }], icon: '🎈' },
  ]) assert.deepEqual(resolveFigure(f), f);
});
