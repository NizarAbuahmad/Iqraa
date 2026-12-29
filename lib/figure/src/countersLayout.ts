/**
 * The `counters` figure as generic drawing primitives, so the app and the exports draw it with the renderers the
 * other kinds already use. Pure: a figure and a box in, primitives out.
 *
 * NOTHING IS PRINTED. There is no `text` primitive anywhere in a counters drawing: the count is the question's
 * data, and a digit beside it would be the answer. Rods, cubes, cells and stars are `path`s (outlines), circle
 * objects and filled frame cells are `dot`s, and an X over a crossed-out object is two `line`s.
 *
 * Nothing is mirrored in Arabic: tens rods are on the left and ones cubes on the right (a place-value number
 * increases to the right, like a number line), a ten-frame fills from its left, groups run left to right and then
 * down. The language therefore does not change the picture at all.
 */
import type { Drawing, Prim } from './drawing.ts';
import type { Box } from './geometry.ts';
import type { CountersFigure } from './types.ts';

const f1 = (v: number) => Math.round(v * 10) / 10;
const PAD = 4;
/** A count read from a figure that may have skipped the gate: a whole number in 0..max, never a loop bound the caller controls. */
const cnt = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

/** A closed rectangle as one path (five points, so it ends where it began). */
const rect = (x0: number, y0: number, x1: number, y1: number): string =>
  `M ${f1(x0)} ${f1(y0)} L ${f1(x1)} ${f1(y0)} L ${f1(x1)} ${f1(y1)} L ${f1(x0)} ${f1(y1)} L ${f1(x0)} ${f1(y0)}`;

const empty = (box: Box): Drawing => ({ w: box.w, h: box.h, prims: [] });

/* ---------- base-ten ---------- */

const GAP = 0.5;
const SEP = 2;

function baseTen(f: Extract<CountersFigure, { mode: 'base-ten' }>, box: Box): Drawing {
  const tens = cnt(f.tens, 9);
  const ones = cnt(f.ones, 9);
  const hundreds = cnt(f.hundreds, 9);
  if (tens + ones + hundreds === 0) return empty(box);
  const cols = ones > 5 ? 2 : 1;
  const rows = Math.min(ones, 5);
  const tensW = tens > 0 ? tens + (tens - 1) * GAP : 0;
  const onesW = ones > 0 ? cols + (cols - 1) * GAP : 0;
  // A hundred is a flat of ten by ten, three to a row, left of the rods.
  const hCols = Math.min(hundreds, 3);
  const hRows = Math.ceil(hundreds / 3);
  const hW = hundreds > 0 ? hCols * 10 + (hCols - 1) * GAP + (tens + ones > 0 ? SEP : 0) : 0;
  const totalW = hW + tensW + onesW + (tens > 0 && ones > 0 ? SEP : 0);
  const onesH = ones > 0 ? rows + (rows - 1) * GAP : 0;
  const totalH = Math.max(tens > 0 ? 10 : 0, onesH, hundreds > 0 ? hRows * 10 + (hRows - 1) * GAP : 0);
  const c = Math.max(0, Math.min((box.w - 2 * PAD) / totalW, (box.h - 2 * PAD) / totalH, 30));
  const x0 = (box.w - totalW * c) / 2;
  const base = (box.h + totalH * c) / 2;
  const prims: Prim[] = [];

  for (let i = 0; i < hundreds; i++) {
    const x = x0 + (i % 3) * (10 + GAP) * c;
    const top = base - totalH * c + Math.floor(i / 3) * (10 + GAP) * c;
    let d = rect(x, top, x + 10 * c, top + 10 * c);
    for (let k = 1; k < 10; k++) {
      d += ` M ${f1(x)} ${f1(top + k * c)} L ${f1(x + 10 * c)} ${f1(top + k * c)}`;
      d += ` M ${f1(x + k * c)} ${f1(top)} L ${f1(x + k * c)} ${f1(top + 10 * c)}`;
    }
    prims.push({ t: 'path', d, tone: 'mark' });
  }

  // A rod: ten cells, so an outline and nine dividers in one path.
  for (let i = 0; i < tens; i++) {
    const x = x0 + hW * c + i * (1 + GAP) * c;
    const top = base - 10 * c;
    let d = rect(x, top, x + c, base);
    for (let k = 1; k < 10; k++) d += ` M ${f1(x)} ${f1(top + k * c)} L ${f1(x + c)} ${f1(top + k * c)}`;
    prims.push({ t: 'path', d, tone: 'mark' });
  }
  // A cube: one cell. Up to five in a column from the baseline up, a second column for the rest.
  const ox = x0 + hW * c + tensW * c + (tens > 0 ? SEP * c : 0);
  for (let i = 0; i < ones; i++) {
    const col = Math.floor(i / 5);
    const row = i % 5;
    const x = ox + col * (1 + GAP) * c;
    const y1 = base - row * (1 + GAP) * c;
    prims.push({ t: 'path', d: rect(x, y1 - c, x + c, y1), tone: 'mark' });
  }
  return { w: box.w, h: box.h, prims };
}

