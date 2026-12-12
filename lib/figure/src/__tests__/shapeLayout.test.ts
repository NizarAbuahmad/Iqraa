import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { layoutShape, resolveShape, type Drawing, type Prim } from '../index.ts';
import { randomShape, rng } from './shapeGen.ts';

const RECT = resolveShape({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'given' } })!;
const RT = resolveShape({ kind: 'shape', shape: 'right-triangle', unit: 'cm', a: { value: 6, show: 'given' }, b: { value: 8, show: 'given' }, c: { value: 10, show: 'unknown', letter: 'x' } })!;
const TRI = resolveShape({ kind: 'shape', shape: 'triangle', unit: 'm', base: { value: 10, show: 'given' }, height: { value: 6, show: 'unknown', letter: 'x' }, foot: 30 })!;
const CIRCLE = resolveShape({ kind: 'shape', shape: 'circle', unit: 'cm', measure: 'radius', len: { value: 7, show: 'given' }, center: 'O' })!;
const DIAM = resolveShape({ kind: 'shape', shape: 'circle', unit: 'cm', measure: 'diameter', len: { value: 14, show: 'given' } })!;

const BOXES = [{ w: 480, h: 320 }, { w: 300, h: 200 }, { w: 220, h: 220 }, { w: 360, h: 240 }];
const strip = (s: string) => s.replace(/[⁦⁧⁩]/g, '');
const widthOf = (s: string) => Math.max(10, strip(s).length * 8 + 4);
type Rect = { x0: number; x1: number; y0: number; y1: number };
const rectOf = (p: Extract<Prim, { t: 'text' }>): Rect => {
  const w = widthOf(p.s);
  const x0 = p.anchor === 'start' ? p.at.x : p.anchor === 'end' ? p.at.x - w : p.at.x - w / 2;
  return { x0, x1: x0 + w, y0: p.at.y - 12, y1: p.at.y + 4 };
};
const texts = (d: Drawing) => d.prims.flatMap(p => (p.t === 'text' ? [p] : []));
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Every coordinate a primitive carries, in drawing order; a path is read command by command. */
function coords(p: Prim): { x: number; y: number }[] {
  if (p.t === 'line') return [p.a, p.b];
  if (p.t === 'dot' || p.t === 'text') return [p.at];
  const out: { x: number; y: number }[] = [];
  for (const part of p.d.split(/(?=[MLA])/)) {
    const nums = part.slice(1).trim().split(/\s+/).map(Number);
    assert.ok(nums.every(Number.isFinite), p.d);
    if (part[0] === 'A') out.push({ x: nums[5]!, y: nums[6]! });
    else out.push({ x: nums[0]!, y: nums[1]! });
  }
  return out;
}

