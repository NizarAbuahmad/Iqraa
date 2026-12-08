import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { layoutCounters, resolveCounters, type CountersFigure, type Drawing, type Prim } from '../index.ts';
import { COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TENS, COUNTERS_TWO, randomCounters } from './countersGen.ts';

const fig = (raw: unknown): CountersFigure => {
  const f = resolveCounters(raw as Record<string, unknown>);
  assert.ok(f, JSON.stringify(raw));
  return f;
};
const BOXES = [{ w: 480, h: 200 }, { w: 320, h: 140 }, { w: 300, h: 160 }, { w: 220, h: 150 }];
type Pt = { x: number; y: number };
type Box4 = { x0: number; x1: number; y0: number; y1: number };
const lines = (d: Drawing) => d.prims.filter((p): p is Extract<Prim, { t: 'line' }> => p.t === 'line');
const paths = (d: Drawing) => d.prims.filter((p): p is Extract<Prim, { t: 'path' }> => p.t === 'path');
const dots = (d: Drawing) => d.prims.filter((p): p is Extract<Prim, { t: 'dot' }> => p.t === 'dot');
const texts = (d: Drawing) => d.prims.filter(p => p.t === 'text');

/** Every coordinate a primitive carries; a path is read command by command (M, L). */
function coords(p: Prim): Pt[] {
  if (p.t === 'line') return [p.a, p.b];
  if (p.t === 'dot' || p.t === 'text') return [p.at];
  const out: Pt[] = [];
  for (const part of p.d.split(/(?=[MLQA])/)) {
    const nums = part.slice(1).trim().split(/\s+/).map(Number);
    assert.ok(nums.every(Number.isFinite), p.d);
    for (let i = 0; i + 1 < nums.length; i += 2) out.push({ x: nums[i]!, y: nums[i + 1]! });
  }
  return out;
}
const bboxOf = (pts: Pt[]): Box4 => ({ x0: Math.min(...pts.map(p => p.x)), x1: Math.max(...pts.map(p => p.x)), y0: Math.min(...pts.map(p => p.y)), y1: Math.max(...pts.map(p => p.y)) });
const dotBox = (p: Extract<Prim, { t: 'dot' }>): Box4 => ({ x0: p.at.x - p.r, x1: p.at.x + p.r, y0: p.at.y - p.r, y1: p.at.y + p.r });
const pathBox = (p: Extract<Prim, { t: 'path' }>): Box4 => bboxOf(coords(p));
/** Strictly overlapping: boxes that only share an edge touch, they do not overlap. */
const overlap = (a: Box4, b: Box4) => a.x0 < b.x1 - 0.05 && b.x0 < a.x1 - 0.05 && a.y0 < b.y1 - 0.05 && b.y0 < a.y1 - 0.05;
const noOverlap = (boxes: Box4[], ctx: string) => {
  for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) assert.ok(!overlap(boxes[a]!, boxes[b]!), `${ctx}: object ${a} overlaps ${b}`);
};
const moves = (p: Extract<Prim, { t: 'path' }>) => (p.d.match(/M/g) ?? []).length;
const w = (b: Box4) => b.x1 - b.x0;
const h = (b: Box4) => b.y1 - b.y0;

describe('layoutCounters: prints nothing', () => {
  it('300 random figures × 2 languages × 4 boxes: zero text primitives, everything finite and inside the box', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const f = randomCounters(seed);
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutCounters(f, box, lang);
          const ctx = `${JSON.stringify(f)} ${lang} ${box.w}x${box.h}`;
          assert.equal(d.w, box.w);
          assert.equal(d.h, box.h);
          assert.equal(texts(d).length, 0, `a text primitive in ${ctx}`);
          assert.ok(d.prims.length > 0, ctx);
          for (const p of d.prims) {
            for (const c of coords(p)) {
              assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y), ctx);
              assert.ok(c.x >= 0 && c.x <= box.w && c.y >= 0 && c.y <= box.h, `${ctx}: ${JSON.stringify(p)}`);
            }
            if (p.t === 'dot') {
              const b = dotBox(p);
              assert.ok(b.x0 >= 0 && b.x1 <= box.w && b.y0 >= 0 && b.y1 <= box.h && p.r > 0, `${ctx}: a dot leaves the box`);
            }
          }
        }
      }
    }
  });
  it('the language never changes the picture: the same primitives in Arabic and in English', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const f = randomCounters(seed);
      assert.deepEqual(layoutCounters(f, BOXES[1]!, 'ar'), layoutCounters(f, BOXES[1]!, 'en'));
    }
  });
});