/* ---------- ten-frame ---------- */

const FRAME_GAP = 0.7;

function tenFrame(f: Extract<CountersFigure, { mode: 'ten-frame' }>, box: Box): Drawing {
  const frames = f.frames === 2 ? 2 : 1;
  const filled = cnt(f.filled, 10 * frames);
  const unitsH = 2 * frames + (frames - 1) * FRAME_GAP;
  const c = Math.max(0, Math.min((box.w - 2 * PAD) / 5, (box.h - 2 * PAD) / unitsH, 44));
  const x0 = (box.w - 5 * c) / 2;
  const y0 = (box.h - unitsH * c) / 2;
  const prims: Prim[] = [];
  for (let k = 0; k < frames; k++) {
    const oy = y0 + k * (2 + FRAME_GAP) * c;
    for (let j = 0; j < 10; j++) {
      const x = x0 + (j % 5) * c;
      const y = oy + Math.floor(j / 5) * c;
      prims.push({ t: 'path', d: rect(x, y, x + c, y + c), tone: 'ink' });
    }
  }
  for (let i = 0; i < filled; i++) {
    const k = Math.floor(i / 10);
    const j = i % 10;
    const x = x0 + (j % 5) * c + c / 2;
    const y = y0 + k * (2 + FRAME_GAP) * c + Math.floor(j / 5) * c + c / 2;
    prims.push({ t: 'dot', at: { x: f1(x), y: f1(y) }, r: f1(Math.max(0.1, 0.36 * c)), tone: 'mark' });
  }
  return { w: box.w, h: box.h, prims };
}

/* ---------- groups ---------- */

const PER_ROW = 5;
const BLOCK_GAP = 1.2;
const OBJECT = 0.72;
/** The X over a crossed object reaches this far from its centre, in object sizes (a circle's radius is 0.5, so the tips just touch its rim). */
const X_REACH = 0.36;

function star(cx: number, cy: number, r: number): string {
  // Ten vertices, outer and inner, point up; the star's box is centred on (cx, cy).
  const pts: string[] = [];
  const inner = 0.4 * r;
  const dy = (r - 0.809 * r) / 2;
  for (let i = 0; i < 10; i++) {
    const a = ((-90 + 36 * i) * Math.PI) / 180;
    const rr = i % 2 === 0 ? r : inner;
    pts.push(`${i === 0 ? 'M' : 'L'} ${f1(cx + rr * Math.cos(a))} ${f1(cy + dy + rr * Math.sin(a))}`);
  }
  pts.push(pts[0]!.replace('M', 'L'));
  return pts.join(' ');
}