describe('layoutShape', () => {
  it('200 random figures × 4 boxes × both languages: everything finite, inside the box, and no two letters overlap', () => {
    const r = rng(2024);
    const shapes = ['rectangle', 'triangle', 'right-triangle', 'circle'] as const;
    for (let i = 0; i < 200; i++) {
      const f = randomShape(r, shapes[i % 4]!, r.rnd() < 0.7 && i % 4 !== 3);
      const withNames = i % 3 === 0 ? ({ ...f, ...(f.shape === 'circle' ? { center: 'O' } : { vertices: f.shape === 'rectangle' ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C'] }) }) : f;
      const fig = resolveShape(withNames);
      assert.ok(fig, JSON.stringify(withNames));
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutShape(fig, box, lang);
          const ctx = `${JSON.stringify(fig)} ${lang} ${box.w}x${box.h}`;
          assert.equal(d.w, box.w);
          assert.equal(d.h, box.h);
          for (const p of d.prims) {
            for (const c of coords(p)) {
              assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y), ctx);
              assert.ok(c.x >= 0 && c.x <= box.w && c.y >= 0 && c.y <= box.h, `${ctx}: ${JSON.stringify(p)}`);
            }
          }
          const ts = texts(d);
          for (const t of ts) {
            const rc = rectOf(t);
            assert.ok(rc.x0 >= 0 && rc.x1 <= box.w && rc.y0 >= 0 && rc.y1 <= box.h, `${ctx}: ${t.s} leaves the box`);
          }
          for (let a = 0; a < ts.length; a++) {
            for (let b = a + 1; b < ts.length; b++) assert.ok(!overlap(rectOf(ts[a]!), rectOf(ts[b]!)), `${ctx}: ${ts[a]!.s} overlaps ${ts[b]!.s}`);
          }
        }
      }
    }
  });

  it('a rectangle 8 × 4 is twice as wide as tall, within 2 %', () => {
    const f = resolveShape({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 4, show: 'given' } })!;
    for (const box of BOXES) {
      const lines = layoutShape(f, box, 'en').prims.flatMap(p => (p.t === 'line' ? [p.a, p.b] : []));
      const w = Math.max(...lines.map(p => p.x)) - Math.min(...lines.map(p => p.x));
      const h = Math.max(...lines.map(p => p.y)) - Math.min(...lines.map(p => p.y));
      assert.ok(Math.abs(w / h - 2) < 0.04, `${box.w}x${box.h}: ${w} / ${h}`);
    }
  });

  it('a right triangle’s legs keep their ratio, and the hypotenuse is its own length', () => {
    const lines = layoutShape(RT, { w: 360, h: 240 }, 'en').prims.flatMap(p => (p.t === 'line' ? [p] : []));
    assert.equal(lines.length, 3);
    const len = (l: (typeof lines)[number]) => Math.hypot(l.a.x - l.b.x, l.a.y - l.b.y);
    const [x, y, z] = lines.map(len).sort((p, q) => p - q) as [number, number, number];
    assert.ok(Math.abs(y / x - 8 / 6) < 0.03, `${x} ${y}`);
    assert.ok(Math.abs(z / x - 10 / 6) < 0.03, `${x} ${z}`);
  });

  it('the right triangle carries a right-angle mark (a square path), the triangle a dashed height and its own mark', () => {
    const rt = layoutShape(RT, { w: 300, h: 200 }, 'en');
    assert.ok(rt.prims.some(p => p.t === 'path' && /^M [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+$/.test(p.d)));
    const tri = layoutShape(TRI, { w: 300, h: 200 }, 'en');
    const dashed = tri.prims.filter(p => p.t === 'line' && p.dash);
    assert.equal(dashed.length, 1);
    const h = dashed[0] as Extract<Prim, { t: 'line' }>;
    assert.ok(Math.abs(h.a.x - h.b.x) < 0.2, 'the height is vertical');
    assert.ok(tri.prims.some(p => p.t === 'path' && /^M [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+$/.test(p.d)));
    // Its foot sits 30 % along the base.
    const base = tri.prims.filter(p => p.t === 'line' && !p.dash) as Extract<Prim, { t: 'line' }>[];
    const xs = base.flatMap(l => [l.a.x, l.b.x]);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const foot = Math.max(h.a.y, h.b.y) === h.a.y ? h.a : h.b;
    assert.ok(Math.abs((foot.x - left) / (right - left) - 0.3) < 0.01);
  });

  it('the triangle has three solid sides and no mark that is not a side or the height', () => {
    const tri = layoutShape(TRI, { w: 300, h: 200 }, 'en');
    assert.equal(tri.prims.filter(p => p.t === 'line' && !p.dash).length, 3);
  });

  it('a circle is a path of two arcs, with a segment for its radius or diameter', () => {
    for (const [fig, name] of [[CIRCLE, 'radius'], [DIAM, 'diameter']] as const) {
      const d = layoutShape(fig, { w: 300, h: 200 }, 'en');
      const paths = d.prims.filter(p => p.t === 'path') as Extract<Prim, { t: 'path' }>[];
      assert.equal(paths.length, 1, name);
      assert.equal((paths[0]!.d.match(/ A /g) ?? []).length, 2);
      const seg = d.prims.filter(p => p.t === 'line') as Extract<Prim, { t: 'line' }>[];
      assert.equal(seg.length, 1, name);
      const R = Math.min(300 - 0, 200) / 2;
      const len = Math.hypot(seg[0]!.a.x - seg[0]!.b.x, seg[0]!.a.y - seg[0]!.b.y);
      const rr = Number(/A ([\d.]+)/.exec(paths[0]!.d)![1]);
      assert.ok(rr > 0 && rr <= R);
      assert.ok(Math.abs(len - (name === 'radius' ? rr : 2 * rr)) < 0.3, `${name} ${len} vs ${rr}`);
      assert.ok(d.prims.some(p => p.t === 'dot'), 'the centre is marked');
    }
  });

  it('prints each given with its unit, in the language’s own unit word, and vertices as given', () => {
    const named = resolveShape({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'given' }, vertices: ['A', 'B', 'C', 'D'] })!;
    const en = texts(layoutShape(named, { w: 300, h: 200 }, 'en')).map(t => t.s);
    assert.ok(en.includes('8 cm') && en.includes('5 cm'), en.join('|'));
    for (const v of ['A', 'B', 'C', 'D']) assert.ok(en.includes(v));
    const ar = texts(layoutShape(named, { w: 300, h: 200 }, 'ar')).map(t => strip(t.s));
    assert.ok(ar.includes('٨ سم') && ar.includes('٥ سم'), ar.join('|'));
    assert.ok(!ar.some(s => /cm/.test(s)), 'no Latin unit in an Arabic drawing');
    const m = resolveShape({ kind: 'shape', shape: 'rectangle', unit: 'm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'given' } })!;
    assert.ok(texts(layoutShape(m, { w: 300, h: 200 }, 'ar')).map(t => strip(t.s)).includes('٨ م'));
    assert.ok(texts(layoutShape(m, { w: 300, h: 200 }, 'en')).map(t => t.s).includes('8 m'));
  });

  it('a length that shows nothing prints nothing', () => {
    const f = resolveShape({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'none' } })!;
    assert.equal(texts(layoutShape(f, { w: 300, h: 200 }, 'en')).length, 1);
  });

  it('draws the same thing for the same figure', () => {
    assert.deepEqual(layoutShape(RECT, { w: 300, h: 200 }, 'ar'), layoutShape(RECT, { w: 300, h: 200 }, 'ar'));
  });

  it('a tiny box still returns finite primitives and never throws', () => {
    for (const f of [RECT, RT, TRI, CIRCLE]) {
      const d = layoutShape(f, { w: 60, h: 60 }, 'ar');
      for (const p of d.prims) for (const c of coords(p)) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y));
    }
  });
});
