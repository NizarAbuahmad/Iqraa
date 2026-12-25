import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART_ACTIVITIES, COLOURS, INK, toneHex, type Figure } from '@workspace/curriculum/art';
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