function groups(f: Extract<CountersFigure, { mode: 'groups' }>, box: Box): Drawing {
  const list = (Array.isArray(f.groups) ? f.groups : []).slice(0, 4).map(g => {
    const n = cnt(g?.n, 20);
    return { n, crossed: Math.min(n, cnt(g?.crossed, 20)) };
  }).filter(g => g.n > 0);
  if (list.length === 0) return empty(box);
  // The book's even/odd picture: two rows, so objects stand in pairs and an odd one is left alone.
  if (f.paired) {
    const cols = Math.max(...list.map(g => Math.ceil(g.n / 2)));
    const units = list.reduce((s, g) => s + Math.ceil(g.n / 2), 0) + (list.length - 1) * BLOCK_GAP;
    const p = Math.max(0, Math.min((box.w - 2 * PAD) / Math.max(cols, units), (box.h - 2 * PAD) / 2, 40));
    let x = (box.w - units * p) / 2;
    const y = (box.h - 2 * p) / 2;
    const out: Prim[] = [];
    for (const g of list) {
      for (let i = 0; i < g.n; i++) {
        const cx = x + Math.floor(i / 2) * p + p / 2;
        const cy = y + (i % 2) * p + p / 2;
        const s = OBJECT * p;
        if (f.shape === 'circle') out.push({ t: 'dot', at: { x: f1(cx), y: f1(cy) }, r: f1(Math.max(0.1, s / 2)), tone: 'mark' });
        else out.push({ t: 'path', d: f.shape === 'square' ? rect(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2) : star(cx, cy, s / 2), tone: 'mark' });
      }
      x += (Math.ceil(g.n / 2) + BLOCK_GAP) * p;
    }
    return { w: box.w, h: box.h, prims: out };
  }
  // An array («شبكة»): each group is one unbroken row, the rows stacked, so rows and columns can be counted.
  const perRow = f.array ? Math.max(...list.map(g => g.n)) : PER_ROW;
  const across = f.array ? 1 : 2;
  const gapY = f.array ? 0.2 : BLOCK_GAP;
  const gcols = Math.min(list.length, across);
  const grows = Math.ceil(list.length / across);
  const bc = Math.max(...list.map(g => Math.min(g.n, perRow)));
  const br = Math.max(...list.map(g => Math.ceil(g.n / perRow)));
  const unitsW = gcols * bc + (gcols - 1) * BLOCK_GAP;
  const unitsH = grows * br + (grows - 1) * gapY;
  const p = Math.max(0, Math.min((box.w - 2 * PAD) / unitsW, (box.h - 2 * PAD) / unitsH, 40));
  const x0 = (box.w - unitsW * p) / 2;
  const y0 = (box.h - unitsH * p) / 2;
  const s = OBJECT * p;
  const prims: Prim[] = [];
  const marks: Prim[] = [];

  list.forEach((g, gi) => {
    const bx = x0 + (gi % across) * (bc + BLOCK_GAP) * p;
    const by = y0 + Math.floor(gi / across) * (br + gapY) * p;
    for (let i = 0; i < g.n; i++) {
      const cx = bx + (i % perRow) * p + p / 2;
      const cy = by + Math.floor(i / perRow) * p + p / 2;
      if (f.shape === 'circle') prims.push({ t: 'dot', at: { x: f1(cx), y: f1(cy) }, r: f1(Math.max(0.1, s / 2)), tone: 'mark' });
      else if (f.shape === 'square') prims.push({ t: 'path', d: rect(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2), tone: 'mark' });
      else prims.push({ t: 'path', d: star(cx, cy, s / 2), tone: 'mark' });
      // The first `crossed` objects of a group are struck out: an X of two lines.
      if (i < g.crossed) {
        const e = X_REACH * s;
        // 'ink', not 'accent': the red accent over the blue mark has the same luminance (1.06–1.07:1 in the app, light and
        // dark, and none at all on a grey print), so a crossed-out disc read as an uncrossed one. Ink is 2.6–3.4:1 on it.
        marks.push({ t: 'line', a: { x: f1(cx - e), y: f1(cy - e) }, b: { x: f1(cx + e), y: f1(cy + e) }, tone: 'ink' });
        marks.push({ t: 'line', a: { x: f1(cx - e), y: f1(cy + e) }, b: { x: f1(cx + e), y: f1(cy - e) }, tone: 'ink' });
      }
    }
  });
  return { w: box.w, h: box.h, prims: [...prims, ...marks] };
}

export function layoutCounters(f: CountersFigure, box: Box, _lang: 'ar' | 'en'): Drawing {
  if (f.mode === 'base-ten') return baseTen(f, box);
  if (f.mode === 'ten-frame') return tenFrame(f, box);
  return groups(f, box);
}
