import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alignInk, distributeInk, textBox, pickBox, type Ink, type Pick } from '../boardInk.ts';
import { strokeBox } from '../boardTransform.ts';
import type { Stroke, TextItem } from '../whiteboardModel.ts';

const S = (points: string): Stroke => ({ color: '#000', width: 4, points });
const T = (x: number, y: number): TextItem => ({ x, y, size: 40, color: '#000', rtl: false, text: 'abc' });

// Three boxes of different sizes, scattered.
const ink: Ink = {
  strokes: [S('0.10,0.10 0.20,0.15'), S('0.40,0.20 0.45,0.40'), S('0.70,0.05 0.90,0.12')],
  texts: [],
};
const all: Pick = { strokes: [0, 1, 2], texts: [] };
const box = (i: Ink, n: number) => strokeBox(i.strokes[n]!)!;

test('align left/right/centre lands every edge on the group box; the group box does not move', () => {
  const g = pickBox(ink, all)!;
  const l = alignInk(ink, all, 'left');
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(box(l, i).minX - g.minX) < 1e-4);
  const r = alignInk(ink, all, 'right');
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(box(r, i).maxX - g.maxX) < 1e-4);
  const c = alignInk(ink, all, 'centerX');
  const mid = (g.minX + g.maxX) / 2;
  for (let i = 0; i < 3; i++) assert.ok(Math.abs((box(c, i).minX + box(c, i).maxX) / 2 - mid) < 1e-4);
  for (const out of [l, r, c]) {
    const after = pickBox(out, all)!;
    assert.ok(after.minX >= g.minX - 1e-4 && after.maxX <= g.maxX + 1e-4);
  }
});

test('align top/middle/bottom works the same way on y', () => {
  const g = pickBox(ink, all)!;
  const t = alignInk(ink, all, 'top');
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(box(t, i).minY - g.minY) < 1e-4);
  const b = alignInk(ink, all, 'bottom');
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(box(b, i).maxY - g.maxY) < 1e-4);
  const m = alignInk(ink, all, 'middle');
  for (let i = 0; i < 3; i++) assert.ok(Math.abs((box(m, i).minY + box(m, i).maxY) / 2 - (g.minY + g.maxY) / 2) < 1e-4);
});

test('align leaves what is not picked alone, and does nothing to one thing or to things already lined up', () => {
  const two: Pick = { strokes: [0, 1], texts: [] };
  const out = alignInk(ink, two, 'left');
  assert.equal(out.strokes[2], ink.strokes[2]);
  assert.equal(alignInk(ink, { strokes: [0], texts: [] }, 'left'), ink);
  assert.equal(alignInk(ink, { strokes: [], texts: [] }, 'left'), ink);
  assert.equal(alignInk(out, two, 'left'), out);
  assert.equal(alignInk(ink, { strokes: [9], texts: [] }, 'top'), ink);
});

test('align works on texts and strokes together', () => {
  const mixed: Ink = { strokes: [S('0.10,0.10 0.20,0.20')], texts: [T(640, 300)] };
  const out = alignInk(mixed, { strokes: [0], texts: [0] }, 'top');
  const g = pickBox(mixed, { strokes: [0], texts: [0] })!;
  assert.ok(Math.abs(box(out, 0).minY - g.minY) < 1e-4);
  assert.ok(Math.abs(textBox(out.texts[0]!).minY - g.minY) < 0.001);
});

test('distribute spaces equal gaps, keeps the outer edges and the order', () => {
  const out = distributeInk(ink, all, 'h');
  const bs = [0, 1, 2].map(i => box(out, i));
  const g = pickBox(ink, all)!;
  assert.ok(Math.abs(bs[0]!.minX - g.minX) < 1e-4);
  assert.ok(Math.abs(bs[2]!.maxX - g.maxX) < 1e-4);
  const gap1 = bs[1]!.minX - bs[0]!.maxX;
  const gap2 = bs[2]!.minX - bs[1]!.maxX;
  assert.ok(Math.abs(gap1 - gap2) < 1e-4);
  // y is untouched.
  for (let i = 0; i < 3; i++) assert.equal(box(out, i).minY, box(ink, i).minY);
});

test('distribute vertically, in centre order even when the list order differs', () => {
  const shuffled: Ink = { strokes: [ink.strokes[2]!, ink.strokes[0]!, ink.strokes[1]!], texts: [] };
  const out = distributeInk(shuffled, all, 'v');
  const ys = [0, 1, 2].map(i => box(out, i)).sort((a, b) => a.minY - b.minY);
  assert.ok(Math.abs((ys[1]!.minY - ys[0]!.maxY) - (ys[2]!.minY - ys[1]!.maxY)) < 1e-4);
});

test('distribute needs three; two, or already even, change nothing', () => {
  assert.equal(distributeInk(ink, { strokes: [0, 1], texts: [] }, 'h'), ink);
  const once = distributeInk(ink, all, 'h');
  assert.equal(distributeInk(once, all, 'h'), once);
});

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('wiring: the bar offers align (2+) and distribute (3+), the canvas handle and the board connect them, hold-to-snap uses the recognizer', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const read = (p: string) => readFileSync(join(here, p), 'utf8');
  const bar = read('../../components/classroom/SelectionBar.tsx');
  assert.match(bar, /count >= 2/);
  assert.match(bar, /count >= 3/);
  assert.match(bar, /ALIGN_MODES\.map/);
  const pen = read('../../components/classroom/PenLayer.tsx');
  assert.match(pen, /align: mode =>/);
  assert.match(pen, /distribute: axis =>/);
  assert.match(pen, /recognizeShape\(d\.points\)/);
  assert.match(pen, /clearHold\(\);\n\s+snappedFixed\.current = false;/);
  const board = read('../../app/ai-tools/whiteboard.tsx');
  assert.match(board, /penRef\.current\?\.align\(m\)/);
  assert.match(board, /penRef\.current\?\.distribute\(a\)/);
});
