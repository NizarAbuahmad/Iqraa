/**
 * The four early-grade figures: where everything goes. Pure — a figure, a box,
 * a view and a language in, drawing primitives out — so the app, the SVG export
 * and the PowerPoint/Word exports paint one picture.
 *
 * The view is what keeps an answer off a student's page. A `question` view never
 * prints the number a child is asked for; an `answer` view prints it in the
 * answer colour. The blanking lives here, at draw time, so a figure that holds
 * the answer cannot show it in a question however the model wrote it.
 */
import type { EarlyFigure, FactTriangle, Figure, HundredChart, NumberLine, TenFrame } from './types.ts';

export type FigureMode = 'question' | 'answer';
type Lang = 'ar' | 'en';
type Box = { w: number; h: number };

export const EARLY_KINDS = ['number-line', 'ten-frame', 'hundred-chart', 'fact-triangle'] as const;

export const isEarlyFigure = (f: Figure): f is EarlyFigure => (EARLY_KINDS as readonly string[]).includes(f.kind);

export type Role = 'ink' | 'muted' | 'grid' | 'accent' | 'answer' | 'tint' | 'dot' | 'added' | 'empty';

export const ROLES: readonly Role[] = ['ink', 'muted', 'grid', 'accent', 'answer', 'tint', 'dot', 'added', 'empty'];

export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; role: Role }
  | { t: 'rect'; x: number; y: number; w: number; h: number; stroke?: Role; fill?: Role; dashed?: boolean }
  | { t: 'circle'; cx: number; cy: number; r: number; stroke?: Role; fill?: Role }
  | { t: 'path'; d: string; stroke?: Role; fill?: Role }
  | { t: 'text'; x: number; y: number; s: string; size: number; anchor: 'start' | 'middle' | 'end'; role: Role };

/** Latin in the data; Arabic-Indic only when drawn in Arabic. */
export function showNum(n: number, lang: Lang): string {
  const s = String(n);
  return lang === 'ar' ? s.replace(/[0-9]/g, d => String.fromCharCode(0x0660 + Number(d))) : s;
}

const MINUS = '−';
const f1 = (v: number) => v.toFixed(1);

/** Where the last jump lands: the number a question blanks. */
export function lineLanding(f: NumberLine): number | null {
  const last = f.jumps?.[f.jumps.length - 1];
  return last ? last.from + last.by : null;
}

/** A filled arrowhead whose tip is `tip`, pointing away from `from`. */
function head(tip: { x: number; y: number }, from: { x: number; y: number }, len = 8, half = 4): string {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const bx = tip.x - ux * len;
  const by = tip.y - uy * len;
  return `M ${f1(tip.x)} ${f1(tip.y)} L ${f1(bx - uy * half)} ${f1(by + ux * half)} L ${f1(bx + uy * half)} ${f1(by - ux * half)} Z`;
}

