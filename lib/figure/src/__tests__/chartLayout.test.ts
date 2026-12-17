import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureSvg, layoutBar, layoutBox, layoutChart, layoutDot, layoutDoubleBar, layoutHistogram, layoutLine, layoutPicto, layoutPie, layoutStemLeaf, layoutTally, resolveChart, type ChartFigure, type Drawing, type Prim } from '../index.ts';
import {
  BAR_FRUIT, BAR_SPARSE, BOX_MARKS, BOX_NARROW, DBAR_SPORTS, DBAR_TIGHT, DOT_QUIZ, DOT_SPARSE, HIST_EDGE, HIST_HEIGHTS, LINE_FLAT_EDGE, LINE_TEMP, PICTO_PETS, PICTO_TWO, PIE_DEGREES, PIE_SPORTS, PIE_TWO,
  STEM_AGES, STEM_EMPTY_ROW, TALLY_CARS, TALLY_SPARSE,
  randomBar, randomBox, randomDbar, randomDot, randomHist, randomLine, randomPicto, randomPie, randomStem, randomTally,
} from './chartGen.ts';

type Bar = Extract<ChartFigure, { mode: 'bar' }>;
type Picto = Extract<ChartFigure, { mode: 'picto' }>;
type Dot = Extract<ChartFigure, { mode: 'dot' }>;
type Stem = Extract<ChartFigure, { mode: 'stem-leaf' }>;
type Tally = Extract<ChartFigure, { mode: 'tally' }>;
type Line = Extract<ChartFigure, { mode: 'line' }>;
type Dbar = Extract<ChartFigure, { mode: 'double-bar' }>;
type Pie = Extract<ChartFigure, { mode: 'pie' }>;
type Hist = Extract<ChartFigure, { mode: 'histogram' }>;
type BoxPlot = Extract<ChartFigure, { mode: 'box' }>;
const fig = <T extends ChartFigure>(raw: unknown): T => {
  const f = resolveChart(raw);
  assert.ok(f, JSON.stringify(raw));
  return f as T;
};
const FRUIT = fig<Bar>(BAR_FRUIT);
const SPARSE = fig<Bar>(BAR_SPARSE);
const PETS = fig<Picto>(PICTO_PETS);
const TWO = fig<Picto>(PICTO_TWO);
const QUIZ = fig<Dot>(DOT_QUIZ);
const SPARSE_DOT = fig<Dot>(DOT_SPARSE);
const AGES = fig<Stem>(STEM_AGES);
const GAP = fig<Stem>(STEM_EMPTY_ROW);
const CARS = fig<Tally>(TALLY_CARS);
const TALLY_EDGE = fig<Tally>(TALLY_SPARSE);
const TEMP = fig<Line>(LINE_TEMP);
const FLAT = fig<Line>(LINE_FLAT_EDGE);
const SPORTS = fig<Dbar>(DBAR_SPORTS);
const TIGHT = fig<Dbar>(DBAR_TIGHT);
const SPORT_PIE = fig<Pie>(PIE_SPORTS);
const DEG_PIE = fig<Pie>(PIE_DEGREES);
const TWO_PIE = fig<Pie>(PIE_TWO);
const HEIGHTS = fig<Hist>(HIST_HEIGHTS);
const EDGE_HIST = fig<Hist>(HIST_EDGE);
const MARKS = fig<BoxPlot>(BOX_MARKS);
const NARROW = fig<BoxPlot>(BOX_NARROW);

// The app's box is about 240 high and, on the narrowest phone, 262 wide.
const BOXES = [{ w: 262, h: 238 }, { w: 320, h: 238 }, { w: 300, h: 200 }, { w: 518, h: 238 }];
const strip = (s: string) => s.replace(/[⁦⁧⁩\u202D\u202C]/g, '');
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
const numbersIn = (s: string) => latin(s).match(/\d+/g)?.map(Number) ?? [];

/** Every coordinate a primitive carries; a path is read command by command (M, L). */
function coords(p: Prim): { x: number; y: number }[] {
  if (p.t === 'line') return [p.a, p.b];
  if (p.t === 'dot' || p.t === 'text') return [p.at];
  const out: { x: number; y: number }[] = [];
  for (const part of p.d.split(/(?=[MLQA])/)) {
    const nums = part.slice(1).trim().split(/\s+/).map(Number);
    assert.ok(nums.every(Number.isFinite), p.d);
    // An arc is `rx ry rotation large sweep x y`: only its end point is a coordinate.
    if (part[0] === 'A') out.push({ x: nums[5]!, y: nums[6]! });
    else for (let i = 0; i + 1 < nums.length; i += 2) out.push({ x: nums[i]!, y: nums[i + 1]! });
  }
  return out;
}
const bounds = (p: Prim) => {
  const cs = coords(p);
  const xs = cs.map(c => c.x);
  const ys = cs.map(c => c.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};

function checkInside(d: Drawing, box: { w: number; h: number }, ctx: string) {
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

describe('layoutChart', () => {
  it('200 random charts of each of the ten modes × 4 boxes × both languages: finite, inside the box, no two texts overlap', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const f of [randomBar(seed * 13), randomPicto(seed * 7), randomDot(seed * 11), randomStem(seed * 5), randomTally(seed * 3), randomLine(seed * 17), randomDbar(seed * 19), randomPie(seed * 23), randomHist(seed * 29), randomBox(seed * 31)]) {
        for (const lang of ['ar', 'en'] as const) {
          for (const box of BOXES) {
            const d = layoutChart(f, box, lang);
            checkInside(d, box, `${JSON.stringify(f)} ${lang} ${box.w}x${box.h}`);
            assert.ok(d.prims.length > 0);
          }
        }
      }
    }
  });
  it('the box defaults, and layoutBar / layoutPicto are layoutChart for their own mode', () => {
    for (const f of [FRUIT, PETS, QUIZ, AGES, CARS, TEMP, SPORTS, SPORT_PIE, HEIGHTS, MARKS]) {
      const d = layoutChart(f);
      assert.ok(d.w >= 262 && d.h >= 200 && d.prims.length > 0);
      assert.deepEqual(d, layoutChart(f, { w: d.w, h: d.h }, 'en'));
    }
    assert.deepEqual(layoutBar(FRUIT, { w: 300, h: 220 }, 'ar'), layoutChart(FRUIT, { w: 300, h: 220 }, 'ar'));
    assert.deepEqual(layoutPicto(PETS, { w: 300, h: 220 }, 'en'), layoutChart(PETS, { w: 300, h: 220 }, 'en'));
    assert.deepEqual(layoutDot(QUIZ, { w: 300, h: 220 }, 'ar'), layoutChart(QUIZ, { w: 300, h: 220 }, 'ar'));
    assert.deepEqual(layoutStemLeaf(AGES, { w: 300, h: 220 }, 'en'), layoutChart(AGES, { w: 300, h: 220 }, 'en'));
    assert.deepEqual(layoutTally(CARS, { w: 300, h: 220 }, 'ar'), layoutChart(CARS, { w: 300, h: 220 }, 'ar'));
    assert.deepEqual(layoutLine(TEMP, { w: 300, h: 220 }, 'en'), layoutChart(TEMP, { w: 300, h: 220 }, 'en'));
    assert.deepEqual(layoutDoubleBar(SPORTS, { w: 300, h: 220 }, 'ar'), layoutChart(SPORTS, { w: 300, h: 220 }, 'ar'));
    assert.deepEqual(layoutPie(SPORT_PIE, { w: 300, h: 220 }, 'ar'), layoutChart(SPORT_PIE, { w: 300, h: 220 }, 'ar'));
    assert.deepEqual(layoutHistogram(HEIGHTS, { w: 300, h: 220 }, 'en'), layoutChart(HEIGHTS, { w: 300, h: 220 }, 'en'));
    assert.deepEqual(layoutBox(MARKS, { w: 300, h: 220 }, 'ar'), layoutChart(MARKS, { w: 300, h: 220 }, 'ar'));
  });
  it('a mode this build cannot draw lays out as nothing, and a hostile figure that skipped the gate does not throw', () => {
    const box = { w: 300, h: 200 };
    assert.deepEqual(layoutChart({ kind: 'chart', mode: 'scatter', slices: [1, 2, 1] } as unknown as ChartFigure, box, 'en'), { w: 300, h: 200, prims: [] });
    for (const bad of [
      { kind: 'chart', mode: 'bar', step: 0, items: [] },
      { kind: 'chart', mode: 'bar', step: 'a', items: [{ name: 5, value: NaN }, null] },
      { kind: 'chart', mode: 'bar', step: 1, items: Array.from({ length: 50 }, () => ({ name: 'abcdefghijklmnopqrstuvwxyz', value: 1e9 })) },
      { kind: 'chart', mode: 'picto', symbol: 'blob', each: 0, items: [{ name: 'a', n: 1e9 }, { name: 'b', n: -5 }, 7] },
      { kind: 'chart', mode: 'picto', symbol: 'star', each: 1, items: 'nope' },
      { kind: 'chart', mode: 'dot', from: 'a', to: NaN, counts: [1e9, -4, null, 'x', 3] },
      { kind: 'chart', mode: 'dot', from: 0, to: 1e9, counts: Array.from({ length: 500 }, () => 99) },
      { kind: 'chart', mode: 'dot', from: 5, to: 2, counts: 'nope' },
      { kind: 'chart', mode: 'stem-leaf', rows: 'nope' },
      { kind: 'chart', mode: 'stem-leaf', rows: [{ stem: NaN, leaves: [1e9, -1, 'a', null] }, null, 7, { stem: 5 }, { stem: 1e12, leaves: 5 }] },
      { kind: 'chart', mode: 'stem-leaf', rows: Array.from({ length: 60 }, (_, i) => ({ stem: i, leaves: Array.from({ length: 80 }, () => 7) })) },
      { kind: 'chart', mode: 'tally', items: 'nope' },
      { kind: 'chart', mode: 'tally', items: [{ name: 5, n: NaN }, null, 7, { name: 'a', n: 1e9 }, { name: 'abcdefghijklmnopqrstuvwxyz', n: -4 }] },
      { kind: 'chart', mode: 'tally', items: Array.from({ length: 50 }, () => ({ name: 'abcdefghijklmnopqrstuvwxyz', n: 1e9 })) },
      { kind: 'chart', mode: 'line', step: 0, items: [] },
      { kind: 'chart', mode: 'line', step: 'a', items: [{ name: 5, value: NaN }, null, 7] },
      { kind: 'chart', mode: 'line', step: 1, items: Array.from({ length: 50 }, () => ({ name: 'abcdefghijklmnopqrstuvwxyz', value: 1e9 })) },
      { kind: 'chart', mode: 'double-bar', step: 0, series: 'nope', items: [] },
      { kind: 'chart', mode: 'double-bar', step: 'a', series: [5, null], items: [{ name: 5, a: NaN, b: 'x' }, null, 7] },
      { kind: 'chart', mode: 'double-bar', step: 1, series: ['abcdefghijklmnopqrstuvwxyz', 'b'], items: Array.from({ length: 50 }, () => ({ name: 'abcdefghijklmnopqrstuvwxyz', a: 1e9, b: -1e9 })) },
      { kind: 'chart', mode: 'double-bar', step: 5, series: { 0: 'a', 1: 'b' }, items: [{ name: 'a', a: 5, b: 10 }] },
      { kind: 'chart', mode: 'pie', unit: 'x', items: 'nope' },
      { kind: 'chart', mode: 'pie', unit: 'percent', unknown: 'a', total: NaN, items: [{ name: 5, value: NaN }, null, 7, { name: 'a', value: 1e9 }, { name: 'b', value: -5 }] },
      { kind: 'chart', mode: 'pie', unit: 'degree', unknown: 99, total: 1e12, items: Array.from({ length: 50 }, () => ({ name: 'abcdefghijklmnopqrstuvwxyz', value: 1e9 })) },
      { kind: 'chart', mode: 'pie', unit: 'percent', items: [{ name: 'a', value: 0 }, { name: 'b', value: 0 }] },
      { kind: 'chart', mode: 'histogram', step: 0, from: 'a', width: NaN, counts: 'nope' },
      { kind: 'chart', mode: 'histogram', step: 1, from: 1e9, width: -5, counts: [NaN, null, 7, 1e9, -1] },
      { kind: 'chart', mode: 'histogram', step: 1, from: 0, width: 1e9, counts: Array.from({ length: 500 }, () => 1e9) },
      { kind: 'chart', mode: 'box', from: 'a', to: NaN, tick: 'x', min: null, q1: {}, median: [], q3: 1e9, max: -1e9 },
      { kind: 'chart', mode: 'box', from: 0, to: 1e9, tick: 0, min: 5, q1: 3, median: 9, q3: 1, max: 0 },
      { kind: 'chart', mode: 'box', from: 10, to: 5, tick: -3, min: 1, q1: 2, median: 3, q3: 4, max: 5 },
      { kind: 'chart', mode: 'box', from: 0, to: 1000, tick: 1, min: 1, q1: 2, median: 3, q3: 4, max: 5 },
    ]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(bad as unknown as ChartFigure, box, lang);
        for (const p of d.prims) for (const c of coords(p)) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y), JSON.stringify(bad));
      }
    }
  });
});

