/**
 * An early-grade figure (number line, ten frame, hundred chart, fact triangle)
 * in PowerPoint: native lines, boxes, ellipses, freeform arcs and one text box
 * per label, so a teacher can nudge a number or recolour a jump. The geometry is
 * `layoutEarly` in lib/figure, the same primitives the app and the HTML export
 * paint; this only maps them onto an inch box.
 *
 * Kept apart from `exportPptx.ts` (which imports react-native and expo) so the
 * bare `node --test` runner can check it with a fake slide.
 *
 * The view is a parameter, never a default that can leak: the question view
 * leaves the child's blank empty, the answer view fills it in.
 */
import { earlySize, layoutEarly, type EarlyFigure, type FigureMode, type Prim, type Role } from '@workspace/figure';

export interface PptxFigureSlideLike {
  addShape(type: string, o: Record<string, unknown>): unknown;
  addText(text: string, o: Record<string, unknown>): unknown;
}

/** Hex without '#', as pptxgenjs wants it. Same roles as the SVG painter. */
const HEX: Record<Role, string> = {
  ink: '111827', muted: '6B7280', grid: 'D1D5DB', accent: '2563EB', answer: '15803D',
  tint: 'DBEAFE', dot: '2563EB', added: 'DC2626', empty: 'F9FAFB',
};
const hex = (r: Role | undefined) => (r ? HEX[r] : undefined);

type Pt = { x: number; y: number; q?: { x1: number; y1: number } };

/** `M x y L x y Q cx cy x y Z` — the only commands `layoutEarly` writes. */
export function parsePath(d: string): { pts: Pt[]; closed: boolean } {
  const tok = d.trim().split(/\s+/);
  const pts: Pt[] = [];
  let closed = false;
  for (let i = 0; i < tok.length;) {
    const c = tok[i]!;
    if (c === 'M' || c === 'L') {
      pts.push({ x: Number(tok[i + 1]), y: Number(tok[i + 2]) });
      i += 3;
    } else if (c === 'Q') {
      pts.push({ x: Number(tok[i + 3]), y: Number(tok[i + 4]), q: { x1: Number(tok[i + 1]), y1: Number(tok[i + 2]) } });
      i += 5;
    } else if (c === 'Z') {
      closed = true;
      i += 1;
    } else {
      i += 1;
    }
  }
  return { pts: pts.filter(p => Number.isFinite(p.x) && Number.isFinite(p.y)), closed };
}

export interface PptxFigureOpts {
  /** Top-left of the box on the slide, in inches. */
  x: number;
  y: number;
  /** The box the figure must fit in, in inches; it is scaled uniformly and centred. */
  w: number;
  h: number;
  mode: FigureMode;
  lang: 'ar' | 'en';
  font: string;
}

/** The drawn size in inches, for a caller that wants to stack things under it. */
export function earlyFigureInches(figure: EarlyFigure, box: { w: number; h: number }): { w: number; h: number; scale: number } {
  const px = earlySize(figure, 420);
  const scale = Math.min(box.w / px.w, box.h / px.h);
  return { w: px.w * scale, h: px.h * scale, scale };
}

export function drawPptxEarlyFigure(s: PptxFigureSlideLike, figure: EarlyFigure, o: PptxFigureOpts): void {
  const px = earlySize(figure, 420);
  const k = Math.min(o.w / px.w, o.h / px.h);
  const ox = o.x + (o.w - px.w * k) / 2;
  const oy = o.y + (o.h - px.h * k) / 2;
  const X = (v: number) => ox + v * k;
  const Y = (v: number) => oy + v * k;
  // A pixel stroke of 1.5 is about 1.1pt at the scale of a 4.5in-wide figure.
  const strokeW = Math.max(0.75, 1.5 * k * 72);
  const pt = (size: number) => Math.max(8, Math.round(size * k * 72));
  const prims: Prim[] = layoutEarly(figure, px, o.mode, o.lang);

  for (const p of prims) {
    if (p.t === 'line') {
      s.addShape('line', {
        x: X(Math.min(p.x1, p.x2)), y: Y(Math.min(p.y1, p.y2)),
        w: Math.abs(p.x2 - p.x1) * k, h: Math.abs(p.y2 - p.y1) * k,
        flipH: p.x2 < p.x1, flipV: p.y2 < p.y1,
        line: { color: hex(p.role), width: strokeW },
      });
    } else if (p.t === 'rect') {
      s.addShape('rect', {
        x: X(p.x), y: Y(p.y), w: p.w * k, h: p.h * k,
        ...(p.fill ? { fill: { color: hex(p.fill) } } : {}),
        line: p.stroke
          ? { color: hex(p.stroke), width: strokeW, ...(p.dashed ? { dashType: 'dash' } : {}) }
          : { type: 'none' },
      });
    } else if (p.t === 'circle') {
      s.addShape('ellipse', {
        x: X(p.cx - p.r), y: Y(p.cy - p.r), w: 2 * p.r * k, h: 2 * p.r * k,
        ...(p.fill ? { fill: { color: hex(p.fill) } } : {}),
        line: p.stroke ? { color: hex(p.stroke), width: strokeW } : { type: 'none' },
      });
    } else if (p.t === 'path') {
      const { pts, closed } = parsePath(p.d);
      if (pts.length < 2) continue;
      // The shape's box must contain every point, a Bézier control point included.
      const xs = pts.flatMap(q => (q.q ? [q.x, q.q.x1] : [q.x]));
      const ys = pts.flatMap(q => (q.q ? [q.y, q.q.y1] : [q.y]));
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      const w = Math.max(0.001, (Math.max(...xs) - minX) * k);
      const h = Math.max(0.001, (Math.max(...ys) - minY) * k);
      const rel = (v: number, min: number) => (v - min) * k;
      const points: Record<string, unknown>[] = pts.map((q, i) => {
        const base = { x: rel(q.x, minX), y: rel(q.y, minY) };
        if (i === 0) return { ...base, moveTo: true };
        return q.q ? { ...base, curve: { type: 'quadratic', x1: rel(q.q.x1, minX), y1: rel(q.q.y1, minY) } } : base;
      });
      if (closed) points.push({ close: true });
      s.addShape('custGeom', {
        x: ox + minX * k, y: oy + minY * k, w, h, points,
        ...(p.fill ? { fill: { color: hex(p.fill) } } : {}),
        line: p.stroke ? { color: hex(p.stroke), width: strokeW } : { type: 'none' },
      });
    } else {
      const size = pt(p.size);
      // The box is centred on the label's anchor x, wide enough for a three-digit number.
      const bw = Math.max(0.5, p.s.length * p.size * 0.7 * k);
      const bh = p.size * 1.5 * k;
      const cx = X(p.x) + (p.anchor === 'start' ? bw / 2 : p.anchor === 'end' ? -bw / 2 : 0);
      s.addText(p.s, {
        x: cx - bw / 2, y: Y(p.y) - bh * 0.78, w: bw, h: bh,
        align: 'center', valign: 'middle', margin: 0, wrap: false,
        fontSize: size, bold: true, color: hex(p.role), fontFace: o.font,
        // digits and + − × only: left-to-right, or «+٣» prints «٣+».
        rtlMode: false,
      });
    }
  }
}
