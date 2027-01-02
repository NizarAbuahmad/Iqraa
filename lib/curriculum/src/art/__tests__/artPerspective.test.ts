import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerIndex, edgesMeet, lineDistance, matches, meetingPoint, onHorizon, vpSide, type Figure, type Point, type Seg } from '../index.ts';
import { room, street, type PerspFault } from '../perspective.ts';

const VPS: Point[] = [[-0.5, -0.1], [0, -0.1], [0.5, -0.1], [-0.45, 0.2], [0.05, 0.2], [0.45, 0.2]];
const BUILDERS = { room, street } as const;

const through = (vp: Point, from: Point, t = 0.6): Seg => [from, [from[0] + t * (vp[0] - from[0]), from[1] + t * (vp[1] - from[1])]];
const CORNERS: Point[] = [[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]];
const fan = (vp: Point): Seg[] => CORNERS.map((c) => through(vp, c));

test('lines through one point meet there, and the meeting point is that point', () => {
  const vp: Point = [0.2, -0.1];
  const p = meetingPoint(fan(vp))!;
  assert.ok(p && Math.hypot(p[0] - vp[0], p[1] - vp[1]) < 1e-6);
  assert.equal(edgesMeet(fan(vp)), true);
});

test('parallel edges do not meet, and there is no meeting point', () => {
  const a: Seg = [[-0.6, -0.5], [-0.3, -0.7]], b: Seg = [[0.6, -0.5], [0.9, -0.7]], c: Seg = [[-0.6, 0.5], [-0.3, 0.3]];
  assert.equal(meetingPoint([a, b]), null);
  assert.equal(meetingPoint([a, b, c]), null);
  assert.equal(edgesMeet([a, b, c]), false);
});

test('fewer than three edges never count as meeting', () => {
  const two = fan([0, 0]).slice(0, 2);
  assert.equal(edgesMeet(two), false);
  assert.equal(edgesMeet([]), false);
});

test('an edge that misses the others by a small margin still meets; one that misses by a visible margin does not', () => {
  const vp: Point = [0, 0];
  const good = fan(vp);
  const nudge = (d: number): Seg[] => [through([0.0, d], [-0.9, -0.8]), ...good.slice(1)];
  assert.equal(edgesMeet(nudge(0.01)), true, 'a 0.01 miss is within tolerance');
  assert.equal(edgesMeet(nudge(0.4)), false, 'a 0.4 miss must not meet');
});

test('lineDistance is the distance from a point to the whole line, not the segment', () => {
  assert.ok(Math.abs(lineDistance([[0, 0], [1, 0]], [5, 2]) - 2) < 1e-9);
  assert.ok(Math.abs(lineDistance([[0, 0], [1, 1]], [2, 2])) < 1e-9);
});

test('a correct drawing meets at its own vanishing point on its horizon, and vpSide reads left, centre or right', () => {
  for (const [name, build] of Object.entries(BUILDERS)) for (const vp of VPS) {
    const f = build(vp) as Extract<Figure, { kind: 'persp' }>;
    assert.equal(f.kind, 'persp');
    assert.equal(edgesMeet(f.edges), true, `${name} ${vp}`);
    const p = meetingPoint(f.edges)!;
    assert.ok(Math.hypot(p[0] - vp[0], p[1] - vp[1]) < 1e-6, `${name} ${vp}: meets at ${p}`);
    assert.equal(onHorizon(f), true, `${name} ${vp}`);
    assert.equal(vpSide(f.edges), vp[0] < -0.15 ? 'left' : vp[0] > 0.15 ? 'right' : 'centre', `${name} ${vp}`);
  }
});

test('the «high» fault keeps the lines meeting but lifts the horizon off that point by a visible margin', () => {
  for (const build of [room, street]) for (const vp of VPS) {
    const f = build(vp, 'high') as Extract<Figure, { kind: 'persp' }>;
    assert.equal(edgesMeet(f.edges), true);
    assert.equal(onHorizon(f), false);
    assert.ok(Math.abs(f.horizon - vp[1]) >= 0.45);
  }
});

