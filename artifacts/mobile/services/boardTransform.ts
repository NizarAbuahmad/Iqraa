/**
 * Moving and resizing drawn ink on the whiteboard.
 *
 * A stroke (pen ink or a shape) is a polyline in fractions of the canvas WIDTH, y included
 * (`services/penInk.ts`), so the page is 1 wide and `PAGE_H` tall in these units. Moving or
 * resizing returns a new stroke in the same format: undo, the eraser, the saved file, the PDF
 * and a shared board need no change, and no file version is bumped.
 *
 * Free of react-native so `node --test` can load it.
 */
import { CANVAS_H, CANVAS_W, parsePoints, strokeHit, type Stroke } from './whiteboardModel.ts';

/** The page's height in stored units (its width is 1). */
export const PAGE_H = CANVAS_H / CANVAS_W;

/** The smallest a selection can be resized to, per side, in stored units (about 26 px on a 1280 page). */
export const MIN_BOX = 0.02;

export type Box = { minX: number; minY: number; maxX: number; maxY: number };
export type Handle = 'nw' | 'ne' | 'sw' | 'se';

const round = (n: number) => Number(n.toFixed(5));

const withPoints = (stroke: Stroke, points: { x: number; y: number }[]): Stroke => ({
  ...stroke,
  points: points.map(p => `${round(p.x)},${round(p.y)}`).join(' '),
});

/** The bounding box of a stroke's points, or null for a stroke with none. */
export function strokeBox(stroke: Stroke): Box | null {
  const pts = parsePoints(stroke.points);
  if (pts.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX: round(minX), minY: round(minY), maxX: round(maxX), maxY: round(maxY) };
}

/** The topmost stroke under (x, y), or -1. Strokes later in the list are drawn over earlier ones. */
export function hitStrokeIndex(strokes: readonly Stroke[], x: number, y: number, radius: number, unit = 1): number {
  for (let i = strokes.length - 1; i >= 0; i--) {
    if (strokeHit(strokes[i]!, x, y, radius, unit)) return i;
  }
  return -1;
}

/** The stroke shifted by (dx, dy). */
export function moveStroke(stroke: Stroke, dx: number, dy: number): Stroke {
  return withPoints(stroke, parsePoints(stroke.points).map(p => ({ x: p.x + dx, y: p.y + dy })));
}

/**
 * The stroke with `from` (its current box) stretched onto `to`. A side of `from` with no extent
 * (a straight vertical or horizontal line) stays flat, at the new box's near edge.
 */
export function scaleStroke(stroke: Stroke, from: Box, to: Box): Stroke {
  const fw = from.maxX - from.minX;
  const fh = from.maxY - from.minY;
  const tw = to.maxX - to.minX;
  const th = to.maxY - to.minY;
  return withPoints(
    stroke,
    parsePoints(stroke.points).map(p => ({
      x: fw > 0 ? to.minX + ((p.x - from.minX) / fw) * tw : to.minX,
      y: fh > 0 ? to.minY + ((p.y - from.minY) / fh) * th : to.minY,
    })),
  );
}

/**
 * `box` with its `handle` corner dragged to (x, y) and the opposite corner held still. The corner
 * cannot cross the fixed one (no mirror image) or come closer than `MIN_BOX`.
 */
export function resizeBox(box: Box, handle: Handle, x: number, y: number): Box {
  const west = handle === 'nw' || handle === 'sw';
  const north = handle === 'nw' || handle === 'ne';
  let { minX, minY, maxX, maxY } = box;
  if (west) minX = Math.min(x, maxX - MIN_BOX);
  else maxX = Math.max(x, minX + MIN_BOX);
  if (north) minY = Math.min(y, maxY - MIN_BOX);
  else maxY = Math.max(y, minY + MIN_BOX);
  return { minX: round(minX), minY: round(minY), maxX: round(maxX), maxY: round(maxY) };
}

/**
 * (dx, dy) limited so `box` stays on the page. A box already wider or taller than the page, or
 * already partly off it, is only stopped from going further off, never snapped back.
 */
export function clampMove(box: Box, dx: number, dy: number): { dx: number; dy: number } {
  const axis = (d: number, min: number, max: number, size: number) => {
    const lo = Math.min(-min, 0); // furthest it may go toward 0 (none, if it is already past it)
    const hi = Math.max(size - max, 0); // furthest it may go toward `size`
    return Math.min(Math.max(d, lo), hi);
  };
  return {
    dx: round(axis(dx, box.minX, box.maxX, 1)),
    dy: round(axis(dy, box.minY, box.maxY, PAGE_H)),
  };
}

/** The corner of `box` within `reach` of (x, y), or null. The nearest wins when two are in reach. */
export function handleAt(box: Box, x: number, y: number, reach: number): Handle | null {
  const corners: [Handle, number, number][] = [
    ['nw', box.minX, box.minY],
    ['ne', box.maxX, box.minY],
    ['sw', box.minX, box.maxY],
    ['se', box.maxX, box.maxY],
  ];
  let best: Handle | null = null;
  let bestD = reach;
  for (const [h, cx, cy] of corners) {
    const d = Math.hypot(x - cx, y - cy);
    if (d <= bestD) {
      best = h;
      bestD = d;
    }
  }
  return best;
}

/** How far a duplicate sits from its original, in stored units (about 38 px on a 1280 page). */
export const DUPLICATE_OFFSET = 0.03;

/** The list without the stroke at `index`. A bad index gives the same list back. */
export function removeStrokeAt(strokes: readonly Stroke[], index: number): Stroke[] | readonly Stroke[] {
  if (!Number.isInteger(index) || index < 0 || index >= strokes.length) return strokes;
  return strokes.filter((_, i) => i !== index);
}

/** The list with the stroke at `index` in `color`. Already that colour, or a bad index, gives the same list back. */
export function recolorStrokeAt(strokes: readonly Stroke[], index: number, color: string): Stroke[] | readonly Stroke[] {
  const s = strokes[index];
  if (!s || s.color === color) return strokes;
  return strokes.map((x, i) => (i === index ? { ...x, color } : x));
}

/**
 * The list with a copy of the stroke at `index` appended on top, nudged down and to the right so it
 * can be told from the original, and kept on the page. A bad index gives the same list back.
 */
export function duplicateStrokeAt(strokes: readonly Stroke[], index: number): Stroke[] | readonly Stroke[] {
  const s = strokes[index];
  const box = s ? strokeBox(s) : null;
  if (!s || !box) return strokes;
  const { dx, dy } = clampMove(box, DUPLICATE_OFFSET, DUPLICATE_OFFSET);
  // Against a page edge there may be no room to move; the copy then lands on the original, which is still a copy.
  return [...strokes, moveStroke(s, dx, dy)];
}
