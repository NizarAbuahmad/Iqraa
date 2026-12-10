import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePoints, CANVAS_W, CANVAS_H, BOARD_STEP, axesGeometry, textExtent } from '../whiteboardModel.ts';
import { toPx } from '../mathViewport.ts';
import { graphStrokes, pageViewport, pointLabel } from '../boardGraph.ts';

const PAGE_H = CANVAS_H / CANVAS_W;
const near = (a: number, b: number, tol = 0.004) => Math.abs(a - b) <= tol;
const ok = (src: string) => {
  const r = graphStrokes(src, { color: '#d00', width: 6 });
  assert.equal(r.ok, true, `${src} should graph`);
  return r.ok ? r.strokes : [];
};
const refused = (src: string) => {
  const r = graphStrokes(src, { color: '#d00', width: 6 });
  assert.equal(r.ok, false, `${src} should be refused`);
  return r.ok ? '' : r.reason;
};

test('the viewport puts the world origin where the board draws its axes, one unit per grid square', () => {
  const vp = pageViewport();
  const { xAxis, yAxis } = axesGeometry(CANVAS_W, CANVAS_H, BOARD_STEP);
  const o = toPx(vp, 0, 0);
  assert.equal(o.x, yAxis.x1);
  assert.equal(o.y, xAxis.y1);
  const one = toPx(vp, 1, 1);
  assert.equal(one.x - o.x, BOARD_STEP);
  assert.equal(o.y - one.y, BOARD_STEP);
  assert.equal(vp.w, CANVAS_W);
  assert.equal(vp.h, CANVAS_H);
});

test('y = x² − 4 is one stroke through the vertex and the roots, in the page unit', () => {
  const strokes = ok('y = x^2 - 4');
  assert.equal(strokes.length, 1);
  const pts = parsePoints(strokes[0]!.points);
  // vertex (0, −4): pixel (640, 520)
  assert.ok(pts.some(p => near(p.x, 640 / CANVAS_W) && near(p.y, 520 / CANVAS_W)), 'vertex');
  // roots (±2, 0): y pixel 360
  for (const rx of [-2, 2]) {
    assert.ok(pts.some(p => near(p.x, (640 + rx * 40) / CANVAS_W) && near(p.y, 360 / CANVAS_W)), `root ${rx}`);
  }
  assert.equal(strokes[0]!.color, '#d00');
  assert.equal(strokes[0]!.width, 6);
});

test('nothing is stored off the page: a steep curve is cut where it leaves', () => {
  for (const s of ok('y = x^3')) {
    for (const p of parsePoints(s.points)) {
      assert.ok(p.x >= -1e-9 && p.x <= 1 + 1e-9, `x ${p.x}`);
      assert.ok(p.y >= -1e-9 && p.y <= PAGE_H + 1e-9, `y ${p.y}`);
    }
  }
});

test('1/x breaks at the pole into a left and a right branch', () => {
  const strokes = ok('y = 1/x');
  assert.ok(strokes.length >= 2);
  const sides = strokes.map(s => parsePoints(s.points).every(p => p.x < 0.5) ? 'L' : parsePoints(s.points).every(p => p.x > 0.5) ? 'R' : 'X');
  assert.ok(!sides.includes('X'), 'no stroke crosses the asymptote');
  assert.ok(sides.includes('L') && sides.includes('R'));
});

test('tan x (radians) breaks at every pole instead of drawing verticals', () => {
  assert.ok(ok('tan(x)').length > 3);
});

test('x = 3 is a vertical line the height of the page', () => {
  const strokes = ok('x = 3');
  assert.equal(strokes.length, 1);
  const pts = parsePoints(strokes[0]!.points);
  assert.equal(pts.length, 2);
  assert.ok(pts.every(p => near(p.x, 760 / CANVAS_W, 1e-6)));
  assert.ok(near(Math.min(...pts.map(p => p.y)), 0, 1e-6) && near(Math.max(...pts.map(p => p.y)), PAGE_H, 1e-6));
});

test('the forms the grapher takes: f(x) =, a bare expression, Arabic letters', () => {
  assert.equal(ok('f(x) = 2x + 1').length, 1);
  assert.equal(ok('x^2').length, 1);
  assert.equal(ok('ص = س^2').length, 1);
});

test('a curve entirely off the page draws nothing, and says so', () => {
  assert.equal(refused('y = 100'), 'nothing-visible');
  assert.equal(refused('x = 40'), 'nothing-visible');
});

test('input the grapher refuses is refused by name', () => {
  assert.equal(refused(''), 'empty');
  assert.equal(refused('x^2 + y^2 = 25'), 'implicit-unsupported');
  assert.equal(refused('x = abc'), 'bad-vertical');
  assert.equal(refused('sin(x'), 'unbalanced');
});

