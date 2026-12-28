/**
 * The art room's Grades 4–5 activities (docs/superpowers/specs/2026-12-28-art-room-grades-4-5-design.md): the drawable design-element
 * lessons of unit 1. Hand-written from what each lesson's learning outcomes say, using only facts that hold everywhere; a key here
 * means "consistent with the figure", not "checked against the book's own exercises".
 */
import type { ColourName, Tone } from './colours.ts';
import type { Figure, Side, Token } from './figure.ts';
import { NEAR, pick, row, scene, tk, type ArtActivity } from './activityKit.ts';
import type { Ask } from './rules.ts';

// Asks, named once.
const RADIAL: Ask = { type: 'radial', value: true };
const NOT_RADIAL: Ask = { type: 'radial', value: false };
const radialCount = (n: number): Ask => ({ type: 'radial-count', n });
const DEPTH: Ask = { type: 'depth' };
const RECEDING: Ask = { type: 'receding' };
const MONO: Ask = { type: 'monochrome', value: true };
const NOT_MONO: Ask = { type: 'monochrome', value: false };
const SHADOW_SIDE: Ask = { type: 'shadow-side' };
const DOMINANT: Ask = { type: 'dominant', value: true };
const NO_DOMINANT: Ask = { type: 'dominant', value: false };

// Figures, named once.
const evenAngles = (n: number): number[] => Array.from({ length: n }, (_, i) => (360 / n) * i);
const radial = (token: Token, ...angles: number[]): Figure => ({ kind: 'radial', copies: angles.map(angle => ({ token, angle })) });
const radialEven = (token: Token, n: number): Figure => radial(token, ...evenAngles(n));
/** Evenly spaced copies, but the copy at `at` is a different token: not circular symmetry. */
const radialOneDifferent = (token: Token, other: Token, n: number, at: number): Figure => ({
  kind: 'radial',
  copies: evenAngles(n).map((angle, i) => ({ token: i === at ? other : token, angle })),
});
const road = (converge: boolean): Figure => ({ kind: 'road', converge });
const strip = (...swatches: Array<[ColourName, Tone]>): Figure => ({ kind: 'strip', swatches: swatches.map(([colour, tone]) => ({ colour, tone })) });
const tones = (colour: ColourName, ...ts: Tone[]): Figure => strip(...ts.map((t): [ColourName, Tone] => [colour, t]));
const shadow = (shape: Token['shape'], colour: ColourName, light: Side, height: 1 | 2 | 3, shadowSide: Side): Figure => ({
  kind: 'shadow', token: tk(shape, 2, colour), light, height, shadowSide,
});
/** Same shape and colour, sizes left to right: shrinking is going away. */
const going = (shape: Token['shape'], colour: ColourName, ...sizes: Array<1 | 2 | 3>): Figure => row(...sizes.map(s => tk(shape, s, colour)));
/** Five alike and one that differs at `at`. */
const standout = (base: Token, other: Token, at: number): Figure => row(...Array.from({ length: 6 }, (_, i) => (i === at ? other : base)));

const rc = tk('circle', 2, 'red');
const sq = tk('square', 2, 'blue');
const tg = tk('triangle', 2, 'green');
const bc = tk('circle', 2, 'blue');
const rcRed = tk('circle', 2, 'red');
const gs = tk('square', 2, 'green');

