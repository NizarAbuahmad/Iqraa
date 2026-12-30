/**
 * The picture kinds the maths books lean on: fraction, clock, money, plane shapes, solids, nets, Venn
 * diagram, table and coordinate plane. Gate, layout and alt text live together per kind.
 * Same contract as the other kinds: never repairs, a bad spec is refused whole, and the alt text never
 * states what the question asks the reader to find.
 */
import { mathText, type Drawing, type Prim, type Tone } from './drawing.ts';
import type { Box, Pt } from './geometry.ts';
import { isNum, isRec, type Rec } from './labels.ts';
import { EARLY_KINDS, earlyAlt, isEarlyFigure, layoutEarly, resolveEarly, type EarlyFigure } from './earlyPictures.ts';

export const SOLID_NAMES = ['cube', 'cuboid', 'cylinder', 'cone', 'sphere', 'pyramid', 'prism'] as const;
export const FLAT_NAMES = ['circle', 'square', 'rectangle', 'triangle', 'pentagon', 'hexagon', 'rhombus', 'trapezoid', 'parallelogram'] as const;
export const NET_NAMES = ['cube', 'cuboid', 'pyramid', 'prism', 'cylinder'] as const;
/** In piastres (قرش): Jordan's coins, then its notes from one dinar up. */
export const MONEY_VALUES = [1, 5, 10, 25, 50, 100, 500, 1000, 2000, 5000] as const;

export type SolidName = (typeof SOLID_NAMES)[number];
export type FlatName = (typeof FLAT_NAMES)[number];
export type NetName = (typeof NET_NAMES)[number];
export type XY = [number, number];

export type FractionFigure = { kind: 'fraction'; shape: 'circle' | 'bar'; parts: number; shaded: number; wholes?: number; more?: { parts: number; shaded: number }[] };
/** `blank` draws the face with no hands, for «ارسم العقارب». */
export type ClockFigure = { kind: 'clock'; hour: number; minute: number; blank?: true };
export type MoneyFigure = { kind: 'money'; items: number[] };
export type ShapesFigure = { kind: 'shapes'; items: FlatName[]; numbered?: true };
export type SolidsFigure = { kind: 'solids'; items: SolidName[]; numbered?: true };
export type NetFigure = { kind: 'net'; of: NetName };
/** A region is the numbers written in it, or null for «؟». `outside` is the region outside both sets. */
export type VennFigure = { kind: 'venn'; names: [string, string]; a: number[] | null; both: number[] | null; b: number[] | null; outside?: number[] | null };
/** A small table (frequency, place value, x/y values). A null cell is empty, for the student to fill. */
/** `ltr` keeps the first column on the left in Arabic too: a place-value table reads like the number. */
export type TableFigure = { kind: 'table'; head: string[]; rows: (string | number | null)[][]; ltr?: true };
export type PlaneFigure = {
  kind: 'plane';
  x: [number, number];
  y: [number, number];
  points?: { at: XY; label?: string }[];
  /** Segments (2 points) and polygons; `closed` joins the last to the first, `dashed` marks an image or a guide. */
  shapes?: { points: XY[]; closed?: true; dashed?: true }[];
  /** Squared paper: the grid and the shapes, with no axes and no numbers. */
  bare?: true;
};

/**
 * Points, segments, rays and lines as the books draw them (dots end a segment, arrowheads say «continues»),
 * on an unmarked 0-10 grid with y upwards. `right` marks a right-angle square where the first two items meet.
 */
export type LineItem = { type: 'point' | 'segment' | 'ray' | 'line' | 'curve'; from: XY; to?: XY };
export type LinesFigure = { kind: 'lines'; items: LineItem[]; right?: XY };

export type PictureFigure =
  | FractionFigure | ClockFigure | MoneyFigure | ShapesFigure | SolidsFigure | NetFigure | VennFigure | TableFigure | PlaneFigure | LinesFigure | EarlyFigure;

export const PICTURE_KINDS = ['fraction', 'clock', 'money', 'shapes', 'solids', 'net', 'venn', 'table', 'plane', 'lines', ...EARLY_KINDS] as const;
export const isPictureFigure = (f: { kind: string }): f is PictureFigure => (PICTURE_KINDS as readonly string[]).includes(f.kind);

/* ---------- gate ---------- */

const isInt = (v: unknown, min: number, max: number): v is number =>
  isNum(v) && Number.isInteger(v) && !Object.is(v, -0) && v >= min && v <= max;
