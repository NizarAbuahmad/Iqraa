/**
 * The art room's Grades 7–8 activities (docs/superpowers/specs/2027-01-02-art-room-perspective-grades-7-8-design.md): one lesson each
 * on one-point linear perspective, Grade 7's interior (a hall) and Grade 8's exterior (a street). Hand-written from what the
 * lessons' outcomes say, using only geometry that holds in any book; a key here means "consistent with the drawing" (it is
 * computed from the lines), not "checked against the book's own exercises".
 */
import type { Point } from './figure.ts';
import { pick, row, tk, type ArtActivity } from './activityKit.ts';
import { room, street } from './perspective.ts';
import type { Ask } from './rules.ts';

const CONVERGE: Ask = { type: 'converge', value: true };
const NOT_CONVERGE: Ask = { type: 'converge', value: false };
const VP_HORIZON: Ask = { type: 'vp-on-horizon' };
const vpSide = (side: 'left' | 'centre' | 'right'): Ask => ({ type: 'vp-side', side });
const RECEDING: Ask = { type: 'receding' };

// Vanishing points: left, centre and right, high (y < 0) and low (y > 0) on the page.
const LEFT: Point = [-0.5, -0.1], CENTRE: Point = [0, -0.1], RIGHT: Point = [0.5, -0.1];
const LEFT_LOW: Point = [-0.45, 0.2], CENTRE_LOW: Point = [0.05, 0.2], RIGHT_LOW: Point = [0.45, 0.2];

export const ART_ACTIVITIES_G78: readonly ArtActivity[] = [
  // Grade 7 — «المنظور الخطي الداخلي»: a hall.
  pick(7, 7, 1, CONVERGE, room(LEFT, 'skew'), room(CENTRE), room(RIGHT, 'parallel')),
  pick(7, 7, 2, VP_HORIZON, room(LEFT, 'high'), room(RIGHT_LOW, 'high'), room(CENTRE_LOW)),
  pick(7, 7, 3, vpSide('left'), room(RIGHT_LOW), room(LEFT), room(CENTRE_LOW)),
  pick(7, 7, 4, NOT_CONVERGE, room(CENTRE_LOW), room(RIGHT), room(LEFT_LOW, 'skew')),
  pick(7, 7, 5, RECEDING,
    row(tk('square', 3, 'red'), tk('square', 3, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 1, 'red'), tk('square', 1, 'red')),
    row(tk('square', 1, 'red'), tk('square', 2, 'red'), tk('square', 3, 'red'), tk('square', 3, 'red'), tk('square', 2, 'red'), tk('square', 1, 'red')),
    row(tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'), tk('square', 2, 'red'))),
  // Grade 8 — «المنظور الخطي الخارجي»: a street.
  pick(8, 7, 1, CONVERGE, street(RIGHT_LOW), street(CENTRE_LOW, 'parallel'), street(LEFT_LOW, 'skew')),
  pick(8, 7, 2, VP_HORIZON, street(CENTRE, 'high'), street(LEFT_LOW), street(RIGHT, 'high')),
  pick(8, 7, 3, vpSide('right'), street(LEFT), street(CENTRE), street(RIGHT)),
  pick(8, 7, 4, NOT_CONVERGE, street(LEFT_LOW, 'skew'), street(RIGHT), street(CENTRE)),
  pick(8, 7, 5, RECEDING,
    row(tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green')),
    row(tk('triangle', 1, 'green'), tk('triangle', 1, 'green'), tk('triangle', 2, 'green'), tk('triangle', 2, 'green'), tk('triangle', 3, 'green'), tk('triangle', 3, 'green')),
    row(tk('triangle', 1, 'green'), tk('triangle', 3, 'green'), tk('triangle', 1, 'green'), tk('triangle', 3, 'green'), tk('triangle', 1, 'green'), tk('triangle', 3, 'green'))),
];
