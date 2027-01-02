/**
 * The `number-line` figure as generic drawing primitives (lines, paths, dots, text), so the app and the exports
 * draw it with the renderers the angles and shapes already use. Pure: a figure and a box in, primitives out.
 *
 * The line is to scale on a margin-padded stretch of the box; a tick is a short vertical line every `step`; a
 * jump is one quadratic arc above the line with a small arrowhead at its `to`. Numbers always increase from left to
 * right, in Arabic too: digits are 0-9 (`mathText`), the order is not mirrored.
 *
 * What is printed is decided here and nowhere else: the ends and the given points (or every tick, or only the
 * given points) print their value; an unknown point prints only «؟» (or «?») above its dot, and its tick is never
 * labelled, even for a figure handed in without the gate. The labels sit on rows under the line: a crowded line puts
 * neighbouring labels on different rows, and if the rows do not fit the box the type is made a little smaller.
 */
import { mathText, type Drawing, type Prim } from './drawing.ts';
import type { Box, Pt } from './geometry.ts';
import { lineNumber } from './numberLine.ts';
import type { NumberLineFigure } from './types.ts';

type Rect = { x0: number; x1: number; y0: number; y1: number };

const f1 = (v: number) => Math.round(v * 10) / 10;
const strip = (s: string) => s.replace(/[⁦⁧⁩]/g, '');
const SIZES = [14, 12, 10] as const;
/** The width and the height of a label of font size `size`, as the tests and every renderer take them: 8 px a character at 14. */
const textW = (s: string, size: number) => Math.max(10, (strip(s).length * size * 8) / 14 + 4);
const rectOf = (x: number, y: number, s: string, size: number): Rect => {
  const w = textW(s, size);
  return { x0: x - w / 2, x1: x + w / 2, y0: y - 0.86 * size, y1: y + 0.29 * size };
};
const clash = (a: Rect, b: Rect) => a.x0 < b.x1 + 2 && b.x0 < a.x1 + 2 && a.y0 < b.y1 + 2 && b.y0 < a.y1 + 2;
const hits = (r: Rect, polys: Pt[][]): boolean => {
  const e = 1.5;
  for (const poly of polys) {
    for (let i = 0; i + 1 < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[i + 1]!;
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
      for (let k = 0; k <= n; k++) {
        const x = a.x + ((b.x - a.x) * k) / n;
        const y = a.y + ((b.y - a.y) * k) / n;
        if (x > r.x0 - e && x < r.x1 + e && y > r.y0 - e && y < r.y1 + e) return true;
      }
    }
  }
  return false;
};

const TICK_HALF = 5;
/** The arrowhead's barbs: length and half-angle. */
const BARB = 6;
const BARB_ANGLE = (28 * Math.PI) / 180;

type Attempt = { drawing: Drawing; fits: boolean };

