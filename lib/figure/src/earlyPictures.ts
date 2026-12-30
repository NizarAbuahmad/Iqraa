/**
 * The pictures the Grade 1 books ask with that no other kind draws: rows of objects, lengths against units, a two-pan
 * balance, containers, shapes cut into parts, linking-cube columns, two ten frames, number bonds, groups of tens and ones,
 * and an object placed around a table or box. Same contract as `pictures.ts`: never repairs, a bad spec is refused whole,
 * and the alt text never states a count or an answer. Imports nothing from `pictures.ts` (which imports this: no cycle).
 */
import type { Prim, Tone } from './drawing.ts';
import type { Box, Pt } from './geometry.ts';
import { isNum, isRec, type Rec } from './labels.ts';

export const EARLY_KINDS = ['objects', 'length', 'balance', 'containers', 'cut', 'cubes', 'frames', 'bond', 'tens', 'scene', 'moves'] as const;

export const UNIT_NAMES = ['cube', 'clip', 'eraser'] as const;
export const VESSEL_NAMES = ['bottle', 'cup', 'mug', 'bowl', 'bucket', 'jug', 'box', 'pot', 'saucepan', 'basin', 'vase'] as const;
export type UnitName = (typeof UNIT_NAMES)[number];
export type VesselName = (typeof VESSEL_NAMES)[number];

/** A row of pictures. `icon` is one emoji or one of a few symbols; `n` repeats it; `marked` rings it (a part of a set).
 * `color` is for a question that names the colour: a symbol is written in it, and «🎈» is drawn, not typed, because the
 * emoji is always red (`none` is an uncoloured one).
 */
export const OBJECT_COLORS = ['red', 'green', 'none'] as const;
export type ObjectItem = { icon: string; n?: number; name?: string; marked?: true; color?: (typeof OBJECT_COLORS)[number] };
/**
 * Items in counting order, the first at the reading start (right in Arabic) unless `ltr`. Without any `n` they stay on
 * one line (an ordinal row); with `n` they fill rows of ten. `start` flags the first, `numbered` prints 1, 2, 3 under them.
 */
export type ObjectsFigure = { kind: 'objects'; items: ObjectItem[]; start?: true; numbered?: true; ltr?: true; rows?: true };
/** Bars starting on one line, `size` long; a unit row under a bar splits its length into `n` equal units. */
export type LengthFigure = { kind: 'length'; items: { size: number; name?: string; icon?: string; units?: { of: UnitName; n: number }[] }[] };
export type Pan = { icon?: string; cubes?: number };
/** `tilt` is the side that is down (the heavier one). */
export type BalanceFigure = { kind: 'balance'; left: Pan; right: Pan; tilt: 'left' | 'right' | 'level' };
/** Vessels standing on one line; `w` and `h` are their width and height in the same units. */
export type ContainersFigure = { kind: 'containers'; items: { type: VesselName; w: number; h: number; name?: string }[] };
/** A square or rectangle cut into a grid (`widths` / `heights` for unequal parts) or by its diagonals; `shaded` counts cells from the top left. */
export type CutFigure = { kind: 'cut'; shape: 'square' | 'rectangle'; cols?: number; rows?: number; widths?: number[]; heights?: number[]; diagonals?: 1 | 2; shaded: number[] };
/** Columns of linking cubes; `extra` cubes sit on top in another colour. */
export type CubesFigure = { kind: 'cubes'; columns: { n: number; extra?: number }[] };
/** Two separate ten frames, each with its own counters; `crossed` ones carry an X. */
export type FramesFigure = { kind: 'frames'; filled: [number, number]; crossed?: [number, number] };
/** A whole above two parts; null is an empty circle to fill. */
export type BondFigure = { kind: 'bond'; whole: number | null; parts: [number | null, number | null] };
export type TensFigure = { kind: 'tens'; groups: { tens: number; ones: number; crossedTens?: number; crossedOnes?: number }[]; plus?: true; minus?: true };
export type SceneFigure = { kind: 'scene'; object: string; ref: 'table' | 'box'; place: 'above' | 'under' | 'front' | 'behind' };
/** Rows of the 1-100 number chart with arrows for moves of 1 or 10 from `from`; `hidden` cells are left blank. */
export type MovesFigure = { kind: 'moves'; startRow: number; rows: number; from: number; steps: (1 | -1 | 10 | -10)[]; hidden?: number[] };

export type EarlyFigure =
  | ObjectsFigure | LengthFigure | BalanceFigure | ContainersFigure | CutFigure | CubesFigure | FramesFigure | BondFigure | TensFigure | SceneFigure | MovesFigure;

export const isEarlyFigure = (f: { kind: string }): f is EarlyFigure => (EARLY_KINDS as readonly string[]).includes(f.kind);

/* ---------- gate ---------- */