describe('layoutCounters: base-ten', () => {
  const rodsAndCubes = (d: Drawing) => {
    const ps = paths(d).map(p => ({ p, b: pathBox(p) }));
    return { rods: ps.filter(x => moves(x.p) === 10), cubes: ps.filter(x => moves(x.p) === 1) };
  };
  it('draws exactly `tens` rods, each cut into ten cells, and `ones` single cubes, and nothing else', () => {
    for (let tens = 0; tens <= 9; tens++) {
      for (let ones = 0; ones <= 9; ones++) {
        if (tens + ones === 0) continue;
        for (const box of BOXES) {
          const d = layoutCounters(fig({ kind: 'counters', mode: 'base-ten', tens, ones }), box, 'en');
          const { rods, cubes } = rodsAndCubes(d);
          const ctx = `${tens}/${ones} ${box.w}x${box.h}`;
          assert.equal(rods.length, tens, ctx);
          assert.equal(cubes.length, ones, ctx);
          assert.equal(paths(d).length, tens + ones, ctx);
          assert.equal(dots(d).length + lines(d).length, 0, ctx);
        }
      }
    }
  });
  it('a rod is ten cells tall and one wide; a cube is one cell square, the same cell', () => {
    const d = layoutCounters(fig(COUNTERS_TENS), { w: 400, h: 200 }, 'en');
    const { rods, cubes } = rodsAndCubes(d);
    for (const r of rods) {
      assert.ok(Math.abs(h(r.b) / w(r.b) - 10) < 0.5, `${h(r.b)} x ${w(r.b)}`);
      // The nine dividers are horizontal, evenly spaced.
      const ys = coords(r.p).filter((_, i) => i >= 5).map(c => c.y).filter((_, i) => i % 2 === 0).sort((a, b) => a - b);
      assert.equal(ys.length, 9);
      ys.forEach((y, i) => assert.ok(Math.abs(y - (r.b.y0 + ((i + 1) * h(r.b)) / 10)) < 0.3, `divider ${i}`));
    }
    for (const c of cubes) {
      assert.ok(Math.abs(w(c.b) - h(c.b)) < 0.3);
      assert.ok(Math.abs(w(c.b) - w(rods[0]!.b)) < 0.3, 'a cube is as wide as a rod');
    }
  });
  it('tens rods sit on the left, ones cubes on the right — in Arabic too (a place-value number increases left to right)', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const box of BOXES) {
        for (const [tens, ones] of [[3, 4], [1, 1], [9, 9], [9, 1], [1, 9], [5, 6]]) {
          const { rods, cubes } = rodsAndCubes(layoutCounters(fig({ kind: 'counters', mode: 'base-ten', tens, ones }), box, lang));
          const rodRight = Math.max(...rods.map(r => r.b.x1));
          const cubeLeft = Math.min(...cubes.map(c => c.b.x0));
          assert.ok(rodRight < cubeLeft, `${lang} ${tens}/${ones} ${box.w}: rods end at ${rodRight}, cubes start at ${cubeLeft}`);
        }
      }
    }
  });
  it('rods and cubes stand on one baseline, and no two objects overlap', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const f = randomCounters(seed * 5);
      if (f.mode !== 'base-ten') continue;
      for (const box of BOXES) {
        const d = layoutCounters(f, box, 'ar');
        const objs = paths(d).map(pathBox);
        noOverlap(objs, `${JSON.stringify(f)} ${box.w}`);
        const { rods, cubes } = rodsAndCubes(d);
        if (rods.length && cubes.length) assert.ok(Math.abs(Math.max(...rods.map(r => r.b.y1)) - Math.max(...cubes.map(c => c.b.y1))) < 0.2, 'one baseline');
      }
    }
  });
  it('scales with the box: the biggest figure fills less than the box, the smallest draws bigger objects', () => {
    const big = layoutCounters(fig({ kind: 'counters', mode: 'base-ten', tens: 9, ones: 9 }), BOXES[3]!, 'en');
    const small = layoutCounters(fig({ kind: 'counters', mode: 'base-ten', tens: 1, ones: 1 }), BOXES[3]!, 'en');
    assert.ok(w(pathBox(paths(small)[0]!)) > w(pathBox(paths(big)[0]!)));
  });
});