function attempt(f: NumberLineFigure, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const unknown = f.points?.find(p => p.show === 'unknown')?.at ?? null;
  const jumps = f.jumps ?? [];

  // Which ticks print their value. An unknown's tick never does, whatever `labels` says.
  const labelled = new Map<number, { s: string; bold: boolean }>();
  if (f.labels === 'every') for (let v = f.from; v <= f.to; v += f.step) labelled.set(v, { s: mathText(lineNumber(v), lang), bold: false });
  else if (f.labels === 'ends') for (const v of [f.from, f.to]) labelled.set(v, { s: mathText(lineNumber(v), lang), bold: false });
  for (const p of f.points ?? []) if (p.show === 'given') labelled.set(p.at, { s: mathText(lineNumber(p.at), lang), bold: true });
  if (unknown !== null) labelled.delete(unknown);
  const values = [...labelled.keys()].sort((a, b) => a - b);

  const maxW = values.reduce((m, v) => Math.max(m, textW(labelled.get(v)!.s, size)), 0);
  const margin = Math.min(Math.max(24, Math.ceil(maxW / 2) + 6), box.w * 0.3);
  const xa = margin;
  const span = Math.max(0, box.w - 2 * margin);
  const X = (v: number) => xa + ((v - f.from) / (f.to - f.from || 1)) * span;

  // Rows: left to right, each label takes the first row whose last label ends before it starts.
  const lastEnd: number[] = [];
  const rowOf = new Map<number, number>();
  for (const v of values) {
    const r = rectOf(X(v), 0, labelled.get(v)!.s, size);
    let k = lastEnd.findIndex(end => r.x0 >= end + 2);
    if (k < 0) { k = lastEnd.length; lastEnd.push(-Infinity); }
    lastEnd[k] = r.x1;
    rowOf.set(v, k);
  }
  const rows = lastEnd.length;
  const pitch = 1.15 * size + 3;

  const above = unknown !== null ? (jumps.length > 0 ? 54 : 30) : jumps.length > 0 ? 42 : 14;
  const below = rows > 0 ? 8 + rows * pitch + 4 : 10;
  const free = box.h - above - below;
  const fits = free >= 0 && (f.labels !== 'every' || rows <= 1);
  const yL = above + Math.max(0, free) / 2;
  const rowY = (k: number, sz: number) => yL + TICK_HALF + 4 + 0.86 * sz + k * (1.15 * sz + 3);
  const clampY = (y: number, sz: number) => Math.min(Math.max(y, 0.86 * sz + 2), Math.max(0.86 * sz + 2, box.h - 0.29 * sz - 2));

  const prims: Prim[] = [];
  const polys: Pt[][] = [];
  const line = (a: Pt, b: Pt) => {
    prims.push({ t: 'line', a: { x: f1(a.x), y: f1(a.y) }, b: { x: f1(b.x), y: f1(b.y) }, tone: 'ink' });
    polys.push([a, b]);
  };
  line({ x: X(f.from), y: yL }, { x: X(f.to), y: yL });
  for (let v = f.from; v <= f.to; v += f.step) line({ x: X(v), y: yL - TICK_HALF }, { x: X(v), y: yL + TICK_HALF });

  // Jumps: one quadratic arc each, just above the line, and a small arrowhead where it lands.
  const yA = yL - TICK_HALF;
  for (const j of jumps) {
    const x0 = X(j.from);
    const x1 = X(j.to);
    const h = Math.min(16, Math.max(8, 0.3 * Math.abs(x1 - x0)));
    const c: Pt = { x: (x0 + x1) / 2, y: yA - 2 * h };
    prims.push({ t: 'path', d: `M ${f1(x0)} ${f1(yA)} Q ${f1(c.x)} ${f1(c.y)} ${f1(x1)} ${f1(yA)}`, tone: 'mark' });
    polys.push(Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const m = 1 - t;
      return { x: m * m * x0 + 2 * m * t * c.x + t * t * x1, y: m * m * yA + 2 * m * t * c.y + t * t * yA };
    }));
    const d = Math.hypot(x1 - c.x, yA - c.y) || 1;
    const u: Pt = { x: (x1 - c.x) / d, y: (yA - c.y) / d };
    const barb = (a: number): Pt => ({
      x: x1 - BARB * (u.x * Math.cos(a) - u.y * Math.sin(a)),
      y: yA - BARB * (u.x * Math.sin(a) + u.y * Math.cos(a)),
    });
    const b1 = barb(BARB_ANGLE);
    const b2 = barb(-BARB_ANGLE);
    prims.push({ t: 'path', d: `M ${f1(b1.x)} ${f1(b1.y)} L ${f1(x1)} ${f1(yA)} L ${f1(b2.x)} ${f1(b2.y)}`, tone: 'mark' });
    polys.push([b1, { x: x1, y: yA }, b2]);
  }

  // Points: a dot on its tick. A given one is named under the line with the labels; an unknown one with «؟» above it.
  for (const p of f.points ?? []) {
    const x = X(p.at);
    prims.push({ t: 'dot', at: { x: f1(x), y: f1(yL) }, r: 4, tone: p.show === 'unknown' ? 'accent' : 'ink' });
    polys.push([{ x: x - 4, y: yL }, { x: x + 4, y: yL }], [{ x, y: yL - 4 }, { x, y: yL + 4 }]);
  }

  const placed: Rect[] = [];
  const texts: Prim[] = [];
  for (const v of values) {
    const { s, bold } = labelled.get(v)!;
    const x = X(v);
    const y = clampY(rowY(rowOf.get(v)!, size), size);
    placed.push(rectOf(x, y, s, size));
    texts.push({ t: 'text', at: { x: f1(x), y: f1(y) }, s, tone: 'ink', anchor: 'middle', ...(size !== 14 ? { size } : {}), ...(bold ? { bold: true } : {}) });
  }
  if (unknown !== null) {
    const mark = lang === 'ar' ? '؟' : '?';
    const x = X(unknown);
    const cands: number[] = [];
    for (const off of [16, 26, 36, 46, 56]) cands.push(yL - off);
    for (let k = 0; k <= rows; k++) cands.push(rowY(k, 14));
    const inside = (r: Rect) => r.x0 >= 2 && r.x1 <= box.w - 2 && r.y0 >= 2 && r.y1 <= box.h - 2;
    const ok = (y: number) => { const r = rectOf(x, y, mark, 14); return inside(r) && !hits(r, polys) && !placed.some(o => clash(r, o)); };
    const y = cands.find(ok) ?? cands.find(c => inside(rectOf(x, c, mark, 14))) ?? yL - 16;
    texts.push({ t: 'text', at: { x: f1(x), y: f1(clampY(y, 14)) }, s: mark, tone: 'accent', anchor: 'middle', bold: true });
  }
  prims.push(...texts);
  return { drawing: { w: box.w, h: box.h, prims }, fits };
}

export function layoutNumberLine(f: NumberLineFigure, box: Box, lang: 'ar' | 'en'): Drawing {
  let last: Attempt | null = null;
  for (const size of SIZES) {
    last = attempt(f, box, lang, size);
    if (last.fits) break;
  }
  return last!.drawing;
}
