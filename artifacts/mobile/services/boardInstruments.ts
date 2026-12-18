/**
 * Ruler and protractor for the whiteboard: two overlays a teacher moves around the page, plus the maths
 * that lets a pen stroke follow the ruler's edge.
 *
 * They are NOT ink. They are never saved, exported or shared: they sit on the board like the real thing
 * on a real board, and the strokes drawn against them are ordinary strokes. Positions are in the strokes'
 * unit (fractions of the canvas width, the page 1 wide and `PAGE_H` tall), angles in radians in screen
 * space (0 along +x, growing clockwise because y points down).
 *
 * Free of react-native so `node --test` can load it.
 */
import { PAGE_H } from './boardTransform.ts';

export type Pt = { x: number; y: number };

/** A ruler: centre, angle of its long axis, and length. */
export type Ruler = { x: number; y: number; angle: number; len: number };
/** A protractor: the middle of its base line, the angle of that base, and its radius. The arc sits on the "up" side of the base. */
export type Protractor = { x: number; y: number; angle: number; r: number };
export type Instruments = { ruler: Ruler | null; protractor: Protractor | null };
export const NO_INSTRUMENTS: Instruments = { ruler: null, protractor: null };

/** The ruler's breadth, and the range its length can be stretched to (stored units). */
export const RULER_THICK = 0.07;
export const RULER_LEN = 0.5;
export const RULER_MIN = 0.2;
export const RULER_MAX = 0.95;
export const PROTRACTOR_R = 0.18;
export const PROTRACTOR_MIN = 0.08;
export const PROTRACTOR_MAX = 0.45;
/** A rotation within this many radians of a multiple of 15 degrees lands on it, so level and plumb are easy. */
export const ANGLE_SNAP = (3 * Math.PI) / 180;
const ANGLE_STEP = Math.PI / 12;

export const defaultRuler = (): Ruler => ({ x: 0.5, y: PAGE_H / 2, angle: 0, len: RULER_LEN });
export const defaultProtractor = (): Protractor => ({ x: 0.5, y: PAGE_H * 0.7, angle: 0, r: PROTRACTOR_R });

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** `angle` pulled onto the nearest multiple of 15 degrees when it is within `ANGLE_SNAP` of one. */
export function snapAngle(angle: number): number {
  const nearest = Math.round(angle / ANGLE_STEP) * ANGLE_STEP;
  return Math.abs(angle - nearest) <= ANGLE_SNAP ? nearest : angle;
}

/** The ruler's two ends on its centre line. */
export function rulerEnds(r: Ruler): { a: Pt; b: Pt } {
  const dx = Math.cos(r.angle) * (r.len / 2);
  const dy = Math.sin(r.angle) * (r.len / 2);
  return { a: { x: r.x - dx, y: r.y - dy }, b: { x: r.x + dx, y: r.y + dy } };
}

/** The ruler's drawing edge: its long side on the "up" side, the one a pen runs along. */
export function rulerEdge(r: Ruler): { a: Pt; b: Pt } {
  const { a, b } = rulerEnds(r);
  const ux = Math.sin(r.angle) * (RULER_THICK / 2);
  const uy = -Math.cos(r.angle) * (RULER_THICK / 2);
  return { a: { x: a.x + ux, y: a.y + uy }, b: { x: b.x + ux, y: b.y + uy } };
}

/** The ruler's four corners, in order, for drawing its body. */
export function rulerCorners(r: Ruler): Pt[] {
  const { a, b } = rulerEnds(r);
  const ux = Math.sin(r.angle) * (RULER_THICK / 2);
  const uy = -Math.cos(r.angle) * (RULER_THICK / 2);
  return [
    { x: a.x + ux, y: a.y + uy },
    { x: b.x + ux, y: b.y + uy },
    { x: b.x - ux, y: b.y - uy },
    { x: a.x - ux, y: a.y - uy },
  ];
}

