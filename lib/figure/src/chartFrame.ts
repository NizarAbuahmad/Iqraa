/**
 * What the charts that draw on a scale share: the text-width model, the fit loop (`bestFit`), and the frame of a bar chart
 * (`scaleFrame`: gridlines, scale numbers, names under equal slots) with its column (`columnPath`). `chartLayout.ts` draws the
 * first seven modes with it and imports `chartLayout2.ts`, which draws the histogram, the pie and the box plot; `chartLayout2.ts`
 * imports only this file and `drawing.ts`, never `chartLayout.ts`, so the graph is a chain with no cycle. `chartLayout3.ts` draws the
 * ogive and the density histogram with `scaleNumbers` and its own boundary axis. Not re-exported from the package: these are the
 * layout's internals.
 */
import { mathText, type Drawing, type Prim } from './drawing.ts';
import type { Box } from './geometry.ts';

export type Attempt = { drawing: Drawing; fits: boolean };

export const f1 = (v: number) => Math.round(v * 10) / 10;
/** The bidi controls `mathText` and `rangeText` add (isolates and a left-to-right override) have no width of their own. */
export const strip = (s: string) => s.replace(/[⁦⁧⁩\u202D\u202C]/g, '');
export const SIZES = [12, 10, 9] as const;
/** The width of a label of font size `size`, as the tests and every renderer take it: 8 px a character at 14. */
export const textW = (s: string, size: number) => Math.max(10, (strip(s).length * size * 8) / 14 + 4);
/** Where a label's baseline sits so that its middle is at `y`. */
export const midLine = (y: number, size: number) => y + 0.285 * size;
export const DEFAULT_BOX: Box = { w: 300, h: 240 };

/** A figure that may have skipped the gate: nothing here is trusted to be a number, a name, or even present. */
export type Loose = Record<string, unknown>;
export const records = (v: unknown, max: number): Loose[] =>
  (Array.isArray(v) ? v : []).filter((x): x is Loose => !!x && typeof x === 'object' && !Array.isArray(x)).slice(0, max);
export const cnt = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
export const nameOf = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 14) : '');
export const empty = (box: Box): Drawing => ({ w: box.w, h: box.h, prims: [] });

/** A closed rectangle as one path (five points, so it ends where it began). */
export const rect = (x0: number, y0: number, x1: number, y1: number): string =>
  `M ${f1(x0)} ${f1(y0)} L ${f1(x1)} ${f1(y0)} L ${f1(x1)} ${f1(y1)} L ${f1(x0)} ${f1(y1)} L ${f1(x0)} ${f1(y0)}`;

/** The sizes tried in turn, the first that fits wins, and the last is drawn whatever happens (never a throw, never a hang). */
export function bestFit(box: Box, attempt: (size: number) => Attempt): Drawing {
  let last: Attempt | null = null;
  for (const size of SIZES) {
    last = attempt(size);
    if (last.fits) break;
  }
  return last?.drawing ?? empty(box);
}

/* ---------- the scale frame bar, line and double-bar share ---------- */

export const BAR_TOP = 12;
export const BAR_MAX_W = 46;
/** The strokes that fill a column: one vertical line every this many px, inset from the outline. */
export const HATCH = 4;
/** The slanted strokes that fill a column of the second series: one every this many px along the baseline. */
export const SLANT = 5;
export const MIN_PLOT = 60;

/** A scale's step from a figure that may have skipped the gate. */
export function looseStep(f: unknown): number {
  const raw = (f as { step?: unknown }).step;
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 ? Math.min(100, Math.floor(raw)) : 1;
}

export type Frame = {
  /** The number of gridline intervals: the axis runs one step above the tallest value. */
  I: number;
  left: number;
  plotW: number;
  slot: number;
  baseY: number;
  H: number;
  fits: boolean;
  yAt: (k: number) => number;
  /** The baseline, the left edge and the dashed gridlines. */
  frame: Prim[];
  /** The scale numbers, then the names under the slots. */
  labels: Prim[];
};

/**
 * The scale's numbers, one at each gridline, thinned only when a small box cannot keep neighbours apart. Thinned, the top gridline
 * and the baseline stay labelled and the ones between keep their distance from the top (a scale without its top is no scale).
 * `scale[k]` is the text of gridline k. Shared by `scaleFrame` and the boundary charts (`chartLayout3.ts`).
 */
export function scaleNumbers(scale: string[], left: number, H: number, yAt: (k: number) => number, size: number): Prim[] {
  const I = scale.length - 1;
  const labels: Prim[] = [];
  const every = Math.max(1, Math.ceil((1.15 * size + 2) / (H / I || 1)));
  for (let k = 0; k <= I; k++) {
    if (every > 1) {
      const kept = k === I || (k % every === 0 && I - k >= every && (k > 0 || I >= every));
      if (!kept) continue;
    }
    labels.push({ t: 'text', at: { x: f1(left - 4), y: f1(midLine(yAt(k), size)) }, s: scale[k]!, tone: 'ink', anchor: 'end', ...(size !== 14 ? { size } : {}) });
  }
  return labels;
}

