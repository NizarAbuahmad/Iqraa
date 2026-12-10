import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePoints, type Stroke } from '../whiteboardModel.ts';
import {
  clampMove,
  handleAt,
  hitStrokeIndex,
  moveStroke,
  resizeBox,
  scaleStroke,
  strokeBox,
  MIN_BOX,
  PAGE_H,
} from '../boardTransform.ts';

const S = (points: string, extra: Partial<Stroke> = {}): Stroke => ({ color: '#000', points, ...extra });
const rect = S('0.2,0.1 0.4,0.1 0.4,0.3 0.2,0.3 0.2,0.1');

test('strokeBox is the bounding box of the points, and null for an empty stroke', () => {
  assert.deepEqual(strokeBox(rect), { minX: 0.2, minY: 0.1, maxX: 0.4, maxY: 0.3 });
  assert.equal(strokeBox(S('')), null);
});

test('moveStroke shifts every point and keeps colour and width', () => {
  const m = moveStroke(S('0.2,0.1 0.4,0.3', { color: '#f00', width: 6 }), 0.1, 0.05);
  assert.deepEqual(parsePoints(m.points), [{ x: 0.3, y: 0.15 }, { x: 0.5, y: 0.35 }]);
  assert.equal(m.color, '#f00');
  assert.equal(m.width, 6);
});

test('scaleStroke maps the old box onto the new one', () => {
  const from = { minX: 0.2, minY: 0.1, maxX: 0.4, maxY: 0.3 };
  const to = { minX: 0.2, minY: 0.1, maxX: 0.6, maxY: 0.2 };
  const out = scaleStroke(rect, from, to);
  assert.deepEqual(strokeBox(out), to);
  // A corner stays a corner: the first point was the top-left, so it still is.
  assert.deepEqual(parsePoints(out.points)[0], { x: 0.2, y: 0.1 });
  assert.deepEqual(parsePoints(out.points)[2], { x: 0.6, y: 0.2 });
});

test('scaleStroke keeps a vertical line vertical (zero-width box)', () => {
  const line = S('0.3,0.1 0.3,0.4');
  const from = strokeBox(line)!;
  const out = scaleStroke(line, from, { minX: 0.3, minY: 0.1, maxX: 0.3 + MIN_BOX, maxY: 0.2 });
  const pts = parsePoints(out.points);
  assert.equal(pts[0]!.x, pts[1]!.x);
  assert.equal(pts[1]!.y, 0.2);
});

test('hitStrokeIndex picks the topmost stroke and ignores empty page', () => {
  const under = S('0.2,0.2 0.6,0.2');
  const over = S('0.4,0.1 0.4,0.3');
  assert.equal(hitStrokeIndex([under, over], 0.4, 0.2, 0.01, 0.001), 1);
  assert.equal(hitStrokeIndex([under, over], 0.25, 0.2, 0.01, 0.001), 0);
  assert.equal(hitStrokeIndex([under, over], 0.9, 0.5, 0.01, 0.001), -1);
});

test('resizeBox drags one corner and keeps the opposite one fixed', () => {
  const box = { minX: 0.2, minY: 0.1, maxX: 0.4, maxY: 0.3 };
  assert.deepEqual(resizeBox(box, 'se', 0.5, 0.35), { minX: 0.2, minY: 0.1, maxX: 0.5, maxY: 0.35 });
  assert.deepEqual(resizeBox(box, 'nw', 0.1, 0.05), { minX: 0.1, minY: 0.05, maxX: 0.4, maxY: 0.3 });
});

test('resizeBox never flips or collapses below the minimum', () => {
  const box = { minX: 0.2, minY: 0.1, maxX: 0.4, maxY: 0.3 };
  const r = resizeBox(box, 'se', 0.1, 0.0);
  assert.equal(r.minX, 0.2);
  assert.equal(r.minY, 0.1);
  assert.ok(r.maxX - r.minX >= MIN_BOX - 1e-9);
  assert.ok(r.maxY - r.minY >= MIN_BOX - 1e-9);
});

test('clampMove keeps the box on the page', () => {
  const box = { minX: 0.2, minY: 0.1, maxX: 0.4, maxY: 0.3 };
  assert.deepEqual(clampMove(box, 0.1, 0.1), { dx: 0.1, dy: 0.1 });
  assert.equal(clampMove(box, -5, 0).dx, -0.2);
  assert.equal(clampMove(box, 5, 0).dx, 1 - 0.4);
  assert.equal(clampMove(box, 0, -5).dy, -0.1);
  assert.ok(Math.abs(clampMove(box, 0, 5).dy - (PAGE_H - 0.3)) < 1e-4);
});

test('clampMove does not trap a box already wider than the page', () => {
  const wide = { minX: -0.1, minY: 0.1, maxX: 1.2, maxY: 0.3 };
  const { dx } = clampMove(wide, 0.05, 0);
  assert.ok(Number.isFinite(dx));
});

test('handleAt finds a corner within reach and nothing elsewhere', () => {
  const box = { minX: 0.2, minY: 0.1, maxX: 0.4, maxY: 0.3 };
  assert.equal(handleAt(box, 0.4, 0.3, 0.02), 'se');
  assert.equal(handleAt(box, 0.21, 0.11, 0.02), 'nw');
  assert.equal(handleAt(box, 0.4, 0.1, 0.02), 'ne');
  assert.equal(handleAt(box, 0.2, 0.3, 0.02), 'sw');
  assert.equal(handleAt(box, 0.3, 0.2, 0.02), null);
});
