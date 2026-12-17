import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  NO_INSTRUMENTS,
  PROTRACTOR_MAX,
  PROTRACTOR_MIN,
  RULER_MAX,
  RULER_MIN,
  RULER_THICK,
  defaultProtractor,
  defaultRuler,
  dragGrip,
  gripAt,
  gripPoint,
  nearEdge,
  projectOnEdge,
  protractorPoint,
  rulerCorners,
  rulerEdge,
  snapAngle,
  type Instruments,
} from '../boardInstruments.ts';
import { PAGE_H } from '../boardTransform.ts';
import { SHAPE_KINDS, compassRoom, shapePoints } from '../boardShapes.ts';
import { parsePoints } from '../whiteboardModel.ts';

const close = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);
const deg = (d: number) => (d * Math.PI) / 180;

test('a level ruler: its edge is the upper long side, the corners frame it, a point projects onto the edge', () => {
  const r = { x: 0.5, y: 0.3, angle: 0, len: 0.4 };
  const e = rulerEdge(r);
  close(e.a.x, 0.3);
  close(e.b.x, 0.7);
  close(e.a.y, 0.3 - RULER_THICK / 2);
  close(e.b.y, 0.3 - RULER_THICK / 2);
  const c = rulerCorners(r);
  assert.equal(c.length, 4);
  close(Math.min(...c.map(p => p.y)), 0.3 - RULER_THICK / 2);
  close(Math.max(...c.map(p => p.y)), 0.3 + RULER_THICK / 2);
  const p = projectOnEdge(r, { x: 0.45, y: 0.1 });
  close(p.x, 0.45);
  close(p.y, e.a.y);
});

test('projection is held between the edge ends, and a tilted ruler is followed', () => {
  const r = { x: 0.5, y: 0.3, angle: 0, len: 0.4 };
  close(projectOnEdge(r, { x: 0.05, y: 0.3 }).x, 0.3);
  close(projectOnEdge(r, { x: 0.95, y: 0.3 }).x, 0.7);
  const tilted = { x: 0.5, y: 0.3, angle: deg(45), len: 0.4 };
  const q = projectOnEdge(tilted, { x: 0.6, y: 0.4 });
  const e = rulerEdge(tilted);
  // The projected point lies on the segment: collinear with its ends.
  const cross = (e.b.x - e.a.x) * (q.y - e.a.y) - (e.b.y - e.a.y) * (q.x - e.a.x);
  close(cross, 0, 1e-9);
});

test('nearEdge: on and close to the edge is held, far or inside the body is free', () => {
  const r = { x: 0.5, y: 0.3, angle: 0, len: 0.4 };
  const edgeY = 0.3 - RULER_THICK / 2;
  assert.ok(nearEdge(r, { x: 0.5, y: edgeY }, 0.014));
  assert.ok(nearEdge(r, { x: 0.5, y: edgeY - 0.01 }, 0.014));
  assert.ok(!nearEdge(r, { x: 0.5, y: edgeY - 0.05 }, 0.014));
  assert.ok(!nearEdge(r, { x: 0.5, y: 0.3 + 0.02 }, 0.014));
  assert.ok(!nearEdge(r, { x: 0.9, y: edgeY }, 0.014));
});

test('the protractor: 0 and 180 are the ends of its base, 90 is straight up from the middle, and it turns with its angle', () => {
  const p = { x: 0.5, y: 0.4, angle: 0, r: 0.2 };
  const p0 = protractorPoint(p, 0);
  const p90 = protractorPoint(p, 90);
  const p180 = protractorPoint(p, 180);
  close(p0.x, 0.7); close(p0.y, 0.4);
  close(p180.x, 0.3); close(p180.y, 0.4);
  close(p90.x, 0.5); close(p90.y, 0.2);
  const turned = protractorPoint({ ...p, angle: deg(90) }, 0);
  close(turned.x, 0.5); close(turned.y, 0.6);
  const half = protractorPoint(p, 90, 0.5);
  close(half.y, 0.3);
});

test('grips: the end beats the middle when close together; nothing laid down means nothing to grab', () => {
  const both: Instruments = { ruler: defaultRuler(), protractor: defaultProtractor() };
  const rm = gripPoint(both, 'ruler-move')!;
  assert.equal(gripAt(both, rm, 0.02), 'ruler-move');
  assert.equal(gripAt(both, gripPoint(both, 'ruler-end')!, 0.02), 'ruler-end');
  assert.equal(gripAt(both, gripPoint(both, 'protractor-end')!, 0.02), 'protractor-end');
  assert.equal(gripAt(both, { x: 0.01, y: 0.01 }, 0.02), null);
  assert.equal(gripAt(NO_INSTRUMENTS, { x: 0.5, y: 0.28 }, 0.1), null);
  assert.equal(gripPoint(NO_INSTRUMENTS, 'ruler-move'), null);
  const short: Instruments = { ruler: { x: 0.5, y: 0.3, angle: 0, len: RULER_MIN }, protractor: null };
  const end = gripPoint(short, 'ruler-end')!;
  assert.equal(gripAt(short, { x: end.x - 0.005, y: end.y }, 0.05), 'ruler-end');
});

