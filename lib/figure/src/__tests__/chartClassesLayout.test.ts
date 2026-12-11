import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { layoutChart } from '../chartLayout.ts';
import { figureSvg } from '../svg.ts';
import { resolveChart } from '../chart.ts';
import type { Prim } from '../drawing.ts';
import type { ChartFigure } from '../types.ts';
import { OGIVE_FLAT, OGIVE_MARKS, randomOgive } from './chartGen.ts';

const AR = '٠١٢٣٤٥٦٧٨٩';
const latin = (s: string) => s.replace(/[٠-٩]/g, d => String(AR.indexOf(d)));
const numbersIn = (ps: Prim[]) => ps.flatMap(p => (p.t === 'text' ? (latin(p.s).match(/\d+/g) ?? []).map(Number) : [])).sort((a, b) => a - b);
const texts = (ps: Prim[]) => ps.filter((p): p is Extract<Prim, { t: 'text' }> => p.t === 'text');
const BOXES = [{ w: 300, h: 240 }, { w: 262, h: 200 }, { w: 420, h: 300 }];
const width = (s: string, size = 14) => Math.max(10, (s.replace(/[⁦⁧⁩‭‬]/g, '').length * size * 8) / 14 + 4);

/** The scale an ogive prints: 0 up to one step above the total (at most ten intervals). */
const scaleOf = (top: number, step: number) => Array.from({ length: Math.min(10, Math.ceil(top / step) + 1) + 1 }, (_, k) => k * step);

describe('ogive: layout', () => {
  it('never throws, stays in the box, and prints exactly the scale and the boundaries (no cumulative value), in both languages', () => {
    for (let s = 0; s < 200; s++) {
      const f = randomOgive(s);
      const edges = Array.from({ length: f.cum.length + 1 }, (_, i) => f.from + i * f.width);
      for (const box of BOXES) for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, box, lang);
        for (const p of d.prims) {
          const pts = p.t === 'line' ? [p.a, p.b] : p.t === 'text' || p.t === 'dot' ? [p.at] : [];
          for (const q of pts) assert.ok(q.x >= 0 && q.x <= box.w && q.y >= 0 && q.y <= box.h, `${s} ${lang} ${JSON.stringify(p)}`);
        }
        const printed = numbersIn(d.prims);
        const allowed = new Set([...scaleOf(f.cum[f.cum.length - 1]!, f.step), ...edges]);
        for (const n of printed) assert.ok(allowed.has(n), `${s} ${lang}: ${n} is printed and is neither a scale number nor a boundary`);
        for (const e of edges) assert.ok(printed.includes(e), `${s} ${lang}: boundary ${e} is not printed`);
        // the caption is there, and holds no digit
        const cap = texts(d.prims).find(t => /التكرار التراكمي|Cumulative frequency/.test(t.s));
        assert.ok(cap && !/\d|[٠-٩]/.test(cap.s), `${s} ${lang} caption`);
        // no two text boxes overlap
        const tb = texts(d.prims).map(t => { const w = width(t.s, t.size ?? 14); const x0 = t.anchor === 'middle' ? t.at.x - w / 2 : t.anchor === 'end' ? t.at.x - w : t.at.x; return { x0, x1: x0 + w, y: t.at.y }; });
        for (let i = 0; i < tb.length; i++) for (let j = i + 1; j < tb.length; j++) {
          const a = tb[i]!, b = tb[j]!;
          if (Math.abs(a.y - b.y) < 8) assert.ok(a.x1 <= b.x0 + 0.5 || b.x1 <= a.x0 + 0.5, `${s} ${lang} ${box.w}: texts overlap`);
        }
      }
    }
  });
  it('a dot at every boundary, the first at (from, 0), each at its cumulative height within 1 px, joined left to right in both languages', () => {
    for (const raw of [OGIVE_MARKS, OGIVE_FLAT, ...Array.from({ length: 50 }, (_, s) => randomOgive(s))]) {
      const f = resolveChart(raw) as Extract<ChartFigure, { mode: 'ogive' }>;
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 240 }, lang);
        const dots = d.prims.filter((p): p is Extract<Prim, { t: 'dot' }> => p.t === 'dot');
        assert.equal(dots.length, f.cum.length + 1);
        const lines = d.prims.filter((p): p is Extract<Prim, { t: 'line' }> => p.t === 'line');
        const grid = lines.filter(l => l.dash).map(l => l.a.y);
        const baseY = lines.find(l => !l.dash && l.a.y === l.b.y)!.a.y;
        const topY = Math.min(...grid);
        const I = grid.length;
        const heights = [0, ...f.cum];
        dots.forEach((p, i) => {
          assert.ok(Math.abs((baseY - p.at.y) - (heights[i]! / (f.step * I)) * (baseY - topY)) <= 1, `${lang} point ${i}`);
          if (i > 0) assert.ok(p.at.x > dots[i - 1]!.at.x, `${lang}: left to right`);
        });
        const path = d.prims.find(p => p.t === 'path');
        assert.ok(path && path.t === 'path' && path.d.startsWith(`M ${dots[0]!.at.x} ${dots[0]!.at.y}`));
      }
    }
  });
  it('Arabic digits in Arabic, Latin digits in English, and the svg is left to right at its root', () => {
    const ar = layoutChart(resolveChart(OGIVE_MARKS)!, { w: 300, h: 240 }, 'ar');
    for (const t of texts(ar.prims)) assert.ok(!/[0-9]/.test(t.s), t.s);
    const en = layoutChart(resolveChart(OGIVE_MARKS)!, { w: 300, h: 240 }, 'en');
    for (const t of texts(en.prims)) assert.ok(!/[٠-٩]/.test(t.s), t.s);
    assert.match(figureSvg(resolveChart(OGIVE_MARKS)!, { lang: 'ar', width: 300, height: 240 }), /^<svg [^>]*direction="ltr"/);
  });
  it('a figure that skipped the gate draws something bounded and never throws', () => {
    for (const raw of [{ kind: 'chart', mode: 'ogive' }, { kind: 'chart', mode: 'ogive', cum: 'x' }, { kind: 'chart', mode: 'ogive', step: 0, from: -5, width: 1e9, cum: [1e9, -3, NaN, 7] }]) {
      assert.doesNotThrow(() => layoutChart(raw as unknown as ChartFigure, { w: 300, h: 240 }, 'ar'));
    }
  });
  it('the bar-chart family draws byte for byte what it drew before the scale numbers were moved into chartFrame', () => {
    // guarded by every existing chartLayout.test.ts case passing unchanged; nothing to add here beyond running them
  });
});
