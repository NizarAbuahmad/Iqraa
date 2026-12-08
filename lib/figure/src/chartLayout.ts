/**
 * The `chart` figure as generic drawing primitives (lines, paths, dots, text), so the app and the exports draw it with the
 * renderers the other kinds already use. Pure: a figure and a box in, primitives out. Only the existing `Prim` types: a
 * bar is a `path` (its outline plus vertical strokes that fill it), a square or star symbol a `path`, a circle symbol a
 * `dot`, a gridline a `line`.
 *
 * WHAT IS PRINTED is decided here and nowhere else. A bar chart prints its scale (a number at each gridline, 0 up to the
 * tallest value) and a name under each column, and NEVER a value on or above a column; a picture graph prints a name per
 * row and one key line «symbol = each», and NEVER a count. Every number goes through `mathText`, every name too (so the
 * bidi isolate is right).
 *
 * NOTHING IS MIRRORED in Arabic: columns run left to right in item order and a picture graph's names sit in a column on
 * the left, exactly as a number line's numbers increase to the right in both languages. Only the digits change.
 *
 * A dot plot prints its axis (a number at EVERY integer, so the span is at most 13 labels) and the dots themselves, stacked
 * upward from the axis, and nothing else. A stem-and-leaf plot prints a header over its two columns, a stem per row left of
 * a rule, and each leaf as its own one-digit text right of it in ascending order: the only numbers on it are stems and leaf
 * digits, never a composed value or a key line («٢ | ٣ = ٢٣» would be a datum). Both read left to right in Arabic too.
 *
 * A tally chart prints a name per row and NO number at all: its strokes are the count, grouped in fives (four verticals and a
 * slash across them), and a row longer than the box tightens its stroke gap, never its name. A line graph prints the bar
 * chart's scale and a name under each point, a dot for each point on its height and a polyline through the dots in item
 * order, and no value on a point. A double bar graph is the bar chart's scale with two columns a category, the second
 * series hatched with slanted strokes (so a greyscale print still tells the two apart), a legend of the two series names
 * above the plot, and no value on a column. None of them is mirrored in Arabic.
 *
 * Fit: a name never shrinks to illegibility to squeeze under a ~40 px column. Names take the first of a few rows under the
 * plot whose last name ends before this one starts (as a number line's labels do), and if the rows do not leave a plot of
 * a readable height the type is made a little smaller.
 */
import { mathText, type Drawing, type Prim } from './drawing.ts';
import type { Box } from './geometry.ts';
import type { ChartFigure } from './types.ts';

type BarChart = Extract<ChartFigure, { mode: 'bar' }>;
type PictoChart = Extract<ChartFigure, { mode: 'picto' }>;
type DotChart = Extract<ChartFigure, { mode: 'dot' }>;
type StemChart = Extract<ChartFigure, { mode: 'stem-leaf' }>;
type TallyChart = Extract<ChartFigure, { mode: 'tally' }>;
type LineChart = Extract<ChartFigure, { mode: 'line' }>;
type DbarChart = Extract<ChartFigure, { mode: 'double-bar' }>;
type Attempt = { drawing: Drawing; fits: boolean };

const f1 = (v: number) => Math.round(v * 10) / 10;
const strip = (s: string) => s.replace(/[⁦⁧⁩]/g, '');
const SIZES = [12, 10, 9] as const;
/** The width of a label of font size `size`, as the tests and every renderer take it: 8 px a character at 14. */
const textW = (s: string, size: number) => Math.max(10, (strip(s).length * size * 8) / 14 + 4);
/** Where a label's baseline sits so that its middle is at `y`. */
const midLine = (y: number, size: number) => y + 0.285 * size;
const DEFAULT_BOX: Box = { w: 300, h: 240 };

/** A figure that may have skipped the gate: nothing here is trusted to be a number, a name, or even present. */
type Loose = Record<string, unknown>;
const records = (v: unknown, max: number): Loose[] =>
  (Array.isArray(v) ? v : []).filter((x): x is Loose => !!x && typeof x === 'object' && !Array.isArray(x)).slice(0, max);