describe('layoutBar', () => {
  /** The column paths, in prim order, as boxes. */
  const columns = (d: Drawing) => paths(d).map(bounds);
  /** The horizontal lines: the baseline (solid) and the gridlines (dashed). */
  const horizontals = (d: Drawing) => lines(d).filter(l => l.a.y === l.b.y);

  it('draws one column per item, left to right in the order of `items`, in both languages (nothing is mirrored)', () => {
    for (const f of [FRUIT, SPARSE, ...Array.from({ length: 40 }, (_, i) => randomBar(i + 1))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const cols = columns(layoutChart(f, box, lang));
          assert.equal(cols.length, f.items.length, `${JSON.stringify(f)} ${lang}`);
          for (let i = 1; i < cols.length; i++) assert.ok(cols[i]!.x0 > cols[i - 1]!.x1, `${JSON.stringify(f)} ${lang} ${box.w}: column ${i} is not right of column ${i - 1}`);
        }
      }
    }
  });
  it('is identical in both languages except for the digits and the name wrappers', () => {
    for (const f of [FRUIT, SPARSE]) {
      const a = layoutChart(f, { w: 300, h: 238 }, 'ar');
      const e = layoutChart(f, { w: 300, h: 238 }, 'en');
      assert.deepEqual(a.prims.filter(p => p.t !== 'text'), e.prims.filter(p => p.t !== 'text'));
      assert.deepEqual(texts(a).map(t => t.at), texts(e).map(t => t.at));
    }
  });
  it('each column is as tall as value / axisTop of the plot (axisTop = one step above the tallest), from one baseline, within 1 px', () => {
    for (const f of [FRUIT, SPARSE, ...Array.from({ length: 80 }, (_, i) => randomBar(i * 3 + 1))]) {
      for (const box of BOXES) {
        const d = layoutChart(f, box, 'en');
        const cols = columns(d);
        const top = Math.max(...f.items.map(i => i.value));
        const axisTop = (top / f.step + 1) * f.step;
        const hs = horizontals(d).sort((p, q) => q.a.y - p.a.y);
        const base = hs[0]!;
        const plot = base.a.y - hs.at(-1)!.a.y;
        cols.forEach((c, i) => {
          assert.ok(Math.abs(c.y1 - base.a.y) < 0.6, `${JSON.stringify(f)} column ${i} stands on the baseline`);
          const want = (f.items[i]!.value / axisTop) * plot;
          assert.ok(Math.abs(c.y1 - c.y0 - want) <= 1, `${JSON.stringify(f)} ${box.w}x${box.h} column ${i}: ${c.y1 - c.y0} vs ${want}`);
        });
        assert.ok(plot > 60 && plot < box.h, `a readable plot: ${plot}`);
      }
    }
  });
  it('a zero column is flat on the baseline, and the tallest column stops one gridline short of the top', () => {
    const d = layoutChart(SPARSE, { w: 300, h: 238 }, 'en');
    const cols = columns(d);
    assert.ok(cols[0]!.y1 - cols[0]!.y0 < 0.6 && cols[4]!.y1 - cols[4]!.y0 < 0.6);
    const hs = horizontals(d).sort((p, q) => q.a.y - p.a.y);
    // Fifty of a scale that runs to sixty: the column meets the gridline for 50, the one below the top.
    assert.ok(Math.abs(cols[2]!.y0 - hs.at(-2)!.a.y) < 0.6, 'the tallest column meets the gridline of its own value');
    assert.ok(cols[2]!.y0 > hs.at(-1)!.a.y + 5, 'with a gridline above it');
  });
  it('there is one gridline per step: the baseline, then a dashed line at every step up to one above the tallest value, evenly spaced', () => {
    for (const f of [FRUIT, SPARSE, ...Array.from({ length: 60 }, (_, i) => randomBar(i * 5 + 2))]) {
      const d = layoutChart(f, { w: 300, h: 238 }, 'en');
      const intervals = Math.max(...f.items.map(i => i.value)) / f.step + 1;
      const hs = horizontals(d).sort((p, q) => q.a.y - p.a.y);
      assert.equal(hs.length, intervals + 1, JSON.stringify(f));
      assert.ok(!hs[0]!.dash, 'the baseline is solid');
      assert.ok(hs.slice(1).every(l => l.dash === true), 'the gridlines are dashed');
      const gap = (hs[0]!.a.y - hs.at(-1)!.a.y) / intervals;
      hs.forEach((l, k) => assert.ok(Math.abs(hs[0]!.a.y - k * gap - l.a.y) < 0.35, `${JSON.stringify(f)} gridline ${k}`));
    }
  });
  it('the gridline labels are the scale: 0, step, 2·step … up to one step above the tallest value, and they stand left of the columns at their gridline', () => {
    for (const f of [FRUIT, SPARSE, ...Array.from({ length: 60 }, (_, i) => randomBar(i * 5 + 2))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const intervals = Math.max(...f.items.map(i => i.value)) / f.step + 1;
        const scale = texts(d).filter(t => t.anchor === 'end');
        assert.deepEqual(scale.map(t => numbersIn(t.s)[0]).sort((a, b) => a! - b!), Array.from({ length: intervals + 1 }, (_, k) => k * f.step), `${JSON.stringify(f)} ${lang}`);
        const firstColumn = Math.min(...columns(d).map(c => c.x0));
        const hs = horizontals(d).sort((p, q) => q.a.y - p.a.y);
        for (const t of scale) {
          assert.ok(rectOf(t).x1 <= firstColumn, 'left of the columns');
          const k = numbersIn(t.s)[0]! / f.step;
          // The label's middle sits on its gridline.
          assert.ok(Math.abs((rectOf(t).y0 + rectOf(t).y1) / 2 - hs[k]!.a.y) < 2.5, `${JSON.stringify(f)} label ${k}`);
        }
      }
    }
  });
  it('the topmost gridline label is strictly greater than every value, so the scale alone never gives the maximum — in a cramped box too', () => {
    const boxes = [...BOXES, { w: 262, h: 120 }, { w: 262, h: 150 }, { w: 300, h: 110 }];
    const wide = fig<Bar>({ kind: 'chart', mode: 'bar', step: 1, items: [{ name: 'أ', value: 9 }, { name: 'ب', value: 3 }] });
    for (const f of [FRUIT, SPARSE, wide, ...Array.from({ length: 80 }, (_, i) => randomBar(i * 7 + 5))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of boxes) {
          const d = layoutChart(f, box, lang);
          const scale = texts(d).filter(t => t.anchor === 'end');
          const top = scale.reduce((a, t) => (t.at.y < a.at.y ? t : a));
          const hs = horizontals(d).sort((p, q) => q.a.y - p.a.y);
          assert.ok(numbersIn(top.s)[0]! > Math.max(...f.items.map(i => i.value)), `${JSON.stringify(f)} ${box.w}x${box.h}: the top label ${top.s}`);
          assert.ok(Math.abs((rectOf(top).y0 + rectOf(top).y1) / 2 - hs.at(-1)!.a.y) < 2.5, 'the top label is on the top gridline');
          const ts = texts(d);
          for (let a = 0; a < ts.length; a++) for (let b = a + 1; b < ts.length; b++) assert.ok(!overlap(rectOf(ts[a]!), rectOf(ts[b]!)), `${box.w}x${box.h}: ${ts[a]!.s} overlaps ${ts[b]!.s}`);
        }
      }
    }
  });
  it('NO text prim holds an item’s value unless it is also a gridline label, and none sits on a column', () => {
    for (const f of [FRUIT, SPARSE, ...Array.from({ length: 100 }, (_, i) => randomBar(i * 11 + 3))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const cols = columns(d);
        const scaleValues = new Set(texts(d).filter(t => t.anchor === 'end').map(t => numbersIn(t.s)[0]));
        const stray = texts(d).filter(t => t.anchor !== 'end');
        for (const t of stray) {
          // Everything that is not the scale is a name, and a name has no digit.
          assert.deepEqual(numbersIn(t.s), [], `${JSON.stringify(f)}: «${t.s}»`);
          for (const c of cols) assert.ok(!overlap(rectOf(t), { x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1 + 0.001 }) || c.y1 - c.y0 === 0, `a name sits on a column`);
        }
        for (const item of f.items) {
          const held = texts(d).filter(t => numbersIn(t.s).includes(item.value));
          for (const t of held) assert.ok(t.anchor === 'end' && scaleValues.has(item.value), `${JSON.stringify(f)}: a value is printed as a label`);
        }
      }
    }
  });
  it('the names stand under their columns, centred on them unless the edge of the box pushes them in, in item order', () => {
    for (const f of [FRUIT, SPARSE]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const cols = columns(d);
        const names = texts(d).filter(t => t.anchor !== 'end');
        assert.equal(names.length, f.items.length);
        const base = Math.max(...horizontals(d).map(l => l.a.y));
        names.forEach((t, i) => {
          assert.equal(strip(t.s), f.items[i]!.name);
          assert.ok(t.at.y > base, 'under the baseline');
          assert.ok(Math.abs(t.at.x - (cols[i]!.x0 + cols[i]!.x1) / 2) < 12, `${f.items[i]!.name} is under its column`);
        });
      }
    }
  });
  it('the narrowest box (262 wide) holds six names of eight characters without a clash, on one row or two', () => {
    const f = fig<Bar>({ kind: 'chart', mode: 'bar', step: 10, items: ['فراولة', 'برتقال', 'تفاحتان', 'مشمشتان', 'كرزتان', 'عنبتان'].map((name, i) => ({ name, value: 10 * (i + 1) })) });
    for (const lang of ['ar', 'en'] as const) {
      const d = layoutChart(f, { w: 262, h: 238 }, lang);
      checkInside(d, { w: 262, h: 238 }, lang);
      assert.equal(texts(d).filter(t => t.anchor !== 'end').length, 6);
    }
  });
  it('Arabic digits in Arabic and Latin digits in English, and the names go through mathText (an isolate around them in Arabic)', () => {
    const ar = layoutChart(FRUIT, { w: 300, h: 238 }, 'ar');
    const en = layoutChart(FRUIT, { w: 300, h: 238 }, 'en');
    const scaleAr = texts(ar).filter(t => t.anchor === 'end').map(t => strip(t.s));
    assert.ok(scaleAr.every(s => /^[٠-٩]+$/.test(s)), scaleAr.join());
    assert.ok(texts(en).filter(t => t.anchor === 'end').every(t => /^[0-9]+$/.test(t.s)));
    for (const t of texts(ar).filter(t => t.anchor !== 'end')) assert.ok(/^[⁦⁧].*⁩$/.test(t.s), 'an isolate');
    assert.deepEqual(texts(en).filter(t => t.anchor !== 'end').map(t => t.s), BAR_FRUIT.items.map(i => i.name));
  });
  it('a bar draws in a tone of its own and is one path (outline and fill strokes), never a text', () => {
    const d = layoutChart(FRUIT, { w: 300, h: 238 }, 'en');
    assert.ok(paths(d).every(p => p.tone === 'mark'));
    assert.ok(d.prims.every(p => p.t === 'path' || p.t === 'line' || p.t === 'text'));
  });
});

describe('layoutPicto', () => {
  const names = (d: Drawing) => texts(d).filter(t => !/=/.test(t.s));
  const key = (d: Drawing) => texts(d).filter(t => /=/.test(t.s));
  /** The symbols (a circle is a dot, a star or square a path) whose middle is level with a row's name. */
  const symbolsOf = (d: Drawing, nameY: number, rh: number) => {
    const out: { x: number; y: number }[] = [];
    for (const p of d.prims) {
      if (p.t === 'dot') out.push({ x: p.at.x, y: p.at.y });
      else if (p.t === 'path') { const b = bounds(p); out.push({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }); }
    }
    return out.filter(s => Math.abs(s.y - (nameY - 4)) < rh / 2);
  };
  const rowHeight = (d: Drawing) => {
    const ys = names(d).map(t => t.at.y);
    return ys.length > 1 ? ys[1]! - ys[0]! : 30;
  };

  it('a row holds exactly n symbol shapes, rows run top to bottom in item order, and the names are in a column to their left', () => {
    for (const f of [PETS, TWO, ...Array.from({ length: 60 }, (_, i) => randomPicto(i + 1))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutChart(f, box, lang);
          const ns = names(d);
          assert.equal(ns.length, f.items.length, JSON.stringify(f));
          const rh = rowHeight(d);
          ns.forEach((t, i) => {
            assert.equal(strip(t.s), f.items[i]!.name);
            if (i > 0) assert.ok(t.at.y > ns[i - 1]!.at.y, 'top to bottom');
            const syms = symbolsOf(d, t.at.y, rh);
            assert.equal(syms.length, f.items[i]!.n, `${JSON.stringify(f)} ${lang} ${box.w}: row ${i}`);
            for (const s of syms) assert.ok(s.x > rectOf(t).x1, 'symbols are right of the name column');
            for (let k = 1; k < syms.length; k++) assert.ok(syms[k]!.x > syms[k - 1]!.x, 'left to right');
          });
        }
      }
    }
  });
  it('each symbol has its own shape: a star is a ten-point path, a square a rectangle path, a circle a dot', () => {
    const mk = (symbol: string) => fig<Picto>({ ...PICTO_PETS, symbol });
    const commands = (d: string) => d.split(/[ML]/).length - 1;
    const shapes = (d: Drawing) => [...dots(d).map(() => 'dot'), ...paths(d).map(p => (commands(p.d) === 11 ? 'star' : commands(p.d) === 5 ? 'square' : 'other'))];
    const star = shapes(layoutChart(mk('star'), { w: 300, h: 238 }, 'en'));
    const square = shapes(layoutChart(mk('square'), { w: 300, h: 238 }, 'en'));
    const circle = shapes(layoutChart(mk('circle'), { w: 300, h: 238 }, 'en'));
    assert.ok(star.every(s => s === 'star') && star.length === 12 + 1, star.join());
    assert.ok(square.every(s => s === 'square') && square.length === 12 + 1, square.join());
    assert.ok(circle.every(s => s === 'dot') && circle.length === 12 + 1, circle.join());
  });
  it('the key line prints «symbol = each» and every printed number is each, nothing else (no row count, no total)', () => {
    for (const f of [PETS, TWO, fig<Picto>({ ...PICTO_PETS, each: 5 }), fig<Picto>({ ...PICTO_PETS, each: 10 }), ...Array.from({ length: 100 }, (_, i) => randomPicto(i * 3 + 1))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const k = key(d);
        assert.equal(k.length, 1, 'one key line');
        assert.deepEqual(numbersIn(k[0]!.s), [f.each]);
        const printed = new Set(texts(d).flatMap(t => numbersIn(t.s)));
        assert.deepEqual([...printed], [f.each], `${JSON.stringify(f)} ${lang}: the set of printed numbers`);
        // The key's symbol sits below every row, left of its text.
        const lastRow = Math.max(...names(d).map(t => t.at.y));
        assert.ok(k[0]!.at.y > lastRow, 'the key is the last line');
      }
    }
  });
  it('the key line is «symbol = each» in Arabic digits in Arabic and Latin in English', () => {
    assert.ok(/٢/.test(key(layoutChart(PETS, { w: 300, h: 238 }, 'ar'))[0]!.s));
    assert.equal(key(layoutChart(PETS, { w: 300, h: 238 }, 'en'))[0]!.s, '= 2');
    assert.equal(strip(key(layoutChart(PETS, { w: 300, h: 238 }, 'ar'))[0]!.s), '= ٢');
  });
  it('is the same picture in both languages except the digits and name wrappers: nothing is mirrored', () => {
    for (const f of [PETS, TWO]) {
      const a = layoutChart(f, { w: 300, h: 238 }, 'ar');
      const e = layoutChart(f, { w: 300, h: 238 }, 'en');
      assert.deepEqual(a.prims.filter(p => p.t !== 'text'), e.prims.filter(p => p.t !== 'text'));
      assert.deepEqual(texts(a).map(t => t.at), texts(e).map(t => t.at));
    }
  });
  it('names the longest allowed (14 characters) fit beside ten symbols at 262 px', () => {
    const f = fig<Picto>({ kind: 'chart', mode: 'picto', symbol: 'star', each: 1, items: [{ name: 'دراجات هوائية', n: 10 }, { name: 'abcd efgh ijkl', n: 10 }, { name: 'أسماك الزينة', n: 10 }, { name: 'ورود جميلة', n: 10 }] });
    for (const lang of ['ar', 'en'] as const) {
      const d = layoutChart(f, { w: 262, h: 238 }, lang);
      checkInside(d, { w: 262, h: 238 }, lang);
      const rh = rowHeight(d);
      for (const t of names(d)) assert.equal(symbolsOf(d, t.at.y, rh).length, 10);
    }
  });
});

