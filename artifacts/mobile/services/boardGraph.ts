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
import { curveSegments, parseCurveInput, verticalLine } from './mathGraph.ts';
import type { Viewport } from './mathViewport.ts';
import { BOARD_STEP, CANVAS_H, CANVAS_W, type Stroke } from './whiteboardModel.ts';

export type BoardGraphFailure = MathFailure | 'implicit-unsupported' | 'bad-vertical' | 'nothing-visible';

export type BoardGraphResult = { ok: true; strokes: Stroke[] } | { ok: false; reason: BoardGraphFailure };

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

/**
 * What the teacher typed (`y = x^2 - 4`, `f(x) = sin x`, `x^2`, `x = 3`) as strokes on the page.
 * Angles are radians here: over a 32-unit-wide page `sin x` in degrees would be a flat line.
 * Input the grapher refuses is refused by the same reason, and a curve with nothing on the page
 * (`y = 100`) is `nothing-visible` rather than an empty success.
 */
export function graphStrokes(src: string, pen: { color: string; width: number }): BoardGraphResult {
  const input = parseCurveInput(src);
  if (!input.ok) return { ok: false, reason: input.reason };
  const vp = pageViewport();
  let lines: Pt[][];
  if (input.kind === 'vertical') {
    lines = clipToPage(verticalLine(input.x, vp));
  } else {
    const c = compile(input.expr, { angle: 'rad' });
    if (!c.ok) return { ok: false, reason: c.reason };
    lines = curveSegments(c.f, vp).flatMap(clipToPage);
  }
  if (lines.length === 0) return { ok: false, reason: 'nothing-visible' };
  return { ok: true, strokes: lines.map(l => toStroke(l, pen.color, pen.width)) };
}
