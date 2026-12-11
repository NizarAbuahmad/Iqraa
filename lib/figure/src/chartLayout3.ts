/**
 * The two charts drawn over class BOUNDARIES rather than equal slots (question figures slice 4c): the cumulative frequency curve
 * (`ogive`) and the histogram of unequal classes (`density-histogram`). Pure, like `chartLayout2.ts`: a figure and a box in,
 * primitives out, only the existing `Prim` types; it imports only `chartFrame.ts` and `drawing.ts`, never `chartLayout.ts`, so the
 * import graph stays a chain (`chartLayout.ts` → this file → `chartFrame.ts`).
 *
 * WHAT IS PRINTED is decided here: the vertical scale (a number at each gridline, 0 up to one step above the top, as every scaled
 * chart), an axis caption («التكرار التراكمي» / «الكثافة التكرارية»: the reader must know what a height is), and a number at EVERY
 * boundary under the baseline, placed to scale and staggered into rows when neighbours would touch. NEVER a cumulative value, a
 * density or a frequency. Left to right in both languages (nothing mirrored).
 */
import { bestFit, cnt, columnPath, DEFAULT_BOX, empty, f1, looseStep, MIN_PLOT, scaleNumbers, textW, type Attempt } from './chartFrame.ts';
import { mathText, type Drawing, type Prim } from './drawing.ts';
import type { Box } from './geometry.ts';
import type { ChartFigure } from './types.ts';

type OgiveChart = Extract<ChartFigure, { mode: 'ogive' }>;

const POINT_R = 3;
const TICK = 4;
export const CLASS_CAPTION = {
  ogive: { ar: 'التكرار التراكمي', en: 'Cumulative frequency' },
  density: { ar: 'الكثافة التكرارية', en: 'Frequency density' },
} as const;

type EdgeFrame = { prims: Prim[]; texts: Prim[]; xAt: (v: number) => number; yAt: (k: number) => number; baseY: number; I: number; fits: boolean };

/** The frame both charts share: the caption, the scale, dashed gridlines, the baseline, and a tick and a label at every edge, to scale. */
export function edgeFrame(edges: number[], step: number, top: number, caption: string, box: Box, lang: 'ar' | 'en', size: number): EdgeFrame {
  const I = Math.max(1, Math.min(10, Math.ceil(top / step) + 1));
  const scale = Array.from({ length: I + 1 }, (_, k) => mathText(String(k * step), lang));
  const left = Math.ceil(Math.max(...scale.map(s => textW(s, size)))) + 6;
  const right = box.w - 12;
  const e0 = edges[0]!;
  const span = Math.max(1, edges[edges.length - 1]! - e0);
  const xAt = (v: number) => left + ((v - e0) / span) * (right - left);

  // Edge labels left to right; each takes the first row whose last label ends 3 px before it begins.
  const lastEnd: number[] = [];
  const placed = edges.map(v => {
    const s = mathText(String(v), lang);
    const w = textW(s, size);
    const cx = Math.min(Math.max(xAt(v), 2 + w / 2), box.w - 2 - w / 2);
    let row = lastEnd.findIndex(end => cx - w / 2 >= end + 3);
    if (row < 0) { row = lastEnd.length; lastEnd.push(-Infinity); }
    lastEnd[row] = cx + w / 2;
    return { s, cx, row };
  });
  const sz = size !== 14 ? { size } : {};
  const pitch = 1.15 * size + 3;
  const capY = 2 + 0.86 * size;
  const topY = capY + 0.3 * size + 6;
  const baseY = box.h - (9 + lastEnd.length * pitch);
  const H = Math.max(0, baseY - topY);
  const yAt = (k: number) => baseY - (k / I) * H;
  const cap = mathText(caption, lang);
  const fits = H >= MIN_PLOT && left + textW(cap, size) <= box.w - 2 && lastEnd.length <= 2;

  const prims: Prim[] = [
    { t: 'line', a: { x: f1(left), y: f1(baseY) }, b: { x: f1(right), y: f1(baseY) }, tone: 'ink' },
    { t: 'line', a: { x: f1(left), y: f1(baseY) }, b: { x: f1(left), y: f1(yAt(I)) }, tone: 'ink' },
  ];
  for (let k = 1; k <= I; k++) prims.push({ t: 'line', a: { x: f1(left), y: f1(yAt(k)) }, b: { x: f1(right), y: f1(yAt(k)) }, tone: 'muted', dash: true });
  for (const v of edges) prims.push({ t: 'line', a: { x: f1(xAt(v)), y: f1(baseY) }, b: { x: f1(xAt(v)), y: f1(baseY + TICK) }, tone: 'ink' });
  const texts: Prim[] = [
    { t: 'text', at: { x: f1(left), y: f1(capY) }, s: cap, tone: 'ink', anchor: 'start', ...sz },
    ...scaleNumbers(scale, left, H, yAt, size),
    ...placed.map((p): Prim => ({ t: 'text', at: { x: f1(p.cx), y: f1(baseY + 8 + 0.86 * size + p.row * pitch) }, s: p.s, tone: 'ink', anchor: 'middle', ...sz })),
  ];
  return { prims, texts, xAt, yAt, baseY, I, fits };
}

