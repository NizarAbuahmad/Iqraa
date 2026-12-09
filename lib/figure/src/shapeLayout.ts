/**
 * The `shape` figure as generic drawing primitives: lines, paths, dots and text (a circle is a `path` of two
 * arcs), so the app and the exports draw it with the renderers the angles already use. Pure: a figure and a
 * box in, primitives out. The shape is drawn to scale inside the box; each label tries a short list of
 * places beside what it names and takes the first that is inside the box and clear of every line and every
 * letter already placed. If some label has no such place, the whole drawing is made a little smaller and
 * tried again, so a letter is never put on a line or on another letter to save space.
 *
 * What a length prints is decided here and nowhere else: a `given` prints «٨ سم», an `unknown` prints only its
 * letter (or «؟»), a `none` prints nothing — an unknown's value never reaches a text primitive.
 */
import { mathText, type Drawing, type Prim } from './drawing.ts';
import type { Box, Pt } from './geometry.ts';
import type { Len, ShapeFigure, ShapeUnit } from './types.ts';

type Anchor = 'start' | 'middle' | 'end';
type Rect = { x0: number; x1: number; y0: number; y1: number };
type Cand = { at: Pt; anchor: Anchor };
type LabelReq = { s: string; cands: Cand[]; tone: 'ink' | 'accent'; bold?: boolean };
type Plan = {
  lines: { a: Pt; b: Pt; dash?: boolean }[];
  /** Right-angle squares: [from, corner, to]. */
  marks: [Pt, Pt, Pt][];
  circle?: { c: Pt; r: number };
  dots: Pt[];
  labels: LabelReq[];
};

const f1 = (v: number) => Math.round(v * 10) / 10;
const UNIT_WORD = { ar: { cm: 'سم', m: 'م' }, en: { cm: 'cm', m: 'm' } } as const;
const strip = (s: string) => s.replace(/[⁦⁧⁩]/g, '');
const textW = (s: string) => Math.max(10, strip(s).length * 8 + 4);

/** What one length prints, or null for nothing. `given` carries its unit as part of the run. */
function lenText(len: Len, unit: ShapeUnit, lang: 'ar' | 'en'): string | null {
  if (len.show === 'given') return mathText(`${len.value} ${UNIT_WORD[lang][unit]}`, lang);
  if (len.show === 'none') return null;
  const letter = len.letter ?? '?';
  return letter === '?' ? (lang === 'ar' ? '؟' : '?') : mathText(letter, lang);
}

const rectOf = (at: Pt, s: string, anchor: Anchor): Rect => {
  const w = textW(s);
  const x0 = anchor === 'start' ? at.x : anchor === 'end' ? at.x - w : at.x - w / 2;
  return { x0, x1: x0 + w, y0: at.y - 12, y1: at.y + 4 };
};

/** Candidate centres for a label beside the point `m`, pushed out along the unit normal `n`, each one farther than the last. */
function outCands(m: Pt, n: Pt, w: number): Cand[] {
  return [0, 14, 30, 52].map(extra => {
    const k = 5 + Math.abs(n.x) * (w / 2) + Math.abs(n.y) * 8 + extra;
    return { at: { x: m.x + n.x * k, y: m.y + n.y * k + 4 }, anchor: 'middle' as const };
  });
}
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const unit = (dx: number, dy: number): Pt => {
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
};