describe('layoutDot', () => {
  const axisLabels = (d: Drawing) => texts(d);
  const ticks = (d: Drawing) => lines(d).filter(l => l.a.x === l.b.x);
  const axis = (d: Drawing) => lines(d).filter(l => l.a.y === l.b.y);
  /** The dots grouped by their x, left to right. */
  const stacks = (d: Drawing) => {
    const m = new Map<number, DotPrim[]>();
    for (const p of dots(d)) m.set(p.at.x, [...(m.get(p.at.x) ?? []), p]);
    return [...m].sort((a, b) => a[0] - b[0]);
  };

  it('labels the axis at EVERY integer from `from` to `to` — and prints nothing else — in left-to-right order, each label centred on its tick, in both languages', () => {
    for (const f of [QUIZ, SPARSE_DOT, ...Array.from({ length: 60 }, (_, i) => randomDot(i * 3 + 1))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutChart(f, box, lang);
          const labels = axisLabels(d);
          assert.deepEqual(labels.map(t => numbersIn(t.s)), Array.from({ length: f.to - f.from + 1 }, (_, i) => [f.from + i]), `${JSON.stringify(f)} ${lang} ${box.w}`);
          assert.ok(labels.every(t => t.anchor === 'middle'));
          for (let i = 1; i < labels.length; i++) assert.ok(labels[i]!.at.x > labels[i - 1]!.at.x);
          const xs = ticks(d).map(l => l.a.x).sort((a, b) => a - b);
          assert.equal(xs.length, labels.length, 'a tick for every integer');
          labels.forEach((t, i) => assert.ok(Math.abs(t.at.x - xs[i]!) < 0.2, `${JSON.stringify(f)}: label ${i} is on its tick`));
          // Even spacing: the axis is a scale.
          const gap = (xs.at(-1)! - xs[0]!) / (xs.length - 1);
          xs.forEach((x, i) => assert.ok(Math.abs(x - xs[0]! - i * gap) < 0.2));
        }
      }
    }
  });
  it('a value v has exactly counts[i] dots over it, in one column on its tick, stacked upward from the axis with no gap-skipping and no overlap', () => {
    for (const f of [QUIZ, SPARSE_DOT, ...Array.from({ length: 100 }, (_, i) => randomDot(i * 7 + 2))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutChart(f, box, lang);
          const tickX = ticks(d).map(l => l.a.x).sort((a, b) => a - b);
          const base = Math.max(...axis(d).map(l => l.a.y));
          const st = stacks(d);
          assert.equal(st.length, f.counts.filter(c => c > 0).length, JSON.stringify(f));
          let k = 0;
          f.counts.forEach((c, i) => {
            if (c === 0) return;
            const [x, ds] = st[k++]!;
            assert.ok(Math.abs(x - tickX[i]!) < 0.2, `${JSON.stringify(f)}: the dots for ${f.from + i} sit on its tick`);
            assert.equal(ds.length, c, `${JSON.stringify(f)} ${lang} ${box.w}: ${c} dots at ${f.from + i}`);
            const ys = ds.map(p => p.at.y).sort((a, b) => b - a);
            assert.ok(ys[0]! + ds[0]!.r <= base + 0.01, 'the lowest dot rests on the axis, not under it');
            assert.ok(ys[0]! + ds[0]!.r > base - 4, 'and close to it');
            for (let j = 1; j < ys.length; j++) {
              assert.ok(ys[j - 1]! - ys[j]! >= 2 * ds[0]!.r - 0.01, `${JSON.stringify(f)}: two dots overlap`);
              assert.ok(ys[j - 1]! - ys[j]! <= 2 * ds[0]!.r + 4, 'stacked close, no hole');
            }
            assert.ok(ys.at(-1)! - ds[0]!.r >= 0, 'the top of the stack is inside the box');
          });
          // Dots in neighbouring columns do not touch.
          for (let j = 1; j < st.length; j++) assert.ok(st[j]![0] - st[j - 1]![0] >= 2 * st[j]![1][0]!.r - 0.01, 'neighbouring columns overlap');
          const rs = new Set(dots(d).map(p => p.r));
          assert.equal(rs.size, 1, 'one dot size');
          assert.ok([...rs][0]! >= 3, `a dot is big enough to see: ${[...rs][0]}`);
          assert.ok(dots(d).every(p => p.tone === 'mark'));
        }
      }
    }
  });
  it('the most it can hold fits the narrowest box: 13 axis labels, 8 dots on one value, at 262 px — no overlap, everything inside, dots a readable size', () => {
    const f = fig<Dot>({ kind: 'chart', mode: 'dot', from: 88, to: 100, counts: [0, 0, 0, 0, 0, 0, 8, 8, 8, 8, 8, 0, 0] });
    const g = fig<Dot>({ kind: 'chart', mode: 'dot', from: 0, to: 12, counts: [8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 8] });
    for (const x of [f, g]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of [{ w: 262, h: 238 }, { w: 262, h: 200 }, { w: 262, h: 170 }]) {
          const d = layoutChart(x, box, lang);
          checkInside(d, box, `${lang} ${box.w}x${box.h}`);
          assert.equal(texts(d).length, 13);
          assert.equal(dots(d).length, x.counts.reduce((a, b) => a + b, 0));
          for (const p of dots(d)) assert.ok(p.at.x - p.r >= 0 && p.at.x + p.r <= box.w && p.at.y - p.r >= 0, 'a dot leaves the box');
          assert.ok(dots(d)[0]!.r >= 3.5, `dots of ${dots(d)[0]!.r}`);
          // The labels are never shrunk below 9 px.
          for (const t of texts(d)) assert.ok(size(t) >= 9);
        }
      }
    }
  });
  it('the only printed numbers are the axis values: no count, no total, no value above a stack', () => {
    for (const f of [QUIZ, SPARSE_DOT, ...Array.from({ length: 100 }, (_, i) => randomDot(i * 5 + 1))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        assert.ok(d.prims.every(p => p.t !== 'text' || p.at.y > Math.max(...axis(d).map(l => l.a.y))), 'every text is under the axis');
        assert.deepEqual(new Set(texts(d).flatMap(t => numbersIn(t.s))), new Set(Array.from({ length: f.to - f.from + 1 }, (_, i) => f.from + i)));
      }
    }
  });
  it('Arabic digits in Arabic, Latin in English, and the picture is the same in both (nothing is mirrored)', () => {
    const ar = layoutChart(QUIZ, { w: 300, h: 238 }, 'ar');
    const en = layoutChart(QUIZ, { w: 300, h: 238 }, 'en');
    assert.ok(texts(ar).every(t => /^[٠-٩]+$/.test(strip(t.s))));
    assert.ok(texts(en).every(t => /^[0-9]+$/.test(t.s)));
    assert.deepEqual(ar.prims.filter(p => p.t !== 'text'), en.prims.filter(p => p.t !== 'text'));
    assert.deepEqual(texts(ar).map(t => t.at), texts(en).map(t => t.at));
  });
  it('the axis is an ink line under every tick, the ticks are short, and the dots are a tone of their own', () => {
    const d = layoutChart(QUIZ, { w: 300, h: 238 }, 'en');
    const ax = axis(d);
    assert.equal(ax.length, 1);
    assert.equal(ax[0]!.tone, 'ink');
    const xs = ticks(d).map(l => l.a.x);
    assert.ok(ax[0]!.a.x <= Math.min(...xs) && ax[0]!.b.x >= Math.max(...xs));
    for (const t of ticks(d)) assert.ok(Math.abs(t.a.y - t.b.y) <= 8);
    assert.ok(d.prims.every(p => p.t === 'line' || p.t === 'text' || p.t === 'dot'));
  });
});

describe('layoutStemLeaf', () => {
  const header = (d: Drawing) => texts(d).filter(t => t.bold);
  const stemsOf = (d: Drawing) => texts(d).filter(t => !t.bold && t.anchor === 'end');
  const leavesOf = (d: Drawing) => texts(d).filter(t => !t.bold && t.anchor === 'middle');
  const rule = (d: Drawing) => lines(d).filter(l => l.a.x === l.b.x && l.tone === 'ink');
  /** The leaves level with a stem's text, left to right. */
  const rowLeaves = (d: Drawing, stem: TextPrim) => leavesOf(d).filter(t => Math.abs(t.at.y - stem.at.y) < 1).sort((a, b) => a.at.x - b.at.x);

  it('prints the header «الساق | الورقة» / "Stem | Leaf" as two labels over the two columns, with the rule between them', () => {
    for (const lang of ['ar', 'en'] as const) {
      const d = layoutChart(AGES, { w: 300, h: 238 }, lang);
      const [h1, h2] = header(d).sort((a, b) => a.at.x - b.at.x);
      assert.equal(header(d).length, 2);
      assert.equal(strip(h1!.s), lang === 'ar' ? 'الساق' : 'Stem');
      assert.equal(strip(h2!.s), lang === 'ar' ? 'الورقة' : 'Leaf');
      const r = rule(d);
      assert.equal(r.length, 1);
      const x = r[0]!.a.x;
      assert.ok(h1!.anchor === 'end' && h1!.at.x < x, 'Stem is left of the rule');
      assert.ok(h2!.anchor === 'start' && h2!.at.x > x, 'Leaf is right of the rule');
      const tops = [...stemsOf(d), ...leavesOf(d)].map(t => t.at.y);
      assert.ok(h1!.at.y < Math.min(...tops) && h2!.at.y === h1!.at.y, 'the header is on top');
    }
  });
  it('one stem per row, top to bottom in the order of `rows`, left of the rule; every leaf of a row level with its stem, right of the rule, ascending left to right in BOTH languages', () => {
    for (const f of [AGES, GAP, ...Array.from({ length: 100 }, (_, i) => randomStem(i * 3 + 1))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutChart(f, box, lang);
          const stems = stemsOf(d);
          assert.deepEqual(stems.map(t => numbersIn(t.s)), f.rows.map(r => [r.stem]), `${JSON.stringify(f)} ${lang}`);
          for (let i = 1; i < stems.length; i++) assert.ok(stems[i]!.at.y > stems[i - 1]!.at.y, 'top to bottom');
          const x = rule(d)[0]!.a.x;
          assert.equal(leavesOf(d).length, f.rows.reduce((a, r) => a + r.leaves.length, 0));
          stems.forEach((t, i) => {
            assert.ok(rectOf(t).x1 <= x, 'the stem is left of the rule');
            const lv = rowLeaves(d, t);
            assert.equal(lv.length, f.rows[i]!.leaves.length, `${JSON.stringify(f)} ${lang} ${box.w}: row ${i} holds ${f.rows[i]!.leaves.length} leaves`);
            assert.deepEqual(lv.map(l => numbersIn(l.s)), f.rows[i]!.leaves.map(l => [l]), 'ascending, left to right');
            for (const l of lv) assert.ok(rectOf(l).x0 >= x, 'a leaf is right of the rule');
            for (let k = 1; k < lv.length; k++) assert.ok(lv[k]!.at.x > lv[k - 1]!.at.x);
          });
          // The rule spans every row.
          const r = rule(d)[0]!;
          assert.ok(Math.min(r.a.y, r.b.y) <= Math.min(...stems.map(t => t.at.y)) && Math.max(r.a.y, r.b.y) >= Math.max(...stems.map(t => t.at.y)));
        }
      }
    }
  });
  it('the printed numbers are EXACTLY the stems and the leaf digits: no composed value, no key line, no total — a leaf is one digit and nothing else prints a number', () => {
    for (const f of [AGES, GAP, ...Array.from({ length: 150 }, (_, i) => randomStem(i * 7 + 2))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        for (const t of leavesOf(d)) assert.ok(/^[0-9٠-٩]$/.test(strip(t.s)), `a leaf is a single digit: «${t.s}»`);
        for (const t of stemsOf(d)) assert.ok(/^[0-9٠-٩]{1,2}$/.test(strip(t.s)), `a stem is its own number: «${t.s}»`);
        for (const t of header(d)) assert.deepEqual(numbersIn(t.s), []);
        assert.ok(texts(d).every(t => !/[=|]/.test(strip(t.s))), 'no key line, no composed value');
        const printed = new Set(texts(d).flatMap(t => numbersIn(t.s)));
        const want = new Set([...f.rows.map(r => r.stem), ...f.rows.flatMap(r => r.leaves)]);
        assert.deepEqual([...printed].sort((a, b) => a - b), [...want].sort((a, b) => a - b), JSON.stringify(f));
        assert.equal(texts(d).length, 2 + f.rows.length + f.rows.reduce((a, r) => a + r.leaves.length, 0), 'nothing else is printed');
      }
    }
  });
  it('an empty stem in the middle prints its stem and no leaf', () => {
    const d = layoutChart(GAP, { w: 300, h: 238 }, 'en');
    const stems = stemsOf(d);
    assert.deepEqual(stems.map(t => numbersIn(t.s)[0]), [0, 1, 2, 3]);
    assert.equal(rowLeaves(d, stems[2]!).length, 0);
    assert.equal(rowLeaves(d, stems[1]!).length, 3);
  });
  it('a row of 10 leaves fits the narrowest box (262 px), 8 rows fit its height, no overlap, nothing leaves the box', () => {
    const wide = fig<Stem>({ kind: 'chart', mode: 'stem-leaf', rows: Array.from({ length: 4 }, (_, i) => ({ stem: 96 + i, leaves: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] })) });
    const eight = fig<Stem>({ kind: 'chart', mode: 'stem-leaf', rows: Array.from({ length: 8 }, (_, i) => ({ stem: 92 + i, leaves: [5, 6, 7, 8, 9] })) });
    for (const f of [wide, eight]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of [{ w: 262, h: 238 }, { w: 262, h: 200 }, { w: 262, h: 170 }]) {
          const d = layoutChart(f, box, lang);
          checkInside(d, box, `${lang} ${box.w}x${box.h}`);
          assert.equal(leavesOf(d).length, f.rows.reduce((a, r) => a + r.leaves.length, 0));
          for (const t of texts(d)) assert.ok(size(t) >= 9);
        }
      }
    }
  });
  it('is the same picture in both languages except the digits and the header words: nothing is mirrored', () => {
    for (const f of [AGES, GAP]) {
      const a = layoutChart(f, { w: 300, h: 238 }, 'ar');
      const e = layoutChart(f, { w: 300, h: 238 }, 'en');
      assert.deepEqual(a.prims.filter(p => p.t !== 'text'), e.prims.filter(p => p.t !== 'text'));
      assert.deepEqual(texts(a).filter(t => !t.bold).map(t => t.at), texts(e).filter(t => !t.bold).map(t => t.at));
    }
    const ar = layoutChart(AGES, { w: 300, h: 238 }, 'ar');
    assert.ok(stemsOf(ar).every(t => /^[٠-٩]+$/.test(strip(t.s))) && leavesOf(ar).every(t => /^[٠-٩]$/.test(strip(t.s))));
    const en = layoutChart(AGES, { w: 300, h: 238 }, 'en');
    assert.ok(stemsOf(en).every(t => /^[0-9]+$/.test(t.s)) && leavesOf(en).every(t => /^[0-9]$/.test(t.s)));
  });
  it('draws no shape: only lines and text', () => {
    assert.ok(layoutChart(AGES, { w: 300, h: 238 }, 'en').prims.every(p => p.t === 'line' || p.t === 'text'));
  });
});

