import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePoints, type Stroke } from '../whiteboardModel.ts';
import { DUPLICATE_OFFSET, duplicateStrokeAt, recolorStrokeAt, removeStrokeAt, strokeBox } from '../boardTransform.ts';

const S = (points: string, color = '#000'): Stroke => ({ color, points, width: 4 });
const a = S('0.2,0.1 0.4,0.3');
const b = S('0.5,0.2 0.6,0.2', '#f00');

test('removeStrokeAt drops one stroke; a bad index changes nothing', () => {
  assert.deepEqual(removeStrokeAt([a, b], 0), [b]);
  const list = [a, b];
  assert.equal(removeStrokeAt(list, 5), list);
  assert.equal(removeStrokeAt(list, -1), list);
});

test('recolorStrokeAt recolours one stroke and keeps the rest; same colour is no change', () => {
  const out = recolorStrokeAt([a, b], 0, '#00f');
  assert.equal(out[0]!.color, '#00f');
  assert.equal(out[0]!.points, a.points);
  assert.equal(out[1], b);
  const list = [a, b];
  assert.equal(recolorStrokeAt(list, 1, '#f00'), list);
  assert.equal(recolorStrokeAt(list, 9, '#f00'), list);
});

test('duplicateStrokeAt appends a nudged copy on top and leaves the original', () => {
  const out = duplicateStrokeAt([a, b], 0);
  assert.equal(out.length, 3);
  assert.equal(out[0], a);
  const was = strokeBox(a)!;
  const now = strokeBox(out[2]!)!;
  assert.ok(Math.abs(now.minX - (was.minX + DUPLICATE_OFFSET)) < 1e-4);
  assert.ok(Math.abs(now.minY - (was.minY + DUPLICATE_OFFSET)) < 1e-4);
  assert.equal(out[2]!.color, a.color);
  assert.equal(out[2]!.width, a.width);
});

test('a copy stays on the page: against the right edge it does not leave', () => {
  const edge = S('0.9,0.1 1,0.2');
  const out = duplicateStrokeAt([edge], 0);
  for (const p of parsePoints(out[1]!.points)) assert.ok(p.x <= 1 + 1e-9);
});

test('a bad index duplicates nothing', () => {
  const list = [a];
  assert.equal(duplicateStrokeAt(list, 3), list);
});