/** The point on the ruler's edge nearest `p`, held between the edge's two ends. */
export function projectOnEdge(r: Ruler, p: Pt): Pt {
  const { a, b } = rulerEdge(r);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
  return { x: a.x + t * dx, y: a.y + t * dy };
}

/** Is `p` within `reach` of the ruler's drawing edge? Only a stroke that starts there is held to the ruler. */
export function nearEdge(r: Ruler, p: Pt, reach: number): boolean {
  return dist(p, projectOnEdge(r, p)) <= reach;
}

/** A point on the protractor's arc, `deg` degrees from the base's +direction, at `frac` of the radius. */
export function protractorPoint(p: Protractor, deg: number, frac = 1): Pt {
  const rad = (deg * Math.PI) / 180;
  const along = Math.cos(rad) * p.r * frac;
  const up = Math.sin(rad) * p.r * frac;
  return {
    x: p.x + Math.cos(p.angle) * along + Math.sin(p.angle) * up,
    y: p.y + Math.sin(p.angle) * along - Math.cos(p.angle) * up,
  };
}

/** The handles a finger can take hold of: each instrument's middle moves it, its end turns and stretches it. */
export type Grip = 'ruler-move' | 'ruler-end' | 'protractor-move' | 'protractor-end';

/** Where each grip is drawn. */
export function gripPoint(i: Instruments, grip: Grip): Pt | null {
  if (grip === 'ruler-move') return i.ruler ? { x: i.ruler.x, y: i.ruler.y } : null;
  if (grip === 'ruler-end') return i.ruler ? rulerEnds(i.ruler).b : null;
  if (grip === 'protractor-move') return i.protractor ? { x: i.protractor.x, y: i.protractor.y } : null;
  return i.protractor ? protractorPoint(i.protractor, 0) : null;
}

const GRIPS: readonly Grip[] = ['ruler-end', 'protractor-end', 'ruler-move', 'protractor-move'];

/** The grip under `p` within `reach` (the ends win over the middles, so a short instrument can still be turned). */
export function gripAt(i: Instruments, p: Pt, reach: number): Grip | null {
  let best: { grip: Grip; d: number } | null = null;
  for (const grip of GRIPS) {
    const g = gripPoint(i, grip);
    if (!g) continue;
    const d = dist(g, p);
    if (d <= reach && (!best || d < best.d)) best = { grip, d };
  }
  return best ? best.grip : null;
}

/**
 * The instruments after a grip taken at `from` is dragged to `to`. A middle grip moves the instrument
 * (its centre stays on the page); an end grip points the instrument at `to` and sets its size by the
 * distance from its centre, turning in 15-degree steps near level and plumb.
 */
export function dragGrip(i: Instruments, grip: Grip, from: Pt, to: Pt): Instruments {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (grip === 'ruler-move' && i.ruler) {
    return { ...i, ruler: { ...i.ruler, x: clamp(i.ruler.x + dx, 0, 1), y: clamp(i.ruler.y + dy, 0, PAGE_H) } };
  }
  if (grip === 'protractor-move' && i.protractor) {
    return { ...i, protractor: { ...i.protractor, x: clamp(i.protractor.x + dx, 0, 1), y: clamp(i.protractor.y + dy, 0, PAGE_H) } };
  }
  if (grip === 'ruler-end' && i.ruler) {
    const angle = snapAngle(Math.atan2(to.y - i.ruler.y, to.x - i.ruler.x));
    const len = clamp(2 * dist(to, i.ruler), RULER_MIN, RULER_MAX);
    return { ...i, ruler: { ...i.ruler, angle, len } };
  }
  if (grip === 'protractor-end' && i.protractor) {
    const angle = snapAngle(Math.atan2(to.y - i.protractor.y, to.x - i.protractor.x));
    const r = clamp(dist(to, i.protractor), PROTRACTOR_MIN, PROTRACTOR_MAX);
    return { ...i, protractor: { ...i.protractor, angle, r } };
  }
  return i;
}