function numberLine(fig: NumberLine, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  const m = 28;
  const y = box.h * 0.66;
  const px = (v: number) => m + ((v - fig.from) / (fig.to - fig.from)) * (box.w - 2 * m);
  const landing = lineLanding(fig);
  const ticks = (fig.to - fig.from) / fig.step + 1;
  const size = ticks > 14 ? 10 : 12;
  const out: Prim[] = [{ t: 'line', x1: m - 10, y1: y, x2: box.w - m + 10, y2: y, role: 'ink' }];
  for (let v = fig.from; v <= fig.to; v += fig.step) {
    out.push({ t: 'line', x1: px(v), y1: y - 5, x2: px(v), y2: y + 5, role: 'ink' });
    if (landing === v && mode === 'question') {
      // Never wider than the gap to the next tick, or it covers a neighbour's number on a dense line.
      const bw = Math.min(20, ((box.w - 2 * m) / (ticks - 1)) * 0.9);
      out.push({ t: 'rect', x: px(v) - bw / 2, y: y + 9, w: bw, h: 18, stroke: 'accent' });
    } else {
      out.push({ t: 'text', x: px(v), y: y + 22, s: showNum(v, lang), size, anchor: 'middle', role: landing === v ? 'answer' : 'ink' });
    }
  }
  if (fig.start !== undefined) out.push({ t: 'circle', cx: px(fig.start), cy: y, r: 6, fill: 'dot' });
  for (const j of fig.jumps ?? []) {
    const a = px(j.from);
    const b = px(j.from + j.by);
    const span = Math.abs(b - a);
    const peak = Math.min(box.h * 0.4, 12 + span * 0.3);
    const cx = (a + b) / 2;
    const top = y - 8;
    out.push({ t: 'path', d: `M ${f1(a)} ${f1(top)} Q ${f1(cx)} ${f1(top - 2 * peak)} ${f1(b)} ${f1(top)}`, stroke: 'accent' });
    out.push({ t: 'path', d: head({ x: b, y: top }, { x: cx, y: top - 2 * peak }), fill: 'accent' });
    out.push({ t: 'text', x: cx, y: top - peak - 4, s: `${j.by > 0 ? '+' : MINUS}${showNum(Math.abs(j.by), lang)}`, size: 12, anchor: 'middle', role: 'accent' });
  }
  return out;
}

function tenFrame(fig: TenFrame, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  const n = fig.frames.length;
  const gap = 24;
  const m = 16;
  const label = mode === 'answer' ? 22 : 0;
  const cell = Math.max(8, Math.min((box.w - 2 * m - gap * (n - 1)) / (5 * n), (box.h - 2 * m - label) / 2, 48));
  const fw = 5 * cell;
  const x0 = (box.w - (n * fw + (n - 1) * gap)) / 2;
  const y0 = (box.h - 2 * cell - label) / 2;
  const out: Prim[] = [];
  fig.frames.forEach((fr, k) => {
    const x = x0 + k * (fw + gap);
    out.push({ t: 'rect', x, y: y0, w: fw, h: 2 * cell, stroke: 'ink' });
    for (let c = 1; c < 5; c++) out.push({ t: 'line', x1: x + c * cell, y1: y0, x2: x + c * cell, y2: y0 + 2 * cell, role: 'grid' });
    out.push({ t: 'line', x1: x, y1: y0 + cell, x2: x + fw, y2: y0 + cell, role: 'grid' });
    for (let i = 0; i < 10; i++) {
      const cx = x + (i % 5) * cell + cell / 2;
      const cy = y0 + Math.floor(i / 5) * cell + cell / 2;
      if (i < fr.filled) out.push({ t: 'circle', cx, cy, r: cell * 0.34, fill: 'dot' });
      else if (i < fr.filled + fr.added && mode === 'answer') out.push({ t: 'circle', cx, cy, r: cell * 0.34, fill: 'added' });
    }
    if (mode === 'answer') out.push({ t: 'text', x: x + fw / 2, y: y0 + 2 * cell + 16, s: showNum(fr.filled + fr.added, lang), size: 14, anchor: 'middle', role: 'answer' });
  });
  return out;
}