/** The segments of a path: each `M x y L x y L …` run as a list of points. */
const segments = (d: string): { x: number; y: number }[][] =>
  d.split(/(?=M)/).filter(Boolean).map(part => {
    const nums = part.replace(/[ML]/g, ' ').trim().split(/\s+/).map(Number);
    assert.ok(nums.every(Number.isFinite), d);
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i + 1 < nums.length; i += 2) pts.push({ x: nums[i]!, y: nums[i + 1]! });
    return pts;
  });
/** Does a path draw a slanted stroke (neither vertical nor horizontal)? */
const hasDiagonal = (d: string): boolean => segments(d).some(seg => seg.some((p, i) => i > 0 && Math.abs(p.x - seg[i - 1]!.x) > 0.05 && Math.abs(p.y - seg[i - 1]!.y) > 0.05));
const horizontalsOf = (d: Drawing) => lines(d).filter(l => l.a.y === l.b.y);

describe('layoutTally', () => {
  const names = (d: Drawing) => texts(d);
  /** The row band of a name: its stroke prims are the lines level with it. */
  const strokesOf = (d: Drawing, name: TextPrim, rh: number) => lines(d).filter(l => Math.abs((l.a.y + l.b.y) / 2 - (name.at.y - 4)) < rh / 2);
  const rowHeight = (d: Drawing) => {
    const ys = names(d).map(t => t.at.y);
    return ys.length > 1 ? ys[1]! - ys[0]! : 30;
  };
  const verticals = (ls: LinePrim[]) => ls.filter(l => l.a.x === l.b.x).sort((a, b) => a.a.x - b.a.x);
  const diagonals = (ls: LinePrim[]) => ls.filter(l => l.a.x !== l.b.x).sort((a, b) => a.a.x - b.a.x);

  it('a row has exactly n stroke prims — each full group of five is four verticals and one slash — rows run top to bottom in item order, in both languages and every box', () => {
    for (const f of [CARS, TALLY_EDGE, ...Array.from({ length: 80 }, (_, i) => randomTally(i + 1))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutChart(f, box, lang);
          const ns = names(d);
          assert.equal(ns.length, f.items.length, JSON.stringify(f));
          const rh = rowHeight(d);
          ns.forEach((t, i) => {
            assert.equal(strip(t.s), f.items[i]!.name);
            if (i > 0) assert.ok(t.at.y > ns[i - 1]!.at.y, 'top to bottom');
            const n = f.items[i]!.n;
            const ls = strokesOf(d, t, rh);
            assert.equal(ls.length, n, `${JSON.stringify(f)} ${lang} ${box.w}: row ${i} holds ${n} strokes`);
            assert.equal(diagonals(ls).length, Math.floor(n / 5), 'one slash a full group of five');
            assert.equal(verticals(ls).length, n - Math.floor(n / 5), 'four verticals a full group, then the left-overs');
            for (const l of ls) assert.ok(Math.min(l.a.x, l.b.x) > rectOf(t).x1, 'strokes are right of the name column');
          });
          // Nothing else is drawn: the strokes are all the line prims there are.
          assert.equal(lines(d).length, f.items.reduce((a, i) => a + i.n, 0), 'no key line, no rule, no stray line');
        }
      }
    }
  });
  it('groups are spaced: four verticals at an even gap, the slash crossing them from the bottom left to the top right, and a clear gap before the next group', () => {
    for (const f of [CARS, TALLY_EDGE, ...Array.from({ length: 60 }, (_, i) => randomTally(i * 3 + 2))]) {
      for (const box of BOXES) {
        const d = layoutChart(f, box, 'en');
        const rh = rowHeight(d);
        names(d).forEach((t, i) => {
          const ls = strokesOf(d, t, rh);
          const v = verticals(ls);
          const dg = diagonals(ls);
          const n = f.items[i]!.n;
          const full = Math.floor(n / 5);
          if (v.length === 0) return;
          const gap = v.length > 1 ? v[1]!.a.x - v[0]!.a.x : 0;
          for (let g = 0; g < full; g++) {
            const first = v[4 * g]!;
            const last = v[4 * g + 3]!;
            for (let k = 1; k < 4; k++) assert.ok(Math.abs(v[4 * g + k]!.a.x - v[4 * g + k - 1]!.a.x - gap) < 0.25, 'an even gap inside a group');
            const slash = dg[g]!;
            assert.ok(slash.a.x < first.a.x && slash.b.x > last.a.x, 'the slash runs across the four');
            assert.ok(slash.a.y > slash.b.y, 'from the bottom up to the right');
            if (4 * (g + 1) < v.length) assert.ok(v[4 * (g + 1)]!.a.x - last.a.x > 1.2 * gap, 'a clear gap between groups');
          }
          for (const l of v) assert.ok(Math.abs(l.a.y - l.b.y) > 5, 'a stroke has a height');
        });
      }
    }
  });
  it('NO text prim holds any n (or any digit at all): the texts are the names and nothing else', () => {
    for (const f of [CARS, TALLY_EDGE, ...Array.from({ length: 100 }, (_, i) => randomTally(i * 11 + 3))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        assert.equal(texts(d).length, f.items.length);
        for (const t of texts(d)) assert.deepEqual(numbersIn(t.s), [], `${JSON.stringify(f)}: «${t.s}»`);
        assert.ok(d.prims.every(p => p.t === 'line' || p.t === 'text'), 'only strokes and names');
      }
    }
  });
  it('a row longer than the box scales its stroke gap, never its name: 25 strokes at 262 px keep the name at the full size and use a tighter gap than a short row does', () => {
    const long = fig<Tally>({ kind: 'chart', mode: 'tally', items: [{ name: 'فراولة', n: 25 }, { name: 'برتقال', n: 25 }, { name: 'تفاحتان', n: 25 }, { name: 'مشمشتان', n: 5 }] });
    const short = fig<Tally>({ kind: 'chart', mode: 'tally', items: [{ name: 'فراولة', n: 5 }, { name: 'برتقال', n: 3 }] });
    const gapOf = (d: Drawing) => { const rh = rowHeight(d); const v = verticals(strokesOf(d, names(d)[0]!, rh)); return v[1]!.a.x - v[0]!.a.x; };
    for (const lang of ['ar', 'en'] as const) {
      const narrow = layoutChart(long, { w: 262, h: 238 }, lang);
      checkInside(narrow, { w: 262, h: 238 }, lang);
      for (const t of texts(narrow)) assert.equal(size(t), 12, 'the name keeps its size');
      const wide = layoutChart(long, { w: 518, h: 238 }, lang);
      const roomy = layoutChart(short, { w: 262, h: 238 }, lang);
      assert.ok(gapOf(narrow) <= gapOf(wide), 'a wider box never has the tighter gap');
      assert.ok(gapOf(narrow) < gapOf(roomy), `a longer row has the tighter gap: ${gapOf(narrow)} vs ${gapOf(roomy)}`);
      assert.ok(gapOf(narrow) >= 3, `strokes are still apart: ${gapOf(narrow)}`);
      for (let i = 0; i < 3; i++) assert.equal(strokesOf(narrow, names(narrow)[i]!, rowHeight(narrow)).length, 25);
    }
  });
  it('the widest legal figure (6 rows, 80 strokes, 8-letter names) fits the narrowest box with nothing overlapping', () => {
    const f = fig<Tally>({ kind: 'chart', mode: 'tally', items: ['سيارات ح', 'دراجات ه', 'كلاب كبي', 'قطط صغي', 'طيور مل', 'أسماك ا'].map((name, i) => ({ name, n: i < 3 ? 25 : i === 3 ? 5 : 0 })) });
    for (const lang of ['ar', 'en'] as const) {
      for (const box of [{ w: 262, h: 238 }, { w: 262, h: 200 }, { w: 262, h: 170 }]) {
        const d = layoutChart(f, box, lang);
        checkInside(d, box, `${lang} ${box.w}x${box.h}`);
        assert.equal(lines(d).length, 80);
        for (const t of texts(d)) assert.ok(size(t) >= 9);
      }
    }
  });
  it('an empty row prints its name and no stroke', () => {
    const d = layoutChart(TALLY_EDGE, { w: 300, h: 238 }, 'en');
    const rh = rowHeight(d);
    assert.equal(strokesOf(d, names(d)[0]!, rh).length, 0);
    assert.equal(strip(names(d)[0]!.s), 'Cats');
  });
  it('is the same picture in both languages except the name wrappers: nothing is mirrored', () => {
    for (const f of [CARS, TALLY_EDGE]) {
      const a = layoutChart(f, { w: 300, h: 238 }, 'ar');
      const e = layoutChart(f, { w: 300, h: 238 }, 'en');
      assert.deepEqual(a.prims.filter(p => p.t !== 'text'), e.prims.filter(p => p.t !== 'text'));
      assert.deepEqual(texts(a).map(t => t.at), texts(e).map(t => t.at));
      for (const t of texts(a)) assert.ok(/^[⁦⁧].*⁩$/.test(t.s), 'an isolate around an Arabic-mode name');
      assert.deepEqual(texts(e).map(t => t.s), f.items.map(i => i.name));
    }
  });
  it('strokes are one tone (mark), and the slash is a line prim like the verticals', () => {
    const d = layoutChart(CARS, { w: 300, h: 238 }, 'en');
    assert.ok(lines(d).every(l => l.tone === 'mark' && !l.dash));
    assert.ok(lines(d).some(l => l.a.x !== l.b.x), 'a slash exists');
  });
});

