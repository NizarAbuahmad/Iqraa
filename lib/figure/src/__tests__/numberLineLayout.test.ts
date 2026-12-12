import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { layoutNumberLine, resolveNumberLine, type Drawing, type NumberLineFigure, type Prim } from '../index.ts';
import { LINE_COUNT_JUMPS, LINE_JUMP_ADD, LINE_JUMP_SUB, LINE_POINT, randomLine } from './lineGen.ts';

const fig = (raw: unknown): NumberLineFigure => {
  const f = resolveNumberLine(raw as Record<string, unknown>);
  assert.ok(f, JSON.stringify(raw));
  return f;
};
const ADD = fig(LINE_JUMP_ADD);
const SUB = fig(LINE_JUMP_SUB);
const POINT = fig(LINE_POINT);
const COUNT = fig(LINE_COUNT_JUMPS);

const BOXES = [{ w: 480, h: 200 }, { w: 320, h: 140 }, { w: 300, h: 160 }, { w: 220, h: 150 }];
const strip = (s: string) => s.replace(/[⁦⁧⁩]/g, '');
type TextPrim = Extract<Prim, { t: 'text' }>;
type LinePrim = Extract<Prim, { t: 'line' }>;
type PathPrim = Extract<Prim, { t: 'path' }>;
type DotPrim = Extract<Prim, { t: 'dot' }>;
const size = (p: TextPrim) => p.size ?? 14;
const widthOf = (p: TextPrim) => Math.max(10, (strip(p.s).length * size(p) * 8) / 14 + 4);
type Rect = { x0: number; x1: number; y0: number; y1: number };
const rectOf = (p: TextPrim): Rect => {
  const w = widthOf(p);
  const x0 = p.anchor === 'start' ? p.at.x : p.anchor === 'end' ? p.at.x - w : p.at.x - w / 2;
  return { x0, x1: x0 + w, y0: p.at.y - 0.86 * size(p), y1: p.at.y + 0.29 * size(p) };
};
const texts = (d: Drawing) => d.prims.flatMap(p => (p.t === 'text' ? [p] : [])) as TextPrim[];
const lines = (d: Drawing) => d.prims.flatMap(p => (p.t === 'line' ? [p] : [])) as LinePrim[];
const paths = (d: Drawing) => d.prims.flatMap(p => (p.t === 'path' ? [p] : [])) as PathPrim[];
const dots = (d: Drawing) => d.prims.flatMap(p => (p.t === 'dot' ? [p] : [])) as DotPrim[];
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const latin = (s: string) => strip(s).replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));

/** Every coordinate a primitive carries; a path is read command by command (M, L, Q). */
function coords(p: Prim): { x: number; y: number }[] {
  if (p.t === 'line') return [p.a, p.b];
  if (p.t === 'dot' || p.t === 'text') return [p.at];
  const out: { x: number; y: number }[] = [];
  for (const part of p.d.split(/(?=[MLQA])/)) {
    const nums = part.slice(1).trim().split(/\s+/).map(Number);
    assert.ok(nums.every(Number.isFinite), p.d);
    for (let i = 0; i + 1 < nums.length; i += 2) out.push({ x: nums[i]!, y: nums[i + 1]! });
  }
  return out;
}

/** The long horizontal line, the vertical ticks, the jump arcs (M…Q…) and their arrowheads (M…L…L). */
const parts = (d: Drawing) => {
  const ls = lines(d);
  const main = ls.filter(l => l.a.y === l.b.y);
  assert.equal(main.length, 1, 'one horizontal line');
  const ticks = ls.filter(l => l.a.x === l.b.x).sort((p, q) => p.a.x - q.a.x);
  const arcs = paths(d).filter(p => / Q /.test(p.d));
  const heads = paths(d).filter(p => !/ Q /.test(p.d));
  return { main: main[0]!, ticks, arcs, heads };
};
const num = (d: string) => d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);