const isInt = (v: unknown, min: number, max: number): v is number =>
  isNum(v) && Number.isInteger(v) && !Object.is(v, -0) && v >= min && v <= max;
const only = (o: Rec, keys: string[]) => Object.keys(o).every(k => keys.includes(k));
const list = <T>(v: unknown, min: number, max: number, ok: (x: unknown) => x is T): v is T[] =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(ok);
const flag = (v: unknown) => v === undefined || v === true;
/** One emoji (with its optional variation selector) or one symbol; never a letter or a digit. */
const isIcon = (v: unknown): v is string => typeof v === 'string' && /^(?:\p{Extended_Pictographic}️?|[●○■□▲△★☆◆◇↑←→↰↱])$/u.test(v);
/** A colour only where it can show: an emoji brings its own. */
const isColor = (v: Rec) => v['color'] === undefined
  || ((OBJECT_COLORS as readonly unknown[]).includes(v['color']) && (v['icon'] === '🎈' || !/\p{Emoji_Presentation}/u.test(String(v['icon']))));
const isName = (v: unknown): v is string => typeof v === 'string' && /^[\p{L}\p{M} ]{1,24}$/u.test(v) && v.trim() !== '';

export function resolveEarly(raw: Rec): EarlyFigure | null {
  const kind = raw['kind'];
  if (kind === 'objects') {
    const { items, start, numbered, ltr, rows } = raw;
    if (!only(raw, ['kind', 'items', 'start', 'numbered', 'ltr', 'rows']) || !flag(rows) || !flag(start) || !flag(numbered) || !flag(ltr)) return null;
    const item = (v: unknown): v is ObjectItem =>
      isRec(v) && only(v, ['icon', 'n', 'name', 'marked', 'color']) && isColor(v) && isIcon(v['icon']) && (v['n'] === undefined || isInt(v['n'], rows ? 0 : 1, rows ? 10 : 100))
      && (v['name'] === undefined || isName(v['name'])) && flag(v['marked']);
    if (!list(items, 1, rows ? 5 : 16, item)) return null;
    if (items.reduce((s, i) => s + (i.n ?? 1), 0) > 100) return null;
    return raw as unknown as ObjectsFigure;
  }
  if (kind === 'length') {
    const unit = (v: unknown): v is { of: UnitName; n: number } =>
      isRec(v) && only(v, ['of', 'n']) && (UNIT_NAMES as readonly unknown[]).includes(v['of']) && isInt(v['n'], 1, 20);
    const item = (v: unknown): v is LengthFigure['items'][number] =>
      isRec(v) && only(v, ['size', 'name', 'icon', 'units']) && isInt(v['size'], 1, 20) && (v['name'] === undefined || isName(v['name']))
      && (v['icon'] === undefined || isIcon(v['icon'])) && (v['units'] === undefined || list(v['units'], 1, 2, unit));
    return only(raw, ['kind', 'items']) && list(raw['items'], 1, 4, item) ? (raw as unknown as LengthFigure) : null;
  }
  if (kind === 'balance') {
    const pan = (v: unknown): v is Pan =>
      isRec(v) && only(v, ['icon', 'cubes']) && (v['icon'] === undefined || isIcon(v['icon'])) && (v['cubes'] === undefined || isInt(v['cubes'], 1, 20));
    const { left, right, tilt } = raw;
    if (!only(raw, ['kind', 'left', 'right', 'tilt']) || !pan(left) || !pan(right)) return null;
    return tilt === 'left' || tilt === 'right' || tilt === 'level' ? (raw as unknown as BalanceFigure) : null;
  }
  if (kind === 'containers') {
    const item = (v: unknown): v is ContainersFigure['items'][number] =>
      isRec(v) && only(v, ['type', 'w', 'h', 'name']) && (VESSEL_NAMES as readonly unknown[]).includes(v['type'])
      && isInt(v['w'], 1, 4) && isInt(v['h'], 1, 4) && (v['name'] === undefined || isName(v['name']));
    return only(raw, ['kind', 'items']) && list(raw['items'], 1, 4, item) ? (raw as unknown as ContainersFigure) : null;
  }
  if (kind === 'cut') {
    const { shape, cols, rows, widths, heights, diagonals, shaded } = raw;
    if (!only(raw, ['kind', 'shape', 'cols', 'rows', 'widths', 'heights', 'diagonals', 'shaded']) || (shape !== 'square' && shape !== 'rectangle')) return null;
    let parts: number;
    if (diagonals !== undefined) {
      if ((diagonals !== 1 && diagonals !== 2) || cols !== undefined || rows !== undefined || widths !== undefined || heights !== undefined) return null;
      parts = diagonals * 2;
    } else {
      const c = cols ?? 1;
      const r = rows ?? 1;
      if (!isInt(c, 1, 4) || !isInt(r, 1, 4)) return null;
      const sizes = (v: unknown, n: number) => v === undefined || (list(v, n, n, (x): x is number => isInt(x, 1, 6)));
      if (!sizes(widths, c) || !sizes(heights, r)) return null;
      parts = c * r;
    }
    if (!list(shaded, 0, parts, (x): x is number => isInt(x, 0, parts - 1)) || new Set(shaded).size !== shaded.length) return null;
    return raw as unknown as CutFigure;
  }
  if (kind === 'cubes') {
    const col = (v: unknown): v is CubesFigure['columns'][number] =>
      isRec(v) && only(v, ['n', 'extra']) && isInt(v['n'], 1, 10) && (v['extra'] === undefined || isInt(v['extra'], 1, 5));
    return only(raw, ['kind', 'columns']) && list(raw['columns'], 1, 4, col) ? (raw as unknown as CubesFigure) : null;
  }
  if (kind === 'frames') {
    const pair = (v: unknown): v is [number, number] => list(v, 2, 2, (x): x is number => isInt(x, 0, 10));
    const { filled, crossed } = raw;
    if (!only(raw, ['kind', 'filled', 'crossed']) || !pair(filled)) return null;
    if (crossed !== undefined && (!pair(crossed) || crossed[0] > filled[0] || crossed[1] > filled[1])) return null;
    return raw as unknown as FramesFigure;
  }
  if (kind === 'bond') {
    const v = (x: unknown): x is number | null => x === null || isInt(x, 0, 100);
    const { whole, parts } = raw;
    return only(raw, ['kind', 'whole', 'parts']) && v(whole) && list(parts, 2, 2, v) ? (raw as unknown as BondFigure) : null;
  }
  if (kind === 'tens') {
    const g = (v: unknown): v is TensFigure['groups'][number] => {
      if (!isRec(v) || !only(v, ['tens', 'ones', 'crossedTens', 'crossedOnes']) || !isInt(v['tens'], 0, 9) || !isInt(v['ones'], 0, 9)) return false;
      if (v['tens'] + v['ones'] < 1) return false;
      return (v['crossedTens'] === undefined || isInt(v['crossedTens'], 1, v['tens'])) && (v['crossedOnes'] === undefined || isInt(v['crossedOnes'], 1, v['ones']));
    };
    return only(raw, ['kind', 'groups', 'plus', 'minus']) && flag(raw['plus']) && flag(raw['minus']) && list(raw['groups'], 1, 3, g) ? (raw as unknown as TensFigure) : null;
  }
  if (kind === 'scene') {
    const { object, ref, place } = raw;
    if (!only(raw, ['kind', 'object', 'ref', 'place']) || !isIcon(object) || (ref !== 'table' && ref !== 'box')) return null;
    return place === 'above' || place === 'under' || place === 'front' || place === 'behind' ? (raw as unknown as SceneFigure) : null;
  }
  if (kind === 'moves') {
    const { startRow, rows, from, steps, hidden } = raw;
    if (!only(raw, ['kind', 'startRow', 'rows', 'from', 'steps', 'hidden']) || !isInt(startRow, 0, 9) || !isInt(rows, 1, 5) || startRow + rows > 10) return null;
    const lo = startRow * 10 + 1;
    const hi = (startRow + rows) * 10;
    if (!isInt(from, lo, hi) || !list(steps, 1, 4, (v): v is number => v === 1 || v === -1 || v === 10 || v === -10)) return null;
    let at = from;
    for (const s of steps) {
      // A move along a row never wraps to the next one.
      if (Math.abs(s) === 1 && Math.floor((at - 1) / 10) !== Math.floor((at + s - 1) / 10)) return null;
      at += s;
      if (at < lo || at > hi) return null;
    }
    if (hidden !== undefined && !list(hidden, 1, 8, (v): v is number => isInt(v, lo, hi))) return null;
    return raw as unknown as MovesFigure;
  }
  return null;
}