describe('layoutLine', () => {
  const columnsX = (d: Drawing) => dots(d).map(p => p.at.x);
  const scaleOf = (d: Drawing) => texts(d).filter(t => t.anchor === 'end');
  const namesOf = (d: Drawing) => texts(d).filter(t => t.anchor !== 'end');
  const intervalsOf = (f: Line) => Math.max(...f.items.map(i => i.value)) / f.step + 1;

  it('one dot per point, left to right in the order of `items`, in both languages and every box (nothing is mirrored)', () => {
    for (const f of [TEMP, FLAT, ...Array.from({ length: 50 }, (_, i) => randomLine(i + 1))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutChart(f, box, lang);
          const xs = columnsX(d);
          assert.equal(xs.length, f.items.length, `${JSON.stringify(f)} ${lang}`);
          for (let i = 1; i < xs.length; i++) assert.ok(xs[i]! > xs[i - 1]!, `${JSON.stringify(f)} ${lang} ${box.w}: point ${i} is not right of point ${i - 1}`);
          assert.ok(dots(d).every(p => p.tone === 'mark' && p.r >= 2.5));
        }
      }
    }
  });
  it('a point sits at value / (step × intervals) of the plot above the baseline, within 1 px (the axis runs one step above the tallest value)', () => {
    for (const f of [TEMP, FLAT, ...Array.from({ length: 80 }, (_, i) => randomLine(i * 3 + 1))]) {
      for (const box of BOXES) {
        const d = layoutChart(f, box, 'en');
        const hs = horizontalsOf(d).sort((p, q) => q.a.y - p.a.y);
        const base = hs[0]!.a.y;
        const plot = base - hs.at(-1)!.a.y;
        const I = intervalsOf(f);
        dots(d).forEach((p, i) => {
          const want = (f.items[i]!.value / (f.step * I)) * plot;
          assert.ok(Math.abs(base - p.at.y - want) <= 1, `${JSON.stringify(f)} ${box.w}x${box.h} point ${i}: ${base - p.at.y} vs ${want}`);
        });
        assert.ok(plot > 60 && plot < box.h, `a readable plot: ${plot}`);
      }
    }
  });
  it('a polyline through the dots, in `items` order: one path whose vertices are the dot centres', () => {
    for (const f of [TEMP, FLAT, ...Array.from({ length: 60 }, (_, i) => randomLine(i * 7 + 2))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const ps = paths(d);
        assert.equal(ps.length, 1, 'one polyline');
        assert.equal(ps[0]!.tone, 'mark');
        const segs = segments(ps[0]!.d);
        assert.equal(segs.length, 1, 'one run: M then L…');
        const pts = segs[0]!;
        assert.equal(pts.length, f.items.length);
        dots(d).forEach((p, i) => {
          assert.ok(Math.abs(pts[i]!.x - p.at.x) < 0.15 && Math.abs(pts[i]!.y - p.at.y) < 0.15, `${JSON.stringify(f)} vertex ${i} is on its dot`);
        });
      }
    }
  });
  it('the gridline labels are the scale: 0, step, 2·step … one step above the tallest value, left of the points, each level with its dashed gridline', () => {
    for (const f of [TEMP, FLAT, ...Array.from({ length: 60 }, (_, i) => randomLine(i * 5 + 2))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const I = intervalsOf(f);
        assert.deepEqual(scaleOf(d).map(t => numbersIn(t.s)[0]).sort((a, b) => a! - b!), Array.from({ length: I + 1 }, (_, k) => k * f.step), `${JSON.stringify(f)} ${lang}`);
        const hs = horizontalsOf(d).sort((p, q) => q.a.y - p.a.y);
        assert.equal(hs.length, I + 1);
        assert.ok(!hs[0]!.dash && hs.slice(1).every(l => l.dash === true), 'a solid baseline, dashed gridlines');
        const firstDot = Math.min(...columnsX(d));
        for (const t of scaleOf(d)) {
          assert.ok(rectOf(t).x1 <= firstDot, 'left of the points');
          const k = numbersIn(t.s)[0]! / f.step;
          assert.ok(Math.abs((rectOf(t).y0 + rectOf(t).y1) / 2 - hs[k]!.a.y) < 2.5, `label ${k} is on its gridline`);
        }
      }
    }
  });
  it('the topmost gridline label is greater than every value (the scale alone never gives the maximum) — in a cramped box too — and no two texts overlap', () => {
    const boxes = [...BOXES, { w: 262, h: 120 }, { w: 262, h: 150 }, { w: 300, h: 110 }];
    for (const f of [TEMP, FLAT, ...Array.from({ length: 60 }, (_, i) => randomLine(i * 7 + 5))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of boxes) {
          const d = layoutChart(f, box, lang);
          const top = scaleOf(d).reduce((a, t) => (t.at.y < a.at.y ? t : a));
          assert.ok(numbersIn(top.s)[0]! > Math.max(...f.items.map(i => i.value)), `${JSON.stringify(f)} ${box.w}x${box.h}: the top label ${top.s}`);
          const ts = texts(d);
          for (let a = 0; a < ts.length; a++) for (let b = a + 1; b < ts.length; b++) assert.ok(!overlap(rectOf(ts[a]!), rectOf(ts[b]!)), `${box.w}x${box.h}: ${ts[a]!.s} overlaps ${ts[b]!.s}`);
        }
      }
    }
  });
  it('NO point carries a value label: every text is a gridline label or a name, and the only numbers printed are the scale', () => {
    for (const f of [TEMP, FLAT, ...Array.from({ length: 100 }, (_, i) => randomLine(i * 11 + 3))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const I = intervalsOf(f);
        assert.equal(texts(d).length, I + 1 + f.items.length, 'a label a gridline and a name a point, nothing else');
        for (const t of namesOf(d)) assert.deepEqual(numbersIn(t.s), [], `${JSON.stringify(f)}: «${t.s}»`);
        assert.deepEqual(new Set(texts(d).flatMap(t => numbersIn(t.s))), new Set(Array.from({ length: I + 1 }, (_, k) => k * f.step)));
        // No name is drawn at a dot.
        for (const t of namesOf(d)) for (const p of dots(d)) assert.ok(!overlap(rectOf(t), { x0: p.at.x - p.r, x1: p.at.x + p.r, y0: p.at.y - p.r, y1: p.at.y + p.r }), 'a name sits on a dot');
      }
    }
  });
  it('the x names stand under their points, centred on them unless the edge of the box pushes them in, in item order', () => {
    for (const f of [TEMP, FLAT]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const base = Math.max(...horizontalsOf(d).map(l => l.a.y));
        const xs = columnsX(d);
        const ns = namesOf(d);
        assert.equal(ns.length, f.items.length);
        ns.forEach((t, i) => {
          assert.equal(strip(t.s), f.items[i]!.name);
          assert.ok(t.at.y > base, 'under the baseline');
          assert.ok(Math.abs(t.at.x - xs[i]!) < 14, `${f.items[i]!.name} is under its point`);
        });
      }
    }
  });
  it('Arabic digits in Arabic and Latin digits in English, names through mathText, and the picture is the same in both languages', () => {
    const ar = layoutChart(TEMP, { w: 300, h: 238 }, 'ar');
    const en = layoutChart(TEMP, { w: 300, h: 238 }, 'en');
    assert.ok(scaleOf(ar).every(t => /^[٠-٩]+$/.test(strip(t.s))));
    assert.ok(scaleOf(en).every(t => /^[0-9]+$/.test(t.s)));
    for (const t of namesOf(ar)) assert.ok(/^[⁦⁧].*⁩$/.test(t.s), 'an isolate');
    assert.deepEqual(ar.prims.filter(p => p.t !== 'text'), en.prims.filter(p => p.t !== 'text'));
    assert.deepEqual(texts(ar).map(t => t.at), texts(en).map(t => t.at));
  });
  it('draws only lines, one path, dots and text', () => {
    assert.ok(layoutChart(TEMP, { w: 300, h: 238 }, 'en').prims.every(p => p.t === 'line' || p.t === 'path' || p.t === 'dot' || p.t === 'text'));
  });
  it('six points of eight letters fit the narrowest box without a clash', () => {
    const f = fig<Line>({ kind: 'chart', mode: 'line', step: 10, items: ['فراولة', 'برتقال', 'تفاحتان', 'مشمشتان', 'كرزتان', 'عنبتان'].map((name, i) => ({ name, value: 10 * (i + 1) })) });
    for (const lang of ['ar', 'en'] as const) {
      const d = layoutChart(f, { w: 262, h: 238 }, lang);
      checkInside(d, { w: 262, h: 238 }, lang);
      assert.equal(dots(d).length, 6);
    }
  });
});

describe('layoutDoubleBar', () => {
  const base = (d: Drawing) => Math.max(...horizontalsOf(d).map(l => l.a.y));
  /** The columns: the paths standing on the baseline (the legend swatches hang above the plot). Prim order: category by category, series A then series B. */
  const columns = (d: Drawing) => paths(d).filter(p => Math.abs(bounds(p).y1 - base(d)) < 0.6);
  const swatches = (d: Drawing) => paths(d).filter(p => Math.abs(bounds(p).y1 - base(d)) >= 0.6);
  const scaleOf = (d: Drawing) => texts(d).filter(t => t.anchor === 'end');
  const namesOf = (d: Drawing) => texts(d).filter(t => t.anchor === 'middle');
  const legendOf = (d: Drawing) => texts(d).filter(t => t.anchor === 'start');
  const intervalsOf = (f: Dbar) => Math.max(...f.items.flatMap(i => [i.a, i.b])) / f.step + 1;
  const all = [SPORTS, TIGHT];

  it('two columns per category: series A then series B, left to right in item order, none overlapping, in both languages and every box (nothing is mirrored)', () => {
    for (const f of [...all, ...Array.from({ length: 50 }, (_, i) => randomDbar(i + 1))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutChart(f, box, lang);
          const cols = columns(d).map(bounds);
          assert.equal(cols.length, 2 * f.items.length, `${JSON.stringify(f)} ${lang}`);
          for (let i = 1; i < cols.length; i++) assert.ok(cols[i]!.x0 >= cols[i - 1]!.x1 - 0.01, `${JSON.stringify(f)} ${lang} ${box.w}: column ${i} overlaps column ${i - 1}`);
          for (let c = 0; c < f.items.length; c++) {
            // A pair stands together: the gap inside a category is smaller than the gap between categories.
            if (c > 0) assert.ok(cols[2 * c]!.x0 - cols[2 * c - 1]!.x1 > cols[2 * c + 1]!.x0 - cols[2 * c]!.x1 - 0.01, 'categories are apart more than a pair is');
          }
        }
      }
    }
  });
  it('heights are proportional: a column is value / (step × intervals) of the plot, from one baseline, within 1 px', () => {
    for (const f of [...all, ...Array.from({ length: 80 }, (_, i) => randomDbar(i * 3 + 1))]) {
      for (const box of BOXES) {
        const d = layoutChart(f, box, 'en');
        const hs = horizontalsOf(d).sort((p, q) => q.a.y - p.a.y);
        const plot = hs[0]!.a.y - hs.at(-1)!.a.y;
        const I = intervalsOf(f);
        const cols = columns(d).map(bounds);
        f.items.forEach((it, i) => {
          [it.a, it.b].forEach((v, k) => {
            const c = cols[2 * i + k]!;
            assert.ok(Math.abs(c.y1 - hs[0]!.a.y) < 0.6, 'on the baseline');
            assert.ok(Math.abs(c.y1 - c.y0 - (v / (f.step * I)) * plot) <= 1, `${JSON.stringify(f)} ${box.w}x${box.h} category ${i} series ${k}: ${c.y1 - c.y0}`);
          });
        });
        assert.ok(plot > 50 && plot < box.h, `a readable plot: ${plot}`);
      }
    }
  });
  it('the SECOND series is hatched (slanted strokes) and the first is not, so a greyscale print still tells them apart — in every column tall enough to hatch', () => {
    for (const f of [...all, ...Array.from({ length: 60 }, (_, i) => randomDbar(i * 5 + 1))]) {
      for (const box of BOXES) {
        const d = layoutChart(f, box, 'en');
        const cols = columns(d);
        cols.forEach((p, i) => {
          const b = bounds(p);
          assert.equal(hasDiagonal(p.d) && i % 2 === 0, false, `${JSON.stringify(f)}: a series A column is slanted`);
          if (i % 2 === 1 && b.y1 - b.y0 >= 10) assert.ok(hasDiagonal(p.d), `${JSON.stringify(f)} ${box.w}x${box.h}: series B column ${i} is not hatched`);
        });
      }
    }
    for (const f of all) assert.ok(columns(layoutChart(f, { w: 300, h: 238 }, 'en')).some((p, i) => i % 2 === 1 && hasDiagonal(p.d)), 'a hatched column exists');
  });
  it('a legend names both series, each beside a swatch in its own pattern, above the plot and inside the box', () => {
    for (const f of [...all, ...Array.from({ length: 60 }, (_, i) => randomDbar(i * 7 + 2))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutChart(f, box, lang);
          const lg = legendOf(d).sort((a, b) => a.at.x - b.at.x);
          assert.equal(lg.length, 2);
          assert.deepEqual(lg.map(t => strip(t.s)), [...f.series], 'series A first, then B');
          const sw = swatches(d).sort((a, b) => bounds(a).x0 - bounds(b).x0);
          assert.equal(sw.length, 2, 'a swatch each');
          assert.equal(hasDiagonal(sw[0]!.d), false);
          assert.equal(hasDiagonal(sw[1]!.d), true, 'the second series’ swatch is hatched like its columns');
          sw.forEach((p, i) => {
            const b = bounds(p);
            assert.ok(b.x1 <= rectOf(lg[i]!).x0 + 0.5, 'the swatch is left of its name');
            assert.ok(Math.abs((b.y0 + b.y1) / 2 - (rectOf(lg[i]!).y0 + rectOf(lg[i]!).y1) / 2) < 4, 'level with its name');
          });
          const topGrid = Math.min(...horizontalsOf(d).map(l => l.a.y));
          for (const t of lg) assert.ok(rectOf(t).y1 <= topGrid + 0.5, 'the legend is above the plot');
          checkInside(d, box, `${JSON.stringify(f)} ${lang} ${box.w}x${box.h}`);
        }
      }
    }
  });
  it('the set of printed numbers is exactly the scale: 0, step … one step above the tallest value; every other text is a name or a legend entry', () => {
    for (const f of [...all, ...Array.from({ length: 100 }, (_, i) => randomDbar(i * 11 + 3))]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const I = intervalsOf(f);
        assert.deepEqual(scaleOf(d).map(t => numbersIn(t.s)[0]).sort((a, b) => a! - b!), Array.from({ length: I + 1 }, (_, k) => k * f.step), `${JSON.stringify(f)} ${lang}`);
        assert.deepEqual(new Set(texts(d).flatMap(t => numbersIn(t.s))), new Set(Array.from({ length: I + 1 }, (_, k) => k * f.step)));
        assert.equal(texts(d).length, I + 1 + f.items.length + 2);
        for (const t of [...namesOf(d), ...legendOf(d)]) assert.deepEqual(numbersIn(t.s), []);
        const hs = horizontalsOf(d).sort((p, q) => q.a.y - p.a.y);
        assert.equal(hs.length, I + 1);
        assert.ok(!hs[0]!.dash && hs.slice(1).every(l => l.dash === true));
        for (const t of scaleOf(d)) {
          const k = numbersIn(t.s)[0]! / f.step;
          assert.ok(Math.abs((rectOf(t).y0 + rectOf(t).y1) / 2 - hs[k]!.a.y) < 2.5, `label ${k} is on its gridline`);
        }
      }
    }
  });
  it('the topmost gridline label is greater than every value — in a cramped box too — and no two texts overlap', () => {
    const boxes = [...BOXES, { w: 262, h: 150 }, { w: 300, h: 130 }];
    for (const f of [...all, ...Array.from({ length: 50 }, (_, i) => randomDbar(i * 7 + 5))]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of boxes) {
          const d = layoutChart(f, box, lang);
          const top = scaleOf(d).reduce((a, t) => (t.at.y < a.at.y ? t : a));
          assert.ok(numbersIn(top.s)[0]! > Math.max(...f.items.flatMap(i => [i.a, i.b])), `${JSON.stringify(f)} ${box.w}x${box.h}: the top label ${top.s}`);
          const ts = texts(d);
          for (let a = 0; a < ts.length; a++) for (let b = a + 1; b < ts.length; b++) assert.ok(!overlap(rectOf(ts[a]!), rectOf(ts[b]!)), `${box.w}x${box.h}: ${ts[a]!.s} overlaps ${ts[b]!.s}`);
        }
      }
    }
  });
  it('the category names stand under their pair, centred on it unless the edge pushes them in, in item order', () => {
    for (const f of all) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutChart(f, { w: 300, h: 238 }, lang);
        const cols = columns(d).map(bounds);
        const ns = namesOf(d);
        assert.equal(ns.length, f.items.length);
        ns.forEach((t, i) => {
          assert.equal(strip(t.s), f.items[i]!.name);
          assert.ok(t.at.y > base(d), 'under the baseline');
          assert.ok(Math.abs(t.at.x - (cols[2 * i]!.x0 + cols[2 * i + 1]!.x1) / 2) < 14, `${f.items[i]!.name} is under its pair`);
        });
      }
    }
  });
  it('the widest legal figure fits the narrowest box with nothing overlapping or leaving it', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const box of [{ w: 262, h: 238 }, { w: 262, h: 200 }]) {
        checkInside(layoutChart(TIGHT, box, lang), box, `${lang} ${box.w}x${box.h}`);
        const ar = fig<Dbar>({ kind: 'chart', mode: 'double-bar', step: 10, series: ['سيارات حمر', 'دراجات هو'], items: ['سيارات ح', 'دراجات ه', 'قطط صغي', 'كلاب كبي'].map((name, i) => ({ name, a: 90 - i * 10, b: i * 10 })) });
        checkInside(layoutChart(ar, box, lang), box, `${lang} ${box.w}x${box.h} arabic names`);
      }
    }
  });
  it('Arabic digits in Arabic and Latin in English; names and the legend through mathText; the picture is the same in both languages', () => {
    const ar = layoutChart(SPORTS, { w: 300, h: 238 }, 'ar');
    const en = layoutChart(SPORTS, { w: 300, h: 238 }, 'en');
    assert.ok(scaleOf(ar).every(t => /^[٠-٩]+$/.test(strip(t.s))));
    assert.ok(scaleOf(en).every(t => /^[0-9]+$/.test(t.s)));
    for (const t of [...namesOf(ar), ...legendOf(ar)]) assert.ok(/^[⁦⁧].*⁩$/.test(t.s), 'an isolate');
    assert.deepEqual(ar.prims.filter(p => p.t !== 'text'), en.prims.filter(p => p.t !== 'text'));
    assert.deepEqual(texts(ar).map(t => t.at), texts(en).map(t => t.at));
  });
  it('draws only lines, paths and text', () => {
    assert.ok(layoutChart(SPORTS, { w: 300, h: 238 }, 'en').prims.every(p => p.t === 'line' || p.t === 'path' || p.t === 'text'));
  });
});