describe('layoutNumberLine', () => {
  it('200 random lines × 4 boxes × both languages: everything finite and inside the box, and no two labels overlap', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const f = randomLine(seed * 13);
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutNumberLine(f, box, lang);
          const ctx = `${JSON.stringify(f)} ${lang} ${box.w}x${box.h}`;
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
            const r = rectOf(t);
            assert.ok(r.x0 >= 0 && r.x1 <= box.w && r.y0 >= 0 && r.y1 <= box.h, `${ctx}: ${t.s} leaves the box`);
          }
          for (let a = 0; a < ts.length; a++) {
            for (let b = a + 1; b < ts.length; b++) assert.ok(!overlap(rectOf(ts[a]!), rectOf(ts[b]!)), `${ctx}: ${ts[a]!.s} overlaps ${ts[b]!.s}`);
          }
        }
      }
    }
  });

  it('is to scale: a point at 25 % of the range sits at 25 % of the line', () => {
    const f = fig({ kind: 'number-line', from: 0, to: 100, step: 5, labels: 'ends', points: [{ at: 25, show: 'given' }, { at: 75, show: 'unknown', letter: '?' }] });
    for (const box of BOXES) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutNumberLine(f, box, lang);
        const { main } = parts(d);
        const x0 = Math.min(main.a.x, main.b.x);
        const len = Math.abs(main.b.x - main.a.x);
        const xs = dots(d).map(p => p.at.x).sort((a, b) => a - b);
        assert.equal(xs.length, 2);
        assert.ok(Math.abs((xs[0]! - x0) / len - 0.25) < 0.02, `${box.w}: ${(xs[0]! - x0) / len}`);
        assert.ok(Math.abs((xs[1]! - x0) / len - 0.75) < 0.02);
      }
    }
  });

  it('random lines: every point is to scale, and every jump runs between its own ticks', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const f = randomLine(seed * 3);
      const d = layoutNumberLine(f, { w: 400, h: 180 }, 'en');
      const { main, arcs } = parts(d);
      const x0 = Math.min(main.a.x, main.b.x);
      const len = Math.abs(main.b.x - main.a.x);
      const X = (v: number) => x0 + ((v - f.from) / (f.to - f.from)) * len;
      const dotXs = dots(d).map(p => p.at.x).sort((a, b) => a - b);
      const want = (f.points ?? []).map(p => X(p.at)).sort((a, b) => a - b);
      assert.equal(dotXs.length, want.length);
      dotXs.forEach((x, i) => assert.ok(Math.abs(x - want[i]!) < 0.2, `${JSON.stringify(f)}`));
      assert.equal(arcs.length, f.jumps?.length ?? 0);
      (f.jumps ?? []).forEach((j, i) => {
        const n = num(arcs[i]!.d);
        assert.ok(Math.abs(n[0]! - X(j.from)) < 0.2 && Math.abs(n[4]! - X(j.to)) < 0.2, `${arcs[i]!.d}`);
      });
    }
  });

  it('ticks are evenly spaced, one per step, from one end of the line to the other', () => {
    for (const f of [ADD, POINT, COUNT, fig({ kind: 'number-line', from: 50, to: 150, step: 50, labels: 'none', points: [{ at: 100, show: 'given' }] })]) {
      for (const box of BOXES) {
        const d = layoutNumberLine(f, box, 'en');
        const { main, ticks } = parts(d);
        const n = (f.to - f.from) / f.step;
        assert.equal(ticks.length, n + 1);
        const gap = (ticks.at(-1)!.a.x - ticks[0]!.a.x) / n;
        ticks.forEach((t, i) => assert.ok(Math.abs(t.a.x - (ticks[0]!.a.x + i * gap)) < 0.25, `tick ${i}`));
        assert.ok(Math.abs(ticks[0]!.a.x - Math.min(main.a.x, main.b.x)) < 0.2 && Math.abs(ticks.at(-1)!.a.x - Math.max(main.a.x, main.b.x)) < 0.2);
        // short: a tick is much shorter than the line.
        assert.ok(Math.abs(ticks[0]!.b.y - ticks[0]!.a.y) <= 14);
      }
    }
  });

  it('labels: the two ends and the given points for `ends`; every tick for `every`; only the given points for `none`', () => {
    const base = { kind: 'number-line', from: 0, to: 10, step: 1, points: [{ at: 4, show: 'given' }], jumps: [{ from: 4, to: 7 }] };
    const printed = (labels: string, lang: 'ar' | 'en', extra: object = {}) =>
      texts(layoutNumberLine(fig({ ...base, labels, ...extra }), { w: 400, h: 180 }, lang)).map(t => latin(t.s));
    for (const lang of ['ar', 'en'] as const) {
      assert.deepEqual(printed('ends', lang).sort(), ['0', '10', '4'].sort(), lang);
      assert.deepEqual(printed('every', lang).sort(), Array.from({ length: 11 }, (_, i) => String(i)).sort(), lang);
      assert.deepEqual(printed('none', lang), ['4'], lang);
    }
  });

  it('`every` never prints an unknown point’s tick, even for a figure that skipped the gate', () => {
    const f = { kind: 'number-line' as const, from: 0, to: 10, step: 1, labels: 'every' as const, points: [{ at: 4, show: 'unknown' as const, letter: '?' }, { at: 8, show: 'given' as const }] };
    const printed = texts(layoutNumberLine(f, { w: 400, h: 180 }, 'en')).map(t => t.s);
    assert.ok(!printed.includes('4'));
    assert.equal(printed.filter(s => /^\d+$/.test(s)).length, 10);
  });

  it('an unknown point is a dot with «؟» (Arabic) or «?» (English) above it, and nothing else about it', () => {
    for (const [lang, mark] of [['ar', '؟'], ['en', '?']] as const) {
      const d = layoutNumberLine(POINT, { w: 360, h: 160 }, lang);
      const q = texts(d).filter(t => strip(t.s) === mark);
      assert.equal(q.length, 1, lang);
      const dot = dots(d)[0]!;
      assert.ok(Math.abs(q[0]!.at.x - dot.at.x) < 0.2, 'centred on the point');
      assert.ok(q[0]!.at.y < dot.at.y, 'above it');
      assert.ok(texts(d).every(t => !/240/.test(latin(t.s))));
    }
  });

  it('the «؟» keeps clear of the jump arcs that land on its point', () => {
    for (const f of [ADD, SUB]) {
      for (const box of BOXES) {
        const d = layoutNumberLine(f, box, 'ar');
        const q = texts(d).find(t => strip(t.s) === '؟')!;
        assert.ok(q, 'the question mark is drawn');
        const r = rectOf(q);
        for (const a of paths(d)) {
          for (const c of coords(a)) assert.ok(!(c.x > r.x0 && c.x < r.x1 && c.y > r.y0 && c.y < r.y1), `${box.w}x${box.h}: ${a.d} runs through «؟»`);
        }
      }
    }
  });

  it('each jump is one arc above the line plus an arrowhead, running from its start to its `to`', () => {
    for (const f of [ADD, SUB, COUNT]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutNumberLine(f, { w: 400, h: 180 }, lang);
        const { main, ticks, arcs, heads } = parts(d);
        const yLine = main.a.y;
        const n = f.jumps!.length;
        assert.equal(arcs.length, n);
        assert.equal(heads.length, n);
        const X = (v: number) => ticks[(v - f.from) / f.step]!.a.x;
        f.jumps!.forEach((j, i) => {
          const nums = num(arcs[i]!.d);
          assert.equal(nums.length, 6, arcs[i]!.d);
          const [sx, sy, cx, cy, ex, ey] = nums as [number, number, number, number, number, number];
          assert.ok(Math.abs(sx - X(j.from)) < 0.25 && Math.abs(ex - X(j.to)) < 0.25, 'from → to');
          assert.ok(sy < yLine && ey < yLine && cy < sy, 'above the line');
          assert.equal(sy, ey);
          assert.ok(Math.abs(cx - (sx + ex) / 2) < 0.25, 'symmetric');
          // The arrowhead's tip is the arc's end; its barbs are behind it, on the side the arc came from.
          const h = num(heads[i]!.d);
          assert.equal(h.length, 6, heads[i]!.d);
          assert.ok(Math.abs(h[2]! - ex) < 0.25 && Math.abs(h[3]! - ey) < 0.25, `the tip of ${heads[i]!.d} is at ${ex},${ey}`);
          // The barbs trail the tip: on average above it, where the arc comes down from.
          assert.ok((h[1]! + h[5]!) / 2 < ey, 'the barbs sit above the tip');
          assert.ok(Math.hypot(h[0]! - ex, h[1]! - ey) > 2 && Math.hypot(h[4]! - ex, h[5]! - ey) > 2, 'the barbs have length');
        });
        // Direction: increasing for an addition, decreasing for a subtraction.
        const dir = Math.sign(f.jumps![0]!.to - f.jumps![0]!.from);
        for (const a of arcs) { const n2 = num(a.d); assert.equal(Math.sign(n2[4]! - n2[0]!), dir, a.d); }
      }
    }
  });

  it('numbers are never mirrored: an Arabic line still increases from left to right', () => {
    for (const lang of ['ar', 'en'] as const) {
      const d = layoutNumberLine(COUNT, { w: 400, h: 180 }, lang);
      const lab = texts(d).filter(t => /^\d+$/.test(latin(t.s))).map(t => ({ v: Number(latin(t.s)), x: t.at.x })).sort((a, b) => a.v - b.v);
      assert.deepEqual(lab.map(l => l.v), [0, 4, 9, 20]);
      for (let i = 1; i < lab.length; i++) assert.ok(lab[i]!.x > lab[i - 1]!.x, `${lang}: ${lab[i - 1]!.v} left of ${lab[i]!.v}`);
      const { ticks, arcs } = parts(d);
      assert.ok(ticks[0]!.a.x < ticks.at(-1)!.a.x);
      assert.ok(num(arcs[0]!.d)[0]! < num(arcs[0]!.d)[4]!, 'an increasing jump goes right');
    }
    const sub = parts(layoutNumberLine(SUB, { w: 400, h: 180 }, 'ar')).arcs[0]!;
    assert.ok(num(sub.d)[0]! > num(sub.d)[4]!, 'a decreasing jump goes left, in Arabic too');
  });

  it('prints digits as Arabic-Indic in Arabic and Latin in English', () => {
    const ar = texts(layoutNumberLine(COUNT, { w: 400, h: 180 }, 'ar')).map(t => strip(t.s));
    assert.ok(ar.includes('٢٠') && ar.includes('٤') && ar.includes('٩'), ar.join('|'));
    assert.ok(!ar.some(s => /[0-9]/.test(s)));
    const en = texts(layoutNumberLine(COUNT, { w: 400, h: 180 }, 'en')).map(t => t.s);
    assert.ok(en.includes('20') && en.includes('4') && en.includes('9'), en.join('|'));
  });

  it('every tick of a crowded `every` line is labelled without two labels overlapping', () => {
    const f = fig({ kind: 'number-line', from: 980, to: 1000, step: 1, labels: 'every', points: [{ at: 990, show: 'given' }] });
    for (const box of BOXES) {
      for (const lang of ['ar', 'en'] as const) {
        const ts = texts(layoutNumberLine(f, box, lang));
        assert.equal(ts.length, 21, `${box.w}x${box.h}`);
        for (let a = 0; a < ts.length; a++) for (let b = a + 1; b < ts.length; b++) assert.ok(!overlap(rectOf(ts[a]!), rectOf(ts[b]!)), `${box.w}x${box.h} ${lang}: ${ts[a]!.s} / ${ts[b]!.s}`);
      }
    }
  });

  it('draws the same thing for the same figure, and never mutates it', () => {
    const before = JSON.stringify(ADD);
    assert.deepEqual(layoutNumberLine(ADD, { w: 300, h: 160 }, 'ar'), layoutNumberLine(ADD, { w: 300, h: 160 }, 'ar'));
    assert.equal(JSON.stringify(ADD), before);
  });

  it('a tiny box still returns finite primitives and never throws', () => {
    for (const f of [ADD, SUB, POINT, COUNT]) {
      for (const box of [{ w: 60, h: 60 }, { w: 10, h: 10 }, { w: 0, h: 0 }]) {
        const d = layoutNumberLine(f, box, 'ar');
        for (const p of d.prims) for (const c of coords(p)) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y));
      }
    }
  });
});
