/**
 * The art room's Grades 4–5 activities (docs/superpowers/specs/2026-12-28-art-room-grades-4-5-design.md): the drawable design-element
 * lessons of unit 1. Hand-written from what each lesson's learning outcomes say, using only facts that hold everywhere; a key here
 * means "consistent with the figure", not "checked against the book's own exercises".
 */
import type { ColourName, Tone } from './colours.ts';
import { POLYS, type Figure, type HatchAngle, type Side, type Spacing, type Token } from './figure.ts';
import { DARKEST, GRADATION, LIGHTEST, NEAR, pick, ramp, row, scene, sorting, sw, tk, type ArtActivity } from './activityKit.ts';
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
const HATCH_ONE: Ask = { type: 'hatch', directions: 'one' };
const HATCH_TWO: Ask = { type: 'hatch', directions: 'two' };
const HATCH_DARKEST: Ask = { type: 'hatch-dark', which: 'darkest' };
const HATCH_LIGHTEST: Ask = { type: 'hatch-dark', which: 'lightest' };
const POSITIVE: Ask = { type: 'space', which: 'positive' };
const NEGATIVE: Ask = { type: 'space', which: 'negative' };
const LONGEST: Ask = { type: 'shadow-length', which: 'longest' };
const SHORTEST: Ask = { type: 'shadow-length', which: 'shortest' };
const COMPLEMENTARY: Ask = { type: 'complementary', value: true };
const NOT_COMPLEMENTARY: Ask = { type: 'complementary', value: false };
const complementOfAsk = (colour: ColourName): Ask => ({ type: 'complement-of', colour });
const proportion = (w: number, h: number): Ask => ({ type: 'proportion', w, h });

