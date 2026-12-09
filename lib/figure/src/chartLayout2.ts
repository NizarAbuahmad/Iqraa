/**
 * The histogram, the pie and the box plot as generic drawing primitives (lines, paths, text), laid out like the other charts
 * (`chartLayout.ts`): pure, a figure and a box in, primitives out, only the existing `Prim` types, every number through
 * `mathText` (or `rangeText` for a class label), nothing mirrored in Arabic.
 *
 * WHAT IS PRINTED is decided here. A histogram prints the bar chart's scale and a «a–b» label under each class, and NEVER a count
 * on or over a bar; its bars touch (a histogram has no gaps). A box plot prints its axis with a number at EVERY tick and NEVER a value
 * on the five marks (a mark is read against the axis). A pie prints every sector's share inside it, or beside it when it will not
 * fit, EXCEPT the unknown sector, which prints «؟» and whose value is printed nowhere; a printed `total` is a caption.
 *
 * A pie's sectors start at 12 o'clock and run clockwise, each as wide as value / whole × 360°, in both languages (a pie is read the
 * same way in Arabic). A sector is one `path`: centre, first radius, an arc, back to the centre. A label that does not fit inside its
 * sector is set beside the pie in a column (right half left-aligned, left half right-aligned), joined to its sector's edge by a
 * short leader, and the column's labels are spread so none overlaps.
 */
import { BAR_TOP, bestFit, cnt, columnPath, DEFAULT_BOX, empty, f1, looseStep, midLine, nameOf, records, scaleFrame, strip, textW, type Attempt } from './chartFrame.ts';
import { mathText, rangeText, type Drawing, type Prim } from './drawing.ts';
import type { Box } from './geometry.ts';
import type { ChartFigure } from './types.ts';

type PieChart = Extract<ChartFigure, { mode: 'pie' }>;
type HistChart = Extract<ChartFigure, { mode: 'histogram' }>;
type BoxChart = Extract<ChartFigure, { mode: 'box' }>;

const f2 = (v: number) => Math.round(v * 100) / 100;
const rad = (deg: number) => (deg * Math.PI) / 180;

/* ---------- histogram ---------- */

function histAttempt(f: HistChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const raw = (f as { counts?: unknown }).counts;
  const counts = (Array.isArray(raw) ? raw : []).slice(0, 8).map(v => cnt(v, 100));
  const n = counts.length;
  if (n === 0) return { drawing: empty(box), fits: true };
  const step = looseStep(f);
  const from = cnt((f as { from?: unknown }).from, 1000);
  const width = Math.max(1, cnt((f as { width?: unknown }).width, 1000));

  // Class i is [from + i·width, from + (i+1)·width − 1], one label «a–b» under its bar (a width of 1 is a single number).
  const labels = counts.map((_, i) => rangeText(from + i * width, from + (i + 1) * width - 1, lang));
  const fr = scaleFrame(labels, step, Math.max(...counts), box, lang, size, BAR_TOP, label => label);

  // The bars TOUCH: each one fills its whole slot, so neighbours share an edge.
  const prims: Prim[] = [...fr.frame];
  counts.forEach((c, i) => {
    const h = Math.min(1, c / (step * fr.I)) * fr.H;
    const x0 = fr.left + fr.slot * i;
    prims.push(columnPath('vertical', x0, fr.baseY - h, x0 + fr.slot, fr.baseY));
  });
  prims.push(...fr.labels);
  return { drawing: { w: box.w, h: box.h, prims }, fits: fr.fits };
}

export function layoutHistogram(f: HistChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => histAttempt(f, box, lang, size));
}

/* ---------- box ---------- */

const BOX_PAD = 12;
const BOX_TOP = 6;
const BOX_TICK = 4;
const BOX_MAX_H = 48;