test('marking the key points adds a dot and a label for each, and nothing otherwise', () => {
  const plain = graphStrokes('y = x^2 - 4', { color: '#d00', width: 6 });
  assert.ok(plain.ok && plain.texts.length === 0 && plain.strokes.length === 1);
  const r = graphStrokes('y = x^2 - 4', { color: '#d00', width: 6 }, { mark: true });
  assert.ok(r.ok);
  if (!r.ok) return;
  // Roots at ±2, and the vertex, which is also the y-intercept: one point, not two.
  assert.deepEqual(r.texts.map(t => t.text).sort(), ['(-2, 0)', '(0, -4)', '(2, 0)']);
  assert.equal(r.strokes.length, 1 + 3);
  for (const t of r.texts) assert.ok(t.x >= 0 && t.x <= CANVAS_W && t.y >= 0 && t.y <= CANVAS_H);
});

test('a line marks its two intercepts, a vertical line marks nothing', () => {
  const r = graphStrokes('y = 2x + 4', { color: '#d00', width: 6 }, { mark: true });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.texts.map(t => t.text).sort(), ['(-2, 0)', '(0, 4)']);
  const v = graphStrokes('x = 3', { color: '#d00', width: 6 }, { mark: true });
  assert.ok(v.ok && v.texts.length === 0 && v.strokes.length === 1);
});

test('a point off the page is not marked', () => {
  const r = graphStrokes('y = x^2 - 100', { color: '#d00', width: 6 }, { mark: true });
  // The parabola's roots at ±10 are on the page; its vertex (0, −100) is not.
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.texts.map(t => t.text).sort(), ['(-10, 0)', '(10, 0)']);
});

test('a key-point label keeps off the curve, its own dot, the page edge and the other labels', () => {
  for (const src of ['y = x^2 - 4', 'y = 2x + 1', 'y = x^2 - 6x + 5']) {
    const r = graphStrokes(src, { color: "#d00", width: 6 }, { mark: true });
    assert.ok(r.ok, src);
    if (!r.ok) continue;
    const curve = r.strokes.filter(s => s.points.split(' ').length > 9);
    const samples: { x: number; y: number }[] = [];
    for (const s of curve) {
      const pts = s.points.split(' ').map(p => p.split(',').map(Number) as [number, number]);
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, ay] = pts[i]!;
        const [bx, by] = pts[i + 1]!;
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * CANVAS_W));
        for (let k = 0; k <= n; k++) samples.push({ x: (ax + ((bx - ax) * k) / n) * CANVAS_W, y: (ay + ((by - ay) * k) / n) * CANVAS_W });
      }
    }
    const boxes = r.texts.map(t => textExtent(t));
    for (const b of boxes) {
      assert.ok(b.minX >= 0 && b.maxX <= CANVAS_W && b.minY >= 0 && b.maxY <= CANVAS_H, `${src}: on the page`);
      const under = samples.filter(p => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY).length;
      assert.equal(under, 0, `${src}: curve under a label`);
    }
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach(b => assert.ok(a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY, `${src}: labels overlap`)),
    );
  }
});

for (const src of ['y = sin(x)', 'y = x^3 - 3x']) test(`on a curve too busy for clear labels (${src}), labels still cover less of it than the old fixed corner did`, () => {
  const r = graphStrokes(src, { color: '#d00', width: 6 }, { mark: true });
  assert.ok(r.ok);
  if (!r.ok) return;
  const curve: { x: number; y: number }[] = [];
  const dots: { x: number; y: number }[] = [];
  for (const s of r.strokes) {
    const pts = s.points.split(' ').map(p => p.split(',').map(Number) as [number, number]);
    if (pts.length === 9) {
      dots.push({ x: (pts.reduce((a, p) => a + p[0], 0) / 9) * CANVAS_W, y: (pts.reduce((a, p) => a + p[1], 0) / 9) * CANVAS_W });
      continue;
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[i + 1]!;
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * CANVAS_W));
      for (let k = 0; k <= n; k++) curve.push({ x: (ax + ((bx - ax) * k) / n) * CANVAS_W, y: (ay + ((by - ay) * k) / n) * CANVAS_W });
    }
  }
  const under = (b: { minX: number; minY: number; maxX: number; maxY: number }) =>
    curve.filter(p => p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY).length;
  let now = 0;
  let before = 0;
  r.texts.forEach((t, i) => {
    const e = textExtent(t);
    now += under(e);
    const d = dots[i]!;
    const w = e.maxX - e.minX;
    const x = Math.min(d.x + 10, CANVAS_W - 150);
    const y = Math.max(d.y - 10 - 28 * 1.3, 0);
    before += under({ minX: x, minY: y, maxX: x + w, maxY: y + (e.maxY - e.minY) });
  });
  assert.ok(now < before, `labels cover ${now} curve points, the old corner covered ${before}`);
});

test('a point label is Latin by default and carries the axes\' own digits, mark and comma in Arabic', () => {
  assert.equal(pointLabel(-1.73, 0), '(-1.73, 0)');
  assert.equal(pointLabel(-1.73, 0, 'en'), '(-1.73, 0)');
  assert.equal(pointLabel(-1.73, 4, 'ar'), '(-١٫٧٣، ٤)');
  const r = graphStrokes('ق(س) = س^2 - 4', { color: '#d00', width: 6 }, { mark: true, lang: 'ar' });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.texts.map(t => t.text).sort(), ['(-٢، ٠)', '(٠، -٤)', '(٢، ٠)'].sort());
});