/* ---------- layout ---------- */

const f1 = (v: number) => Math.round(v * 10) / 10;
const P = (x: number, y: number): Pt => ({ x: f1(x), y: f1(y) });
const text = (at: Pt, s: string, size = 14, tone: Tone = 'ink', bold = false): Prim =>
  ({ t: 'text', at, s, tone, anchor: 'middle', size: f1(size), ...(bold ? { bold } : {}) });
/** Text whose middle (not baseline) is at `c`. */
const centred = (c: Pt, s: string, size: number) => text(P(c.x, c.y + size * 0.36), s, size);
const poly = (pts: Pt[], tone: Tone = 'ink', fill?: Tone, closed = true): Prim =>
  ({ t: 'path', d: pts.map((p, i) => `${i ? 'L' : 'M'} ${f1(p.x)} ${f1(p.y)}`).join(' ') + (closed ? ' Z' : ''), tone, ...(fill ? { fill } : {}) });
const rect = (x: number, y: number, w: number, h: number, tone: Tone = 'ink', fill?: Tone): Prim =>
  poly([P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)], tone, fill);
const line = (a: Pt, b: Pt, tone: Tone = 'ink'): Prim => ({ t: 'line', a, b, tone });
const circle = (c: Pt, r: number, tone: Tone = 'ink', fill?: Tone): Prim => ({
  t: 'path',
  d: `M ${f1(c.x - r)} ${f1(c.y)} A ${f1(r)} ${f1(r)} 0 1 0 ${f1(c.x + r)} ${f1(c.y)} A ${f1(r)} ${f1(r)} 0 1 0 ${f1(c.x - r)} ${f1(c.y)} Z`,
  tone,
  ...(fill ? { fill } : {}),
});
const cross = (c: Pt, r: number): Prim[] => [line(P(c.x - r, c.y - r), P(c.x + r, c.y + r), 'accent'), line(P(c.x - r, c.y + r), P(c.x + r, c.y - r), 'accent')];