const cnt = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
const nameOf = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 14) : '');
const empty = (box: Box): Drawing => ({ w: box.w, h: box.h, prims: [] });

/** A closed rectangle as one path (five points, so it ends where it began). */
const rect = (x0: number, y0: number, x1: number, y1: number): string =>
  `M ${f1(x0)} ${f1(y0)} L ${f1(x1)} ${f1(y0)} L ${f1(x1)} ${f1(y1)} L ${f1(x0)} ${f1(y1)} L ${f1(x0)} ${f1(y0)}`;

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

/** The sizes tried in turn, the first that fits wins, and the last is drawn whatever happens (never a throw, never a hang). */
function bestFit(box: Box, attempt: (size: number) => Attempt): Drawing {
  let last: Attempt | null = null;
  for (const size of SIZES) {
    last = attempt(size);
    if (last.fits) break;
  }
  return last?.drawing ?? empty(box);
}

/* ---------- the scale frame bar, line and double-bar share ---------- */

const BAR_TOP = 12;
const BAR_MAX_W = 46;
/** The strokes that fill a column: one vertical line every this many px, inset from the outline. */
const HATCH = 4;
/** The slanted strokes that fill a column of the second series: one every this many px along the baseline. */
const SLANT = 5;
const MIN_PLOT = 60;

/** A scale's step from a figure that may have skipped the gate. */
function looseStep(f: unknown): number {
  const raw = (f as { step?: unknown }).step;
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 1 ? Math.min(100, Math.floor(raw)) : 1;
}