export const ART_ACTIVITIES_G45: readonly ArtActivity[] = [
  // Grade 4 — «التَّماثُلُ الدّائِرِيُّ»
  pick(4, 2, 1, RADIAL, radial(rc, 0, 40, 90, 200, 250, 320), radialEven(rc, 6)),
  pick(4, 2, 2, NOT_RADIAL, radial(tk('square', 2, 'blue'), 0, 30, 60, 200, 230, 260), radialEven(tk('square', 2, 'blue'), 8), radialEven(tk('square', 2, 'blue'), 4)),
  pick(4, 2, 3, radialCount(6), radialEven(tk('triangle', 2, 'green'), 4), radialEven(tk('triangle', 2, 'green'), 6), radialEven(tk('triangle', 2, 'green'), 8)),
  pick(4, 2, 4, radialCount(4), radialEven(tk('circle', 2, 'orange'), 6), radialEven(tk('circle', 2, 'orange'), 8), radialEven(tk('circle', 2, 'orange'), 4)),
  pick(4, 2, 5, RADIAL, radialEven(tk('circle', 2, 'purple'), 6), radialOneDifferent(tk('circle', 2, 'purple'), tk('circle', 2, 'yellow'), 6, 2)),
  // «فَنُّ المَنْظورِ»
  pick(4, 3, 1, DEPTH, road(false), road(true)),
  pick(4, 3, 2, DEPTH, road(true), road(false)),
  pick(4, 3, 3, RECEDING, going('circle', 'blue', 1, 1, 2, 2, 3, 3), going('circle', 'blue', 3, 3, 2, 2, 1, 1), going('circle', 'blue', 2, 2, 2, 2, 2, 2)),
  pick(4, 3, 4, NEAR, scene('circle', 'blue', 3, 0.85), scene('circle', 'blue', 1, 0.25)),
  pick(4, 3, 5, RECEDING, going('triangle', 'red', 3, 1, 2, 1, 3, 1), going('triangle', 'red', 1, 1, 1, 2, 3, 3), going('triangle', 'red', 3, 2, 2, 1, 1, 1)),
  // «الأَلْوانُ الأُحادِيَّةُ»
  pick(4, 4, 1, MONO, strip(['red', 2], ['blue', 2], ['green', 2], ['yellow', 2]), tones('blue', 0, 1, 2, 3, 4)),
  pick(4, 4, 2, NOT_MONO, tones('green', 0, 2, 3, 4), strip(['red', 1], ['blue', 1], ['orange', 1], ['purple', 1]), tones('red', 0, 1, 3, 4)),
  pick(4, 4, 3, MONO, tones('purple', 0, 1, 3, 4), strip(['green', 2], ['yellow', 2], ['red', 2], ['blue', 2]), strip(['orange', 1], ['blue', 3], ['green', 2], ['red', 4])),
  pick(4, 4, 4, NOT_MONO, strip(['blue', 0], ['blue', 1], ['orange', 2], ['blue', 3]), tones('orange', 0, 2, 3, 4)),
  pick(4, 4, 5, MONO, strip(['yellow', 2], ['purple', 2], ['blue', 2], ['red', 2]), tones('green', 1, 2, 3, 4), strip(['blue', 0], ['blue', 2], ['green', 3], ['blue', 4])),
  // «الظِّلُّ وَالنّورُ»
  pick(4, 5, 1, SHADOW_SIDE, shadow('circle', 'blue', 'left', 2, 'left'), shadow('circle', 'blue', 'left', 2, 'right')),
  pick(4, 5, 2, SHADOW_SIDE, shadow('square', 'red', 'right', 2, 'left'), shadow('square', 'red', 'right', 2, 'right')),
  pick(4, 5, 3, SHADOW_SIDE, shadow('triangle', 'green', 'left', 3, 'left'), shadow('triangle', 'green', 'right', 3, 'right'), shadow('triangle', 'green', 'left', 3, 'right')),
  pick(4, 5, 4, SHADOW_SIDE, shadow('circle', 'orange', 'right', 1, 'left'), shadow('circle', 'orange', 'right', 1, 'right')),
  pick(4, 5, 5, SHADOW_SIDE, shadow('square', 'purple', 'left', 2, 'left'), shadow('square', 'purple', 'right', 2, 'left'), shadow('square', 'purple', 'right', 2, 'right')),
  // «السِّيادَةُ في العَمَلِ الفَنِّيِّ»
  pick(4, 6, 1, DOMINANT, row(bc, bc, bc, bc, bc, bc), standout(bc, rcRed, 3)),
  pick(4, 6, 2, DOMINANT, row(bc, sq, bc, sq, bc, sq), standout(gs, tk('square', 3, 'green'), 4)),
  pick(4, 6, 3, NO_DOMINANT, standout(bc, tk('triangle', 2, 'blue'), 1), row(bc, sq, tg, bc, sq, tg)),
  pick(4, 6, 4, DOMINANT, row(bc, bc, rcRed, bc, rcRed, bc), row(bc, sq, tg, bc, sq, tg), standout(bc, tk('circle', 3, 'blue'), 2)),
  pick(4, 6, 5, NO_DOMINANT, row(gs, gs, tk('square', 3, 'green'), gs, gs, tk('square', 3, 'green')), standout(gs, tk('triangle', 2, 'green'), 0), standout(gs, tk('square', 2, 'orange'), 5)),
];