/** One branch or shelf per item, each holding `n` (which may be none), so an empty one is seen as empty. */
function shelves(f: ObjectsFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const rowH = (box.h - 8) / f.items.length;
  const s = Math.min(40, rowH - 6, (box.w - 16) / 10);
  const rtl = lang === 'ar';
  return f.items.flatMap((item, k) => {
    const y = 4 + rowH * (k + 1) - 4;
    return [
      line(P(8, y), P(box.w - 8, y), 'ink'),
      ...Array.from({ length: item.n ?? 1 }, (_, i) => centred(P(rtl ? box.w - 8 - s * (i + 0.5) : 8 + s * (i + 0.5), y - s * 0.55), item.icon, s * 0.85)),
    ];
  });
}

function balloon(c: Pt, size: number, tone: Tone, filled: boolean): Prim[] {
  const r = size * 0.36;
  const y = c.y - size * 0.12;
  const knot = y + r * 1.15;
  return [
    { t: 'path', d: `M ${f1(c.x)} ${f1(knot)} C ${f1(c.x - r * 1.5)} ${f1(y + r * 0.3)} ${f1(c.x - r)} ${f1(y - r)} ${f1(c.x)} ${f1(y - r)} C ${f1(c.x + r)} ${f1(y - r)} ${f1(c.x + r * 1.5)} ${f1(y + r * 0.3)} ${f1(c.x)} ${f1(knot)} Z`, tone, ...(filled ? { fill: tone } : {}) },
    line(P(c.x, knot), P(c.x, c.y + size * 0.55), tone),
  ];
}

function objects(f: ObjectsFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  if (f.rows) return shelves(f, box, lang);
  const cells = f.items.flatMap(i => Array.from({ length: i.n ?? 1 }, () => i));
  const oneRow = f.items.every(i => i.n === undefined);
  const per = oneRow ? cells.length : Math.min(10, cells.length);
  const rows = Math.ceil(cells.length / per);
  const s = Math.min(70, (box.w - 8) / per, (box.h - 24) / rows);
  const rtl = lang === 'ar' && !f.ltr;
  const x0 = (box.w - per * s) / 2;
  const y0 = (box.h - rows * s) / 2;
  const at = (i: number) => {
    const col = i % per;
    return P(x0 + ((rtl ? per - 1 - col : col) + 0.5) * s, y0 + (Math.floor(i / per) + 0.5) * s);
  };
  const named = f.items.some(i => i.name);
  const prims: Prim[] = [];
  cells.forEach((item, i) => {
    const c = at(i);
    if (item.marked) prims.push(circle(c, s * 0.46, 'mark', 'mark'));
    const tone: Tone = item.color === 'red' ? 'accent' : item.color === 'green' ? 'green' : 'ink';
    const mid = P(c.x, c.y - (named ? s * 0.08 : 0));
    if (item.color && item.icon === '🎈') prims.push(...balloon(mid, s * (named ? 0.55 : 0.66), tone, item.color !== 'none'));
    else prims.push({ ...centred(mid, item.icon, s * (named ? 0.55 : 0.66)), tone });
    if (item.name) prims.push(text(P(c.x, c.y + s * 0.44), item.name, Math.min(12, s * 0.2)));
    if (f.numbered) prims.push(text(P(c.x, c.y + s * 0.5 + 10), String(i + 1), 12, 'ink', true));
  });
  if (f.start) {
    const c = at(0);
    prims.push(line(P(c.x, y0 - 2), P(c.x, y0 - 12), 'accent'), poly([P(c.x, y0 - 12), P(c.x + (rtl ? -10 : 10), y0 - 9), P(c.x, y0 - 6)], 'accent', 'accent'));
  }
  return prims;
}

const UNIT_TONE: Record<UnitName, Tone> = { cube: 'accent', clip: 'muted', eraser: 'mark' };