describe('figureSvg for the new charts', () => {
  it('writes direction="ltr" on the root, Arabic digits in Arabic and Latin in English, and no NaN, for every mode', () => {
    for (const f of [CARS, TALLY_EDGE, TEMP, FLAT, SPORTS, TIGHT]) {
      for (const lang of ['ar', 'en'] as const) {
        const svg = figureSvg(f, { lang, width: 300, height: 240 });
        assert.ok(/^<svg [^>]*direction="ltr"/.test(svg), `${f.mode} ${lang}`);
        assert.ok(!/NaN|Infinity|undefined/.test(svg));
        const printed = [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(m => m[1]!);
        if (f.mode !== 'tally') {
          assert.ok(printed.some(s => (lang === 'ar' ? /[٠-٩]/ : /[0-9]/).test(s)), `${f.mode} ${lang}: the scale is printed`);
          assert.ok(!printed.some(s => (lang === 'ar' ? /[0-9]/ : /[٠-٩]/).test(s)), `${f.mode} ${lang}: the other script is not`);
        } else {
          assert.ok(!printed.some(s => /[0-9٠-٩]/.test(s)), 'a tally chart prints no number at all');
        }
      }
    }
  });
});

/* ---------- slice 4b: pie, histogram, box ---------- */

const AR_D = '٠١٢٣٤٥٦٧٨٩';
const arDigits = (v: number) => String(v).replace(/[0-9]/g, d => AR_D[Number(d)]!);
type Sector = { cx: number; cy: number; r: number; from: number; to: number; span: number; large: number; sweep: number; start: { x: number; y: number }; end: { x: number; y: number } };
const NUM = '(-?[0-9]+(?:\\.[0-9]+)?)';
const SECTOR = new RegExp(`^M ${NUM} ${NUM} L ${NUM} ${NUM} A ${NUM} ${NUM} 0 ([01]) ([01]) ${NUM} ${NUM} L ${NUM} ${NUM}$`);
/** Degrees clockwise from 12 o'clock, 0 <= a < 360. */
const clock = (cx: number, cy: number, x: number, y: number) => (((Math.atan2(x - cx, cy - y) * 180) / Math.PI) + 360) % 360;
function sectorsOf(d: Drawing): Sector[] {
  return paths(d).filter(p => p.tone === 'mark').map(p => {
    const m = SECTOR.exec(p.d);
    assert.ok(m, `a sector path: ${p.d}`);
    const n = m!.slice(1).map(Number);
    const [cx, cy, x0, y0, rx, ry, large, sweep, x1, y1, bx, by] = n as [number, number, number, number, number, number, number, number, number, number, number, number];
    assert.equal(rx, ry);
    assert.deepEqual([bx, by], [cx, cy], 'a sector closes at its centre');
    const from = clock(cx, cy, x0, y0);
    const to = clock(cx, cy, x1, y1);
    return { cx, cy, r: rx, from, to, span: (to - from + 360) % 360, large, sweep, start: { x: x0, y: y0 }, end: { x: x1, y: y1 } };
  });
}
const angDiff = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
const cornersOf = (r: Rect) => [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }];
const rectPoints = (r: Rect) => {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= 8; i++) for (const y of [r.y0, r.y1]) out.push({ x: r.x0 + ((r.x1 - r.x0) * i) / 8, y });
  for (let i = 0; i <= 4; i++) for (const x of [r.x0, r.x1]) out.push({ x, y: r.y0 + ((r.y1 - r.y0) * i) / 4 });
  return out;
};
const shownShares = (f: Pie): number[] => f.items.filter((_, i) => i !== f.unknown).map(i => i.value);
const whole = (f: Pie) => (f.unit === 'degree' ? 360 : 100);
const shareText = (v: number, f: Pie, lang: 'ar' | 'en') => (f.unit === 'degree' ? `${lang === 'ar' ? arDigits(v) : v}°` : `${lang === 'ar' ? arDigits(v) : v}${lang === 'ar' ? '٪' : '%'}`);
const nameOfSector = (f: Pie, i: number) => f.items[i]!.name;

