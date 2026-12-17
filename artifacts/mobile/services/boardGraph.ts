/**
 * An equation drawn on the whiteboard page, as ordinary ink.
 *
 * The page's axes background (`axesGeometry`, one grid square per unit) is the coordinate system:
 * `pageViewport` maps it onto the Math Corner grapher's `Viewport`, the grapher's own parser and
 * sampler do the work, and each visible piece of the curve becomes a `Stroke` in the stored unit
 * (fractions of the canvas width, y included). So undo, the eraser, the select tool, the saved
 * file, the PDF and a shared board need no change and no file version moves.
 *
 * Free of react-native so `node --test` can load it.
 */
import { compile, type MathFailure } from './mathExpr.ts';
import { curveSegments, findExtrema, findRoots, parseCurveInput, verticalLine } from './mathGraph.ts';
import { bounds, toPx, type Viewport } from './mathViewport.ts';
import { BOARD_STEP, CANVAS_H, CANVAS_W, localizeDigits, makeText, textExtent, type Stroke, type TextItem } from './whiteboardModel.ts';

export type BoardGraphFailure = MathFailure | 'implicit-unsupported' | 'bad-vertical' | 'nothing-visible';

/** `texts` is empty unless the key points were asked for. */
export type BoardGraphResult = { ok: true; strokes: Stroke[]; texts: TextItem[] } | { ok: false; reason: BoardGraphFailure };

type Pt = { x: number; y: number };

/** The page as a grapher viewport: one unit per grid square, the origin where the axes cross. */
export function pageViewport(): Viewport {
  const cxPx = Math.round(CANVAS_W / 2 / BOARD_STEP) * BOARD_STEP;
  const cyPx = Math.round(CANVAS_H / 2 / BOARD_STEP) * BOARD_STEP;
  return {
    cx: (CANVAS_W / 2 - cxPx) / BOARD_STEP,
    cy: (cyPx - CANVAS_H / 2) / BOARD_STEP,
    sx: BOARD_STEP,
    sy: BOARD_STEP,
    w: CANVAS_W,
    h: CANVAS_H,
  };
}

const inside = (p: Pt) => p.x >= 0 && p.x <= CANVAS_W && p.y >= 0 && p.y <= CANVAS_H;

/** Where the segment a→b meets the page edge, given that `a` is inside and `b` is not. */
function exit(a: Pt, b: Pt): Pt {
  let t = 1;
  const limit = (from: number, to: number, lo: number, hi: number) => {
    if (to > hi) t = Math.min(t, (hi - from) / (to - from));
    else if (to < lo) t = Math.min(t, (lo - from) / (to - from));
  };
  limit(a.x, b.x, 0, CANVAS_W);
  limit(a.y, b.y, 0, CANVAS_H);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** The pieces of a pixel polyline that lie on the page, cut at the edge. */
function clipToPage(line: Pt[]): Pt[][] {
  const out: Pt[][] = [];
  let run: Pt[] = [];
  const flush = () => {
    if (run.length >= 2) out.push(run);
    run = [];
  };
  for (let i = 0; i < line.length; i++) {
    const p = line[i]!;
    if (inside(p)) {
      if (run.length === 0 && i > 0) run.push(exit(p, line[i - 1]!));
      run.push(p);
    } else if (run.length > 0) {
      run.push(exit(run[run.length - 1]!, p));
      flush();
    }
  }
  flush();
  return out;
}

const round = (n: number) => Number(n.toFixed(5));

const toStroke = (line: Pt[], color: string, width: number): Stroke => ({
  color,
  width,
  points: line.map(p => `${round(p.x / CANVAS_W)},${round(p.y / CANVAS_W)}`).join(' '),
});

/** A dot's radius and the label's font size, in canvas pixels / units. */
const DOT_RADIUS = 5;
const LABEL_SIZE = 28;

const fmt = (n: number): string => {
  const r = Number(n.toFixed(2));
  return String(r === 0 ? 0 : r);
};

type Rect = { x: number; y: number; w: number; h: number };

/** How many of `pts` lie within `pad` of the rectangle. */
const hits = (r: Rect, pts: readonly Pt[], pad: number): number =>
  pts.reduce((n, p) => (p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad ? n + 1 : n), 0);

/** The line's points with extra ones between, no further than `step` apart, so a rectangle cannot slip between two samples. */
function densify(lines: readonly Pt[][], step: number): Pt[] {
  const out: Pt[] = [];
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const a = line[i]!;
      out.push(a);
      const b = line[i + 1];
      if (!b) continue;
      const n = Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / step);
      for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / (n + 1), y: a.y + ((b.y - a.y) * k) / (n + 1) });
    }
  }
  return out;
}

/**
 * Where a label (width `w`, height `h`) goes beside its dot at `at`: the first of sixteen places around the
 * dot (eight close, eight further out), nearest first, that stays on the page and touches no curve, no other dot and no label already
 * placed. When every place is blocked, the one with the fewest curve points under it.
 */