function lengths(f: LengthFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const rtl = lang === 'ar';
  const scale = (box.w - 60) / Math.max(...f.items.map(i => i.size));
  const rowH = Math.min(box.h / f.items.length, 90);
  const top = (box.h - rowH * f.items.length) / 2;
  const prims: Prim[] = [];
  // Every bar starts on the same line: the right edge in Arabic.
  const x = (d: number) => (rtl ? box.w - 40 - d : 40 + d);
  f.items.forEach((item, k) => {
    const y = top + rowH * k;
    const h = Math.min(14, rowH * 0.22);
    // A name is written above its bar, so the bar leaves room for it: the first one was cut off at the top of the box.
    const spare = rowH - h - (item.units?.length ?? 0) * (h + 4);
    const barY = y + Math.max(rowH * 0.22, item.name ? Math.min(22, spare) : 0);
    const L = item.size * scale;
    const x1 = Math.min(x(0), x(L));
    prims.push(rect(x1, barY, L, h, 'ink', 'mark'), line(P(x(0), barY - 5), P(x(0), barY + h + 5)), line(P(x(L), barY - 5), P(x(L), barY + h + 5)));
    if (item.icon) prims.push(centred(P(rtl ? box.w - 20 : 20, barY + h / 2), item.icon, 22));
    if (item.name) prims.push(text(P(x(L / 2), barY - 5), item.name, 12));
    (item.units ?? []).forEach((u, j) => {
      const uy = barY + h + 4 + j * (h + 4);
      const w = L / u.n;
      for (let n = 0; n < u.n; n++) {
        const left = Math.min(x(n * w), x((n + 1) * w));
        if (u.of === 'clip') prims.push(rect(left + w * 0.08, uy + h * 0.2, w * 0.84, h * 0.6, 'ink'), rect(left + w * 0.2, uy + h * 0.36, w * 0.55, h * 0.28, 'ink'));
        else prims.push(rect(left, uy, w, u.of === 'cube' ? h : h * 0.8, 'ink', UNIT_TONE[u.of]));
      }
    });
  });
  return prims;
}

function balance(f: BalanceFigure, box: Box): Prim[] {
  const cx = box.w / 2;
  const half = Math.min(box.w * 0.3, 130);
  const beamY = box.h * 0.62;
  const dy = f.tilt === 'level' ? 0 : 16;
  const yl = beamY + (f.tilt === 'left' ? dy : -dy);
  const yr = beamY + (f.tilt === 'right' ? dy : -dy);
  const prims: Prim[] = [
    line(P(cx - half, yl), P(cx + half, yr), 'ink'),
    poly([P(cx, beamY), P(cx - 18, box.h - 8), P(cx + 18, box.h - 8)], 'ink', 'muted'),
  ];
  const pan = (p: Pan, x: number, y: number) => {
    const w = Math.min(half * 0.9, 100);
    prims.push(line(P(x - w / 2, y - 6), P(x + w / 2, y - 6), 'mark'), line(P(x, y - 6), P(x, y), 'mark'));
    const n = p.cubes ?? 0;
    const s = Math.min(14, w / 6);
    for (let i = 0; i < n; i++) prims.push(rect(x - (Math.min(n, 5) * s) / 2 + (i % 5) * s, y - 7 - (Math.floor(i / 5) + 1) * s, s - 1, s - 1, 'ink', 'accent'));
    if (p.icon) prims.push(centred(P(x, y - 8 - Math.ceil(n / 5) * s - 20), p.icon, 34));
  };
  pan(f.left, cx - half, yl);
  pan(f.right, cx + half, yr);
  return prims;
}