describe('layoutCounters: ten-frame', () => {
  it('draws 10 empty cells per frame and exactly `filled` solid dots, one per cell, in the first cells', () => {
    for (let frames = 1; frames <= 2; frames++) {
      for (let filled = 0; filled <= 10 * frames; filled++) {
        for (const box of BOXES) {
          const f = fig({ kind: 'counters', mode: 'ten-frame', filled, ...(frames === 2 ? { frames: 2 } : {}) });
          const d = layoutCounters(f, box, 'ar');
          const cells = paths(d).map(pathBox);
          const ctx = `${frames}x${filled} ${box.w}x${box.h}`;
          assert.equal(cells.length, 10 * frames, ctx);
          assert.equal(dots(d).length, filled, ctx);
          assert.equal(lines(d).length, 0, ctx);
          noOverlap(cells, ctx);
          noOverlap(dots(d).map(dotBox), ctx);
          // Every dot sits inside its own cell, and no cell holds two.
          const held = cells.map(c => dots(d).filter(p => p.at.x > c.x0 && p.at.x < c.x1 && p.at.y > c.y0 && p.at.y < c.y1).length);
          assert.ok(held.every(n => n <= 1), ctx);
          assert.equal(held.reduce((a, b) => a + b, 0), filled, ctx);
        }
      }
    }
  });
  it('a frame is five cells across and two down, cells all one size; two frames stack one above the other', () => {
    const d = layoutCounters(fig({ kind: 'counters', mode: 'ten-frame', filled: 7, frames: 2 }), { w: 320, h: 240 }, 'en');
    const cells = paths(d).map(pathBox);
    const size = w(cells[0]!);
    for (const c of cells) assert.ok(Math.abs(w(c) - size) < 0.3 && Math.abs(h(c) - size) < 0.3, 'square cells');
    assert.equal(new Set(cells.map(c => Math.round(c.x0))).size, 5, 'five columns');
    assert.equal(new Set(cells.map(c => Math.round(c.y0))).size, 4, 'two rows in each of two frames');
  });
  it('fills left to right along the top row, then the bottom row', () => {
    const d = layoutCounters(fig({ kind: 'counters', mode: 'ten-frame', filled: 7 }), { w: 300, h: 160 }, 'ar');
    const ds = dots(d);
    const top = Math.min(...ds.map(p => p.at.y));
    const topRow = ds.filter(p => Math.abs(p.at.y - top) < 1).sort((a, b) => a.at.x - b.at.x);
    assert.equal(topRow.length, 5);
    assert.equal(ds.length - topRow.length, 2);
    const bottom = ds.filter(p => Math.abs(p.at.y - top) >= 1).sort((a, b) => a.at.x - b.at.x);
    assert.ok(bottom[0]!.at.x < bottom[1]!.at.x && Math.abs(bottom[0]!.at.x - topRow[0]!.at.x) < 0.2, 'starts at the left, in Arabic too');
  });
});