function boxAttempt(f: BoxChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const num = (k: string) => cnt((f as unknown as Record<string, unknown>)[k], 200);
  const tickRaw = num('tick');
  const tick = tickRaw === 2 || tickRaw === 5 || tickRaw === 10 ? tickRaw : 1;
  const from = num('from');
  const to = Math.max(num('to'), from + tick);
  // The axis has a label at EVERY tick; a figure that skipped the gate is held to 12 intervals so it cannot ask for a thousand labels.
  const I = Math.max(1, Math.min(12, Math.round((to - from) / tick)));
  const end = from + I * tick;
  const x0 = BOX_PAD;
  const x1 = box.w - BOX_PAD;
  const xAt = (v: number) => x0 + (Math.min(Math.max(v, from), end) - from) / (end - from) * (x1 - x0);

  const axisY = box.h - 10 - 1.15 * size;
  const labelY = axisY + 6 + 0.86 * size;
  const labels = Array.from({ length: I + 1 }, (_, k) => mathText(String(from + k * tick), lang));
  let fits = axisY - BOX_TOP >= 40;
  labels.forEach((s, k) => {
    const w = textW(s, size);
    if (xAt(from + k * tick) - w / 2 < 1 || xAt(from + k * tick) + w / 2 > box.w - 1) fits = false;
    if (k > 0 && xAt(from + k * tick) - xAt(from + (k - 1) * tick) < (w + textW(labels[k - 1]!, size)) / 2 + 1) fits = false;
  });

  const prims: Prim[] = [];
  // Light dashed gridlines at the ticks, so a mark is read against the axis; then the axis and its ticks.
  for (let k = 0; k <= I; k++) prims.push({ t: 'line', a: { x: f1(xAt(from + k * tick)), y: f1(BOX_TOP) }, b: { x: f1(xAt(from + k * tick)), y: f1(axisY) }, tone: 'muted', dash: true });
  prims.push({ t: 'line', a: { x: f1(x0), y: f1(axisY) }, b: { x: f1(x1), y: f1(axisY) }, tone: 'ink' });
  for (let k = 0; k <= I; k++) prims.push({ t: 'line', a: { x: f1(xAt(from + k * tick)), y: f1(axisY) }, b: { x: f1(xAt(from + k * tick)), y: f1(axisY + BOX_TICK) }, tone: 'ink' });

  // The five marks: the whiskers from the minimum to the lower quartile and from the upper quartile to the maximum, a cap at each
  // end, the box from q1 to q3 and the median across it. All in the mark tone; none of the five values is printed.
  const mark = { min: xAt(num('min')), q1: xAt(num('q1')), median: xAt(num('median')), q3: xAt(num('q3')), max: xAt(num('max')) };
  const yc = BOX_TOP + (axisY - BOX_TOP) / 2;
  const bh = Math.max(8, Math.min(BOX_MAX_H, (axisY - BOX_TOP) * 0.38));
  const cap = bh * 0.55;
  const hline = (a: number, b: number): Prim[] => (f1(a) === f1(b) ? [] : [{ t: 'line', a: { x: f1(a), y: f1(yc) }, b: { x: f1(b), y: f1(yc) }, tone: 'mark' }]);
  const vline = (x: number, h: number): Prim => ({ t: 'line', a: { x: f1(x), y: f1(yc - h / 2) }, b: { x: f1(x), y: f1(yc + h / 2) }, tone: 'mark' });
  prims.push(...hline(mark.min, mark.q1), ...hline(mark.q3, mark.max), vline(mark.min, cap), vline(mark.max, cap));
  prims.push({ t: 'path', d: `M ${f1(mark.q1)} ${f1(yc - bh / 2)} L ${f1(mark.q3)} ${f1(yc - bh / 2)} L ${f1(mark.q3)} ${f1(yc + bh / 2)} L ${f1(mark.q1)} ${f1(yc + bh / 2)} L ${f1(mark.q1)} ${f1(yc - bh / 2)}`, tone: 'mark' });
  prims.push(vline(mark.median, bh));

  labels.forEach((s, k) => prims.push({ t: 'text', at: { x: f1(xAt(from + k * tick)), y: f1(labelY) }, s, tone: 'ink', anchor: 'middle', ...(size !== 14 ? { size } : {}) }));
  return { drawing: { w: box.w, h: box.h, prims }, fits };
}

export function layoutBox(f: BoxChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => boxAttempt(f, box, lang, size));
}

/* ---------- pie ---------- */

