import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_PICK,
  duplicateInk,
  hitInk,
  inkInBox,
  moveInk,
  pickBox,
  pickedHit,
  recolorInk,
  removeInk,
  scaleInk,
  textBox,
  validPick,
  type Ink,
} from '../boardInk.ts';
import { CANVAS_W, MAX_TEXTS_PER_PAGE, makeText, type Stroke, type TextItem } from '../whiteboardModel.ts';

const S = (points: string, color = '#d00'): Stroke => ({ color, points, width: 4 });
const T = (x: number, y: number, text = 'abc', size = 40, color = '#00d'): TextItem => makeText(x, y, text, color, size)!;

// one stroke at the top left, one text beside it, one text far away
const ink = (): Ink => ({ strokes: [S('0.1,0.1 0.2,0.2')], texts: [T(300, 100), T(1000, 600)] });

test('a text has a box from its estimated size, hanging from its right edge when Arabic', () => {
  const b = textBox(T(100, 50, 'abcd', 40));
  assert.ok(Math.abs(b.minX - 100 / CANVAS_W) < 1e-4 && b.maxX > b.minX && b.maxY > b.minY);
  const ar = textBox(T(500, 50, 'سلام', 40));
  assert.ok(Math.abs(ar.maxX - 500 / CANVAS_W) < 1e-4);
  assert.ok(ar.minX < ar.maxX);
});

test('a band picks the strokes and the texts it touches, and no others', () => {
  const p = inkInBox(ink(), { minX: 0, minY: 0, maxX: 0.4, maxY: 0.3 });
  assert.deepEqual(p, { strokes: [0], texts: [0] });
  assert.deepEqual(inkInBox(ink(), { minX: 0.9, minY: 0.9, maxX: 0.95, maxY: 0.95 }), { strokes: [], texts: [] });
});

test('a touch picks a text before the stroke under it, and nothing on empty page', () => {
  const i: Ink = { strokes: [S('0.2,0.1 0.4,0.1')], texts: [T(300, 100)] };
  assert.deepEqual(hitInk(i, 0.25, 0.1, 0.005, 0.001), { strokes: [], texts: [0] });
  assert.deepEqual(hitInk(i, 0.21, 0.1, 0.005, 0.001), { strokes: [0], texts: [] });
  assert.equal(hitInk(i, 0.8, 0.5, 0.005, 0.001), null);
});

test('pickedHit is true only for a touch on something that is picked', () => {
  const i = ink();
  assert.equal(pickedHit(i, { strokes: [0], texts: [] }, 0.15, 0.15, 0.005, 0.001), true);
  assert.equal(pickedHit(i, { strokes: [], texts: [0] }, 0.15, 0.15, 0.005, 0.001), false);
});

test('the pick box covers strokes and texts together; a stale index is skipped', () => {
  const i = ink();
  const b = pickBox(i, { strokes: [0], texts: [0] })!;
  assert.ok(b.minX === 0.1 && b.maxX >= textBox(i.texts[0]!).maxX);
  assert.equal(pickBox(i, NO_PICK), null);
  assert.deepEqual(validPick(i, { strokes: [0, 5], texts: [1, 1, 9] }), { strokes: [0], texts: [1] });
});

test('moving moves the picked strokes and texts by the same distance and leaves the rest', () => {
  const i = ink();
  const m = moveInk(i, { strokes: [0], texts: [0] }, 0.1, 0.05);
  assert.equal(m.texts[0]!.x, Math.round((300 + 0.1 * CANVAS_W) * 10) / 10);
  assert.equal(m.texts[0]!.y, Math.round((100 + 0.05 * CANVAS_W) * 10) / 10);
  assert.equal(m.texts[1], i.texts[1]);
  assert.notEqual(m.strokes[0], i.strokes[0]);
});

test('resizing stretches strokes and scales a text with the smaller factor, anchored at its near corner', () => {
  const i: Ink = { strokes: [S('0.1,0.1 0.2,0.2')], texts: [T(128, 128, 'abc', 40)] };
  const pick = { strokes: [0], texts: [0] };
  const from = pickBox(i, pick)!;
  const to = { ...from, maxX: from.minX + (from.maxX - from.minX) * 2, maxY: from.minY + (from.maxY - from.minY) * 2 };
  const r = scaleInk(i, pick, from, to);
  assert.equal(r.texts[0]!.size, 80);
  assert.equal(r.texts[0]!.x, 128);
  // a squeeze keeps the text inside: the smaller factor wins
  const wide = scaleInk(i, pick, from, { ...from, maxX: from.minX + (from.maxX - from.minX) * 3 });
  assert.ok(wide.texts[0]!.size <= 40 * 3);
});

test('recolouring changes strokes and texts; the same colour everywhere is no change', () => {
  const i = ink();
  const all = { strokes: [0], texts: [0, 1] };
  const r = recolorInk(i, all, '#0a0');
  assert.ok(r.strokes[0]!.color === '#0a0' && r.texts.every(t => t.color === '#0a0'));
  assert.equal(recolorInk(r, all, '#0a0'), r);
  assert.equal(recolorInk(i, NO_PICK, '#0a0'), i);
});

test('removing takes the picked strokes and texts out, together', () => {
  const i = ink();
  const r = removeInk(i, { strokes: [0], texts: [1] });
  assert.equal(r.strokes.length, 0);
  assert.deepEqual(r.texts, [i.texts[0]]);
  assert.equal(removeInk(i, NO_PICK), i);
});

test('duplicating appends nudged copies of both kinds and picks them', () => {
  const i = ink();
  const d = duplicateInk(i, { strokes: [0], texts: [0] });
  assert.equal(d.ink.strokes.length, 2);
  assert.equal(d.ink.texts.length, 3);
  assert.deepEqual(d.pick, { strokes: [1], texts: [2] });
  assert.ok(d.ink.texts[2]!.x > i.texts[0]!.x && d.ink.texts[2]!.text === i.texts[0]!.text);
  assert.equal(duplicateInk(i, NO_PICK).ink, i);
});

test('a page already holding the most texts still copies the strokes, and no text past the limit', () => {
  const full: Ink = { strokes: [S('0.1,0.1 0.2,0.2')], texts: Array.from({ length: MAX_TEXTS_PER_PAGE }, () => T(10, 10)) };
  const d = duplicateInk(full, { strokes: [0], texts: [0] });
  assert.equal(d.ink.strokes.length, 2);
  assert.equal(d.ink.texts.length, MAX_TEXTS_PER_PAGE);
  assert.deepEqual(d.pick, { strokes: [1], texts: [] });
});
