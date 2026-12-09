import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recognizeShape } from '../boardSnap.ts';

/** A repeatable wobble in [-1, 1], so a "hand-drawn" test shape is the same every run. */
const wobble = (() => {
  let s = 12345;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return (s / 0x7fffffff) * 2 - 1;
  };
})();

const str = (pts: { x: number; y: number }[]) => pts.map(p => `${p.x.toFixed(4)},${p.y.toFixed(4)}`).join(' ');

/** Points every ~0.01 along a polyline, each nudged by up to `jitter`. */
function along(corners: { x: number; y: number }[], jitter: number) {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < corners.length - 1; i++) {
    const a = corners[i]!;
    const b = corners[i + 1]!;
    const n = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 0.01));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push({ x: a.x + (b.x - a.x) * t + wobble() * jitter, y: a.y + (b.y - a.y) * t + wobble() * jitter });
    }
  }
  out.push({ ...corners[corners.length - 1]! });
  return out;
}

function circle(cx: number, cy: number, rx: number, ry: number, jitter: number, turns = 1.02) {
  const out: { x: number; y: number }[] = [];
  const n = 60;
  for (let i = 0; i <= n * turns; i++) {
    const t = (i / n) * 2 * Math.PI;
    out.push({ x: cx + rx * Math.cos(t) + wobble() * jitter, y: cy + ry * Math.sin(t) + wobble() * jitter });
  }
  return out;
}

test('a wobbly straight stroke becomes a line between its ends', () => {
  const s = recognizeShape(str(along([{ x: 0.1, y: 0.1 }, { x: 0.6, y: 0.25 }], 0.002)));
  assert.equal(s?.kind, 'line');
  assert.ok(Math.abs(s!.a.x - 0.1) < 0.01 && Math.abs(s!.b.x - 0.6) < 0.01);
});

test('a bowed stroke and an L are not lines', () => {
  const arc = circle(0.3, 0.3, 0.2, 0.2, 0).filter((_, i) => i < 22);
  assert.equal(recognizeShape(str(arc)), null);
  assert.equal(recognizeShape(str(along([{ x: 0.1, y: 0.1 }, { x: 0.1, y: 0.4 }, { x: 0.4, y: 0.4 }], 0.001))), null);
});

test('a hand-drawn circle and an oval become an ellipse over their box', () => {
  const c = recognizeShape(str(circle(0.4, 0.3, 0.1, 0.1, 0.004)));
  assert.equal(c?.kind, 'ellipse');
  assert.ok(Math.abs(c!.a.x - 0.3) < 0.015 && Math.abs(c!.b.x - 0.5) < 0.015);
  const o = recognizeShape(str(circle(0.5, 0.3, 0.2, 0.08, 0.003)));
  assert.equal(o?.kind, 'ellipse');
});

test('a hand-drawn box becomes a rectangle, with corners a little rounded or a little off', () => {
  const box = along([{ x: 0.2, y: 0.1 }, { x: 0.5, y: 0.11 }, { x: 0.49, y: 0.3 }, { x: 0.21, y: 0.3 }, { x: 0.2, y: 0.1 }], 0.003);
  const s = recognizeShape(str(box));
  assert.equal(s?.kind, 'rect');
  assert.ok(Math.abs(s!.a.x - 0.2) < 0.02 && Math.abs(s!.b.y - 0.3) < 0.02);
});

test('a square is a rectangle, not a circle', () => {
  const sq = along([{ x: 0.2, y: 0.1 }, { x: 0.4, y: 0.1 }, { x: 0.4, y: 0.3 }, { x: 0.2, y: 0.3 }, { x: 0.2, y: 0.1 }], 0.002);
  assert.equal(recognizeShape(str(sq))?.kind, 'rect');
});

test('writing, a zigzag, a spiral, a tap and a tiny mark stay ink', () => {
  assert.equal(recognizeShape(str(along([{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.3 }, { x: 0.3, y: 0.1 }, { x: 0.4, y: 0.3 }, { x: 0.5, y: 0.1 }], 0))), null);
  const spiral: { x: number; y: number }[] = [];
  for (let i = 0; i < 100; i++) {
    const t = i / 12;
    spiral.push({ x: 0.4 + (0.02 + 0.012 * t) * Math.cos(t), y: 0.3 + (0.02 + 0.012 * t) * Math.sin(t) });
  }
  assert.equal(recognizeShape(str(spiral)), null);
  assert.equal(recognizeShape('0.1,0.1 0.1,0.1'), null);
  assert.equal(recognizeShape(str(along([{ x: 0.1, y: 0.1 }, { x: 0.12, y: 0.1 }], 0))), null);
  assert.equal(recognizeShape(''), null);
});

test('a loop drawn twice over is not snapped (it is a scribble)', () => {
  assert.equal(recognizeShape(str(circle(0.4, 0.3, 0.1, 0.1, 0.002, 2.1))), null);
});
