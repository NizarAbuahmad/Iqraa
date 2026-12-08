import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePoints, type Stroke } from '../whiteboardModel.ts';
import {
  DUPLICATE_OFFSET,
  boxFromPoints,
  boxesIntersect,
  duplicateStrokesAt,
  recolorStrokesAt,
  removeStrokesAt,
  selectionBox,
  strokeBox,
  strokesInBox,
  unionBox,
} from '../boardTransform.ts';

const S = (points: string, color = '#000'): Stroke => ({ color, points, width: 4 });
const a = S('0.2,0.1 0.4,0.3');
const b = S('0.5,0.2 0.6,0.2', '#f00');
const c = S('0.7,0.3 0.8,0.4');

test('removeStrokesAt drops the picked strokes; nothing valid changes nothing', () => {
  assert.deepEqual(removeStrokesAt([a, b], [0]), [b]);
  assert.deepEqual(removeStrokesAt([a, b, c], [2, 0, 0]), [b]);
  const list = [a, b];
  assert.equal(removeStrokesAt(list, [5]), list);
  assert.equal(removeStrokesAt(list, [-1]), list);
  assert.equal(removeStrokesAt(list, []), list);
});

test('recolorStrokesAt recolours the picked strokes and keeps the rest; same colour is no change', () => {
  const out = recolorStrokesAt([a, b, c], [0, 2], '#00f');
  assert.equal(out[0]!.color, '#00f');
  assert.equal(out[0]!.points, a.points);
  assert.equal(out[1], b);
  assert.equal(out[2]!.color, '#00f');
  const list = [a, b];
  assert.equal(recolorStrokesAt(list, [1], '#f00'), list);
  assert.equal(recolorStrokesAt(list, [9], '#f00'), list);
  // One already that colour, one not: it changes.
  assert.notEqual(recolorStrokesAt(list, [0, 1], '#f00'), list);
});

test('duplicateStrokesAt appends nudged copies together, keeps their arrangement, and says where they are', () => {
  const r = duplicateStrokesAt([a, b, c], [0, 2]);
  assert.equal(r.strokes.length, 5);
  assert.deepEqual(r.picked, [3, 4]);
  assert.equal(r.strokes[0], a);
  const was = [strokeBox(a)!, strokeBox(c)!];
  const now = [strokeBox(r.strokes[3]!)!, strokeBox(r.strokes[4]!)!];
  for (let k = 0; k < 2; k++) {
    assert.ok(Math.abs(now[k]!.minX - (was[k]!.minX + DUPLICATE_OFFSET)) < 1e-4);
    assert.ok(Math.abs(now[k]!.minY - (was[k]!.minY + DUPLICATE_OFFSET)) < 1e-4);
  }
  assert.equal(r.strokes[3]!.color, a.color);
  assert.equal(r.strokes[3]!.width, a.width);
});

test('a copy stays on the page: against the right edge it does not leave', () => {
  const edge = S('0.9,0.1 1,0.2');
  const out = duplicateStrokesAt([edge], [0]).strokes;
  for (const p of parsePoints(out[1]!.points)) assert.ok(p.x <= 1 + 1e-9);
});

test('nothing valid picked duplicates nothing', () => {
  const list = [a];
  assert.equal(duplicateStrokesAt(list, [3]).strokes, list);
  assert.equal(duplicateStrokesAt(list, []).strokes, list);
});

test('unionBox and selectionBox hold every picked stroke', () => {
  assert.equal(unionBox([]), null);
  assert.deepEqual(unionBox([{ minX: 0.1, minY: 0.2, maxX: 0.3, maxY: 0.4 }, { minX: 0.2, minY: 0.1, maxX: 0.5, maxY: 0.3 }]), { minX: 0.1, minY: 0.1, maxX: 0.5, maxY: 0.4 });
  assert.deepEqual(selectionBox([a, b, c], [0, 1]), { minX: 0.2, minY: 0.1, maxX: 0.6, maxY: 0.3 });
  assert.equal(selectionBox([a], [4]), null);
});

test('a rubber band picks the strokes it touches, whichever way it was dragged', () => {
  const band = boxFromPoints(0.45, 0.25, 0.3, 0.05);
  assert.deepEqual(band, { minX: 0.3, minY: 0.05, maxX: 0.45, maxY: 0.25 });
  // a spans 0.2-0.4 x 0.1-0.3 (touched); b is at x 0.5-0.6 (not); c (0.7-0.8, 0.3-0.4) is far.
  assert.deepEqual(strokesInBox([a, b, c], band), [0]);
  assert.deepEqual(strokesInBox([a, b, c], boxFromPoints(0, 0, 1, 1)), [0, 1, 2]);
  assert.deepEqual(strokesInBox([a, b, c], boxFromPoints(0.9, 0.9, 0.95, 0.95)), []);
  assert.equal(boxesIntersect({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, { minX: 1, minY: 1, maxX: 2, maxY: 2 }), true);
  assert.equal(boxesIntersect({ minX: 0, minY: 0, maxX: 1, maxY: 1 }, { minX: 1.1, minY: 0, maxX: 2, maxY: 1 }), false);
});