function vessel(type: VesselName, x: number, base: number, w: number, h: number): Prim[] {
  const q = (u: number, v: number) => P(x + u * w, base - v * h);
  const s = (pts: [number, number][], fill?: Tone) => poly(pts.map(([u, v]) => q(u, v)), 'ink', fill);
  const handle = (): Prim => ({ t: 'path', d: `M ${f1(q(0.9, 0.75).x)} ${f1(q(0.9, 0.75).y)} Q ${f1(q(1.25, 0.5).x)} ${f1(q(1.25, 0.5).y)} ${f1(q(0.9, 0.25).x)} ${f1(q(0.9, 0.25).y)}`, tone: 'ink' });
  if (type === 'bottle') return [s([[0.1, 0], [0.9, 0], [0.9, 0.65], [0.62, 0.8], [0.62, 1], [0.38, 1], [0.38, 0.8], [0.1, 0.65]], 'muted')];
  if (type === 'bowl' || type === 'basin') return [s([[0, 1], [1, 1], [0.75, 0], [0.25, 0]], 'muted'), line(q(-0.05, 1), q(1.05, 1), 'mark')];
  if (type === 'bucket') return [s([[0.05, 0.85], [0.95, 0.85], [0.8, 0], [0.2, 0]], 'muted'), { t: 'path', d: `M ${f1(q(0.05, 0.85).x)} ${f1(q(0.05, 0.85).y)} Q ${f1(q(0.5, 1.25).x)} ${f1(q(0.5, 1.25).y)} ${f1(q(0.95, 0.85).x)} ${f1(q(0.95, 0.85).y)}`, tone: 'ink' }];
  if (type === 'box') return [s([[0, 0], [1, 0], [1, 1], [0, 1]], 'muted'), line(q(0, 0.8), q(1, 0.8))];
  if (type === 'jug') return [s([[0.1, 0], [0.85, 0], [0.75, 0.75], [0.9, 1], [0.15, 1], [0.25, 0.75]], 'muted'), handle()];
  if (type === 'vase') return [s([[0.3, 0], [0.7, 0], [0.95, 0.35], [0.6, 0.8], [0.75, 1], [0.25, 1], [0.4, 0.8], [0.05, 0.35]], 'muted')];
  if (type === 'saucepan') return [s([[0, 0], [0.55, 0], [0.55, 0.8], [0, 0.8]], 'muted'), line(q(0.55, 0.7), q(1, 0.8), 'mark')];
  if (type === 'pot') return [s([[0.1, 0], [0.9, 0], [0.9, 0.8], [0.1, 0.8]], 'muted'), line(q(0.02, 0.82), q(0.98, 0.82), 'mark'), s([[0.42, 0.82], [0.58, 0.82], [0.55, 0.98], [0.45, 0.98]], 'mark')];
  // cup, mug
  return [s([[0.15, 0], [0.85, 0], [0.92, 1], [0.08, 1]], 'muted'), ...(type === 'mug' ? [handle()] : [])];
}

function containers(f: ContainersFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const gap = 0.6;
  const total = f.items.reduce((s, i) => s + i.w + gap, gap);
  const u = Math.min((box.w - 8) / total, (box.h - 30) / 4.3, 60);
  const base = box.h - 22;
  let x = (box.w - total * u) / 2 + gap * u;
  const prims: Prim[] = [line(P(8, base), P(box.w - 8, base), 'muted')];
  const items = lang === 'ar' ? [...f.items].reverse() : f.items;
  for (const item of items) {
    prims.push(...vessel(item.type, x, base, item.w * u, item.h * u));
    if (item.name) prims.push(text(P(x + (item.w * u) / 2, base + 16), item.name, 12));
    x += (item.w + gap) * u;
  }
  return prims;
}

function cut(f: CutFigure, box: Box): Prim[] {
  const h = Math.min(box.h - 16, 150);
  const w = f.shape === 'square' ? h : Math.min(box.w - 16, h * 1.8);
  const x = (box.w - w) / 2;
  const y = (box.h - h) / 2;
  const prims: Prim[] = [];
  const fill = (i: number): Tone | undefined => (f.shaded.includes(i) ? 'mark' : undefined);
  if (f.diagonals === 1) {
    prims.push(poly([P(x, y), P(x + w, y), P(x, y + h)], 'ink', fill(0)), poly([P(x + w, y), P(x + w, y + h), P(x, y + h)], 'ink', fill(1)));
    return prims;
  }
  if (f.diagonals === 2) {
    const c = P(x + w / 2, y + h / 2);
    const corners = [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)];
    for (let i = 0; i < 4; i++) prims.push(poly([corners[i]!, corners[(i + 1) % 4]!, c], 'ink', fill(i)));
    return prims;
  }
  const widths = f.widths ?? Array<number>(f.cols ?? 1).fill(1);
  const heights = f.heights ?? Array<number>(f.rows ?? 1).fill(1);
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
  let cy = y;
  heights.forEach((rh, r) => {
    let cx = x;
    const ch = (h * rh) / sum(heights);
    widths.forEach((cw, c) => {
      const wd = (w * cw) / sum(widths);
      prims.push(rect(cx, cy, wd, ch, 'ink', fill(r * widths.length + c)));
      cx += wd;
    });
    cy += ch;
  });
  return prims;
}

function cubes(f: CubesFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const tall = Math.max(...f.columns.map(c => c.n + (c.extra ?? 0)));
  const s = Math.min(24, (box.h - 12) / tall, (box.w - 8) / (f.columns.length * 2));
  const x0 = (box.w - s * (f.columns.length * 2 - 1)) / 2;
  const base = (box.h + s * tall) / 2;
  const cols = lang === 'ar' ? [...f.columns].reverse() : f.columns;
  return cols.flatMap((c, i) => Array.from({ length: c.n + (c.extra ?? 0) }, (_, k) => rect(x0 + i * 2 * s, base - (k + 1) * s, s, s, 'ink', k < c.n ? 'mark' : 'accent')));
}

