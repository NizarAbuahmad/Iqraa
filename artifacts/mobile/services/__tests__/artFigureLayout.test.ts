import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART_ACTIVITIES, COLOURS, INK, PAPER, SHADOW, room, street, toneHex, type Figure } from '@workspace/curriculum/art';
import { layoutFigure } from '../art/figureLayout.ts';

const allFigures = (): Figure[] =>
  ART_ACTIVITIES.flatMap(a => (a.kind === 'pick-figure' ? [...a.choices] : a.kind === 'sort' ? [...a.items] : []));

test('every figure in every activity stays inside its box, stroke included', () => {
  for (const f of allFigures()) {
    const { w, h, prims } = layoutFigure(f);
    assert.ok(prims.length >= 1);
    for (const p of prims) {
      const [x0, y0, x1, y1] = p.bbox;
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= w && y1 <= h, `${JSON.stringify(f)} paints outside ${w}×${h}: ${p.bbox.join(',')}`);
    }
  }
});

test('a figure is drawn in its named colour with the ink outline', () => {
  const red = layoutFigure({ kind: 'shape', token: { shape: 'circle', size: 2, colour: 'red' } }).prims[0]!;
  assert.equal(red.fill, COLOURS.red);
  assert.equal(red.stroke, INK);
  assert.equal(layoutFigure({ kind: 'swatch', colour: 'blue', tone: 4 }).prims[0]!.fill, toneHex('blue', 4));
});

test('weights, dots and orientation come through to the drawing', () => {
  const thin = layoutFigure({ kind: 'stroke', style: 'straight', weight: 1, orientation: 'horizontal' }).prims[0]!;
  const thick = layoutFigure({ kind: 'stroke', style: 'straight', weight: 3, orientation: 'horizontal' }).prims[0]!;
  assert.ok(thick.strokeWidth > thin.strokeWidth * 2);
  assert.ok(layoutFigure({ kind: 'stroke', style: 'dotted', weight: 2, orientation: 'horizontal' }).prims[0]!.dash);
  assert.equal(thin.dash, undefined);
  const h = layoutFigure({ kind: 'stroke', style: 'straight', weight: 2, orientation: 'horizontal' }).prims[0]!.bbox;
  const v = layoutFigure({ kind: 'stroke', style: 'straight', weight: 2, orientation: 'vertical' }).prims[0]!.bbox;
  assert.ok(h[2] - h[0] > h[3] - h[1] && v[3] - v[1] > v[2] - v[0], 'horizontal is wide, vertical is tall');
});

test('nearer objects are drawn larger and lower than farther ones', () => {
  const near = layoutFigure({ kind: 'scene', token: { shape: 'circle', size: 3, colour: 'red' }, y: 0.85 }).prims[1]!.bbox;
  const far = layoutFigure({ kind: 'scene', token: { shape: 'circle', size: 1, colour: 'red' }, y: 0.25 }).prims[1]!.bbox;
  assert.ok(near[2] - near[0] > far[2] - far[0]);
  assert.ok(near[3] > far[3]);
});

test('a symmetric outline is drawn symmetric about the middle of its box', () => {
  const box = layoutFigure({ kind: 'poly', points: [[-0.8, 0.8], [0, -0.9], [0.8, 0.8]], colour: 'red' }).prims[0]!.bbox;
  assert.equal(Math.round((box[0] + box[2]) / 2), 50);
});

const tokenOf = (shape: 'circle' | 'square' | 'triangle' | 'rectangle', size: 1 | 2 | 3, colour: 'red' | 'blue' | 'green' | 'yellow') => ({ shape, size, colour }) as const;
const SAMPLES: Figure[] = [
  { kind: 'radial', copies: [0, 60, 120, 180, 240, 300].map((angle) => ({ token: tokenOf('square', 3, 'red'), angle })) },
  { kind: 'radial', copies: [0, 45, 90, 135, 180, 225, 270, 315].map((angle) => ({ token: tokenOf('circle', 3, 'blue'), angle })) },
  { kind: 'road', converge: true },
  { kind: 'road', converge: false },
  { kind: 'strip', swatches: [{ colour: 'blue', tone: 0 }, { colour: 'blue', tone: 2 }, { colour: 'blue', tone: 4 }, { colour: 'red', tone: 2 }] },
  ...(['left', 'right'] as const).flatMap((light) => ([1, 2, 3] as const).flatMap((height) => (['circle', 'square', 'triangle', 'rectangle'] as const).map((shape): Figure => ({
    kind: 'shadow', token: tokenOf(shape, 2, 'green'), light, height, shadowSide: light === 'left' ? 'right' : 'left',
  })))),
  ...([1, 2, 3] as const).map((spacing): Figure => ({ kind: 'hatch', directions: [0, 45, 90, 135], spacing })),
  { kind: 'hatch', directions: [45], spacing: 1 },
  { kind: 'space', points: [[-0.8, 0.8], [0, -0.9], [0.8, 0.8]], colour: 'blue', filled: 'shape' },
  { kind: 'space', points: [[-0.8, 0.8], [0, -0.9], [0.8, 0.8]], colour: 'blue', filled: 'around' },
  { kind: 'pair', a: 'red', b: 'green' },
  { kind: 'rect', w: 10, h: 10 },
  { kind: 'rect', w: 1, h: 1 },
  { kind: 'rect', w: 10, h: 2 },
  room([0, -0.1]), room([-0.5, -0.1], 'skew'), room([0.5, 0.2], 'parallel'),
  street([0.45, 0.2], 'high'), street([-0.5, -0.1]), street([0, 0.2], 'parallel'),
];