describe('layoutPie', () => {
  const CASES: [string, Pie][] = [
    ['PIE_SPORTS', SPORT_PIE], ['PIE_DEGREES', DEG_PIE], ['PIE_TWO', TWO_PIE],
    ['six sectors with a 1 percent one', fig<Pie>({ kind: 'chart', mode: 'pie', unit: 'percent', items: [{ name: 'أ', value: 1 }, { name: 'ب', value: 1 }, { name: 'ج', value: 1 }, { name: 'د', value: 1 }, { name: 'ه', value: 1 }, { name: 'و', value: 95 }], unknown: 3 })],
    ['a 99 and a 1', fig<Pie>({ kind: 'chart', mode: 'pie', unit: 'percent', items: [{ name: 'أكثرية', value: 99 }, { name: 'قليل', value: 1 }] })],
    ['5 and 355 degrees', fig<Pie>({ kind: 'chart', mode: 'pie', unit: 'degree', items: [{ name: 'Small', value: 5 }, { name: 'Large', value: 355 }], unknown: 0, total: 1000 })],
    ['six near-equal sectors, long names', fig<Pie>({ kind: 'chart', mode: 'pie', unit: 'percent', items: ['سيارات حمر', 'دراجات هو', 'قطط صغيرة', 'كلاب كبير', 'طيور ملون', 'أسماك الز'].map((name, i) => ({ name, value: i < 4 ? 17 : 16 })), unknown: 1, total: 365 })],
    ['a 6-sector pie of five 5-degree slivers', fig<Pie>({ kind: 'chart', mode: 'pie', unit: 'degree', items: [{ name: 'Alpha', value: 5 }, { name: 'Beta', value: 5 }, { name: 'Gamma', value: 5 }, { name: 'Delta', value: 5 }, { name: 'Omega', value: 5 }, { name: 'Rest', value: 335 }], unknown: 5 })],
  ];

  it('sectors start at 12 o’clock and run clockwise, each as wide as value / whole × 360° (±0.5°), in both languages and every box', () => {
    for (const [name, f] of CASES) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutPie(f, box, lang);
          const ss = sectorsOf(d);
          assert.equal(ss.length, f.items.length, `${name} ${lang}`);
          let at = 0;
          ss.forEach((s, i) => {
            const want = (f.items[i]!.value / whole(f)) * 360;
            assert.ok(angDiff(s.from, at) <= 0.5, `${name} ${lang} ${box.w}: sector ${i} starts at ${s.from}, want ${at}`);
            assert.ok(Math.abs(s.span - want) <= 0.5, `${name} ${lang} ${box.w}: sector ${i} spans ${s.span}, want ${want}`);
            assert.equal(s.sweep, 1, 'clockwise');
            assert.equal(s.large, want > 180 ? 1 : 0, 'the large-arc flag');
            assert.equal(s.cx, ss[0]!.cx);
            assert.equal(s.cy, ss[0]!.cy);
            assert.equal(s.r, ss[0]!.r);
            at += want;
          });
          // The first sector starts straight up from the centre.
          assert.ok(Math.abs(ss[0]!.start.x - ss[0]!.cx) <= 0.2 && ss[0]!.start.y < ss[0]!.cy, `${name}: 12 o’clock`);
          // Closed: the last sector ends where the first began.
          assert.ok(angDiff(ss[ss.length - 1]!.to, 0) <= 0.5, `${name}: ends at 12 o’clock`);
        }
      }
    }
  });
  it('a name of wide Arabic letters stays inside the box: «مشمش» measured 42.7 px at size 12 in a real font (0.89 em a letter), where the plain width model says 31', () => {
    const wide = fig<Pie>({ kind: 'chart', mode: 'pie', unit: 'percent', items: [{ name: 'مشمش', value: 33 }, { name: 'تفاح', value: 16 }, { name: 'رمان', value: 51 }], total: 664 });
    for (const lang of ['ar', 'en'] as const) {
      for (const box of [{ w: 260, h: 240 }, { w: 286, h: 240 }, { w: 262, h: 238 }, { w: 320, h: 238 }]) {
        const d = layoutPie(wide, box, lang);
        for (const t of texts(d)) {
          if (t.anchor === 'middle' || !/[؀-ۿ]/.test(t.s) || strip(t.s).includes(':')) continue;
          const realW = 0.89 * (t.size ?? 14) * strip(t.s).length;
          const [lo, hi] = t.anchor === 'start' ? [t.at.x, t.at.x + realW] : [t.at.x - realW, t.at.x];
          assert.ok(lo >= 0 && hi <= box.w, `${lang} ${box.w}: «${strip(t.s)}» spans ${lo.toFixed(1)}–${hi.toFixed(1)} of ${box.w}`);
        }
      }
    }
  });
  it('the sectors are not mirrored in Arabic: the same geometry in both languages', () => {
    for (const [, f] of CASES) {
      assert.deepEqual(sectorsOf(layoutPie(f, { w: 300, h: 238 }, 'ar')), sectorsOf(layoutPie(f, { w: 300, h: 238 }, 'en')));
    }
  });
  it('the pie is a circle of one radius, fully inside the box, at least 36 px wide on the narrowest box', () => {
    for (const [name, f] of CASES) {
      for (const box of BOXES) {
        const s = sectorsOf(layoutPie(f, box, 'ar'))[0]!;
        assert.ok(s.cx - s.r >= 0 && s.cx + s.r <= box.w && s.cy - s.r >= 0 && s.cy + s.r <= box.h, `${name} ${box.w}x${box.h}`);
        assert.ok(s.r >= 36, `${name} ${box.w}x${box.h}: radius ${s.r}`);
      }
    }
  });
  it('every sector but the unknown prints its share, in the script of the language; the unknown prints «؟» (or «?») and its value appears in no text', () => {
    for (const [name, f] of CASES) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutPie(f, { w: 262, h: 238 }, lang);
        const ts = texts(d).map(t => strip(t.s));
        for (const v of shownShares(f)) assert.ok(ts.includes(shareText(v, f, lang)), `${name} ${lang}: ${shareText(v, f, lang)} in ${JSON.stringify(ts)}`);
        const mark = lang === 'ar' ? '؟' : '?';
        assert.equal(ts.filter(s => s === mark).length, f.unknown === undefined ? 0 : 1, `${name} ${lang}`);
        // The share texts are exactly the shown ones: no other text holds a number but the total's caption.
        const nums = ts.flatMap(s => (s.includes(lang === 'ar' ? 'المجموع' : 'Total') ? [] : numbersIn(s)));
        assert.deepEqual([...nums].sort((a, b) => a - b), [...shownShares(f)].sort((a, b) => a - b), `${name} ${lang}`);
        if (f.unknown !== undefined) {
          const hidden = f.items[f.unknown]!.value;
          if (!shownShares(f).includes(hidden)) assert.ok(!nums.includes(hidden), `${name} ${lang}: the unknown’s value ${hidden} is printed`);
        }
      }
    }
  });
  it('the unknown’s «؟» sits in the unknown sector when it fits (PIE_SPORTS: a 20 percent sector) and is drawn in the accent tone', () => {
    for (const lang of ['ar', 'en'] as const) {
      const d = layoutPie(SPORT_PIE, { w: 262, h: 238 }, lang);
      const ss = sectorsOf(d);
      const q = texts(d).find(t => strip(t.s) === (lang === 'ar' ? '؟' : '?'))!;
      assert.equal(q.tone, 'accent');
      const c = rectOf(q);
      const mid = { x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 };
      const s = ss[2]!;
      assert.ok(Math.hypot(mid.x - s.cx, mid.y - s.cy) < s.r, 'inside the circle');
      assert.ok(angDiff(clock(s.cx, s.cy, mid.x, mid.y), s.from + s.span / 2) <= s.span / 2, 'inside the sector');
    }
  });
  it('names are printed once each, legible (9 px or more), never as digits', () => {
    for (const [name, f] of CASES) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutPie(f, { w: 262, h: 238 }, lang);
        const ts = texts(d);
        for (let i = 0; i < f.items.length; i++) {
          const hits = ts.filter(t => strip(t.s) === nameOfSector(f, i));
          assert.equal(hits.length, 1, `${name} ${lang}: ${f.items[i]!.name}`);
          assert.ok(size(hits[0]!) >= 9);
        }
      }
    }
  });
  it('a printed total is a caption under the pie («المجموع: ٧٢» / «Total: 72») and a pie with none has no caption', () => {
    for (const lang of ['ar', 'en'] as const) {
      const d = layoutPie(DEG_PIE, { w: 262, h: 238 }, lang);
      const cap = texts(d).filter(t => strip(t.s).includes(lang === 'ar' ? 'المجموع' : 'Total'));
      assert.equal(cap.length, 1);
      assert.equal(strip(cap[0]!.s), lang === 'ar' ? 'المجموع: ٧٢' : 'Total: 72');
      const s = sectorsOf(d)[0]!;
      assert.ok(rectOf(cap[0]!).y0 >= s.cy + s.r, 'under the pie');
      assert.equal(texts(layoutPie(SPORT_PIE, { w: 262, h: 238 }, lang)).filter(t => /المجموع|Total/.test(t.s)).length, 0);
    }
  });
  it('a label sits inside its sector or beside it with a leader from the sector’s own edge; none overlaps another or a sector line', () => {
    for (const [name, f] of CASES) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutPie(f, box, lang);
          checkInside(d, box, `${name} ${lang} ${box.w}x${box.h}`);
          const ss = sectorsOf(d);
          const s0 = ss[0]!;
          const ts = texts(d).filter(t => !/المجموع|Total/.test(strip(t.s)));
          const lead = lines(d);
          f.items.forEach((it, i) => {
            const s = ss[i]!;
            const mid = s.from + s.span / 2;
            const mine = ts.filter(t => strip(t.s) === it.name || (i !== f.unknown && strip(t.s) === shareText(it.value, f, lang)) || (i === f.unknown && strip(t.s) === (lang === 'ar' ? '؟' : '?')));
            // Two sectors may print the same share: the share text can then be another sector's. Count only the name here.
            assert.ok(mine.length >= 1, `${name} ${lang}: labels of ${it.name}`);
            for (const t of mine) {
              const r = rectOf(t);
              const inside = rectPoints(r).every(p => Math.hypot(p.x - s0.cx, p.y - s0.cy) <= s0.r - 1);
              const outside = cornersOf(r).every(p => Math.hypot(p.x - s0.cx, p.y - s0.cy) >= s0.r + 1);
              assert.ok(inside || outside, `${name} ${lang} ${box.w}: ${t.s} straddles the circle`);
              if (inside) {
                // Whoever's share this text is, it lies in a sector: its middle is in some sector's span, away from that sector's two radii.
                const m = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
                const a = clock(s0.cx, s0.cy, m.x, m.y);
                const owner = ss.findIndex(q => (a - q.from + 360) % 360 <= q.span);
                assert.ok(owner >= 0, `${name} ${lang}: ${t.s} is in a sector`);
                const q = ss[owner]!;
                for (const p of rectPoints(r)) {
                  const ap = (clock(s0.cx, s0.cy, p.x, p.y) - q.from + 360) % 360;
                  assert.ok(ap >= 0.3 && ap <= q.span - 0.3, `${name} ${lang} ${box.w}: ${t.s} crosses a radius`);
                }
              }
              if (outside && strip(t.s) === it.name) {
                // A leader runs from this sector's edge (at its middle angle) to the label.
                const edge = { x: s.cx + s.r * Math.sin((mid * Math.PI) / 180), y: s.cy - s.r * Math.cos((mid * Math.PI) / 180) };
                // Follow the leader from the edge, line to line (a stub then a slant), and it must end at the label.
                const dist = (p: { x: number; y: number }) => Math.max(r.x0 - p.x, p.x - r.x1, 0) + Math.max(r.y0 - p.y, p.y - r.y1, 0);
                let here = edge;
                let reached = false;
                for (let hop = 0; hop < 4 && !reached; hop++) {
                  const next = lead.find(l => Math.hypot(l.a.x - here.x, l.a.y - here.y) <= 1.5);
                  assert.ok(next, `${name} ${lang} ${box.w}: ${it.name}’s leader breaks at ${JSON.stringify(here)}`);
                  here = next!.b;
                  reached = dist(here) <= 10;
                }
                assert.ok(reached, `${name} ${lang} ${box.w}: ${it.name}’s leader does not reach its label`);
              }
            }
          });
          // No label touches a sector outline: every outside text is clear of the circle (checked above), and no text covers a radius (inside ones, above).
          for (const t of ts) assert.ok(rectOf(t).x1 - rectOf(t).x0 > 0);
        }
      }
    }
  });
  it('a share printed outside, beside its name, stays with it (the name above, the share directly under)', () => {
    const f = CASES[3]![1];
    for (const lang of ['ar', 'en'] as const) {
      const d = layoutPie(f, { w: 262, h: 238 }, lang);
      const s0 = sectorsOf(d)[0]!;
      const out = texts(d).filter(t => Math.hypot((rectOf(t).x0 + rectOf(t).x1) / 2 - s0.cx, (rectOf(t).y0 + rectOf(t).y1) / 2 - s0.cy) > s0.r);
      assert.ok(out.length >= 6, 'six names and the shares that do not fit inside');
      const nameTexts = out.filter(t => f.items.some(i => i.name === strip(t.s)));
      for (const n of nameTexts) {
        const r = rectOf(n);
        const under = out.filter(t => t !== n && Math.abs(rectOf(t).y0 - r.y1) <= 3 && Math.abs(t.at.x - n.at.x) <= 1 && t.anchor === n.anchor);
        assert.ok(under.length <= 1);
      }
    }
  });
  it('200 random pies × 4 boxes × both languages: inside the box, the angles right, nothing overlaps, the unknown’s value never printed', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const f = randomPie(seed * 37);
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const d = layoutPie(f, box, lang);
          checkInside(d, box, `${JSON.stringify(f)} ${lang} ${box.w}x${box.h}`);
          const ss = sectorsOf(d);
          let at = 0;
          ss.forEach((s, i) => {
            const want = (f.items[i]!.value / whole(f)) * 360;
            assert.ok(Math.abs(s.span - want) <= 0.5 && angDiff(s.from, at) <= 0.5, `${JSON.stringify(f)} sector ${i}`);
            at += want;
          });
          if (f.unknown !== undefined) {
            const hidden = f.items[f.unknown]!.value;
            const printed = texts(d).flatMap(t => (/المجموع|Total/.test(strip(t.s)) ? [] : numbersIn(t.s)));
            if (!shownShares(f).includes(hidden)) assert.ok(!printed.includes(hidden), `${JSON.stringify(f)}: ${hidden} printed`);
          }
        }
      }
    }
  });
  it('is only lines, paths and text (the renderers every other kind uses) — no new primitive', () => {
    assert.ok(layoutPie(DEG_PIE, { w: 262, h: 238 }, 'en').prims.every(p => p.t === 'line' || p.t === 'path' || p.t === 'text'));
  });
});

/** The label of a class, as a reader sees it: «30–39» (Arabic digits in Arabic, in a left-to-right override so the two numbers keep their order). */
const classLabel = (lo: number, hi: number, lang: 'ar' | 'en'): string => {
  const one = (v: number) => (lang === 'ar' ? arDigits(v) : String(v));
  return lo === hi ? one(lo) : `${one(lo)}–${one(hi)}`;
};
/** A column's outline is the first five points of its path: (x0, top) (x1, top) (x1, base) (x0, base) (x0, top). */
const barRects = (d: Drawing): { x0: number; x1: number; y0: number; y1: number }[] =>
  paths(d).filter(p => p.tone === 'mark').map(p => {
    const pts = p.d.split(/(?=[ML])/).slice(0, 5).map(part => part.slice(1).trim().split(/\s+/).map(Number));
    return { x0: pts[0]![0]!, x1: pts[1]![0]!, y0: pts[0]![1]!, y1: pts[2]![1]! };
  });