function frames(f: FramesFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const gap = 18;
  const s = Math.min((box.w - gap - 8) / 10, (box.h - 8) / 2, 30);
  const y = (box.h - 2 * s) / 2;
  const x0 = (box.w - 10 * s - gap) / 2;
  const prims: Prim[] = [];
  for (let frame = 0; frame < 2; frame++) {
    // The first frame is read first: on the right in Arabic.
    const at = lang === 'ar' ? 1 - frame : frame;
    const left = x0 + at * (5 * s + gap);
    for (let i = 0; i < 10; i++) {
      const col = lang === 'ar' ? 4 - (i % 5) : i % 5;
      const cx = left + col * s;
      const cy = y + Math.floor(i / 5) * s;
      prims.push(rect(cx, cy, s, s));
      const c = P(cx + s / 2, cy + s / 2);
      if (i < f.filled[frame]!) prims.push(circle(c, s * 0.36, 'mark', 'mark'));
      // Crossed counters are the last ones filled.
      if (f.crossed && i >= f.filled[frame]! - f.crossed[frame]! && i < f.filled[frame]!) prims.push(...cross(c, s * 0.34));
    }
  }
  return prims;
}

function bond(f: BondFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const r = Math.min(26, box.h / 6);
  const top = P(box.w / 2, box.h / 2 - r * 1.6);
  const off = r * 2.2;
  const a = P(box.w / 2 + (lang === 'ar' ? off : -off), box.h / 2 + r * 1.6);
  const b = P(box.w / 2 + (lang === 'ar' ? -off : off), box.h / 2 + r * 1.6);
  const node = (c: Pt, v: number | null): Prim[] => [circle(c, r, v === null ? 'accent' : 'ink'), ...(v === null ? [] : [centred(c, String(v), r)])];
  // From rim to rim, so no line crosses a number.
  const link = (to: Pt) => {
    const d = Math.hypot(to.x - top.x, to.y - top.y);
    const k = r / d;
    return line(P(top.x + (to.x - top.x) * k, top.y + (to.y - top.y) * k), P(to.x - (to.x - top.x) * k, to.y - (to.y - top.y) * k));
  };
  return [link(a), link(b), circle(top, r, 'ink', 'muted'), ...node(top, f.whole), ...node(a, f.parts[0]), ...node(b, f.parts[1])];
}

function tens(f: TensFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  const units = f.groups.reduce((s, g) => s + g.tens * 1.4 + (g.ones ? 2.8 : 0), 0) + (f.groups.length - 1) * 2;
  const s = Math.min((box.w - 12) / units, (box.h - 12) / 10, 16);
  const y = (box.h - 10 * s) / 2;
  const prims: Prim[] = [];
  let x = (box.w - units * s) / 2;
  const groups = lang === 'ar' ? [...f.groups].reverse() : f.groups;
  groups.forEach((g, gi) => {
    for (let t = 0; t < g.tens; t++) {
      for (let k = 0; k < 10; k++) prims.push(rect(x, y + k * s, s, s, 'ink', 'mark'));
      if (t >= g.tens - (g.crossedTens ?? 0)) prims.push(line(P(x - 2, y + 10 * s), P(x + s + 2, y), 'accent'));
      x += s * 1.4;
    }
    for (let o = 0; o < g.ones; o++) {
      const cx = x + (o % 2) * s * 1.3;
      const cy = y + 10 * s - (Math.floor(o / 2) + 1) * s * 1.3;
      prims.push(rect(cx, cy, s, s, 'ink', 'accent'));
      if (o >= g.ones - (g.crossedOnes ?? 0)) prims.push(...cross(P(cx + s / 2, cy + s / 2), s * 0.6));
    }
    if (g.ones) x += s * 2.8;
    if (gi < groups.length - 1) {
      if (f.plus || f.minus) prims.push(text(P(x + s * 0.8, y + 5 * s + 8), f.plus ? '+' : '−', 24, 'ink', true));
      x += s * 2;
    }
  });
  return prims;
}

function scene(f: SceneFigure, box: Box): Prim[] {
  const cx = box.w / 2;
  const u = Math.min(box.w / 5, box.h / 4);
  // A box stands higher when something is under it, or the thing's feet leave the drawing.
  const mid = box.h / 2 - (f.ref === 'box' && f.place === 'under' ? u * 0.4 : 0);
  const icon = (y: number, x = cx) => centred(P(x, y), f.object, u * 0.9);
  const table: Prim[] = f.ref === 'table'
    ? [rect(cx - u * 1.5, mid - u * 0.15, u * 3, u * 0.25, 'ink', 'muted'), line(P(cx - u * 1.3, mid + u * 0.1), P(cx - u * 1.3, mid + u * 1.5)), line(P(cx + u * 1.3, mid + u * 0.1), P(cx + u * 1.3, mid + u * 1.5))]
    : [rect(cx - u, mid - u * 0.3, u * 2, u * 1.4, 'ink', 'muted'), line(P(cx - u, mid), P(cx + u, mid))];
  if (f.place === 'above') return [...table, icon(mid - u * (f.ref === 'table' ? 0.65 : 0.8))];
  if (f.place === 'under') return [...table, icon(mid + u * (f.ref === 'table' ? 1 : 1.6))];
  // In front covers the thing; behind peeks over it, drawn first so the thing hides its lower half.
  if (f.place === 'front') return [...table, icon(mid + u * 0.6)];
  return [icon(mid - u * 0.25, cx + u * 0.5), ...table.map(p => (p.t === 'path' ? { ...p, fill: 'muted' as const } : p))];
}