test('a perspective figure draws its horizon dashed and thin, then its outline and its edges', () => {
  for (const f of [room([0, -0.1]), street([0.45, 0.2], 'high')]) {
    if (f.kind !== 'persp') throw new Error('not a perspective figure');
    const { prims } = layoutFigure(f);
    assert.equal(prims.length, 1 + f.outline.length + f.edges.length);
    const [h, ...rest] = prims;
    assert.ok(h!.dash, 'the horizon is dashed');
    assert.ok(rest.every((p) => !p.dash && p.strokeWidth > h!.strokeWidth), 'the horizon is thinner than every edge');
    const y = 50 + 44 * f.horizon;
    assert.ok(h!.bbox[1] <= y && y <= h!.bbox[3] && h!.bbox[3] - h!.bbox[1] <= 2.01, `horizon drawn at ${y}: ${h!.bbox.join(',')}`);
  }
});

test('every new figure kind stays inside its box, stroke included', () => {
  for (const f of SAMPLES) {
    const { w, h, prims } = layoutFigure(f);
    assert.ok(prims.length >= 1, JSON.stringify(f));
    for (const p of prims) {
      const [x0, y0, x1, y1] = p.bbox;
      assert.ok(x0 >= 0 && y0 >= 0 && x1 <= w && y1 <= h, `${JSON.stringify(f)} paints outside ${w}×${h}: ${p.bbox.join(',')}`);
    }
  }
});

test('a road that converges draws lines that meet; parallel ones do not', () => {
  const lines = (converge: boolean) => layoutFigure({ kind: 'road', converge }).prims.filter((p) => p.strokeWidth > 3);
  const ends = (d: string) => d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const [a, b] = lines(true).map((p) => ends(p.d));
  assert.deepEqual([a![2], a![3]], [b![2], b![3]], 'both lines end at the same point');
  const [c, d] = lines(false).map((p) => ends(p.d));
  assert.notEqual(c![2], d![2], 'parallel lines end at different x');
  assert.equal(c![0], c![2], 'a parallel line is straight up');
});

test('a lower light draws a longer shadow, on the side the figure names', () => {
  const widthOf = (height: 1 | 2 | 3, side: 'left' | 'right') => {
    const prims = layoutFigure({ kind: 'shadow', token: tokenOf('circle', 2, 'red'), light: side === 'right' ? 'left' : 'right', height, shadowSide: side }).prims;
    const grey = prims.find((p) => p.fill === SHADOW)!;
    return { w: grey.bbox[2] - grey.bbox[0], left: grey.bbox[0], right: grey.bbox[2] };
  };
  assert.ok(widthOf(1, 'right').w > widthOf(2, 'right').w && widthOf(2, 'right').w > widthOf(3, 'right').w);
  assert.ok(widthOf(2, 'right').right > 50 && widthOf(2, 'left').left < 50, 'the shadow falls to the named side of the object');
});

test('a patch with more directions or tighter spacing draws more line', () => {
  const length = (f: Figure) => layoutFigure(f).prims.find((p) => p.fill === 'none')!.d.split('M').length - 1;
  const h = (spacing: 1 | 2 | 3, ...directions: Array<0 | 45 | 90 | 135>): Figure => ({ kind: 'hatch', directions, spacing });
  assert.ok(length(h(2, 0, 90)) > length(h(2, 0)));
  assert.ok(length(h(1, 45)) > length(h(3, 45)));
  assert.ok(length(h(2, 135)) > 3 && length(h(2, 45)) > 3, 'diagonals are clipped into the patch but not lost');
});

test('the positive-space picture colours the shape, the negative-space picture colours the frame', () => {
  const pts = [[-0.8, 0.8], [0, -0.9], [0.8, 0.8]] as const;
  const shape = layoutFigure({ kind: 'space', points: pts, colour: 'blue', filled: 'shape' }).prims;
  const around = layoutFigure({ kind: 'space', points: pts, colour: 'blue', filled: 'around' }).prims;
  assert.equal(shape[0]!.fill, PAPER); assert.equal(shape[1]!.fill, COLOURS.blue);
  assert.equal(around[0]!.fill, COLOURS.blue); assert.equal(around[1]!.fill, PAPER);
});

test('a pair is two swatches in their colours; a rectangle keeps its ratio at eight points per unit', () => {
  const pair = layoutFigure({ kind: 'pair', a: 'red', b: 'green' }).prims;
  assert.deepEqual(pair.map((p) => p.fill), [COLOURS.red, COLOURS.green]);
  const box = layoutFigure({ kind: 'rect', w: 4, h: 2 }).prims[0]!.bbox;
  const big = layoutFigure({ kind: 'rect', w: 8, h: 4 }).prims[0]!.bbox;
  assert.ok(Math.abs((box[2] - box[0] - 3) / (box[3] - box[1] - 3) - 2) < 1e-9, '4 x 2 is twice as wide as tall');
  assert.ok(big[2] - big[0] > (box[2] - box[0]) * 1.9, 'the bigger copy is drawn bigger, so scaling is visible');
});