const PIE_MARGIN = 6;
const PIE_COL_GAP = 14;
const PIE_MAX_R = 110;
const PIE_MIN_R = 36;
const PIE_STUB = 5;
/** A name of Arabic letters is measured wider than `textW` says: «مشمش» is 42.7 px at size 12 in a real font, against 31 by the model.
 *  The pie sets its names against the box's edge, with no scale or axis beside them to take the difference, so it
 *  allows up to 12 px more for a name (a longer name's letters are narrower on average, and a bigger allowance would shrink the circle). */
const ARABIC_LETTER = /[\u0621-\u064A]/;
const labelW = (s: string, size: number) => textW(s, size) + (ARABIC_LETTER.test(s) ? Math.min(12, 0.3 * size * strip(s).length) : 0);
/** The radii (as a share of R) at which a label is tried inside its sector, in turn. */
const INSIDE_AT = [0.62, 0.7, 0.54, 0.78, 0.46] as const;

type Stack = { i: number; side: 1 | -1; mid: number; lines: { s: string; unknown: boolean }[]; w: number; h: number; top: number };

function pieAttempt(f: PieChart, box: Box, lang: 'ar' | 'en', size: number): Attempt {
  const items = records((f as { items?: unknown }).items, 6).map(i => ({ name: nameOf(i['name']), value: cnt(i['value'], 360) }));
  const n = items.length;
  const sum = items.reduce((a, b) => a + b.value, 0);
  if (n === 0 || sum <= 0) return { drawing: empty(box), fits: true };
  const degree = (f as { unit?: unknown }).unit === 'degree';
  const u = (f as { unknown?: unknown }).unknown;
  const unknown = typeof u === 'number' && Number.isInteger(u) && u >= 0 && u < n ? u : -1;
  const total = cnt((f as { total?: unknown }).total, 1000);

  const names = items.map(i => mathText(i.name, lang));
  const shares = items.map((it, i) => (i === unknown ? (lang === 'ar' ? '؟' : '?') : mathText(degree ? `${it.value}°` : `${it.value}${lang === 'ar' ? '٪' : '%'}`, lang)));
  const caption = total > 0 ? mathText(lang === 'ar' ? `المجموع: ${total}` : `Total: ${total}`, lang) : null;
  const lineH = 1.15 * size;
  const pitch = lineH + 1;
  const capRoom = caption ? lineH + 8 : 0;

  // The circle: as big as the two label columns and the caption leave room for.
  const maxW = Math.max(...names.map(s => labelW(s, size)), ...shares.map(s => labelW(s, size)));
  const R = Math.max(1, Math.min(box.w / 2 - PIE_COL_GAP - maxW - 5, (box.h - capRoom - 2 * PIE_MARGIN) / 2, PIE_MAX_R));
  const cx = box.w / 2;
  const cy = (box.h - capRoom) / 2;
  const at = (deg: number, r: number) => ({ x: cx + r * Math.sin(rad(deg)), y: cy - r * Math.cos(rad(deg)) });
  const clock = (x: number, y: number) => ((Math.atan2(x - cx, cy - y) * 180) / Math.PI + 360) % 360;

  // The sectors: from 12 o'clock, clockwise, each to scale.
  const prims: Prim[] = [];
  const spans: { from: number; span: number }[] = [];
  let a = 0;
  items.forEach(it => {
    const span = Math.min(359.9, (it.value / sum) * 360);
    spans.push({ from: a, span });
    if (span > 0) {
      const p0 = at(a, R);
      const p1 = at(a + span, R);
      prims.push({ t: 'path', d: `M ${f2(cx)} ${f2(cy)} L ${f2(p0.x)} ${f2(p0.y)} A ${f2(R)} ${f2(R)} 0 ${span > 180 ? 1 : 0} 1 ${f2(p1.x)} ${f2(p1.y)} L ${f2(cx)} ${f2(cy)}`, tone: 'mark' });
    }
    a += span;
  });

  // A label inside its sector: the first radius at which the whole text box lies in the wedge, clear of both radii and of the rim.
  const rectPts = (x: number, y: number, w: number, h: number) => {
    const out: { x: number; y: number }[] = [];
    for (let k = 0; k <= 4; k++) for (const yy of [y - h / 2, y + h / 2]) out.push({ x: x - w / 2 + (w * k) / 4, y: yy });
    out.push({ x: x - w / 2, y }, { x: x + w / 2, y });
    return out;
  };
  const insideAt = (i: number): { x: number; y: number } | null => {
    const { from, span } = spans[i]!;
    if (span <= 0) return null;
    const w = textW(shares[i]!, size);
    for (const k of INSIDE_AT) {
      const c = at(from + span / 2, k * R);
      const ok = rectPts(c.x, c.y, w, lineH).every(p => {
        const d = Math.hypot(p.x - cx, p.y - cy);
        const off = (clock(p.x, p.y) - from + 360) % 360;
        return d <= R - 3 && d >= 4 && off >= 1.5 && off <= span - 1.5;
      });
      if (ok) return c;
    }
    return null;
  };

  const texts: Prim[] = [];
  const stacks: Stack[] = [];
  const sz = size !== 14 ? { size } : {};
  items.forEach((_, i) => {
    const c = insideAt(i);
    if (c) {
      const isUnknown = i === unknown;
      texts.push({ t: 'text', at: { x: f1(c.x), y: f1(midLine(c.y, size)) }, s: shares[i]!, tone: isUnknown ? 'accent' : 'ink', anchor: 'middle', ...(isUnknown ? { bold: true } : {}), ...sz });
    }
    const lines = c ? [{ s: names[i]!, unknown: false }] : [{ s: names[i]!, unknown: false }, { s: shares[i]!, unknown: i === unknown }];
    const mid = spans[i]!.from + spans[i]!.span / 2;
    stacks.push({ i, side: Math.sin(rad(mid)) >= 0 ? 1 : -1, mid, lines, w: Math.max(...lines.map(l => labelW(l.s, size))), h: lines.length * pitch - 1, top: 0 });
  });

  // The outside labels, a column a side, each as near its sector's height as the others allow.
  let fits = R >= PIE_MIN_R && stacks.every(s => s.w <= box.w / 2 - R - PIE_COL_GAP + 3);
  for (const side of [1, -1] as const) {
    const col = stacks.filter(s => s.side === side).sort((p, q) => at(p.mid, R).y - at(q.mid, R).y);
    col.forEach((s, k) => {
      const want = at(s.mid, R).y - s.h / 2;
      s.top = Math.max(want, k > 0 ? col[k - 1]!.top + col[k - 1]!.h + 2 : 2);
    });
    for (let k = col.length - 1; k >= 0; k--) {
      const room = k === col.length - 1 ? box.h - 2 : col[k + 1]!.top - 2;
      col[k]!.top = Math.min(col[k]!.top, room - col[k]!.h);
    }
    if (col.length > 0 && col[0]!.top < 2 - 1e-9) fits = false;
  }
  const leaders: Prim[] = [];
  for (const s of stacks) {
    const x = s.side === 1 ? cx + R + PIE_COL_GAP : cx - R - PIE_COL_GAP;
    s.lines.forEach((l, j) => {
      texts.push({ t: 'text', at: { x: f1(x), y: f1(midLine(s.top + lineH / 2 + j * pitch, size)) }, s: l.s, tone: l.unknown ? 'accent' : 'ink', anchor: s.side === 1 ? 'start' : 'end', ...(l.unknown ? { bold: true } : {}), ...sz });
    });
    // A leader from the sector's own edge: a short stub straight out, then to the label's near side.
    const edge = at(s.mid, R);
    const out = at(s.mid, R + PIE_STUB);
    const attach = { x: x - s.side * 3, y: s.top + s.h / 2 };
    leaders.push({ t: 'line', a: { x: f1(edge.x), y: f1(edge.y) }, b: { x: f1(out.x), y: f1(out.y) }, tone: 'muted' });
    leaders.push({ t: 'line', a: { x: f1(out.x), y: f1(out.y) }, b: { x: f1(attach.x), y: f1(attach.y) }, tone: 'muted' });
  }
  if (caption) texts.push({ t: 'text', at: { x: f1(cx), y: f1(box.h - 6) }, s: caption, tone: 'ink', anchor: 'middle', ...sz });
  return { drawing: { w: box.w, h: box.h, prims: [...prims, ...leaders, ...texts] }, fits };
}

export function layoutPie(f: PieChart, box: Box = DEFAULT_BOX, lang: 'ar' | 'en' = 'en'): Drawing {
  return bestFit(box, size => pieAttempt(f, box, lang, size));
}