describe('layoutCounters: groups', () => {
  it('draws exactly n objects per group, whatever the shape: dots for circles, paths for squares and stars', () => {
    for (const shape of ['circle', 'square', 'star'] as const) {
      for (const groups of [[{ n: 1 }], [{ n: 20 }], [{ n: 15, crossed: 6 }], [{ n: 7 }, { n: 5 }], [{ n: 5 }, { n: 5 }, { n: 5 }, { n: 5 }], [{ n: 3, crossed: 3 }, { n: 8 }, { n: 4, crossed: 1 }]]) {
        for (const box of BOXES) {
          const d = layoutCounters(fig({ kind: 'counters', mode: 'groups', shape, groups }), box, 'en');
          const total = groups.reduce((s, g) => s + g.n, 0);
          const ctx = `${shape} ${JSON.stringify(groups)} ${box.w}x${box.h}`;
          assert.equal(shape === 'circle' ? dots(d).length : paths(d).length, total, ctx);
          assert.equal(shape === 'circle' ? paths(d).length : dots(d).length, 0, ctx);
        }
      }
    }
  });
  it('a crossed object has an X of exactly two lines; the X marks equal the sum of crossed, and nothing else is a line', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const f = randomCounters(seed * 3);
      if (f.mode !== 'groups') continue;
      const crossed = f.groups.reduce((s, g) => s + (g.crossed ?? 0), 0);
      for (const box of BOXES) {
        const d = layoutCounters(f, box, 'ar');
        const ls = lines(d);
        assert.equal(ls.length, 2 * crossed, `${JSON.stringify(f)} ${box.w}`);
        // The two lines of an X are the two diagonals of one square: they share a centre and cross.
        const xs: Pt[] = [];
        for (let i = 0; i < ls.length; i += 2) {
          const a = ls[i]!;
          const b = ls[i + 1]!;
          const ca = { x: (a.a.x + a.b.x) / 2, y: (a.a.y + a.b.y) / 2 };
          const cb = { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 };
          assert.ok(Math.abs(ca.x - cb.x) < 0.2 && Math.abs(ca.y - cb.y) < 0.2, 'one centre');
          const slope = (l: typeof a) => (l.b.y - l.a.y) / (l.b.x - l.a.x);
          assert.ok(Number.isFinite(slope(a)) && Number.isFinite(slope(b)) && slope(a) * slope(b) < 0, 'one rises, one falls');
          xs.push(ca);
        }
        // Each X sits on an object of the figure, and on a distinct one.
        const objs: Box4[] = f.shape === 'circle' ? dots(d).map(dotBox) : paths(d).map(pathBox);
        const on: number[] = xs.map(c => objs.findIndex(o => c.x > o.x0 && c.x < o.x1 && c.y > o.y0 && c.y < o.y1));
        assert.ok(on.every(i => i >= 0), 'an X on empty space');
        assert.equal(new Set(on).size, on.length, 'two Xs on one object');
      }
    }
  });
  it('the X over a crossed object is drawn in ink, never in the accent (red on the blue mark is about 1:1 in luminance: invisible in grey)', () => {
    for (const shape of ['circle', 'square', 'star'] as const) {
      const d = layoutCounters(fig({ kind: 'counters', mode: 'groups', shape, groups: [{ n: 14, crossed: 6 }] }), { w: 320, h: 240 }, 'en');
      const ls = lines(d);
      assert.equal(ls.length, 12);
      assert.ok(ls.every(l => l.tone === 'ink'), shape);
      assert.ok(d.prims.every(p => p.tone !== 'accent'), shape);
    }
  });
  it('across several groups the crossed objects are exactly the sum of the groups’ crossed counts', () => {
    const f = fig({ kind: 'counters', mode: 'groups', shape: 'square', groups: [{ n: 6, crossed: 2 }, { n: 4, crossed: 4 }, { n: 3 }] });
    const d = layoutCounters(f, { w: 480, h: 240 }, 'en');
    const objs = paths(d).map(pathBox);
    const ls = lines(d);
    const crossedObjs = objs.filter(o => ls.some(l => (l.a.x + l.b.x) / 2 > o.x0 && (l.a.x + l.b.x) / 2 < o.x1 && (l.a.y + l.b.y) / 2 > o.y0 && (l.a.y + l.b.y) / 2 < o.y1));
    assert.equal(crossedObjs.length, 6);
  });
  it('objects never overlap, in any shape, any grouping, any box', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const f = randomCounters(seed * 11);
      if (f.mode !== 'groups') continue;
      for (const box of BOXES) {
        const d = layoutCounters(f, box, 'en');
        noOverlap(f.shape === 'circle' ? dots(d).map(dotBox) : paths(d).map(pathBox), `${JSON.stringify(f)} ${box.w}x${box.h}`);
      }
    }
  });
  it('groups run left to right and then down, never mirrored: the first group is above-left of the others, in Arabic too', () => {
    const f = fig({ kind: 'counters', mode: 'groups', shape: 'square', groups: [{ n: 5 }, { n: 5 }, { n: 5 }, { n: 5 }] });
    for (const lang of ['ar', 'en'] as const) {
      const boxes = paths(layoutCounters(f, { w: 400, h: 240 }, lang)).map(pathBox);
      const groupsOf = [0, 1, 2, 3].map(g => bboxOf(boxes.slice(g * 5, g * 5 + 5).flatMap(b => [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }])));
      assert.ok(groupsOf[0]!.x1 < groupsOf[1]!.x0, `${lang}: group 2 is right of group 1`);
      assert.ok(groupsOf[0]!.y1 < groupsOf[2]!.y0, `${lang}: group 3 is below group 1`);
      assert.ok(groupsOf[2]!.x1 < groupsOf[3]!.x0, `${lang}: group 4 is right of group 3`);
    }
  });
  it('a full group of 15 is laid out in rows of five', () => {
    const d = layoutCounters(fig(COUNTERS_TAKEN), { w: 320, h: 200 }, 'en');
    const ys = new Set(dots(d).map(p => Math.round(p.at.y)));
    const xs = new Set(dots(d).map(p => Math.round(p.at.x)));
    assert.equal(ys.size, 3);
    assert.equal(xs.size, 5);
  });
  it('objects shrink to fit 20 in the smallest box', () => {
    const one = layoutCounters(fig(COUNTERS_TWO), BOXES[3]!, 'en');
    const twenty = layoutCounters(fig({ kind: 'counters', mode: 'groups', shape: 'square', groups: [{ n: 20 }] }), BOXES[3]!, 'en');
    assert.ok(w(pathBox(paths(twenty)[0]!)) < 60);
    assert.ok(paths(one).length === 12 && paths(twenty).length === 20);
  });
});