type Frame = {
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
 * The scale every chart with one shares: a number at each gridline (0 up to ONE STEP ABOVE the tallest value, so the top label
 * is never the maximum and the scale alone does not answer «what is the highest?»), a baseline, dashed gridlines, and a name
 * under each of `names.length` equal slots. `topY` is where the top gridline sits (the double bar graph's legend is above it).
 */
function scaleFrame(names: string[], step: number, top: number, box: Box, lang: 'ar' | 'en', size: number, topY: number): Frame {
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
    const s = mathText(name, lang);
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

  // The scale: a number at each gridline, thinned only when a small box cannot keep neighbours apart. Thinned, the top gridline
  // and the baseline stay labelled and the ones between keep their distance from the top (a scale without its top is no scale).
  const labels: Prim[] = [];
  const every = Math.max(1, Math.ceil((1.15 * size + 2) / (H / I || 1)));
  for (let k = 0; k <= I; k++) {
    if (every > 1) {
      const kept = k === I || (k % every === 0 && I - k >= every && (k > 0 || I >= every));
      if (!kept) continue;
    }
    labels.push({ t: 'text', at: { x: f1(left - 4), y: f1(midLine(yAt(k), size)) }, s: scale[k]!, tone: 'ink', anchor: 'end', ...(size !== 14 ? { size } : {}) });
  }
  for (const nm of placed) {
    labels.push({ t: 'text', at: { x: f1(nm.cx), y: f1(baseY + 8 + 0.86 * size + nm.row * pitch) }, s: nm.s, tone: 'ink', anchor: 'middle', ...(size !== 14 ? { size } : {}) });
  }
  return { I, left, plotW, slot, baseY, H, fits, yAt, frame, labels };
}

/** A column's strokes: vertical lines (the first series, and a bar chart's every column) or slanted ones (the second series), clipped to the rectangle. */
function fillStrokes(kind: 'vertical' | 'slant', x0: number, y0: number, x1: number, y1: number): string {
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
function columnPath(kind: 'vertical' | 'slant', x0: number, yTop: number, x1: number, baseY: number): Prim {
  let d = rect(x0, yTop, x1, baseY);
  if (baseY - yTop > 1) d += fillStrokes(kind, x0, yTop, x1, baseY);
  return { t: 'path', d, tone: 'mark' };
}

/* ---------- bar ---------- */

function barAttempt(f: BarChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const items = records((f as { items?: unknown }).items, 6).map(i => ({ name: nameOf(i['name']), value: cnt(i['value'], 100) }));
  const n = items.length;
  if (n === 0) return { drawing: empty(box), fits: true };
  const step = looseStep(f);
  const fr = scaleFrame(items.map(i => i.name), step, Math.max(...items.map(i => i.value)), box, lang, size, BAR_TOP);
  const barW = Math.min(Math.max(fr.slot * 0.62, 1), BAR_MAX_W);

  const prims: Prim[] = [...fr.frame];
  // The columns: a bar of value v is v / (step × I) of the plot, standing on the baseline.
  items.forEach((it, i) => {
    const h = Math.min(1, it.value / (step * fr.I)) * fr.H;
    const bx0 = fr.left + fr.slot * i + (fr.slot - barW) / 2;
    prims.push(columnPath('vertical', bx0, fr.baseY - h, bx0 + barW, fr.baseY));
  });
  prims.push(...fr.labels);
  return { drawing: { w: box.w, h: box.h, prims }, fits: fr.fits };
}

export function layoutBar(f: BarChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => barAttempt(f, box, lang, size));
}

/* ---------- line ---------- */

const POINT_R = 3.5;

function lineAttempt(f: LineChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const items = records((f as { items?: unknown }).items, 6).map(i => ({ name: nameOf(i['name']), value: cnt(i['value'], 100) }));
  const n = items.length;
  if (n === 0) return { drawing: empty(box), fits: true };
  const step = looseStep(f);
  const fr = scaleFrame(items.map(i => i.name), step, Math.max(...items.map(i => i.value)), box, lang, size, BAR_TOP);

  // A point of value v is v / (step × I) of the plot above the baseline, in the middle of its slot; the line joins them in item order.
  const pts = items.map((it, i) => ({ x: fr.left + fr.slot * (i + 0.5), y: fr.baseY - Math.min(1, it.value / (step * fr.I)) * fr.H }));
  const prims: Prim[] = [...fr.frame];
  if (pts.length > 1) prims.push({ t: 'path', d: pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${f1(p.x)} ${f1(p.y)}`).join(' '), tone: 'mark' });
  for (const p of pts) prims.push({ t: 'dot', at: { x: f1(p.x), y: f1(p.y) }, r: POINT_R, tone: 'mark' });
  prims.push(...fr.labels);
  return { drawing: { w: box.w, h: box.h, prims }, fits: fr.fits };
}

export function layoutLine(f: LineChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => lineAttempt(f, box, lang, size));
}

/* ---------- double-bar ---------- */

const PAIR_MAX_W = 30;
const PAIR_GAP = 2;
const SWATCH_W = 14;
const SWATCH_H = 9;
const LEGEND_GAP = 14;

function dbarAttempt(f: DbarChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const items = records((f as { items?: unknown }).items, 4).map(i => ({ name: nameOf(i['name']), a: cnt(i['a'], 100), b: cnt(i['b'], 100) }));
  const n = items.length;
  if (n === 0) return { drawing: empty(box), fits: true };
  const rawSeries = (f as { series?: unknown }).series;
  const series = [0, 1].map(k => (Array.isArray(rawSeries) ? nameOf(rawSeries[k]) : ''));
  const step = looseStep(f);

  // The legend sits above the plot, so the top gridline is lower than a bar chart's by one text line.
  const legendTop = 3;
  const legendBase = legendTop + 0.86 * size;
  const topY = legendTop + 1.15 * size + 2 + 0.86 * size + 1;
  const fr = scaleFrame(items.map(i => i.name), step, Math.max(...items.flatMap(i => [i.a, i.b])), box, lang, size, Math.max(BAR_TOP, topY));
  const barW = Math.min(Math.max((fr.slot * 0.74 - PAIR_GAP) / 2, 1), PAIR_MAX_W);
  const groupW = 2 * barW + PAIR_GAP;

  const prims: Prim[] = [...fr.frame];
  const height = (v: number) => Math.min(1, v / (step * fr.I)) * fr.H;
  items.forEach((it, i) => {
    const bx0 = fr.left + fr.slot * i + (fr.slot - groupW) / 2;
    prims.push(columnPath('vertical', bx0, fr.baseY - height(it.a), bx0 + barW, fr.baseY));
    prims.push(columnPath('slant', bx0 + barW + PAIR_GAP, fr.baseY - height(it.b), bx0 + groupW, fr.baseY));
  });

  // The legend: a swatch in each series' own pattern, then its name; series A first.
  const legendMid = legendBase - 0.285 * size;
  const legendTexts: Prim[] = [];
  let x = fr.left;
  const names = series.map(s => mathText(s, lang));
  names.forEach((s, k) => {
    prims.push(columnPath(k === 0 ? 'vertical' : 'slant', x, legendMid - SWATCH_H / 2, x + SWATCH_W, legendMid + SWATCH_H / 2));
    legendTexts.push({ t: 'text', at: { x: f1(x + SWATCH_W + 4), y: f1(legendBase) }, s, tone: 'ink', anchor: 'start', ...(size !== 14 ? { size } : {}) });
    x += SWATCH_W + 4 + textW(s, size) + LEGEND_GAP;
  });
  const legendEnd = x - LEGEND_GAP;
  prims.push(...fr.labels, ...legendTexts);
  return { drawing: { w: box.w, h: box.h, prims }, fits: fr.fits && legendEnd <= box.w - 2 };
}

export function layoutDoubleBar(f: DbarChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => dbarAttempt(f, box, lang, size));
}

/* ---------- tally ---------- */

const TALLY_TOP = 6;
const TALLY_LEFT = 6;
const TALLY_RIGHT = 6;
const TALLY_NAME_GAP = 10;
const TALLY_GAP_MAX = 9;
const TALLY_MIN_GAP = 3.5;
const TALLY_STROKE_MAX = 22;
/** How far the slash runs past the outer verticals of its group, in stroke gaps. */
const SLASH_OVER = 0.4;

/** The width a row of `n` tallies takes, in stroke gaps, from its first stroke's left edge (a group of five is 5 gaps wide, the slash included). */
function tallyUnits(n: number): number {
  const full = Math.floor(n / 5);
  const rem = n % 5;
  if (n === 0) return 0;
  const lead = full > 0 ? SLASH_OVER : 0;
  return lead + (rem > 0 ? full * 5 + (rem - 1) : (full - 1) * 5 + 3 + SLASH_OVER);
}

function tallyAttempt(f: TallyChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const items = records((f as { items?: unknown }).items, 6).map(i => ({ name: nameOf(i['name']), n: cnt(i['n'], 25) }));
  const rows = items.length;
  if (rows === 0) return { drawing: empty(box), fits: true };

  const names = items.map(it => mathText(it.name, lang));
  const nameW = Math.max(...names.map(s => textW(s, size)));
  const sx0 = TALLY_LEFT + nameW + TALLY_NAME_GAP;
  // The gap between strokes is what gives: the widest row sets it, up to a comfortable maximum. The name keeps its size.
  const units = Math.max(...items.map(it => tallyUnits(it.n))) + SLASH_OVER;
  const g = Math.max(0, Math.min(TALLY_GAP_MAX, (box.w - TALLY_RIGHT - sx0) / Math.max(units, 1)));
  const x0 = sx0 + SLASH_OVER * g;
  const rh = (box.h - TALLY_TOP - TALLY_RIGHT) / rows;
  const strokeH = Math.max(0, Math.min(TALLY_STROKE_MAX, rh * 0.7));
  const fits = nameW <= 0.45 * box.w && g >= TALLY_MIN_GAP && rh >= 1.15 * size + 3;

  const strokes: Prim[] = [];
  const texts: Prim[] = [];
  items.forEach((it, i) => {
    const yc = TALLY_TOP + rh * (i + 0.5);
    const yTop = yc - strokeH / 2;
    const yBot = yc + strokeH / 2;
    texts.push({ t: 'text', at: { x: f1(TALLY_LEFT + nameW / 2), y: f1(midLine(yc, size)) }, s: names[i]!, tone: 'ink', anchor: 'middle', ...(size !== 14 ? { size } : {}) });
    for (let k = 0; k < it.n; k++) {
      const gx = x0 + Math.floor(k / 5) * 5 * g;
      if (k % 5 < 4) {
        const x = gx + (k % 5) * g;
        strokes.push({ t: 'line', a: { x: f1(x), y: f1(yBot) }, b: { x: f1(x), y: f1(yTop) }, tone: 'mark' });
      } else {
        // The fifth stroke: a slash across the four before it, from the bottom left to the top right.
        strokes.push({ t: 'line', a: { x: f1(gx - SLASH_OVER * g), y: f1(yBot) }, b: { x: f1(gx + (3 + SLASH_OVER) * g), y: f1(yTop) }, tone: 'mark' });
      }
    }
  });
  return { drawing: { w: box.w, h: box.h, prims: [...strokes, ...texts] }, fits };
}

export function layoutTally(f: TallyChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => tallyAttempt(f, box, lang, size));
}

/* ---------- picto ---------- */

const KEY_H = 26;
const PICTO_TOP = 6;
const PICTO_LEFT = 6;
const NAME_GAP = 10;
const SYMBOL_MAX = 22;
const PITCH_MAX = 28;
const MIN_SYMBOL = 8;

function symbolPrim(kind: unknown, cx: number, cy: number, s: number): Prim {
  if (kind === 'square') return { t: 'path', d: rect(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2), tone: 'mark' };
  if (kind === 'star') return { t: 'path', d: star(cx, cy, s / 2), tone: 'mark' };
  return { t: 'dot', at: { x: f1(cx), y: f1(cy) }, r: f1(Math.max(0.1, s / 2)), tone: 'mark' };
}

function pictoAttempt(f: PictoChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const items = records((f as { items?: unknown }).items, 8).map(i => ({ name: nameOf(i['name']), n: cnt(i['n'], 10) }));
  const n = items.length;
  if (n === 0) return { drawing: empty(box), fits: true };
  const each = cnt((f as { each?: unknown }).each, 10);
  const kind = (f as { symbol?: unknown }).symbol;

  const names = items.map(it => mathText(it.name, lang));
  const nameW = Math.max(...names.map(s => textW(s, size)));
  const sx0 = PICTO_LEFT + nameW + NAME_GAP;
  const rh = (box.h - PICTO_TOP - KEY_H) / n;
  const pitch = Math.max(0, Math.min((box.w - PICTO_LEFT - sx0) / 10, PITCH_MAX));
  const s = Math.max(0, Math.min(pitch * 0.8, rh * 0.75, SYMBOL_MAX));
  const fits = nameW <= 0.45 * box.w && s >= MIN_SYMBOL && rh >= 1.15 * size + 3;

  const prims: Prim[] = [];
  const textPrims: Prim[] = [];
  items.forEach((it, i) => {
    const yc = PICTO_TOP + rh * (i + 0.5);
    textPrims.push({ t: 'text', at: { x: f1(PICTO_LEFT + nameW / 2), y: f1(midLine(yc, size)) }, s: names[i]!, tone: 'ink', anchor: 'middle', ...(size !== 14 ? { size } : {}) });
    for (let j = 0; j < it.n; j++) prims.push(symbolPrim(kind, sx0 + pitch * (j + 0.5), yc, s));
  });

  // The key: one symbol, «= each». It is the only number a picture graph prints.
  const keyY = box.h - KEY_H / 2;
  const keyS = Math.max(MIN_SYMBOL, Math.min(s, 16));
  prims.push({ t: 'line', a: { x: f1(PICTO_LEFT), y: f1(box.h - KEY_H) }, b: { x: f1(box.w - PICTO_LEFT), y: f1(box.h - KEY_H) }, tone: 'muted' });
  prims.push(symbolPrim(kind, PICTO_LEFT + keyS / 2, keyY, keyS));
  const key = mathText(`= ${each}`, lang);
  textPrims.push({ t: 'text', at: { x: f1(PICTO_LEFT + keyS + 6 + textW(key, size) / 2), y: f1(midLine(keyY, size)) }, s: key, tone: 'ink', anchor: 'middle', bold: true, ...(size !== 14 ? { size } : {}) });
  return { drawing: { w: box.w, h: box.h, prims: [...prims, ...textPrims] }, fits };
}

export function layoutPicto(f: PictoChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => pictoAttempt(f, box, lang, size));
}

/* ---------- dot ---------- */

const DOT_PAD = 12;
const DOT_TOP = 4;
const DOT_MAX_R = 10;
const MIN_DOT_R = 3.5;

function dotAttempt(f: DotChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const raw = (f as { counts?: unknown }).counts;
  const counts = (Array.isArray(raw) ? raw : []).slice(0, 13).map(v => cnt(v, 8));
  const n = counts.length;
  if (n === 0) return { drawing: empty(box), fits: true };
  const from = cnt((f as { from?: unknown }).from, 100);

  const labels = counts.map((_, i) => mathText(String(from + i), lang));
  const widths = labels.map(s => textW(s, size));
  // The axis runs the width of the box less a margin; one tick and one label at every integer, evenly spaced.
  const pitch = n > 1 ? (box.w - 2 * DOT_PAD) / (n - 1) : 0;
  const xAt = (i: number) => (n > 1 ? DOT_PAD + pitch * i : box.w / 2);
  const axisY = box.h - 12 - 1.15 * size;
  const labelY = axisY + 7 + 0.86 * size;

  // A dot is as big as the room allows: it must not touch its neighbours' column, and the tallest stack must fit above the axis.
  const tallest = Math.max(...counts);
  const rAcross = n > 1 ? pitch / 2 - 0.5 : DOT_MAX_R;
  const rUp = tallest > 0 ? ((axisY - DOT_TOP) / tallest - 1) / 2 : DOT_MAX_R;
  const r = Math.max(0.1, Math.floor(Math.min(DOT_MAX_R, rAcross, rUp) * 10) / 10);

  let fits = r >= MIN_DOT_R;
  for (let i = 0; i < n; i++) {
    if (xAt(i) - widths[i]! / 2 < 1 || xAt(i) + widths[i]! / 2 > box.w - 1) fits = false;
    if (i > 0 && xAt(i) - xAt(i - 1) < (widths[i]! + widths[i - 1]!) / 2 + 1) fits = false;
  }

  const prims: Prim[] = [];
  prims.push({ t: 'line', a: { x: f1(xAt(0) - 6), y: f1(axisY) }, b: { x: f1(xAt(n - 1) + 6), y: f1(axisY) }, tone: 'ink' });
  for (let i = 0; i < n; i++) prims.push({ t: 'line', a: { x: f1(xAt(i)), y: f1(axisY) }, b: { x: f1(xAt(i)), y: f1(axisY + 4) }, tone: 'ink' });
  // The dots stand on the axis, one on top of the next with a pixel between.
  counts.forEach((c, i) => {
    for (let k = 0; k < c; k++) prims.push({ t: 'dot', at: { x: f1(xAt(i)), y: f1(axisY - 1 - r - k * (2 * r + 1)) }, r, tone: 'mark' });
  });
  labels.forEach((s, i) => prims.push({ t: 'text', at: { x: f1(xAt(i)), y: f1(labelY) }, s, tone: 'ink', anchor: 'middle', size }));
  return { drawing: { w: box.w, h: box.h, prims }, fits };
}

export function layoutDot(f: DotChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => dotAttempt(f, box, lang, size));
}

/* ---------- stem-leaf ---------- */

const STEM_PAD = 6;
const STEM_ROW_MAX = 30;
const LEAF_PITCH_MAX = 22;

function stemAttempt(f: StemChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const rows = records((f as { rows?: unknown }).rows, 8).map(r => ({
    stem: cnt(r['stem'], 99),
    leaves: (Array.isArray(r['leaves']) ? r['leaves'] : []).slice(0, 10).map(v => cnt(v, 9)),
  }));
  const n = rows.length;
  if (n === 0) return { drawing: empty(box), fits: true };

  const head = [mathText(lang === 'ar' ? 'الساق' : 'Stem', lang), mathText(lang === 'ar' ? 'الورقة' : 'Leaf', lang)] as const;
  const stems = rows.map(r => mathText(String(r.stem), lang));
  // The header's room is the same in both languages (5 and 6 characters: «الساق» / «الورقة», longer than "Stem" / "Leaf"), so
  // nothing on the page moves with the language; bold is wider than regular, hence the little extra.
  const room = (chars: number) => (chars * size * 8) / 14 + 8;
  const headW = [room(5), room(6)] as const;
  const colW = Math.max(headW[0], ...stems.map(s => textW(s, size)));
  const ruleX = STEM_PAD + colW + 8;

  const headY = STEM_PAD + 0.86 * size;
  const lineY = headY + 0.29 * size + 4;
  const rowsTop = lineY + 2;
  const rh = Math.min(STEM_ROW_MAX, (box.h - STEM_PAD - rowsTop) / n);
  const leafX0 = ruleX + 8;
  // Ten slots to the right of the rule, always: a row of ten leaves is legal and must fit.
  const pitch = Math.max(0, Math.min(LEAF_PITCH_MAX, (box.w - leafX0 - STEM_PAD) / 10));
  const digitW = textW(mathText('0', lang), size);
  const fits = rh >= 1.15 * size + 2 && pitch >= digitW + 2 && ruleX + 6 + headW[1] <= box.w - 2;

  const prims: Prim[] = [];
  const y1 = rowsTop + rh * n;
  prims.push({ t: 'line', a: { x: f1(STEM_PAD), y: f1(lineY) }, b: { x: f1(box.w - STEM_PAD), y: f1(lineY) }, tone: 'muted' });
  prims.push({ t: 'line', a: { x: f1(ruleX), y: f1(STEM_PAD) }, b: { x: f1(ruleX), y: f1(y1) }, tone: 'ink' });
  const sz = { size } as const;
  prims.push({ t: 'text', at: { x: f1(ruleX - 6), y: f1(headY) }, s: head[0], tone: 'ink', anchor: 'end', bold: true, ...sz });
  prims.push({ t: 'text', at: { x: f1(ruleX + 6), y: f1(headY) }, s: head[1], tone: 'ink', anchor: 'start', bold: true, ...sz });
  rows.forEach((row, i) => {
    const y = midLine(rowsTop + rh * (i + 0.5), size);
    prims.push({ t: 'text', at: { x: f1(ruleX - 6), y: f1(y) }, s: stems[i]!, tone: 'ink', anchor: 'end', ...sz });
    // One text a leaf, not one string: a string of digits is a number to a reader and a bidi run to the renderer.
    row.leaves.forEach((leaf, j) => prims.push({ t: 'text', at: { x: f1(leafX0 + pitch * (j + 0.5)), y: f1(y) }, s: mathText(String(leaf), lang), tone: 'ink', anchor: 'middle', ...sz }));
  });
  return { drawing: { w: box.w, h: box.h, prims }, fits };
}

export function layoutStemLeaf(f: StemChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => stemAttempt(f, box, lang, size));
}

/**
 * Lays out a chart by its mode. A mode this build cannot draw (a figure that skipped the gate may carry any) is an empty
 * drawing, not an error. A new mode is one new branch.
 */
export function layoutChart(f: ChartFigure, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  const mode: unknown = (f as { mode?: unknown }).mode;
  if (mode === 'bar') return layoutBar(f as BarChart, box, lang);
  if (mode === 'picto') return layoutPicto(f as PictoChart, box, lang);
  if (mode === 'dot') return layoutDot(f as DotChart, box, lang);
  if (mode === 'stem-leaf') return layoutStemLeaf(f as StemChart, box, lang);
  if (mode === 'tally') return layoutTally(f as TallyChart, box, lang);
  if (mode === 'line') return layoutLine(f as LineChart, box, lang);
  if (mode === 'double-bar') return layoutDoubleBar(f as DbarChart, box, lang);
  return empty(box);
}