function ogiveAttempt(f: OgiveChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const raw = (f as { cum?: unknown }).cum;
  const cum = (Array.isArray(raw) ? raw : []).slice(0, 8).map(v => cnt(v, 200));
  if (cum.length === 0) return { drawing: empty(box), fits: true };
  const step = looseStep(f);
  const from = cnt((f as { from?: unknown }).from, 1000);
  const width = Math.max(1, cnt((f as { width?: unknown }).width, 1000));
  const edges = Array.from({ length: cum.length + 1 }, (_, i) => from + i * width);
  const fr = edgeFrame(edges, step, Math.max(...cum), CLASS_CAPTION.ogive[lang], box, lang, size);
  const yOf = (c: number) => fr.yAt(Math.min(fr.I, c / step));
  // The curve starts at (from, 0), then one point at each upper boundary; a polyline (R-O), drawn in the mark tone, with no value on any point.
  const pts = [{ x: fr.xAt(from), y: fr.baseY }, ...cum.map((c, i) => ({ x: fr.xAt(edges[i + 1]!), y: yOf(c) }))];
  const prims: Prim[] = [...fr.prims];
  prims.push({ t: 'path', d: pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${f1(p.x)} ${f1(p.y)}`).join(' '), tone: 'mark' });
  for (const p of pts) prims.push({ t: 'dot', at: { x: f1(p.x), y: f1(p.y) }, r: POINT_R, tone: 'mark' });
  prims.push(...fr.texts);
  return { drawing: { w: box.w, h: box.h, prims }, fits: fr.fits };
}

export function layoutOgive(f: OgiveChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => ogiveAttempt(f, box, lang, size));
}

type DensityChart = Extract<ChartFigure, { mode: 'density-histogram' }>;

function densityAttempt(f: DensityChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  // A figure that skipped the gate: keep only edges that increase, and one density per class between them.
  const rawE = (f as { edges?: unknown }).edges;
  const edges: number[] = [];
  for (const v of (Array.isArray(rawE) ? rawE : []).slice(0, 7)) {
    const n = cnt(v, 1000);
    if (edges.length === 0 || n > edges[edges.length - 1]!) edges.push(n);
  }
  const rawD = (f as { densities?: unknown }).densities;
  const dens = (Array.isArray(rawD) ? rawD : []).slice(0, Math.max(0, edges.length - 1)).map(v => cnt(v, 100));
  if (dens.length === 0) return { drawing: empty(box), fits: true };
  const step = looseStep(f);
  const used = edges.slice(0, dens.length + 1);
  const fr = edgeFrame(used, step, Math.max(...dens), CLASS_CAPTION.density[lang], box, lang, size);
  // The bars TOUCH and each is as wide as its class: area is the frequency, which is what the lesson is about.
  const prims: Prim[] = [...fr.prims];
  dens.forEach((v, i) => prims.push(columnPath('vertical', fr.xAt(used[i]!), fr.yAt(Math.min(fr.I, v / step)), fr.xAt(used[i + 1]!), fr.baseY)));
  prims.push(...fr.texts);
  return { drawing: { w: box.w, h: box.h, prims }, fits: fr.fits };
}

export function layoutDensity(f: DensityChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => densityAttempt(f, box, lang, size));
}
