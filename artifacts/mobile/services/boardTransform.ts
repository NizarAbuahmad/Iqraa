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

/** The smallest box holding all of `boxes`, or null for none. */
export function unionBox(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null;
  let { minX, minY, maxX, maxY } = boxes[0]!;
  for (const b of boxes) {
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return { minX, minY, maxX, maxY };
}

/** The box with corners at the two points, whichever way the finger dragged. */
export function boxFromPoints(ax: number, ay: number, bx: number, by: number): Box {
  return { minX: Math.min(ax, bx), minY: Math.min(ay, by), maxX: Math.max(ax, bx), maxY: Math.max(ay, by) };
}

/** Do two boxes overlap or touch? */
export function boxesIntersect(a: Box, b: Box): boolean {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

/**
 * The indices (ascending) of the strokes a rubber band touches: any stroke whose bounding box meets
 * `band`. A stroke with no points is never picked.
 */
export function strokesInBox(strokes: readonly Stroke[], band: Box): number[] {
  const out: number[] = [];
  strokes.forEach((s, i) => {
    const b = strokeBox(s);
    if (b && boxesIntersect(b, band)) out.push(i);
  });
  return out;
}

/** The union of the picked strokes' boxes (indices out of range are skipped), or null. */
export function selectionBox(strokes: readonly Stroke[], picked: readonly number[]): Box | null {
  const boxes: Box[] = [];
  for (const i of picked) {
    const b = strokes[i] ? strokeBox(strokes[i]!) : null;
    if (b) boxes.push(b);
  }
  return unionBox(boxes);
}

/** How far a duplicate sits from its original, in stored units (about 38 px on a 1280 page). */
export const DUPLICATE_OFFSET = 0.03;

const valid = (strokes: readonly Stroke[], picked: readonly number[]): number[] =>
  [...new Set(picked)].filter(i => Number.isInteger(i) && i >= 0 && i < strokes.length).sort((a, b) => a - b);

/** The list without the picked strokes. Nothing valid picked gives the same list back. */
export function removeStrokesAt(strokes: readonly Stroke[], picked: readonly number[]): Stroke[] | readonly Stroke[] {
  const at = new Set(valid(strokes, picked));
  return at.size === 0 ? strokes : strokes.filter((_, i) => !at.has(i));
}

/** The list with the picked strokes in `color`. Every one already that colour, or nothing valid picked, gives the same list back. */
export function recolorStrokesAt(strokes: readonly Stroke[], picked: readonly number[], color: string): Stroke[] | readonly Stroke[] {
  const at = new Set(valid(strokes, picked));
  if (![...at].some(i => strokes[i]!.color !== color)) return strokes;
  return strokes.map((s, i) => (at.has(i) ? { ...s, color } : s));
}

/**
 * The list with copies of the picked strokes appended on top, in their own order, nudged down and to
 * the right together (so they keep their arrangement) and kept on the page. `picked` is where the
 * copies now sit. Nothing valid picked gives the same list back.
 */
export function duplicateStrokesAt(
  strokes: readonly Stroke[],
  picked: readonly number[],
): { strokes: Stroke[] | readonly Stroke[]; picked: number[] } {
  const at = valid(strokes, picked);
  const box = selectionBox(strokes, at);
  if (at.length === 0 || !box) return { strokes, picked: [...picked] };
  // Against a page edge there may be no room to move; the copies then land on the originals, which is still a copy.
  const { dx, dy } = clampMove(box, DUPLICATE_OFFSET, DUPLICATE_OFFSET);
  const copies = at.map(i => moveStroke(strokes[i]!, dx, dy));
  return { strokes: [...strokes, ...copies], picked: copies.map((_, k) => strokes.length + k) };
}