function hundredChart(fig: HundredChart, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  const m = 10;
  const cw = (box.w - 2 * m) / 10;
  const ch = Math.min(cw * 0.8, (box.h - 2 * m) / fig.rows);
  const x0 = (box.w - 10 * cw) / 2;
  const y0 = (box.h - fig.rows * ch) / 2;
  const blank = new Set<number>([...fig.hidden, ...fig.arrows.map(a => a.from + a.by)]);
  const shaded = new Set(fig.shaded);
  const size = Math.max(8, Math.min(14, ch * 0.5));
  const centre = (n: number) => ({ x: x0 + ((n - 1) % 10) * cw + cw / 2, y: y0 + (Math.floor((n - 1) / 10) - fig.startRow) * ch + ch / 2 });
  const out: Prim[] = [];
  for (let r = 0; r < fig.rows; r++) {
    for (let c = 0; c < 10; c++) {
      const n = (fig.startRow + r) * 10 + c + 1;
      out.push({ t: 'rect', x: x0 + c * cw, y: y0 + r * ch, w: cw, h: ch, stroke: 'grid', ...(shaded.has(n) ? { fill: 'tint' as const } : {}) });
      if (!blank.has(n)) out.push({ t: 'text', x: x0 + c * cw + cw / 2, y: y0 + r * ch + ch / 2 + size * 0.35, s: showNum(n, lang), size, anchor: 'middle', role: 'ink' });
      else if (mode === 'answer') out.push({ t: 'text', x: x0 + c * cw + cw / 2, y: y0 + r * ch + ch / 2 + size * 0.35, s: showNum(n, lang), size, anchor: 'middle', role: 'answer' });
    }
  }
  for (const a of fig.arrows) {
    const p0 = centre(a.from);
    const p1 = centre(a.from + a.by);
    const d = Math.hypot(p1.x - p0.x, p1.y - p0.y) || 1;
    const ux = (p1.x - p0.x) / d;
    const uy = (p1.y - p0.y) / d;
    const inset = 0.32 * Math.min(cw, ch);
    const s = { x: p0.x + ux * inset, y: p0.y + uy * inset };
    const e = { x: p1.x - ux * inset, y: p1.y - uy * inset };
    out.push({ t: 'line', x1: s.x, y1: s.y, x2: e.x, y2: e.y, role: 'accent' });
    out.push({ t: 'path', d: head(e, s, 6, 3), fill: 'accent' });
  }
  return out;
}

function factTriangle(fig: FactTriangle, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  const bw = 52;
  const bh = 36;
  const top = { x: box.w / 2, y: bh / 2 + 6 };
  const left = { x: bw / 2 + 10, y: box.h - bh / 2 - 6 };
  const right = { x: box.w - bw / 2 - 10, y: box.h - bh / 2 - 6 };
  const out: Prim[] = [{ t: 'path', d: `M ${f1(top.x)} ${f1(top.y)} L ${f1(left.x)} ${f1(left.y)} L ${f1(right.x)} ${f1(right.y)} Z`, stroke: 'ink' }];
  const corners = [['top', top, fig.top], ['left', left, fig.left], ['right', right, fig.right]] as const;
  for (const [name, p, value] of corners) {
    const hide = fig.hidden === name;
    out.push({ t: 'rect', x: p.x - bw / 2, y: p.y - bh / 2, w: bw, h: bh, stroke: hide && mode === 'question' ? 'accent' : 'ink', fill: 'empty' });
    if (!hide || mode === 'answer') {
      out.push({ t: 'text', x: p.x, y: p.y + 6, s: showNum(value, lang), size: 18, anchor: 'middle', role: hide ? 'answer' : 'ink' });
    }
  }
  // Above the base line, not on it: the line runs through both bottom boxes and would strike the sign out.
  out.push({ t: 'text', x: box.w / 2, y: left.y - 8, s: fig.op === 'mul' ? '×' : '+', size: 22, anchor: 'middle', role: 'muted' });
  return out;
}

export function layoutEarly(figure: EarlyFigure, box: Box, mode: FigureMode, lang: Lang): Prim[] {
  switch (figure.kind) {
    case 'number-line': return numberLine(figure, box, mode, lang);
    case 'ten-frame': return tenFrame(figure, box, mode, lang);
    case 'hundred-chart': return hundredChart(figure, box, mode, lang);
    case 'fact-triangle': return factTriangle(figure, box, mode, lang);
  }
}

/** The box a figure wants at a given available width. */
export function earlySize(figure: EarlyFigure, width: number): Box {
  const w = Math.max(160, Math.min(width, 420));
  switch (figure.kind) {
    case 'number-line': return { w, h: Math.max(110, Math.min(170, w * 0.3)) };
    case 'ten-frame': return { w, h: Math.max(90, w * (figure.frames.length === 1 ? 0.42 : 0.26)) };
    case 'hundred-chart': return { w, h: figure.rows * ((w - 20) / 10) * 0.8 + 20 };
    case 'fact-triangle': return { w, h: Math.max(150, w * 0.62) };
  }
}