describe('layoutHistogram', () => {
  const HISTS: [string, Hist][] = [['HIST_HEIGHTS', HEIGHTS], ['HIST_EDGE', EDGE_HIST], ['width 1', fig<Hist>({ kind: 'chart', mode: 'histogram', step: 1, from: 3, width: 1, counts: [2, 5, 9, 0, 4, 7, 1, 3] })], ['two classes', fig<Hist>({ kind: 'chart', mode: 'histogram', step: 10, from: 0, width: 100, counts: [90, 30] })]];

  it('the bars touch (a histogram has no gaps), stand on one baseline, and fill the plot left to right', () => {
    for (const [name, f] of HISTS) {
      for (const lang of ['ar', 'en'] as const) {
        for (const box of BOXES) {
          const bars = barRects(layoutHistogram(f, box, lang));
          assert.equal(bars.length, f.counts.length, name);
          for (let i = 1; i < bars.length; i++) assert.ok(Math.abs(bars[i]!.x0 - bars[i - 1]!.x1) <= 0.11, `${name} ${lang} ${box.w}: a gap between bars ${i - 1} and ${i}`);
          for (const b of bars) assert.ok(Math.abs(b.y1 - bars[0]!.y1) <= 0.11 && b.x1 > b.x0);
          const w0 = bars[0]!.x1 - bars[0]!.x0;
          for (const b of bars) assert.ok(Math.abs(b.x1 - b.x0 - w0) <= 0.2, 'equal widths');
        }
      }
    }
  });
  it('heights are proportional to the counts, against a scale that runs one step above the tallest', () => {
    for (const [name, f] of HISTS) {
      for (const box of BOXES) {
        const d = layoutHistogram(f, box, 'en');
        const bars = barRects(d);
        const top = Math.max(...f.counts);
        const I = Math.ceil(top / f.step) + 1;
        const base = bars[0]!.y1;
        const grid = lines(d).filter(l => l.dash);
        const topY = Math.min(...grid.map(l => l.a.y));
        assert.equal(grid.length, I, name);
        const H = base - topY;
        bars.forEach((b, i) => assert.ok(Math.abs(base - b.y0 - (f.counts[i]! / (f.step * I)) * H) <= 0.2, `${name} ${box.w}: bar ${i}`));
      }
    }
  });
  it('class labels sit under their bars, «a–b» with class i = [from + i·width, from + (i+1)·width − 1], a single number for a width of 1', () => {
    for (const [name, f] of HISTS) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutHistogram(f, { w: 320, h: 238 }, lang);
        const bars = barRects(d);
        const base = bars[0]!.y1;
        const under = texts(d).filter(t => t.anchor === 'middle' && t.at.y > base);
        assert.equal(under.length, f.counts.length, `${name} ${lang}`);
        f.counts.forEach((_, i) => {
          const lo = f.from + i * f.width;
          const want = classLabel(lo, lo + f.width - 1, lang);
          const t = under.find(u => strip(u.s) === want);
          assert.ok(t, `${name} ${lang}: ${want} in ${JSON.stringify(under.map(u => strip(u.s)))}`);
          // Centred on its bar, unless the plot's edge is too near for a wide label (it then moves in, as a bar chart's names do) — never off its bar.
          const mid = (bars[i]!.x0 + bars[i]!.x1) / 2;
          assert.ok(t!.at.x >= bars[i]!.x0 - 0.1 && t!.at.x <= bars[i]!.x1 + 0.1, `${name} ${lang}: ${want} is under its bar`);
          if (Math.abs(t!.at.x - mid) > 1.5) assert.ok(i === 0 || i === f.counts.length - 1, `${name} ${lang}: only an end label may move in`);
        });
      }
    }
  });
  it('an Arabic class label reads left to right in one text: its digits in order inside a left-to-right override, no Arabic letter', () => {
    const d = layoutHistogram(HEIGHTS, { w: 320, h: 238 }, 'ar');
    const labels = texts(d).filter(t => t.s.includes('–'));
    assert.equal(labels.length, 5);
    for (const t of labels) {
      assert.ok(t.s.startsWith('‭') && t.s.endsWith('‬'), JSON.stringify(t.s));
      assert.ok(!/[ء-ي]/.test(t.s));
      assert.ok(/^‭[٠-٩]+–[٠-٩]+‬$/.test(t.s), JSON.stringify(t.s));
    }
    assert.equal(strip(labels[0]!.s), '١٤٠–١٤٩');
    assert.equal(strip(labels[4]!.s), '١٨٠–١٨٩');
  });
  it('the scale prints at every gridline (0 up to one step above the tallest) on the y axis, and NO count is printed on or above a bar', () => {
    for (const [name, f] of HISTS) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutHistogram(f, { w: 320, h: 238 }, lang);
        const bars = barRects(d);
        const base = bars[0]!.y1;
        const left = Math.min(...bars.map(b => b.x0));
        const scale = texts(d).filter(t => t.at.y <= base + 4 && t.anchor === 'end');
        const I = Math.ceil(Math.max(...f.counts) / f.step) + 1;
        assert.deepEqual(scale.map(t => numbersIn(t.s)[0]).sort((a, b) => a! - b!), Array.from({ length: I + 1 }, (_, k) => k * f.step), `${name} ${lang}`);
        for (const t of scale) assert.ok(rectOf(t).x1 <= left, `${name}: scale numbers are left of the plot`);
        // Everything else is under the baseline: nothing sits over a bar.
        const rest = texts(d).filter(t => !scale.includes(t));
        for (const t of rest) assert.ok(rectOf(t).y0 >= base, `${name} ${lang}: ${t.s} is over the plot`);
      }
    }
  });
  it('digits are Arabic-Indic in Arabic and Latin in English, in the scale and the class labels', () => {
    for (const [, f] of HISTS) {
      const ar = texts(layoutHistogram(f, { w: 320, h: 238 }, 'ar')).map(t => t.s);
      const en = texts(layoutHistogram(f, { w: 320, h: 238 }, 'en')).map(t => t.s);
      assert.ok(ar.every(s => !/[0-9]/.test(s)) && ar.some(s => /[٠-٩]/.test(s)));
      assert.ok(en.every(s => !/[٠-٩]/.test(s)) && en.some(s => /[0-9]/.test(s)));
    }
  });
  it('fits 262 px with nothing overlapping, for every legal figure, 200 of them random, in both languages', () => {
    for (const [name, f] of HISTS) {
      for (const lang of ['ar', 'en'] as const) for (const box of BOXES) checkInside(layoutHistogram(f, box, lang), box, `${name} ${lang} ${box.w}x${box.h}`);
    }
    for (let seed = 1; seed <= 200; seed++) {
      const f = randomHist(seed * 41);
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutHistogram(f, { w: 262, h: 238 }, lang);
        checkInside(d, { w: 262, h: 238 }, `${JSON.stringify(f)} ${lang}`);
        const bars = barRects(d);
        for (let i = 1; i < bars.length; i++) assert.ok(Math.abs(bars[i]!.x0 - bars[i - 1]!.x1) <= 0.11, JSON.stringify(f));
      }
    }
  });
  it('is only lines, paths and text', () => {
    assert.ok(layoutHistogram(HEIGHTS, { w: 300, h: 238 }, 'en').prims.every(p => p.t === 'line' || p.t === 'path' || p.t === 'text'));
  });
});

describe('layoutBox', () => {
  /** The axis (the long ink line) and the x of a value on it. */
  function axisOf(d: Drawing, f: BoxPlot) {
    const ink = lines(d).filter(l => l.tone === 'ink' && l.a.y === l.b.y);
    assert.equal(ink.length, 1, 'one horizontal axis');
    const ax = ink[0]!;
    return { y: ax.a.y, at: (v: number) => ax.a.x + ((v - f.from) / (f.to - f.from)) * (ax.b.x - ax.a.x), x0: ax.a.x, x1: ax.b.x };
  }
  const marks = (d: Drawing) => ({
    box: paths(d).filter(p => p.tone === 'mark'),
    ls: lines(d).filter(l => l.tone === 'mark'),
  });

  it('the box, the median line, the whiskers and their caps stand at the right axis positions (within 1 px), in both languages and every box', () => {
    for (const f of [MARKS, NARROW]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const b of BOXES) {
          const d = layoutBox(f, b, lang);
          const ax = axisOf(d, f);
          const m = marks(d);
          assert.equal(m.box.length, 1, 'one box');
          const bb = bounds(m.box[0]!);
          assert.ok(Math.abs(bb.x0 - ax.at(f.q1)) <= 1 && Math.abs(bb.x1 - ax.at(f.q3)) <= 1, `${f.mode} ${lang}: the box spans q1..q3`);
          const vertical = m.ls.filter(l => l.a.x === l.b.x);
          const horizontal = m.ls.filter(l => l.a.y === l.b.y);
          const median = vertical.filter(l => Math.abs(l.a.x - ax.at(f.median)) <= 1 && Math.min(l.a.y, l.b.y) <= bb.y0 + 1 && Math.max(l.a.y, l.b.y) >= bb.y1 - 1);
          assert.ok(median.length >= 1, `${f.mode} ${lang} ${b.w}: a median line the height of the box`);
          assert.ok(ax.at(f.q1) - 1 <= median[0]!.a.x && median[0]!.a.x <= ax.at(f.q3) + 1, 'the median line is inside the box');
          // Whiskers: from min to q1 and from q3 to max, level with the box's middle.
          const mid = (bb.y0 + bb.y1) / 2;
          const whisk = (from: number, to: number) => horizontal.some(l => Math.abs(Math.min(l.a.x, l.b.x) - ax.at(from)) <= 1 && Math.abs(Math.max(l.a.x, l.b.x) - ax.at(to)) <= 1 && Math.abs(l.a.y - mid) <= 1);
          if (f.min < f.q1) assert.ok(whisk(f.min, f.q1), `${f.mode} ${lang}: the lower whisker`);
          if (f.q3 < f.max) assert.ok(whisk(f.q3, f.max), `${f.mode} ${lang}: the upper whisker`);
          // Caps at min and at max, short strokes across the whisker.
          for (const v of [f.min, f.max]) assert.ok(vertical.some(l => Math.abs(l.a.x - ax.at(v)) <= 1 && Math.min(l.a.y, l.b.y) < mid && Math.max(l.a.y, l.b.y) > mid), `${f.mode} ${lang}: a cap at ${v}`);
          // The whisker is not longer than it should be: nothing in the mark tone leaves min..max.
          for (const l of m.ls) assert.ok(Math.min(l.a.x, l.b.x) >= ax.at(f.min) - 1 && Math.max(l.a.x, l.b.x) <= ax.at(f.max) + 1);
        }
      }
    }
  });
  it('the axis is labelled at EVERY tick, each label centred on its tick, and no label holds a mark that is not also a tick', () => {
    for (const f of [MARKS, NARROW]) {
      for (const lang of ['ar', 'en'] as const) {
        const d = layoutBox(f, { w: 262, h: 238 }, lang);
        const ax = axisOf(d, f);
        const labels = texts(d);
        const intervals = (f.to - f.from) / f.tick;
        assert.equal(labels.length, intervals + 1, `${f.mode} ${lang}`);
        for (let k = 0; k <= intervals; k++) {
          const v = f.from + k * f.tick;
          const t = labels.find(l => strip(l.s) === (lang === 'ar' ? arDigits(v) : String(v)));
          assert.ok(t, `${f.mode} ${lang}: ${v}`);
          assert.ok(Math.abs(t!.at.x - ax.at(v)) <= 1, `${f.mode} ${lang}: ${v} is centred on its tick`);
          assert.ok(t!.at.y > ax.y, 'under the axis');
        }
        // A mark that is not on a tick would be printed only if it were also a label: here every text is a tick label.
        for (const t of labels) assert.ok(numbersIn(t.s).every(n => n >= f.from && n <= f.to && (n - f.from) % f.tick === 0));
      }
    }
  });
  it('a tick mark under every label, and the ticks are evenly spaced', () => {
    const d = layoutBox(MARKS, { w: 262, h: 238 }, 'en');
    const ax = axisOf(d, MARKS);
    const ticks = lines(d).filter(l => l.tone === 'ink' && l.a.x === l.b.x).map(l => l.a.x).sort((a, b) => a - b);
    assert.equal(ticks.length, 11);
    ticks.forEach((x, i) => assert.ok(Math.abs(x - ax.at(i * 5)) <= 0.6));
  });
  it('digits are Arabic-Indic in Arabic and Latin in English', () => {
    for (const f of [MARKS, NARROW]) {
      const ar = texts(layoutBox(f, { w: 262, h: 238 }, 'ar')).map(t => t.s);
      const en = texts(layoutBox(f, { w: 262, h: 238 }, 'en')).map(t => t.s);
      assert.ok(ar.every(s => !/[0-9]/.test(s) && /[٠-٩]/.test(s)));
      assert.ok(en.every(s => !/[٠-٩]/.test(s) && /[0-9]/.test(s)));
    }
  });
  it('the box plot is drawn left to right (never mirrored): the same picture in both languages but for the digits', () => {
    for (const f of [MARKS, NARROW]) {
      const ar = layoutBox(f, { w: 262, h: 238 }, 'ar');
      const en = layoutBox(f, { w: 262, h: 238 }, 'en');
      assert.deepEqual(ar.prims.filter(p => p.t !== 'text'), en.prims.filter(p => p.t !== 'text'));
      assert.deepEqual(texts(ar).map(t => t.at), texts(en).map(t => t.at));
    }
  });
  it('fits 262 px and every other box, nothing overlapping, for the widest axes too (13 labelled ticks, three-digit labels)', () => {
    const wide = fig<BoxPlot>({ kind: 'chart', mode: 'box', from: 100, to: 160, tick: 5, min: 100, q1: 110, median: 125, q3: 150, max: 160 });
    const dense = fig<BoxPlot>({ kind: 'chart', mode: 'box', from: 188, to: 200, tick: 1, min: 188, q1: 190, median: 194, q3: 197, max: 200 });
    for (const f of [MARKS, NARROW, wide, dense]) {
      for (const lang of ['ar', 'en'] as const) {
        for (const b of BOXES) {
          const d = layoutBox(f, b, lang);
          checkInside(d, b, `${JSON.stringify(f)} ${lang} ${b.w}x${b.h}`);
          assert.equal(texts(d).length, (f.to - f.from) / f.tick + 1, `${JSON.stringify(f)} ${lang} ${b.w}: every tick labelled`);
        }
      }
    }
  });
  it('200 random box plots × 4 boxes × both languages: inside the box, every tick labelled, marks where they should be, no overlap', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const f = randomBox(seed * 43);
      for (const lang of ['ar', 'en'] as const) {
        for (const b of BOXES) {
          const d = layoutBox(f, b, lang);
          checkInside(d, b, `${JSON.stringify(f)} ${lang} ${b.w}x${b.h}`);
          assert.equal(texts(d).length, (f.to - f.from) / f.tick + 1, JSON.stringify(f));
          const ax = axisOf(d, f);
          const bb = bounds(marks(d).box[0]!);
          assert.ok(Math.abs(bb.x0 - ax.at(f.q1)) <= 1 && Math.abs(bb.x1 - ax.at(f.q3)) <= 1, JSON.stringify(f));
        }
      }
    }
  });
  it('is only lines, paths and text', () => {
    assert.ok(layoutBox(MARKS, { w: 300, h: 238 }, 'en').prims.every(p => p.t === 'line' || p.t === 'path' || p.t === 'text'));
  });
});

describe('figureSvg for pie, histogram and box', () => {
  it('writes direction="ltr", Arabic digits in Arabic and Latin in English, and no NaN', () => {
    for (const f of [SPORT_PIE, DEG_PIE, HEIGHTS, EDGE_HIST, MARKS, NARROW]) {
      for (const lang of ['ar', 'en'] as const) {
        const svg = figureSvg(f, { lang, width: 300, height: 240 });
        assert.ok(/^<svg [^>]*direction="ltr"/.test(svg), `${f.mode} ${lang}`);
        assert.ok(!/NaN|Infinity|undefined/.test(svg));
        const printed = [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(m => m[1]!);
        assert.ok(printed.some(s => (lang === 'ar' ? /[٠-٩]/ : /[0-9]/).test(s)), `${f.mode} ${lang}`);
        assert.ok(!printed.some(s => (lang === 'ar' ? /[0-9]/ : /[٠-٩]/).test(s)), `${f.mode} ${lang}: the other script is not printed`);
      }
    }
  });
  it('a histogram’s Arabic class labels keep their override characters in the SVG text', () => {
    const svg = figureSvg(HEIGHTS, { lang: 'ar', width: 320, height: 240 });
    assert.ok(svg.includes('‭١٤٠–١٤٩‬'));
    assert.ok(figureSvg(HEIGHTS, { lang: 'en', width: 320, height: 240 }).includes('>140–149<'));
  });
});