/** Places labels one by one; remembers the letters already down and the lines they must keep off. */
class Board {
  private placed: Rect[] = [];
  private polys: Pt[][] = [];
  failed = false;
  private box: Box;
  constructor(box: Box) { this.box = box; }
  addPoly(p: Pt[]) { this.polys.push(p); }
  private inside(r: Rect) { return r.x0 >= 2 && r.x1 <= this.box.w - 2 && r.y0 >= 2 && r.y1 <= this.box.h - 2; }
  private hitsPoly(r: Rect): boolean {
    const e = 1.5;
    for (const poly of this.polys) {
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
  }
  private clash(r: Rect) { return this.placed.some(o => r.x0 < o.x1 + 2 && o.x0 < r.x1 + 2 && r.y0 < o.y1 + 2 && o.y0 < r.y1 + 2); }
  place(req: LabelReq): { at: Pt; anchor: Anchor } {
    for (const c of req.cands) {
      const r = rectOf(c.at, req.s, c.anchor);
      if (this.inside(r) && !this.clash(r) && !this.hitsPoly(r)) {
        this.placed.push(r);
        return c;
      }
    }
    // No clear place: the caller will shrink the drawing; keep this attempt's text inside the box regardless.
    this.failed = true;
    const c = req.cands[0] ?? { at: { x: this.box.w / 2, y: this.box.h / 2 }, anchor: 'middle' as const };
    const w = textW(req.s);
    const left = c.anchor === 'start' ? 0 : c.anchor === 'end' ? w : w / 2;
    const at = { x: Math.min(Math.max(c.at.x, 2 + left), this.box.w - 2 - (w - left)), y: Math.min(Math.max(c.at.y, 14), this.box.h - 6) };
    this.placed.push(rectOf(at, req.s, c.anchor));
    return { at, anchor: c.anchor };
  }
}

/** The shape in unit space: width and height of what is drawn (a circle is 2 × 2 radii). */
function unitSize(f: ShapeFigure): { W: number; H: number } {
  switch (f.shape) {
    case 'rectangle': return { W: f.w.value, H: f.h.value };
    case 'triangle': return { W: f.base.value, H: f.height.value };
    case 'right-triangle': return { W: f.a.value, H: f.b.value };
    case 'circle': return { W: 2, H: 2 };
  }
}

/** Room the labels need beside the shape, beyond the base margin. */
function sideExtra(f: ShapeFigure, lang: 'ar' | 'en'): { l: number; r: number } {
  if (f.shape === 'rectangle') { const t = lenText(f.h, f.unit, lang); return { l: 0, r: t ? textW(t) : 0 }; }
  if (f.shape === 'right-triangle') { const t = lenText(f.b, f.unit, lang); return { l: t ? textW(t) : 0, r: 0 }; }
  return { l: 0, r: 0 };
}

/** The geometry and the labels (in the order they are placed) of one attempt at scale `s`. */
function plan(f: ShapeFigure, lang: 'ar' | 'en', s: number, ox: number, oy: number): Plan {
  const P = (x: number, y: number): Pt => ({ x: ox + x * s, y: oy - y * s });
  const p: Plan = { lines: [], marks: [], dots: [], labels: [] };
  const seg = (a: Pt, b: Pt, dash?: boolean) => p.lines.push({ a, b, ...(dash ? { dash: true } : {}) });
  const vertexLabels = (vs: string[] | undefined, pts: Pt[]) => {
    if (!vs) return;
    const c = { x: pts.reduce((t, q) => t + q.x, 0) / pts.length, y: pts.reduce((t, q) => t + q.y, 0) / pts.length };
    vs.forEach((v, i) => p.labels.push({ s: v, tone: 'ink', bold: true, cands: outCands(pts[i]!, unit(pts[i]!.x - c.x, pts[i]!.y - c.y), textW(v)) }));
  };
  /** A length's label beside the edge a–b: outward first, then the other side as a last resort. */
  const edge = (len: Len, a: Pt, b: Pt, n: Pt) => {
    const t = lenText(len, f.unit, lang);
    if (!t) return;
    const m = mid(a, b);
    p.labels.push({ s: t, tone: len.show === 'unknown' ? 'accent' : 'ink', cands: [...outCands(m, n, textW(t)), ...outCands(m, { x: -n.x, y: -n.y }, textW(t))] });
  };

  if (f.shape === 'rectangle') {
    const A = P(0, 0); const B = P(f.w.value, 0); const C = P(f.w.value, f.h.value); const D = P(0, f.h.value);
    seg(A, B); seg(B, C); seg(C, D); seg(D, A);
    vertexLabels(f.vertices, [A, B, C, D]);
    edge(f.w, A, B, { x: 0, y: 1 });
    edge(f.h, B, C, { x: 1, y: 0 });
  } else if (f.shape === 'triangle') {
    const foot = f.foot ?? 50;
    const A = P(0, 0); const B = P(f.base.value, 0);
    const T = P((foot / 100) * f.base.value, f.height.value);
    const F = P((foot / 100) * f.base.value, 0);
    seg(A, B); seg(B, T); seg(T, A); seg(T, F, true);
    // The square sits on the larger side of the foot (inside the triangle when the foot is inside the base).
    const side = foot === 0 ? 1 : foot === 100 ? -1 : foot < 50 ? 1 : -1;
    const d = Math.min(9, (F.y - T.y) * 0.4);
    p.marks.push([{ x: F.x + side * d, y: F.y }, { x: F.x + side * d, y: F.y - d }, { x: F.x, y: F.y - d }]);
    vertexLabels(f.vertices, [A, B, T]);
    edge(f.base, A, B, { x: 0, y: 1 });
    // The height is named beside its dashed line, on the roomier side first.
    const ht = lenText(f.height, f.unit, lang);
    if (ht) {
      const m = mid(T, F);
      const w = textW(ht);
      p.labels.push({ s: ht, tone: f.height.show === 'unknown' ? 'accent' : 'ink', cands: [...outCands(m, { x: side, y: 0 }, w), ...outCands(m, { x: -side, y: 0 }, w)] });
    }
  } else if (f.shape === 'right-triangle') {
    const A = P(0, 0); const B = P(f.a.value, 0); const C = P(0, f.b.value);
    seg(A, B); seg(B, C); seg(C, A);
    const d = Math.min(10, 0.3 * Math.min(B.x - A.x, A.y - C.y));
    p.marks.push([{ x: A.x + d, y: A.y }, { x: A.x + d, y: A.y - d }, { x: A.x, y: A.y - d }]);
    vertexLabels(f.vertices, [A, B, C]);
    edge(f.a, A, B, { x: 0, y: 1 });
    edge(f.b, A, C, { x: -1, y: 0 });
    // Away from the right angle: up and to the right of the hypotenuse.
    edge(f.c, B, C, unit(A.y - C.y, -(B.x - A.x)));
  } else {
    const c = P(1, 1);
    p.circle = { c, r: s };
    p.dots.push(c);
    const a = f.measure === 'radius' ? c : { x: c.x - s, y: c.y };
    const b = { x: c.x + s, y: c.y };
    seg(a, b);
    if (f.center) {
      const n = unit(-1, 1);
      p.labels.push({ s: f.center, tone: 'ink', bold: true, cands: outCands(c, n, textW(f.center)) });
    }
    edge(f.len, a, b, { x: 0, y: -1 });
  }
  return p;
}

const arcPoints = (c: Pt, r: number): Pt[] => Array.from({ length: 73 }, (_, i) => ({ x: c.x + r * Math.cos((i * Math.PI) / 36), y: c.y + r * Math.sin((i * Math.PI) / 36) }));

export function layoutShape(f: ShapeFigure, box: Box, lang: 'ar' | 'en'): Drawing {
  const { W, H } = unitSize(f);
  const extra = sideExtra(f, lang);
  const ml = 26 + (extra.l > 0 ? extra.l + 4 : 0);
  const mr = 26 + (extra.r > 0 ? extra.r + 4 : 0);
  const mt = 26;
  const mb = 34;
  const rw = Math.max(10, box.w - ml - mr);
  const rh = Math.max(10, box.h - mt - mb);
  const s0 = Math.min(rw / W, rh / H);

  let s = s0;
  let out: Drawing | null = null;
  for (let i = 0; i < 40; i++) {
    const ox = ml + (rw - W * s) / 2;
    const oy = mt + (rh + H * s) / 2;
    const p = plan(f, lang, s, ox, oy);
    const board = new Board(box);
    for (const l of p.lines) board.addPoly([l.a, l.b]);
    for (const m of p.marks) board.addPoly(m);
    if (p.circle) board.addPoly(arcPoints(p.circle.c, p.circle.r));

    const prims: Prim[] = [];
    for (const l of p.lines) prims.push({ t: 'line', a: { x: f1(l.a.x), y: f1(l.a.y) }, b: { x: f1(l.b.x), y: f1(l.b.y) }, tone: 'ink', ...(l.dash ? { dash: true } : {}) });
    for (const [a, c, b] of p.marks) prims.push({ t: 'path', d: `M ${f1(a.x)} ${f1(a.y)} L ${f1(c.x)} ${f1(c.y)} L ${f1(b.x)} ${f1(b.y)}`, tone: 'ink' });
    if (p.circle) {
      const { c, r } = p.circle;
      prims.push({ t: 'path', d: `M ${f1(c.x - r)} ${f1(c.y)} A ${f1(r)} ${f1(r)} 0 1 0 ${f1(c.x + r)} ${f1(c.y)} A ${f1(r)} ${f1(r)} 0 1 0 ${f1(c.x - r)} ${f1(c.y)}`, tone: 'ink' });
    }
    for (const d of p.dots) prims.push({ t: 'dot', at: { x: f1(d.x), y: f1(d.y) }, r: 3, tone: 'ink' });
    for (const l of p.labels) {
      const at = board.place(l);
      prims.push({ t: 'text', at: { x: f1(at.at.x), y: f1(at.at.y) }, s: l.s, tone: l.tone, anchor: at.anchor, ...(l.bold ? { bold: true } : {}) });
    }
    out = { w: box.w, h: box.h, prims };
    if (!board.failed || s < s0 * 0.35) break;
    s *= 0.93;
  }
  return out!;
}