test('dragging a middle grip moves the instrument and keeps its centre on the page', () => {
  const i: Instruments = { ruler: defaultRuler(), protractor: defaultProtractor() };
  const from = gripPoint(i, 'ruler-move')!;
  const moved = dragGrip(i, 'ruler-move', from, { x: from.x + 0.1, y: from.y + 0.05 });
  close(moved.ruler!.x, i.ruler!.x + 0.1);
  close(moved.ruler!.y, i.ruler!.y + 0.05);
  assert.equal(moved.protractor, i.protractor);
  const off = dragGrip(i, 'ruler-move', from, { x: 5, y: 5 });
  assert.equal(off.ruler!.x, 1);
  assert.equal(off.ruler!.y, PAGE_H);
  const pm = dragGrip(i, 'protractor-move', gripPoint(i, 'protractor-move')!, { x: -3, y: -3 });
  assert.equal(pm.protractor!.x, 0);
  assert.equal(pm.protractor!.y, 0);
});

test('dragging an end grip turns and stretches, within limits, with a pull onto 15-degree steps', () => {
  const i: Instruments = { ruler: { x: 0.5, y: 0.3, angle: 0, len: 0.5 }, protractor: { x: 0.5, y: 0.4, angle: 0, r: 0.2 } };
  const turned = dragGrip(i, 'ruler-end', { x: 0, y: 0 }, { x: 0.5 + 0.2 * Math.cos(deg(31)), y: 0.3 + 0.2 * Math.sin(deg(31)) });
  close(turned.ruler!.angle, deg(30), 1e-9); // 31 is within 3 degrees of 30
  close(turned.ruler!.len, 0.4, 1e-9);
  const free = dragGrip(i, 'ruler-end', { x: 0, y: 0 }, { x: 0.5 + 0.2 * Math.cos(deg(37)), y: 0.3 + 0.2 * Math.sin(deg(37)) });
  close(free.ruler!.angle, deg(37), 1e-9); // 37 is 7 away from 30 and 8 from 45: left alone
  assert.equal(dragGrip(i, 'ruler-end', { x: 0, y: 0 }, { x: 0.5, y: 0.3 }).ruler!.len, RULER_MIN);
  assert.equal(dragGrip(i, 'ruler-end', { x: 0, y: 0 }, { x: 5, y: 0.3 }).ruler!.len, RULER_MAX);
  assert.equal(dragGrip(i, 'protractor-end', { x: 0, y: 0 }, { x: 0.5, y: 0.4 }).protractor!.r, PROTRACTOR_MIN);
  assert.equal(dragGrip(i, 'protractor-end', { x: 0, y: 0 }, { x: 5, y: 0.4 }).protractor!.r, PROTRACTOR_MAX);
  // A grip for an instrument that is not there changes nothing.
  assert.equal(dragGrip(NO_INSTRUMENTS, 'ruler-end', { x: 0, y: 0 }, { x: 1, y: 1 }), NO_INSTRUMENTS);
  close(snapAngle(deg(90) + 0.01), deg(90));
});

test('compass: a full circle by centre and edge point, kept on the page, in the shape list last', () => {
  assert.equal(SHAPE_KINDS[SHAPE_KINDS.length - 1], 'compass');
  const a = { x: 0.5, y: 0.28 };
  const pts = parsePoints(shapePoints('compass', a, { x: 0.6, y: 0.28 }));
  assert.ok(pts.length > 24);
  for (const p of pts) close(Math.hypot(p.x - a.x, p.y - a.y), 0.1, 2e-5);
  assert.deepEqual(pts[0], pts[pts.length - 1]);
  // Dragged too far, the circle stops at the nearest page edge instead of leaving it.
  const room = compassRoom({ x: 0.5, y: 0.28 });
  close(room, 0.28);
  const big = parsePoints(shapePoints('compass', a, { x: 5, y: 0.28 }));
  for (const p of big) assert.ok(p.x >= -2e-5 && p.x <= 1 + 2e-5 && p.y >= -2e-5 && p.y <= PAGE_H + 2e-5);
  assert.equal(compassRoom({ x: 0.02, y: 0.3 }), 0.02);
});

test('wiring: the canvas holds strokes to the ruler and takes grips first; the board lays the instruments and the toolbar toggles them', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const read = (rel: string) => readFileSync(join(here, '..', '..', rel), 'utf8');
  const pen = read('components/classroom/PenLayer.tsx');
  assert.match(pen, /gripAt\(cur\.instruments, at, GRIP_REACH_PX/);
  assert.match(pen, /nearEdge\(ruler, at, RULER_REACH_PX/);
  assert.match(pen, /drag\.to = rulerLock\.current \? projectOnEdge/);
  assert.match(pen, /rulerLock\.current = null;/);
  // Grips come before select, erase and drawing in the touch-down.
  assert.ok(pen.indexOf('gripAt(cur.instruments') < pen.indexOf('if (cur.select) {'));
  assert.match(pen, /<InstrumentArt instruments=\{instruments\}/);
  const board = read('app/ai-tools/whiteboard.tsx');
  assert.match(board, /instruments=\{instruments\}/);
  assert.match(board, /defaultRuler\(\)/);
  assert.match(board, /defaultProtractor\(\)/);
  // Instruments are tools, not ink: nothing in the save, export or share path knows about them.
  for (const f of ['services/boardFile.ts', 'services/boardExportHtml.ts', 'services/boardImage.ts']) {
    assert.doesNotMatch(read(f), /boardInstruments|instruments/i, f);
  }
  const bar = read('components/classroom/BoardToolbar.tsx');
  assert.match(bar, /onPress=\{onRuler\}/);
  assert.match(bar, /onPress=\{onProtractor\}/);
});
