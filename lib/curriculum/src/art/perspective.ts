/**
 * Builders for one-point perspective drawings, correct and deliberately faulty. Every wrong drawing is wrong in one named way
 * and by a visible margin (`artPerspective.test.ts` pins the margin), and the answer to any question about it is computed from
 * the lines (`rules.ts`), never from the fault name.
 */
import type { Figure, Point, Seg } from './figure.ts';

/** `skew`: one edge aimed at another point. `parallel`: an oblique box, every receding edge in one direction. `high`: the lines meet, but not on the horizon. */
export type PerspFault = 'skew' | 'parallel' | 'high';

/** How far along its line to the vanishing point each edge is drawn. */
const REACH = 0.62;
/** The first edge of a `skew` drawing turns this far about its start. */
const SKEW = (25 * Math.PI) / 180;
/** The direction every edge takes in a `parallel` drawing, and how much the frame shrinks to leave room for it. */
const OBLIQUE: Point = [0.3, -0.25];
const SHRINK = 0.7;

const toward = (from: Point, to: Point, t: number): Point => [from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1])];
const rotated = (from: Point, to: Point, a: number, t: number): Point => {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const c = Math.cos(a), s = Math.sin(a);
  return [from[0] + t * (dx * c - dy * s), from[1] + t * (dx * s + dy * c)];
};

function build(corners: readonly Point[], outlineOf: (ends: readonly Point[], starts: readonly Point[]) => Seg[], vp: Point, fault?: PerspFault): Figure {
  const start = fault === 'parallel' ? corners.map((c): Point => [c[0] * SHRINK, c[1] * SHRINK]) : corners;
  const ends = start.map((c, i): Point => {
    if (fault === 'parallel') return [c[0] + OBLIQUE[0], c[1] + OBLIQUE[1]];
    if (fault === 'skew' && i === 0) return rotated(c, vp, SKEW, REACH);
    return toward(c, vp, REACH);
  });
  const horizon = fault === 'high' ? (vp[1] <= 0 ? vp[1] + 0.5 : vp[1] - 0.5) : vp[1];
  return { kind: 'persp', horizon, vp, edges: start.map((c, i): Seg => [c, ends[i]!]), outline: outlineOf(ends, start) };
}

/** An interior seen from the front: four corners of the near opening run back to the back wall. Corners: top-left, top-right, bottom-left, bottom-right. */
export function room(vp: Point, fault?: PerspFault): Figure {
  return build(
    [[-0.95, -0.9], [0.95, -0.9], [-0.95, 0.9], [0.95, 0.9]],
    (e) => [[e[0]!, e[1]!], [e[1]!, e[3]!], [e[3]!, e[2]!], [e[2]!, e[0]!]],
    vp, fault,
  );
}

/** An exterior, a street between two rows of buildings: the roof lines and the kerbs run away; each side is a building whose near and far edges are drawn. Corners: left roof, right roof, left kerb, right kerb. */
export function street(vp: Point, fault?: PerspFault): Figure {
  return build(
    [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.9], [0.95, 0.9]],
    (e, s) => [[e[0]!, e[2]!], [e[1]!, e[3]!], [s[0]!, s[2]!], [s[1]!, s[3]!]],
    vp, fault,
  );
}