const hatch = (spacing: Spacing, ...directions: HatchAngle[]): Figure => ({ kind: 'hatch', directions, spacing });
const space = (outline: keyof typeof POLYS, colour: ColourName, filled: 'shape' | 'around'): Figure => ({ kind: 'space', points: POLYS[outline], colour, filled });
/** A shadow that falls away from the light, so only its length differs between choices. */
const castAway = (shape: Token['shape'], colour: ColourName, light: Side, height: 1 | 2 | 3): Figure => ({
  kind: 'shadow', token: tk(shape, 2, colour), light, height, shadowSide: light === 'left' ? 'right' : 'left',
});
const pair = (a: ColourName, b: ColourName): Figure => ({ kind: 'pair', a, b });
const rect = (w: number, h: number): Figure => ({ kind: 'rect', w, h });
const swatch = (colour: ColourName, tone: Tone = 2): Figure => sw(colour, tone);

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
/** Same shape and colour, sizes left to right: steadily one way (smaller or bigger, never back) is going away. */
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
  pick(4, 3, 3, RECEDING, going('circle', 'blue', 3, 1, 3, 1, 3, 1), going('circle', 'blue', 3, 3, 2, 2, 1, 1), going('circle', 'blue', 2, 2, 2, 2, 2, 2)),
  pick(4, 3, 4, NEAR, scene('circle', 'blue', 3, 0.85), scene('circle', 'blue', 1, 0.25)),
  pick(4, 3, 5, RECEDING, going('triangle', 'red', 3, 1, 2, 1, 3, 1), going('triangle', 'red', 2, 2, 2, 2, 2, 2), going('triangle', 'red', 1, 1, 1, 2, 2, 3)),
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
  pick(4, 6, 5, NO_DOMINANT, row(gs, gs, tk('square', 3, 'green'), gs, gs, tk('square', 3, 'green')), standout(gs, tk('triangle', 2, 'green'), 0), standout(gs, tk('square', 2, 'yellow'), 5)),
  // Grade 5 — «التَّهْشيرُ وَأَنْواعُهُ»
  pick(5, 1, 1, HATCH_ONE, hatch(2, 0, 90), hatch(2, 45)),
  pick(5, 1, 2, HATCH_TWO, hatch(2, 0, 90), hatch(2, 90)),
  pick(5, 1, 3, HATCH_ONE, hatch(2, 45, 135), hatch(2, 0, 90), hatch(2, 0)),
  pick(5, 1, 4, HATCH_DARKEST, hatch(3, 0), hatch(1, 0), hatch(2, 0)),
  pick(5, 1, 5, HATCH_LIGHTEST, hatch(1, 0, 90), hatch(3, 45), hatch(2, 45)),
  // «الفَراغُ (المِساحَةُ الإيجابِيَّةُ وَالمِساحَةُ السَّلْبِيَّةُ)»
  pick(5, 2, 1, POSITIVE, space('house', 'blue', 'around'), space('house', 'blue', 'shape')),
  pick(5, 2, 2, NEGATIVE, space('arrow', 'red', 'shape'), space('arrow', 'red', 'around')),
  pick(5, 2, 3, POSITIVE, space('diamond', 'purple', 'around'), space('house', 'purple', 'shape'), space('arrow', 'purple', 'around')),
  pick(5, 2, 4, NEGATIVE, space('house', 'green', 'shape'), space('tree', 'green', 'shape'), space('arrow', 'green', 'around')),
  pick(5, 2, 5, POSITIVE, space('tree', 'orange', 'shape'), space('tree', 'orange', 'around')),
  // «الظِّلُّ»
  pick(5, 3, 1, LONGEST, castAway('circle', 'red', 'left', 3), castAway('circle', 'red', 'left', 1)),
  pick(5, 3, 2, SHORTEST, castAway('square', 'blue', 'right', 3), castAway('square', 'blue', 'right', 1)),
  pick(5, 3, 3, LONGEST, castAway('triangle', 'green', 'left', 2), castAway('triangle', 'green', 'left', 3), castAway('triangle', 'green', 'left', 1)),
  pick(5, 3, 4, SHORTEST, castAway('circle', 'yellow', 'right', 2), castAway('circle', 'yellow', 'right', 1), castAway('circle', 'yellow', 'right', 3)),
  pick(5, 3, 5, LONGEST, castAway('square', 'purple', 'left', 1), castAway('square', 'purple', 'left', 2)),
  // «الأَلْوانُ المُتَكامِلَةُ»
  pick(5, 4, 1, COMPLEMENTARY, pair('red', 'blue'), pair('red', 'green')),
  pick(5, 4, 2, COMPLEMENTARY, pair('blue', 'orange'), pair('yellow', 'green')),
  pick(5, 4, 3, NOT_COMPLEMENTARY, pair('red', 'green'), pair('yellow', 'orange'), pair('purple', 'yellow')),
  pick(5, 4, 4, complementOfAsk('yellow'), swatch('blue'), swatch('purple'), swatch('orange')),
  pick(5, 4, 5, complementOfAsk('red'), swatch('green'), swatch('yellow'), swatch('blue')),
  // «القيمَةُ اللَّوْنِيَّةُ»
  pick(5, 5, 1, DARKEST, swatch('green', 2), swatch('green', 0), swatch('green', 4)),
  pick(5, 5, 2, LIGHTEST, swatch('orange', 0), swatch('orange', 4), swatch('orange', 2)),
  pick(5, 5, 3, GRADATION, ramp('purple', 0, 2, 1, 3), ramp('purple', 0, 1, 2, 3), ramp('purple', 3, 1, 2, 0)),
  sorting(5, 5, 4, { type: 'value' }, swatch('red', 0), swatch('red', 4), swatch('blue', 1), swatch('blue', 3)),
  sorting(5, 5, 5, { type: 'value' }, swatch('green', 3), swatch('green', 0), swatch('purple', 1), swatch('orange', 4), swatch('yellow', 0)),
  // «التَّناسُبُ الفَنِّيُّ»
  pick(5, 6, 1, proportion(4, 2), rect(8, 4), rect(8, 6), rect(4, 4)),
  pick(5, 6, 2, proportion(3, 3), rect(6, 3), rect(6, 6), rect(3, 6)),
  pick(5, 6, 3, proportion(6, 3), rect(3, 3), rect(2, 2), rect(2, 1)),
  pick(5, 6, 4, proportion(2, 4), rect(4, 6), rect(4, 8), rect(2, 2)),
  pick(5, 6, 5, proportion(5, 2), rect(10, 6), rect(8, 4), rect(10, 4)),
];
