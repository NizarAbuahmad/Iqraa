/**
 * Hold the pen still at the end of a stroke and a rough line, rectangle or circle becomes a clean one.
 *
 * `recognizeShape` looks at the finished freehand points (fractions of the canvas width, the same unit
 * as `penInk.ts`) and says which shape they were aiming for, or null when they were just ink: writing,
 * a wiggle, an open curve. It never guesses at something it is not fairly sure of, because a snap that
 * turns handwriting into a box is worse than no snap. The shape it returns is then built by
 * `boardShapes.shapePoints`, so a snapped shape is a stroke like any drawn one.
 *
 * Free of react-native so `node --test` can load it.
 */
import { parsePoints } from './whiteboardModel.ts';
import type { InkPoint, ShapeKind } from './boardShapes.ts';

export type Snap = { kind: Extract<ShapeKind, 'line' | 'rect' | 'ellipse'>; a: InkPoint; b: InkPoint };

/** Fewer points than this is a tap or a flick, not a drawing. */
const MIN_POINTS = 6;
/** Shorter than this (stored units, 4% of the page width) is not worth snapping. */
const MIN_PATH = 0.04;
/** A straight stroke: at most this much longer than the chord, and bowed at most this share of it. */
const LINE_STRETCH = 1.15;
const LINE_BOW = 0.08;
/** A loop: the ends are within this share of the box's diagonal. */
const CLOSE_SHARE = 0.25;
/** The loop's length against the box's sides: a real loop is about 1.5 to 2 times (w + h); a tighter scribble or a double loop is not one. */
const LOOP_MIN = 1.3;
const LOOP_MAX = 2.6;
/** A box side below this (stored units) is a line that happened to close, not a shape. */
const MIN_SIDE = 0.03;
/** Ellipse: the mean and the worst distance of a point from the ideal curve, as a share of the radius. */
const ELLIPSE_MEAN = 0.1;
const ELLIPSE_MAX = 0.3;
/** Rectangle: the same, as a share of the shorter side, and how close each corner must be drawn to its place. */
const RECT_MEAN = 0.05;
const RECT_MAX = 0.16;
const RECT_CORNER = 0.25;

const dist = (a: InkPoint, b: InkPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** Distance from `p` to the segment a-b. */
function segDist(p: InkPoint, a: InkPoint, b: InkPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

export function recognizeShape(points: string): Snap | null {
  const pts = parsePoints(points);
  if (pts.length < MIN_POINTS) return null;
  let path = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    if (i > 0) path += dist(p, pts[i - 1]!);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  if (path < MIN_PATH) return null;
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  const chord = dist(first, last);

  // A straight line: no longer than its chord by much, and no point far from it.
  if (chord > 0.5 * diag && path <= chord * LINE_STRETCH) {
    const bow = Math.max(...pts.map(p => segDist(p, first, last)));
    if (bow <= chord * LINE_BOW) return { kind: 'line', a: first, b: last };
    return null;
  }

  // Otherwise it has to be a loop: ends meeting, a sensible length for its size, big enough on both sides.
  if (chord > diag * CLOSE_SHARE) return null;
  if (w < MIN_SIDE || h < MIN_SIDE) return null;
  if (path < LOOP_MIN * (w + h) || path > LOOP_MAX * (w + h)) return null;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = w / 2;
  const ry = h / 2;
  let eSum = 0;
  let eMax = 0;
  for (const p of pts) {
    const r = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
    const e = Math.abs(r - 1);
    eSum += e;
    eMax = Math.max(eMax, e);
  }
  const eMean = eSum / pts.length;

  const side = Math.min(w, h);
  const corners: InkPoint[] = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
  let rSum = 0;
  let rMax = 0;
  for (const p of pts) {
    const d = Math.min(p.x - minX, maxX - p.x, p.y - minY, maxY - p.y) / side;
    rSum += d;
    rMax = Math.max(rMax, d);
  }
  const rMean = rSum / pts.length;
  const cornersDrawn = corners.every(c => Math.min(...pts.map(p => dist(p, c))) <= side * RECT_CORNER);

  const asEllipse = eMean <= ELLIPSE_MEAN && eMax <= ELLIPSE_MAX;
  const asRect = rMean <= RECT_MEAN && rMax <= RECT_MAX && cornersDrawn;
  const a = { x: minX, y: minY };
  const b = { x: maxX, y: maxY };
  if (asEllipse && asRect) return eMean / ELLIPSE_MEAN <= rMean / RECT_MEAN ? { kind: 'ellipse', a, b } : { kind: 'rect', a, b };
  if (asEllipse) return { kind: 'ellipse', a, b };
  if (asRect) return { kind: 'rect', a, b };
  return null;
}