const only = (o: Rec, keys: string[]) => Object.keys(o).every(k => keys.includes(k));
const list = <T>(v: unknown, min: number, max: number, ok: (x: unknown) => x is T): v is T[] =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(ok);
const oneOf = <T extends string | number>(set: readonly T[]) => (v: unknown): v is T => (set as readonly unknown[]).includes(v);
/** Short free text for a table header or a set name: letters, digits, spaces and a little maths, nothing that could be markup. */
const isText = (v: unknown): v is string => typeof v === 'string' && /^[\p{L}\p{M}\p{N} .()+×÷=−\-/٫%؟?]{1,24}$/u.test(v) && v.trim() !== '';
const flag = (v: unknown) => v === undefined || v === true;

export function resolvePicture(raw: Rec): PictureFigure | null {
  const kind = raw['kind'];
  if (kind === 'fraction') {
    const { shape, parts, shaded, wholes } = raw;
    if (!only(raw, ['kind', 'shape', 'parts', 'shaded', 'wholes', 'more'])) return null;
    const more = raw['more'];
    const model = (v: unknown): v is { parts: number; shaded: number } =>
      isRec(v) && only(v, ['parts', 'shaded']) && isInt(v['parts'], 1, 12) && isInt(v['shaded'], 0, v['parts']);
    if (more !== undefined && (shape !== 'bar' || wholes !== undefined || !list(more, 1, 3, model))) return null;
    if ((shape !== 'circle' && shape !== 'bar') || !isInt(parts, 1, 12) || !isInt(shaded, 0, parts)) return null;
    if (wholes !== undefined && !isInt(wholes, 1, 5)) return null;
    return { kind, shape, parts, shaded, ...(wholes !== undefined ? { wholes } : {}), ...(more !== undefined ? { more: more as { parts: number; shaded: number }[] } : {}) };
  }
  if (kind === 'clock') {
    const { hour, minute, blank } = raw;
    if (!only(raw, ['kind', 'hour', 'minute', 'blank']) || !isInt(hour, 1, 12) || !isInt(minute, 0, 59) || !flag(blank)) return null;
    return { kind, hour, minute, ...(blank ? { blank: true as const } : {}) };
  }
  if (kind === 'money') {
    const { items } = raw;
    if (!only(raw, ['kind', 'items']) || !list(items, 1, 12, oneOf(MONEY_VALUES))) return null;
    return { kind, items: [...items] };
  }
  if (kind === 'shapes' || kind === 'solids') {
    const { items, numbered } = raw;
    if (!only(raw, ['kind', 'items', 'numbered']) || !flag(numbered)) return null;
    const extra = numbered ? { numbered: true as const } : {};
    if (kind === 'shapes') return list(items, 1, 8, oneOf(FLAT_NAMES)) ? { kind, items: [...items], ...extra } : null;
    return list(items, 1, 6, oneOf(SOLID_NAMES)) ? { kind, items: [...items], ...extra } : null;
  }
  if (kind === 'net') {
    const { of } = raw;
    return only(raw, ['kind', 'of']) && oneOf(NET_NAMES)(of) ? { kind, of } : null;
  }
  if (kind === 'venn') {
    const { names, a, both, b, outside } = raw;
    if (!only(raw, ['kind', 'names', 'a', 'both', 'b', 'outside']) || !list(names, 2, 2, isText)) return null;
    const region = (v: unknown): v is number[] | null => v === null || list(v, 0, 8, (x): x is number => isInt(x, 0, 999));
    if (!region(a) || !region(both) || !region(b) || (outside !== undefined && !region(outside))) return null;
    return { kind, names: [names[0]!, names[1]!], a, both, b, ...(outside !== undefined ? { outside } : {}) };
  }
  if (kind === 'table') {
    const { head, rows } = raw;
    if (!only(raw, ['kind', 'head', 'rows', 'ltr']) || (raw['ltr'] !== undefined && raw['ltr'] !== true) || !list(head, 1, 6, isText)) return null;
    const cell = (v: unknown): v is string | number | null => v === null || (isNum(v) && Math.abs(v) <= 1e7) || isText(v);
    const row = (v: unknown): v is (string | number | null)[] => list(v, head.length, head.length, cell);
    return list(rows, 1, 8, row) ? { kind, head: [...head], rows: rows.map(r => [...r]), ...(raw['ltr'] ? { ltr: true as const } : {}) } : null;
  }
  if (kind === 'plane') {
    const { x, y, points, shapes } = raw;
    if (!only(raw, ['kind', 'x', 'y', 'points', 'shapes', 'bare']) || (raw['bare'] !== undefined && raw['bare'] !== true)) return null;
    const range = (v: unknown): v is [number, number] =>
      list(v, 2, 2, (n): n is number => isInt(n, -20, 20)) && v[0]! < v[1]! && v[1]! - v[0]! <= 24;
    if (!range(x) || !range(y)) return null;
    const xy = (v: unknown): v is XY =>
      list(v, 2, 2, (n): n is number => isNum(n)) && v[0]! >= x[0] && v[0]! <= x[1] && v[1]! >= y[0] && v[1]! <= y[1];
    const point = (v: unknown): v is { at: XY; label?: string } =>
      isRec(v) && only(v, ['at', 'label']) && xy(v['at']) && (v['label'] === undefined || (typeof v['label'] === 'string' && /^\p{L}{1,3}\d?'?$/u.test(v['label'])));
    const poly = (v: unknown): v is { points: XY[]; closed?: true; dashed?: true } =>
      isRec(v) && only(v, ['points', 'closed', 'dashed']) && list(v['points'], 2, 8, xy) && flag(v['closed']) && flag(v['dashed']);
    if (points !== undefined && !list(points, 1, 8, point)) return null;
    if (shapes !== undefined && !list(shapes, 1, 4, poly)) return null;
    return { kind, x, y, ...(points ? { points } : {}), ...(shapes ? { shapes } : {}), ...(raw['bare'] ? { bare: true as const } : {}) };
  }
  if (kind === 'lines') {
    const { items, right } = raw;
    if (!only(raw, ['kind', 'items', 'right'])) return null;
    const xy = (v: unknown): v is XY => list(v, 2, 2, (n): n is number => isNum(n) && n >= 0 && n <= 10);
    const item = (v: unknown): v is LineItem => {
      if (!isRec(v) || !only(v, ['type', 'from', 'to']) || !oneOf(['point', 'segment', 'ray', 'line', 'curve'] as const)(v['type']) || !xy(v['from'])) return false;
      if (v['type'] === 'point') return v['to'] === undefined;
      const to = v['to'];
      return xy(to) && (to[0] !== v['from'][0] || to[1] !== v['from'][1]);
    };
    if (!list(items, 1, 6, item) || (right !== undefined && (!xy(right) || items.length < 2 || !items[0]!.to || !items[1]!.to))) return null;
    return { kind, items: [...items], ...(right !== undefined ? { right } : {}) };
  }
  return resolveEarly(raw);
}

/* ---------- layout ---------- */

const f1 = (v: number) => Math.round(v * 10) / 10;
const P = (x: number, y: number): Pt => ({ x: f1(x), y: f1(y) });
const text = (at: Pt, s: string, tone: Tone = 'ink', size = 14, bold = false): Prim => ({ t: 'text', at, s, tone, anchor: 'middle', size, ...(bold ? { bold } : {}) });
const poly = (pts: Pt[], tone: Tone, fill?: Tone, closed = true): Prim =>
  ({ t: 'path', d: pts.map((p, i) => `${i ? 'L' : 'M'} ${f1(p.x)} ${f1(p.y)}`).join(' ') + (closed ? ' Z' : ''), tone, ...(fill ? { fill } : {}) });
const line = (a: Pt, b: Pt, tone: Tone = 'ink', dash = false): Prim => ({ t: 'line', a, b, tone, ...(dash ? { dash } : {}) });
/** A circle (or ellipse) as two arcs: `dot` is always filled, this is an outline. */
const ellipse = (c: Pt, rx: number, ry: number, tone: Tone, fill?: Tone): Prim => ({
  t: 'path',
  d: `M ${f1(c.x - rx)} ${f1(c.y)} A ${f1(rx)} ${f1(ry)} 0 1 0 ${f1(c.x + rx)} ${f1(c.y)} A ${f1(rx)} ${f1(ry)} 0 1 0 ${f1(c.x - rx)} ${f1(c.y)} Z`,
  tone,
  ...(fill ? { fill } : {}),
});
const polar = (c: Pt, r: number, deg: number): Pt => P(c.x + r * Math.sin((deg * Math.PI) / 180), c.y - r * Math.cos((deg * Math.PI) / 180));

function fraction(f: FractionFigure, box: Box): Prim[] {
  if (f.more) {
    // Equal-length bars stacked, first on top, as the books compare two fractions.
    const all = [{ parts: f.parts, shaded: f.shaded }, ...f.more];
    const h = Math.min(44, (box.h - 8) / (all.length * 1.4));
    const top = (box.h - h * (1.4 * all.length - 0.4)) / 2;
    return all.flatMap((m, r) => Array.from({ length: m.parts }, (_, i) => {
      const s = (box.w - 32) / m.parts, l = 16 + i * s, y = top + r * 1.4 * h;
      return poly([P(l, y), P(l + s, y), P(l + s, y + h), P(l, y + h)], 'ink', i < m.shaded ? 'mark' : undefined);
    }));
  }
  const n = (f.wholes ?? 0) + 1;
  const prims: Prim[] = [];
  const gap = 16;
  const cellW = (box.w - gap * (n + 1)) / n;
  for (let w = 0; w < n; w++) {
    const x = gap + w * (cellW + gap);
    const full = w < (f.wholes ?? 0);
    const shaded = full ? f.parts : f.shaded;
    if (f.shape === 'bar') {
      const rows = n > 1 ? Math.min(60, box.h / 2) : Math.min(80, box.h / 2);
      const y = (box.h - rows) / 2;
      const s = cellW / f.parts;
      for (let i = 0; i < f.parts; i++) {
        const l = x + i * s;
        prims.push(poly([P(l, y), P(l + s, y), P(l + s, y + rows), P(l, y + rows)], 'ink', i < shaded ? 'mark' : undefined));
      }
    } else {
      const r = Math.min(cellW / 2, box.h / 2 - 8);
      const c = P(x + cellW / 2, box.h / 2);
      if (f.parts === 1) {
        prims.push(ellipse(c, r, r, 'ink', shaded ? 'mark' : undefined));
        continue;
      }
      for (let i = 0; i < f.parts; i++) {
        const a = polar(c, r, (360 * i) / f.parts);
        const b = polar(c, r, (360 * (i + 1)) / f.parts);
        prims.push({ t: 'path', d: `M ${c.x} ${c.y} L ${a.x} ${a.y} A ${f1(r)} ${f1(r)} 0 0 1 ${b.x} ${b.y} Z`, tone: 'ink', ...(i < shaded ? { fill: 'mark' as const } : {}) });
      }
    }
  }
  return prims;
}

function clock(f: ClockFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const c = P(box.w / 2, box.h / 2);
  const r = Math.min(box.w, box.h) / 2 - 6;
  const prims: Prim[] = [ellipse(c, r, r, 'ink')];
  for (let i = 0; i < 60; i++) prims.push(line(polar(c, r - (i % 5 === 0 ? 8 : 4), i * 6), polar(c, r, i * 6), i % 5 === 0 ? 'ink' : 'muted'));
  for (let h = 1; h <= 12; h++) {
    const at = polar(c, r - 22, h * 30);
    prims.push(text(P(at.x, at.y + 5), String(h), 'ink', Math.max(10, Math.min(16, r / 7)), true));
  }
  if (!f.blank) {
    prims.push(line(c, polar(c, r * 0.72, f.minute * 6), 'mark'));
    // The shorter hour hand goes on top: at 12:00 the minute hand hid it and the clock showed one hand.
    prims.push(line(c, polar(c, r * 0.5, f.hour * 30 + f.minute / 2), 'accent'));
  }
  prims.push({ t: 'dot', at: c, r: 3, tone: 'ink' });
  return prims;
}

const COIN_LABEL: Record<number, { ar: [string, string]; en: [string, string] }> = {
  1: { ar: ['1', 'قرش'], en: ['1', 'qirsh'] },
  5: { ar: ['5', 'قروش'], en: ['5', 'qirsh'] },
  10: { ar: ['10', 'قروش'], en: ['10', 'qirsh'] },
  25: { ar: ['25', 'قرشًا'], en: ['25', 'qirsh'] },
  50: { ar: ['50', 'قرشًا'], en: ['50', 'qirsh'] },
  100: { ar: ['1', 'دينار'], en: ['1', 'dinar'] },
  500: { ar: ['5', 'دنانير'], en: ['5', 'dinars'] },
  1000: { ar: ['10', 'دنانير'], en: ['10', 'dinars'] },
  2000: { ar: ['20', 'دينارًا'], en: ['20', 'dinars'] },
  5000: { ar: ['50', 'دينارًا'], en: ['50', 'dinars'] },
};

/** `n` equal cells, `per` to a row, centred in the box. */
function cells(n: number, per: number, box: Box, maxSize: number): { c: Pt; s: number }[] {
  const cols = Math.min(n, per);
  const rows = Math.ceil(n / per);
  const s = Math.min(maxSize, box.w / cols, box.h / rows);
  const x0 = (box.w - cols * s) / 2;
  const y0 = (box.h - rows * s) / 2;
  return Array.from({ length: n }, (_, i) => ({ c: P(x0 + ((i % per) + 0.5) * s, y0 + (Math.floor(i / per) + 0.5) * s), s }));
}

function money(f: MoneyFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const prims: Prim[] = [];
  cells(f.items.length, 4, box, 110).forEach(({ c, s }, i) => {
    const value = f.items[i]!;
    const [num, unit] = COIN_LABEL[value]![lang];
    if (value < 100) {
      const r = s * (value <= 5 ? 0.38 : value <= 10 ? 0.42 : 0.46);
      prims.push(ellipse(c, r, r, 'mark', 'muted'), ellipse(c, r * 0.86, r * 0.86, 'mark'));
    } else {
      const w = s * 0.47;
      const h = s * 0.3;
      prims.push(poly([P(c.x - w, c.y - h), P(c.x + w, c.y - h), P(c.x + w, c.y + h), P(c.x - w, c.y + h)], 'accent', 'muted'));
    }
    prims.push(text(P(c.x, c.y), num, 'ink', s * 0.2, true), text(P(c.x, c.y + s * 0.18), unit, 'ink', s * 0.13));
  });
  return prims;
}

function regular(c: Pt, r: number, sides: number): Pt[] {
  return Array.from({ length: sides }, (_, i) => polar(c, r, (360 * i) / sides));
}

function flat(name: FlatName, c: Pt, u: number): Prim {
  const q = (x: number, y: number) => P(c.x + x * u, c.y + y * u);
  const s = (pts: [number, number][]) => poly(pts.map(([x, y]) => q(x, y)), 'mark');
  if (name === 'circle') return ellipse(c, u, u, 'mark');
  if (name === 'square') return s([[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]]);
  if (name === 'rectangle') return s([[-1, -0.6], [1, -0.6], [1, 0.6], [-1, 0.6]]);
  if (name === 'triangle') return s([[0, -0.9], [1, 0.8], [-1, 0.8]]);
  if (name === 'pentagon') return poly(regular(c, u, 5), 'mark');
  if (name === 'hexagon') return poly(regular(c, u, 6), 'mark');
  if (name === 'rhombus') return s([[0, -1], [0.7, 0], [0, 1], [-0.7, 0]]);
  if (name === 'trapezoid') return s([[-0.55, -0.65], [0.55, -0.65], [1, 0.65], [-1, 0.65]]);
  return s([[-0.55, -0.6], [1, -0.6], [0.55, 0.6], [-1, 0.6]]);
}

function solid(name: SolidName, c: Pt, u: number): Prim[] {
  const q = (x: number, y: number) => P(c.x + x * u, c.y + y * u);
  const seg = (a: [number, number], b: [number, number], dash = false) => line(q(...a), q(...b), 'mark', dash);
  const face = (pts: [number, number][]) => poly(pts.map(([x, y]) => q(x, y)), 'mark');
  if (name === 'cube' || name === 'cuboid') {
    const [w, h] = name === 'cube' ? [0.65, 0.65] : [0.8, 0.45];
    const d = 0.3;
    return [
      face([[-w - d / 2, -h + d / 2], [w - d / 2, -h + d / 2], [w - d / 2, h + d / 2], [-w - d / 2, h + d / 2]]),
      face([[-w - d / 2, -h + d / 2], [-w + d / 2, -h - d / 2], [w + d / 2, -h - d / 2], [w - d / 2, -h + d / 2]]),
      face([[w - d / 2, -h + d / 2], [w + d / 2, -h - d / 2], [w + d / 2, h - d / 2], [w - d / 2, h + d / 2]]),
    ];
  }
  if (name === 'sphere') return [ellipse(c, u * 0.9, u * 0.9, 'mark'), ellipse(c, u * 0.9, u * 0.28, 'muted')];
  if (name === 'cylinder') return [ellipse(q(0, -0.7), u * 0.65, u * 0.22, 'mark'), ellipse(q(0, 0.7), u * 0.65, u * 0.22, 'mark'), seg([-0.65, -0.7], [-0.65, 0.7]), seg([0.65, -0.7], [0.65, 0.7])];
  if (name === 'cone') return [ellipse(q(0, 0.65), u * 0.7, u * 0.25, 'mark'), seg([-0.7, 0.65], [0, -0.9]), seg([0.7, 0.65], [0, -0.9])];
  if (name === 'pyramid') {
    return [face([[0, -0.9], [-0.85, 0.55], [0.3, 0.85]]), face([[0, -0.9], [0.3, 0.85], [0.9, 0.35]]), seg([-0.85, 0.55], [-0.2, 0.2], true), seg([-0.2, 0.2], [0.9, 0.35], true), seg([-0.2, 0.2], [0, -0.9], true)];
  }
  return [face([[-0.9, 0.7], [-0.45, -0.3], [0, 0.7]]), face([[-0.45, -0.3], [0.45, -0.75], [0.9, 0.25], [0, 0.7]]), seg([-0.9, 0.7], [0, 0.25], true), seg([0, 0.25], [0.9, 0.25], true), seg([0, 0.25], [0.45, -0.75], true)];
}

function row(f: ShapesFigure | SolidsFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const prims: Prim[] = [];
  cells(f.items.length, 4, box, 130).forEach(({ c, s }, i) => {
    const at = f.numbered ? P(c.x, c.y - s * 0.08) : c;
    const u = s * 0.34;
    if (f.kind === 'shapes') prims.push(flat(f.items[i]!, at, u));
    else prims.push(...solid(f.items[i]!, at, u));
    if (f.numbered) prims.push(text(P(c.x, c.y + s * 0.44), String(i + 1), 'ink', 14, true));
  });
  return prims;
}

function net(f: NetFigure, box: Box): Prim[] {
  if (f.of === 'cylinder') {
    const u = Math.min(box.w / 8, box.h / 6);
    const c = P(box.w / 2, box.h / 2);
    return [
      poly([P(c.x - u * Math.PI, c.y - u), P(c.x + u * Math.PI, c.y - u), P(c.x + u * Math.PI, c.y + u), P(c.x - u * Math.PI, c.y + u)], 'mark'),
      ellipse(P(c.x, c.y - 2 * u), u, u, 'mark'),
      ellipse(P(c.x, c.y + 2 * u), u, u, 'mark'),
    ];
  }
  // Faces in grid units, then fitted to the box.
  const r = (x: number, y: number, w: number, h: number): [number, number][] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const faces: [number, number][][] =
    f.of === 'cube' ? [r(0, 1, 1, 1), r(1, 0, 1, 1), r(1, 1, 1, 1), r(1, 2, 1, 1), r(2, 1, 1, 1), r(3, 1, 1, 1)]
      : f.of === 'cuboid' ? [r(0, 1, 1, 1.2), r(1, 0, 1.8, 1), r(1, 1, 1.8, 1.2), r(1, 2.2, 1.8, 1), r(2.8, 1, 1, 1.2), r(3.8, 1, 1.8, 1.2)]
        : f.of === 'pyramid' ? [r(1, 1, 1, 1), [[1, 1], [1.5, 0], [2, 1]], [[2, 1], [3, 1.5], [2, 2]], [[2, 2], [1.5, 3], [1, 2]], [[1, 2], [0, 1.5], [1, 1]]]
          : [r(0, 1, 1, 1.6), r(1, 1, 1, 1.6), r(2, 1, 1, 1.6), [[1, 1], [1.5, 0.134], [2, 1]], [[1, 2.6], [1.5, 3.466], [2, 2.6]]];
  const all = faces.flat();
  const w = Math.max(...all.map(p => p[0]));
  const h = Math.max(...all.map(p => p[1]));
  const u = Math.min((box.w - 12) / w, (box.h - 12) / h, 70);
  return faces.map(pts => poly(pts.map(([x, y]) => P((box.w - w * u) / 2 + x * u, (box.h - h * u) / 2 + y * u)), 'mark'));
}

function venn(f: VennFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const r = Math.min(box.w / 3.4, box.h / 2 - 24);
  const cy = box.h / 2 + 8;
  // The first set is read first: on the right in Arabic.
  const dir = lang === 'ar' ? 1 : -1;
  const ax = box.w / 2 + dir * r * 0.65;
  const bx = box.w / 2 - dir * r * 0.65;
  const prims: Prim[] = [ellipse(P(ax, cy), r, r, 'mark'), ellipse(P(bx, cy), r, r, 'accent')];
  prims.push(text(P(ax + dir * r * 0.3, cy - r - 6), f.names[0], 'mark', 14, true), text(P(bx - dir * r * 0.3, cy - r - 6), f.names[1], 'accent', 14, true));
  const fill = (values: number[] | null, x: number, y: number) => {
    if (values === null) return void prims.push(text(P(x, y + 5), lang === 'ar' ? '؟' : '?', 'ink', 18, true));
    const per = 2;
    const rows = Math.ceil(values.length / per);
    values.forEach((v, i) => {
      const inRow = Math.min(per, values.length - Math.floor(i / per) * per);
      prims.push(text(P(x + ((i % per) - (inRow - 1) / 2) * 24, y + (Math.floor(i / per) - (rows - 1) / 2) * 18 + 5), String(v)));
    });
  };
  fill(f.a, ax + dir * r * 0.4, cy);
  fill(f.both, box.w / 2, cy);
  fill(f.b, bx - dir * r * 0.4, cy);
  if (f.outside !== undefined) fill(f.outside, lang === 'ar' ? 30 : box.w - 30, box.h - 16);
  return prims;
}

/** About how wide a cell's text is, with a little room each side; vowel marks take none. */
const cellWidth = (v: string | number | null, size: number) => (v === null ? 0 : String(v).replace(/\p{M}/gu, '').length * size * 0.52 + 8);
/** «3 مثلثات» in a left-to-right drawing puts its number on the wrong side, unless it is isolated. */
const DIGIT_LED_ARABIC = /^[0-9].*\p{Script=Arabic}/u;

function table(f: TableFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const cols = f.head.length;
  const rows = f.rows.length + 1;
  const rh = Math.min(30, (box.h - 8) / rows);
  const all = [f.head, ...f.rows];
  const equal = Math.min(120, (box.w - 8) / cols);
  let size = Math.min(14, rh * 0.55);
  // Equal columns while every cell fits. Otherwise each column takes its share by its longest cell, and the text shrinks
  // only when even that is wider than the box: a long cell used to run over its neighbour and out of the drawing.
  const need = f.head.map((_, j) => Math.max(...all.map(r => cellWidth(r[j] ?? null, size))));
  let widths = need.map(() => equal);
  if (need.some(n => n > equal)) {
    const sum = need.reduce((a, b) => a + b, 0);
    const total = Math.min(box.w - 8, Math.max(sum, equal * cols));
    widths = need.map(n => (n * total) / sum);
    if (total < sum) size *= total / sum;
  }
  const rtl = lang === 'ar' && !f.ltr;
  const w = widths.reduce((a, b) => a + b, 0);
  const x0 = (box.w - w) / 2;
  const y0 = (box.h - rh * rows) / 2;
  const prims: Prim[] = [poly([P(x0, y0), P(x0 + w, y0), P(x0 + w, y0 + rh), P(x0, y0 + rh)], 'ink', 'muted')];
  for (let i = 0; i <= rows; i++) prims.push(line(P(x0, y0 + i * rh), P(x0 + w, y0 + i * rh)));
  // Column 0 is the first read: on the right in Arabic.
  const placed = rtl ? [...widths].reverse() : widths;
  const edges = placed.reduce((xs, cw) => [...xs, xs[xs.length - 1]! + cw], [x0]);
  for (const x of edges) prims.push(line(P(x, y0), P(x, y0 + rows * rh)));
  all.forEach((cellsOfRow, i) => {
    cellsOfRow.forEach((v, j) => {
      if (v === null) return;
      const col = rtl ? cols - 1 - j : j;
      const s = String(v);
      prims.push(text(P((edges[col]! + edges[col + 1]!) / 2, y0 + (i + 0.5) * rh + 5), DIGIT_LED_ARABIC.test(s) ? mathText(s, lang) : s, 'ink', size, i === 0));
    });
  });
  return prims;
}

function plane(f: PlaneFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const [x0, x1] = f.x;
  const [y0, y1] = f.y;
  const pad = 18;
  const u = Math.min((box.w - 2 * pad) / (x1 - x0), (box.h - 2 * pad) / (y1 - y0));
  const left = (box.w - u * (x1 - x0)) / 2;
  const top = (box.h - u * (y1 - y0)) / 2;
  const q = ([x, y]: XY) => P(left + (x - x0) * u, top + (y1 - y) * u);
  const ax = Math.min(x1, Math.max(x0, 0));
  const ay = Math.min(y1, Math.max(y0, 0));
  const prims: Prim[] = [];
  for (let x = x0; x <= x1; x++) prims.push(line(q([x, y0]), q([x, y1]), 'muted', true));
  for (let y = y0; y <= y1; y++) prims.push(line(q([x0, y]), q([x1, y]), 'muted', true));
  if (!f.bare) {
  prims.push(line(q([x0, ay]), q([x1, ay])), line(q([ax, y0]), q([ax, y1])));
  const every = x1 - x0 > 12 || y1 - y0 > 12 ? 2 : 1;
  for (let x = x0; x <= x1; x++) if (x !== ax && x % every === 0) prims.push(text(P(q([x, ay]).x, q([x, ay]).y + 13), String(x), 'ink', 10));
  for (let y = y0; y <= y1; y++) if (y !== ay && y % every === 0) prims.push(text(P(q([ax, y]).x - 10, q([ax, y]).y + 4), String(y), 'ink', 10));
  prims.push(text(P(q([x1, ay]).x + 8, q([x1, ay]).y - 5), 'x'), text(P(q([ax, y1]).x + 9, q([ax, y1]).y), 'y'));
  }
  for (const s of f.shapes ?? []) {
    const pts = s.points.map(q);
    const edges = pts.slice(1).map((p, i) => [pts[i]!, p] as const);
    if (s.closed) edges.push([pts[pts.length - 1]!, pts[0]!]);
    for (const [a, b] of edges) prims.push(line(a, b, s.dashed ? 'accent' : 'mark', s.dashed));
  }
  for (const p of f.points ?? []) {
    const at = q(p.at);
    prims.push({ t: 'dot', at, r: 4, tone: 'accent' });
    if (p.label) prims.push(text(P(at.x + 10, at.y - 7), p.label, 'accent', 13, true));
  }
  return prims;
}

function lines(f: LinesFigure, box: Box): Prim[] {
  const pad = 16;
  const u = Math.min((box.w - 2 * pad) / 10, (box.h - 2 * pad) / 10);
  const q = ([x, y]: XY) => P((box.w - 10 * u) / 2 + x * u, (box.h - 10 * u) / 2 + (10 - y) * u);
  const unit = (a: Pt, b: Pt) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  };
  const prims: Prim[] = [];
  const arrow = (tip: Pt, from: Pt) => {
    const d = unit(from, tip);
    const back = P(tip.x - 11 * d.x, tip.y - 11 * d.y);
    prims.push(line(tip, P(back.x - 5 * d.y, back.y + 5 * d.x), 'mark'), line(tip, P(back.x + 5 * d.y, back.y - 5 * d.x), 'mark'));
  };
  const dot = (at: Pt) => prims.push({ t: 'dot', at, r: 4, tone: 'mark' });
  for (const it of f.items) {
    const a = q(it.from);
    if (!it.to) {
      dot(a);
      continue;
    }
    const b = q(it.to);
    if (it.type === 'curve') {
      const n = unit(a, b);
      const k = Math.hypot(b.x - a.x, b.y - a.y) / 3;
      prims.push({ t: 'path', d: `M ${a.x} ${a.y} C ${f1(a.x + k * n.x - k * n.y)} ${f1(a.y + k * n.y + k * n.x)} ${f1(b.x - k * n.x + k * n.y)} ${f1(b.y - k * n.y - k * n.x)} ${b.x} ${b.y}`, tone: 'mark' });
      continue;
    }
    prims.push(line(a, b, 'mark'));
    if (it.type === 'segment' || it.type === 'ray') dot(a);
    if (it.type === 'segment') dot(b);
    else arrow(b, a);
    if (it.type === 'line') arrow(a, b);
  }
  if (f.right) {
    const at = q(f.right);
    const [i, j] = [f.items[0]!, f.items[1]!];
    const d = unit(q(i.from), q(i.to!));
    const e = unit(q(j.from), q(j.to!));
    const s = 12;
    prims.push(poly([P(at.x + s * d.x, at.y + s * d.y), P(at.x + s * (d.x + e.x), at.y + s * (d.y + e.y)), P(at.x + s * e.x, at.y + s * e.y)], 'ink', undefined, false));
  }
  return prims;
}

export function layoutPicture(f: PictureFigure, box: Box, lang: 'ar' | 'en'): Drawing {
  if (isEarlyFigure(f)) return { w: box.w, h: box.h, prims: layoutEarly(f, box, lang) };
  const prims =
    f.kind === 'fraction' ? fraction(f, box)
      : f.kind === 'clock' ? clock(f, box, lang)
        : f.kind === 'money' ? money(f, box, lang)
          : f.kind === 'shapes' || f.kind === 'solids' ? row(f, box, lang)
            : f.kind === 'net' ? net(f, box)
              : f.kind === 'venn' ? venn(f, box, lang)
                : f.kind === 'table' ? table(f, box, lang)
                  : f.kind === 'lines' ? lines(f, box)
                    : plane(f, box, lang);
  return { w: box.w, h: box.h, prims };
}

/* ---------- alt text ---------- */

/** What the picture is, and the givens it prints; never a count, a time, a fraction or a shape's name (those are asked). */
export function pictureAlt(f: PictureFigure, lang: 'ar' | 'en'): string {
  const ar = lang === 'ar';
  if (isEarlyFigure(f)) return earlyAlt(f, lang);
  switch (f.kind) {
    case 'fraction': return ar ? `شكل مقسوم إلى أجزاء متساوية، وبعضها مظلل` : 'A shape cut into equal parts, some of them shaded';
    case 'clock': return f.blank ? (ar ? 'وجه ساعة بلا عقارب' : 'A clock face with no hands') : (ar ? 'ساعة بعقربين' : 'A clock with two hands');
    case 'money': return ar ? 'قطع وأوراق نقدية أردنية' : 'Jordanian coins and banknotes';
    case 'shapes': return ar ? 'أشكال هندسية مستوية' : 'Flat geometric shapes';
    case 'solids': return ar ? 'مجسمات' : 'Solid shapes';
    // Never which of them is a ray or a line: that is what the lesson asks.
    case 'lines': return ar ? 'رسم هندسي من نقاط وخطوط' : 'A drawing of points and lines';
    case 'net': return ar ? 'شبكة مجسم' : 'The net of a solid';
    case 'venn': return ar ? `شكل فن للمجموعتين ${f.names[0]} و${f.names[1]}` : `Venn diagram of ${f.names[0]} and ${f.names[1]}`;
    case 'table': return `${ar ? 'جدول' : 'Table'}: ${[f.head, ...f.rows].map(r => r.map(c => (c === null ? '…' : String(c))).join(' | ')).join(' ؛ ')}`;
    case 'plane': {
      if (f.bare) return ar ? 'شكل على ورق مربعات' : 'A shape on squared paper';
      const pts = (f.points ?? []).map(p => p.label).filter(Boolean).join(ar ? '، ' : ', ');
      return (ar ? 'المستوى الإحداثي' : 'Coordinate plane') + (pts ? ` (${pts})` : '');
    }
  }
}