test('the «skew» fault aims one edge elsewhere, by a visible margin, and nothing else changes', () => {
  for (const build of [room, street]) for (const vp of VPS) {
    const ok = build(vp) as Extract<Figure, { kind: 'persp' }>;
    const f = build(vp, 'skew') as Extract<Figure, { kind: 'persp' }>;
    assert.equal(edgesMeet(f.edges), false, `${vp}`);
    assert.equal(onHorizon(f), false);
    assert.equal(vpSide(f.edges), null);
    assert.ok(lineDistance(f.edges[0]!, vp) >= 0.15, `the skewed edge misses the vanishing point by only ${lineDistance(f.edges[0]!, vp)}`);
    assert.deepEqual(f.edges.slice(1), ok.edges.slice(1), 'only the first edge changes');
    assert.equal(f.horizon, ok.horizon);
  }
});

test('the «parallel» fault draws every receding edge in one direction, so there is no meeting point', () => {
  for (const build of [room, street]) for (const vp of VPS) {
    const f = build(vp, 'parallel') as Extract<Figure, { kind: 'persp' }>;
    assert.equal(edgesMeet(f.edges), false);
    assert.equal(meetingPoint(f.edges), null);
    const dirs = f.edges.map(([a, b]) => [b[0] - a[0], b[1] - a[1]]);
    for (const d of dirs) assert.ok(Math.abs(d[0]! - dirs[0]![0]!) < 1e-9 && Math.abs(d[1]! - dirs[0]![1]!) < 1e-9);
  }
});

test('every point of every drawing stays inside [-1, 1], so the layout stays in its box', () => {
  for (const build of [room, street]) for (const vp of VPS) for (const fault of [undefined, 'skew', 'parallel', 'high'] as Array<PerspFault | undefined>) {
    const f = build(vp, fault) as Extract<Figure, { kind: 'persp' }>;
    for (const [a, b] of [...f.edges, ...f.outline]) for (const v of [...a, ...b]) assert.ok(Math.abs(v) <= 1, `${build.name} ${vp} ${fault}: ${v}`);
    assert.ok(Math.abs(f.horizon) <= 1);
  }
});

test('the outline is decoration: a street closes both facades of each building (four segments), a room keeps four, and neither changes what the edges say', () => {
  for (const [build, n] of [[street, 4], [room, 4]] as const) for (const vp of VPS) for (const fault of [undefined, 'skew', 'parallel', 'high'] as Array<PerspFault | undefined>) {
    const f = build(vp, fault) as Extract<Figure, { kind: 'persp' }>;
    assert.equal(f.outline.length, n, `${build.name} ${vp} ${fault}`);
    const bare: Extract<Figure, { kind: 'persp' }> = { ...f, outline: [] };
    assert.equal(edgesMeet(f.edges), edgesMeet(bare.edges));
    assert.deepEqual(meetingPoint(f.edges), meetingPoint(bare.edges));
    assert.equal(matches({ type: 'converge', value: true }, f, []), matches({ type: 'converge', value: true }, bare, []));
  }
});

test('the asks pick out exactly the right picture', () => {
  const a = room([-0.5, -0.1], 'skew'), b = room([0, -0.1]), c = room([0.5, -0.1], 'parallel');
  assert.equal(answerIndex({ type: 'converge', value: true }, [a, b, c]), 1);
  assert.equal(answerIndex({ type: 'converge', value: false }, [a, b, c]), -1, 'two pictures do not converge: no single answer');
  assert.equal(answerIndex({ type: 'converge', value: false }, [b, c, street([0, 0])]), 1);
  assert.equal(answerIndex({ type: 'vp-on-horizon' }, [room([0, 0.2], 'high'), room([0.4, -0.1])]), 1);
  assert.equal(answerIndex({ type: 'vp-side', side: 'left' }, [room([0.5, -0.1]), room([-0.5, -0.1]), room([0, -0.1])]), 1);
  assert.equal(answerIndex({ type: 'vp-side', side: 'centre' }, [room([0.5, -0.1]), room([-0.5, -0.1]), room([0, -0.1])]), 2);
  assert.equal(matches({ type: 'converge', value: true }, { kind: 'shape', token: { shape: 'circle', size: 2, colour: 'red' } }, []), false, 'a non-perspective figure never matches');
});