export function placeLabel(at: Pt, w: number, h: number, curve: readonly Pt[], others: readonly Pt[], placed: readonly Rect[]): Rect {
  // Eight places around the dot, nearest first; then the same eight twice as far out (still next to its dot).
  const raw: Pt[] = [];
  for (const gap of [DOT_RADIUS + 6, 2.6 * (DOT_RADIUS + 6)]) {
    raw.push(
      { x: at.x + gap, y: at.y - gap - h },
      { x: at.x - gap - w, y: at.y - gap - h },
      { x: at.x + gap, y: at.y + gap },
      { x: at.x - gap - w, y: at.y + gap },
      { x: at.x - w / 2, y: at.y - gap - h },
      { x: at.x - w / 2, y: at.y + gap },
      { x: at.x + gap, y: at.y - h / 2 },
      { x: at.x - gap - w, y: at.y - h / 2 },
    );
  }
  const clamp = (n: number, hi: number) => Math.min(Math.max(n, 0), Math.max(0, hi));
  const rects = raw.map<Rect>(p => ({ x: clamp(p.x, CANVAS_W - w), y: clamp(p.y, CANVAS_H - h), w, h }));
  const cost = (r: Rect): number =>
    hits(r, curve, 3) +
    // A clamp that pushed the label onto its own dot or another is as bad as a curve under it.
    hits(r, [at, ...others], 2) * 50 +
    placed.filter(q => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h).length * 50;
  let best = rects[0]!;
  let bestCost = cost(best);
  for (const r of rects.slice(1)) {
    if (bestCost === 0) break;
    const c = cost(r);
    if (c < bestCost) {
      best = r;
      bestCost = c;
    }
  }
  return best;
}

/**
 * «(−2, 0)» as the board writes it: Latin digits, and in Arabic the digits, decimal mark and comma the axes
 * beside it use («(-٢، ٠)»). A minus stays the ASCII one the axes print. The label has no letters, so it
 * reads left to right in either language and its digits do not reorder.
 */
export function pointLabel(x: number, y: number, lang?: string): string {
  const plain = `(${fmt(x)}, ${fmt(y)})`;
  return lang === 'ar' ? localizeDigits(plain, 'ar').replace(/\./g, '٫').replace(/, /g, '، ') : plain;
}

const dot = (c: Pt, color: string, width: number): Stroke =>
  toStroke(
    Array.from({ length: 9 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return { x: c.x + DOT_RADIUS * Math.cos(a), y: c.y + DOT_RADIUS * Math.sin(a) };
    }),
    color,
    width,
  );

/**
 * The points worth marking on y = f(x): where it meets the x-axis, where it meets the y-axis, and its
 * turning points, each only if it is on the page. Two that land within a dot of each other (the vertex of
 * x² − 4 is also its y-intercept) are one. Labels use Latin digits, like the maths they are copied from.
 */
function keyPoints(f: (x: number) => number, vp: Viewport): { x: number; y: number; px: Pt }[] {
  const b = bounds(vp);
  const found: { x: number; y: number }[] = [];
  for (const x of findRoots(f, b.xMin, b.xMax)) found.push({ x, y: 0 });
  const y0 = f(0);
  if (Number.isFinite(y0)) found.push({ x: 0, y: y0 });
  for (const e of findExtrema(f, b.xMin, b.xMax)) found.push({ x: e.x, y: e.y });
  const out: { x: number; y: number; px: Pt }[] = [];
  for (const p of found) {
    const px = toPx(vp, p.x, p.y);
    if (!inside(px)) continue;
    if (out.some(o => Math.hypot(o.px.x - px.x, o.px.y - px.y) < 2 * DOT_RADIUS)) continue;
    out.push({ ...p, px });
  }
  return out;
}

/**
 * What the teacher typed (`y = x^2 - 4`, `f(x) = sin x`, `x^2`, `x = 3`) as strokes on the page.
 * Angles are radians here: over a 32-unit-wide page `sin x` in degrees would be a flat line.
 * Input the grapher refuses is refused by the same reason, and a curve with nothing on the page
 * (`y = 100`) is `nothing-visible` rather than an empty success.
 */
export function graphStrokes(src: string, pen: { color: string; width: number }, opts: { mark?: boolean; lang?: string } = {}): BoardGraphResult {
  const input = parseCurveInput(src);
  if (!input.ok) return { ok: false, reason: input.reason };
  const vp = pageViewport();
  let lines: Pt[][];
  let fn: ((x: number) => number) | null = null;
  if (input.kind === 'vertical') {
    lines = clipToPage(verticalLine(input.x, vp));
  } else {
    const c = compile(input.expr, { angle: 'rad' });
    if (!c.ok) return { ok: false, reason: c.reason };
    fn = c.f;
    lines = curveSegments(c.f, vp).flatMap(clipToPage);
  }
  if (lines.length === 0) return { ok: false, reason: 'nothing-visible' };
  const strokes = lines.map(l => toStroke(l, pen.color, pen.width));
  const texts: TextItem[] = [];
  if (opts.mark && fn) {
    const points = keyPoints(fn, vp);
    const curve = densify(lines, 4);
    const placed: Rect[] = [];
    for (const p of points) {
      strokes.push(dot(p.px, pen.color, pen.width));
      const t = makeText(0, 0, pointLabel(p.x, p.y, opts.lang), pen.color, LABEL_SIZE);
      if (!t) continue;
      const e = textExtent(t);
      const at = placeLabel(p.px, e.maxX - e.minX, e.maxY - e.minY, curve, points.filter(q => q !== p).map(q => q.px), placed);
      placed.push(at);
      texts.push({ ...t, x: Math.round(at.x * 10) / 10, y: Math.round(at.y * 10) / 10 });
    }
  }
  return { ok: true, strokes, texts };
}