/**
 * The scale every chart with one shares: a number at each gridline (0 up to ONE STEP ABOVE the tallest value, so the top label
 * is never the maximum and the scale alone does not answer «what is the highest?»), a baseline, dashed gridlines, and a name
 * under each of `names.length` equal slots. `topY` is where the top gridline sits (the double bar graph's legend is above it).
 * `format` draws a name (default `mathText`; the histogram passes its class labels through `rangeText`).
 */
export function scaleFrame(names: string[], step: number, top: number, box: Box, lang: 'ar' | 'en', size: number, topY: number, format: (name: string) => string = name => mathText(name, lang)): Frame {
  const n = names.length;
  // The gridlines: one every `step` from 0 to ONE STEP ABOVE the tallest value (a gated chart has at most 10 intervals in all).
  const I = Math.max(1, Math.min(10, Math.ceil(top / step) + 1));

  const scale = Array.from({ length: I + 1 }, (_, k) => mathText(String(k * step), lang));
  const left = Math.ceil(Math.max(...scale.map(s => textW(s, size)))) + 6;
  const plotW = Math.max(0, box.w - left - 8);
  const slot = plotW / n;

  // Names: left to right, each takes the first row whose last name ends before it starts.
  const lastEnd: number[] = [];
  const placed = names.map((name, i) => {
    const s = format(name);
    const w = textW(s, size);
    const cx = Math.min(Math.max(left + slot * (i + 0.5), 2 + w / 2), box.w - 2 - w / 2);
    let row = lastEnd.findIndex(end => cx - w / 2 >= end + 3);
    if (row < 0) { row = lastEnd.length; lastEnd.push(-Infinity); }
    lastEnd[row] = cx + w / 2;
    return { s, cx, row };
  });
  const rows = lastEnd.length;
  const pitch = 1.15 * size + 3;
  const baseY = box.h - (9 + rows * pitch);
  const plotH = baseY - topY;
  const fits = plotH >= MIN_PLOT;
  const H = Math.max(0, plotH);
  const yAt = (k: number) => baseY - (k / I) * H;

  const frame: Prim[] = [];
  const x1 = left + plotW;
  // The baseline and the left edge of the scale are ink; the gridlines above it are dashed and light.
  frame.push({ t: 'line', a: { x: f1(left), y: f1(baseY) }, b: { x: f1(x1), y: f1(baseY) }, tone: 'ink' });
  frame.push({ t: 'line', a: { x: f1(left), y: f1(baseY) }, b: { x: f1(left), y: f1(yAt(I)) }, tone: 'ink' });
  for (let k = 1; k <= I; k++) frame.push({ t: 'line', a: { x: f1(left), y: f1(yAt(k)) }, b: { x: f1(x1), y: f1(yAt(k)) }, tone: 'muted', dash: true });

  // The scale: a number at each gridline, thinned only when a small box cannot keep neighbours apart (see `scaleNumbers`).
  const labels: Prim[] = scaleNumbers(scale, left, H, yAt, size);
  for (const nm of placed) {
    labels.push({ t: 'text', at: { x: f1(nm.cx), y: f1(baseY + 8 + 0.86 * size + nm.row * pitch) }, s: nm.s, tone: 'ink', anchor: 'middle', ...(size !== 14 ? { size } : {}) });
  }
  return { I, left, plotW, slot, baseY, H, fits, yAt, frame, labels };
}

/** A column's strokes: vertical lines (the first series, and a bar chart's every column) or slanted ones (the second series), clipped to the rectangle. */
export function fillStrokes(kind: 'vertical' | 'slant', x0: number, y0: number, x1: number, y1: number): string {
  let d = '';
  if (kind === 'vertical') {
    for (let x = x0 + HATCH; x < x1 - 1; x += HATCH) d += ` M ${f1(x)} ${f1(y0)} L ${f1(x)} ${f1(y1)}`;
    return d;
  }
  // From the baseline up and to the right at 45°: the stroke starting `k` px right of the left edge runs for t px.
  const w = x1 - x0;
  const h = y1 - y0;
  for (let k = -h + 2; k < w - 2; k += SLANT) {
    const t0 = Math.max(0, -k);
    const t1 = Math.min(h, w - k);
    if (t1 - t0 < 3) continue;
    d += ` M ${f1(x0 + k + t0)} ${f1(y1 - t0)} L ${f1(x0 + k + t1)} ${f1(y1 - t1)}`;
  }
  return d;
}

/** A column as one path: its outline and its fill strokes (none for a column too low to hold one). */
export function columnPath(kind: 'vertical' | 'slant', x0: number, yTop: number, x1: number, baseY: number): Prim {
  let d = rect(x0, yTop, x1, baseY);
  if (baseY - yTop > 1) d += fillStrokes(kind, x0, yTop, x1, baseY);
  return { t: 'path', d, tone: 'mark' };
}