function moves(f: MovesFigure, box: Box): Prim[] {
  const s = Math.min((box.w - 8) / 10, (box.h - 8) / f.rows, 40);
  const x0 = (box.w - 10 * s) / 2;
  const y0 = (box.h - f.rows * s) / 2;
  const centre = (n: number) => P(x0 + (((n - 1) % 10) + 0.5) * s, y0 + (Math.floor((n - 1) / 10) - f.startRow + 0.5) * s);
  const prims: Prim[] = [];
  for (let n = f.startRow * 10 + 1; n <= (f.startRow + f.rows) * 10; n++) {
    const c = centre(n);
    prims.push(rect(c.x - s / 2, c.y - s / 2, s, s, 'muted', n === f.from ? 'mark' : undefined));
    if (!f.hidden?.includes(n)) prims.push(centred(c, String(n), s * 0.4));
  }
  let at = f.from;
  for (const step of f.steps) {
    const a = centre(at);
    const b = centre(at + step);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / d;
    const uy = (b.y - a.y) / d;
    // Short of both numbers, with the head at the far end.
    const tail = P(a.x + ux * s * 0.28, a.y + uy * s * 0.28);
    const tip = P(b.x - ux * s * 0.28, b.y - uy * s * 0.28);
    const head = s * 0.18;
    prims.push(line(tail, tip, 'accent'), poly([tip, P(tip.x - ux * head - uy * head * 0.7, tip.y - uy * head + ux * head * 0.7), P(tip.x - ux * head + uy * head * 0.7, tip.y - uy * head - ux * head * 0.7)], 'accent', 'accent'));
    at += step;
  }
  return prims;
}

export function layoutEarly(f: EarlyFigure, box: Box, lang: 'ar' | 'en'): Prim[] {
  switch (f.kind) {
    case 'objects': return objects(f, box, lang);
    case 'length': return lengths(f, box, lang);
    case 'balance': return balance(f, box);
    case 'containers': return containers(f, box, lang);
    case 'cut': return cut(f, box);
    case 'cubes': return cubes(f, box, lang);
    case 'frames': return frames(f, box, lang);
    case 'bond': return bond(f, box, lang);
    case 'tens': return tens(f, box, lang);
    case 'scene': return scene(f, box);
    case 'moves': return moves(f, box);
  }
}

/* ---------- alt text: what is drawn, never how many and never an answer ---------- */

export function earlyAlt(f: EarlyFigure, lang: 'ar' | 'en'): string {
  const ar = lang === 'ar';
  switch (f.kind) {
    case 'objects': {
      const names = f.items.map(i => i.name ?? i.icon);
      // Items that differ are the data (an ordinal row); repeats of one thing are what is being counted.
      return `${ar ? 'رسم أشياء' : 'Drawing of objects'}: ${[...new Set(names)].join(ar ? '، ' : ', ')}`;
    }
    case 'length': return ar ? 'أشياء تبدأ من خط واحد لمقارنة أطوالها أو قياسها' : 'Objects starting on one line, to compare or measure their lengths';
    case 'balance': return ar ? 'ميزان ذو كفتين' : 'A two-pan balance';
    case 'containers': return ar ? 'أوعية مرسومة لمقارنة سعتها' : 'Containers drawn to compare how much they hold';
    case 'cut': return ar ? 'شكل مقسوم إلى أجزاء وقد يُلوّن بعضها' : 'A shape cut into parts, some of which may be coloured';
    case 'cubes': return ar ? 'أعمدة من المكعبات المتداخلة' : 'Columns of linking cubes';
    case 'frames': return ar ? 'إطارا عدّ فيهما خانات ممتلئة أو فارغة' : 'Two counting frames with filled or empty cells';
    case 'bond': return ar ? 'عدد كلي مرتبط بجزأين' : 'A whole linked to two parts';
    case 'tens': return ar ? 'أعمدة العشرات ومكعبات الآحاد' : 'Rods for tens and cubes for ones';
    case 'moves': return ar ? 'لوحة أعداد عليها أسهم تبيّن الانتقال بين الخانات' : 'Number chart with arrows showing the moves between cells';
    // Where the object sits is what the question asks, so it is never said.
    case 'scene': return ar ? `رسم ${f.object} و${f.ref === 'table' ? 'طاولة' : 'صندوق'}` : `Drawing of ${f.object} and a ${f.ref}`;
  }
}