describe('layoutCounters: robustness', () => {
  it('draws the same thing for the same figure, and never mutates it', () => {
    const f = fig(COUNTERS_TAKEN);
    const before = JSON.stringify(f);
    assert.deepEqual(layoutCounters(f, { w: 300, h: 160 }, 'ar'), layoutCounters(f, { w: 300, h: 160 }, 'ar'));
    assert.equal(JSON.stringify(f), before);
  });
  it('a tiny box still returns finite primitives and never throws', () => {
    for (const f of [fig(COUNTERS_TENS), fig(COUNTERS_FRAME), fig(COUNTERS_TAKEN), fig(COUNTERS_TWO)]) {
      for (const box of [{ w: 60, h: 60 }, { w: 10, h: 10 }, { w: 0, h: 0 }]) {
        const d = layoutCounters(f, box, 'ar');
        for (const p of d.prims) for (const c of coords(p)) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y));
      }
    }
  });
  it('a figure handed in without the gate (huge counts) cannot hang the layout', () => {
    const t = Date.now();
    layoutCounters({ kind: 'counters', mode: 'base-ten', tens: 1e9, ones: 1e9 } as CountersFigure, { w: 300, h: 160 }, 'en');
    layoutCounters({ kind: 'counters', mode: 'ten-frame', filled: 1e9 } as CountersFigure, { w: 300, h: 160 }, 'en');
    layoutCounters({ kind: 'counters', mode: 'groups', shape: 'star', groups: [{ n: 1e9, crossed: 1e9 }] } as CountersFigure, { w: 300, h: 160 }, 'en');
    assert.ok(Date.now() - t < 500);
  });
});