const jumpsAr = (n: number) => (n === 1 ? 'قفزة واحدة' : n === 2 ? 'قفزتان' : n <= 10 ? `${showNum(n, 'ar')} قفزات` : `${showNum(n, 'ar')} قفزة`);

/**
 * The text alternative, for screen readers and for the Word/PDF fallback line.
 * Per view, like the drawing: the question text never names a blanked number.
 */
export function earlyAltText(f: EarlyFigure, lang: Lang, mode: FigureMode): string {
  const ar = lang === 'ar';
  const n = (v: number) => showNum(v, lang);
  const sep = ar ? '، ' : ', ';
  if (f.kind === 'number-line') {
    const landing = lineLanding(f);
    const parts = [ar ? `خط أعداد من ${n(f.from)} إلى ${n(f.to)}` : `Number line from ${n(f.from)} to ${n(f.to)}`];
    if (f.step !== 1) parts.push(ar ? `بخطوة ${n(f.step)}` : `in steps of ${n(f.step)}`);
    if (f.start !== undefined) parts.push(ar ? `يبدأ عند ${n(f.start)}` : `starting at ${n(f.start)}`);
    if (f.jumps?.length) {
      const list = f.jumps.map(j => `${j.by > 0 ? '+' : MINUS}${n(Math.abs(j.by))}`).join(' ');
      parts.push(ar ? `وعليه ${jumpsAr(f.jumps.length)} (${list})` : `with ${f.jumps.length} jump${f.jumps.length === 1 ? '' : 's'} (${list})`);
      if (mode === 'answer' && landing !== null) parts.push(ar ? `وتنتهي عند ${n(landing)}` : `landing on ${n(landing)}`);
    }
    return parts.join(sep);
  }
  if (f.kind === 'ten-frame') {
    const body = f.frames
      .map(fr => {
        const count = mode === 'answer' ? fr.filled + fr.added : fr.filled;
        return ar ? `${n(count)} من ${n(10)} خانات ملوّنة` : `${n(count)} of ${n(10)} cells filled`;
      })
      .join(sep);
    return `${ar ? 'إطار العشرة' : 'Ten frame'}: ${body}`;
  }
  if (f.kind === 'hundred-chart') {
    const lo = f.startRow * 10 + 1;
    const hi = (f.startRow + f.rows) * 10;
    const blanks = [...new Set([...f.hidden, ...f.arrows.map(a => a.from + a.by)])].sort((a, b) => a - b);
    const head = ar ? `لوحة أعداد من ${n(lo)} إلى ${n(hi)}` : `Number chart from ${n(lo)} to ${n(hi)}`;
    if (blanks.length === 0) return head;
    return mode === 'answer'
      ? `${head}${sep}${ar ? 'الخانات الناقصة' : 'missing cells'}: ${blanks.map(n).join(sep)}`
      : `${head}${sep}${ar ? `فيها ${blanks.length === 1 ? 'خانة فارغة واحدة' : blanks.length === 2 ? 'خانتان فارغتان' : `${n(blanks.length)} خانات فارغة`}` : `with ${n(blanks.length)} blank cell${blanks.length === 1 ? '' : 's'}`}`;
  }
  const names = ar ? { top: 'العليا', left: 'اليسرى', right: 'اليمنى' } : { top: 'top', left: 'left', right: 'right' };
  const shown = (['top', 'left', 'right'] as const).filter(c => f.hidden !== c || mode === 'answer');
  const list = shown.map(c => `${n(f[c])} ${ar ? `في الزاوية ${names[c]}` : `in the ${names[c]} corner`}`).join(sep);
  const empty = f.hidden && mode === 'question' ? (ar ? `${sep}والزاوية ${names[f.hidden]} فارغة` : `${sep}the ${names[f.hidden]} corner is empty`) : '';
  return `${ar ? 'مثلث الحقائق' : 'Fact triangle'}: ${list}${empty}`;
}
