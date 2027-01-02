/**
 * What every art activity file shares: the activity types and the builders that make them. An activity names its lesson by
 * knowledge-base id, never by title, and stores NO answer: a pick-figure's answer is the one choice its ask matches
 * (`answerIndex`), a colour-mix's is `mix(a, b)`, a sort's is `binOf` for each item. `__tests__/art.test.ts` checks each
 * has exactly one right answer.
 */
import type { ColourName, Tone } from './colours.ts';
import type { Figure, Orientation, ShapeName, Size, StrokeStyle, Token } from './figure.ts';
import { POLYS } from './figure.ts';
import type { Ask, SortRule } from './rules.ts';

export type Base = {
  /** Never reused: progress is stored under it. `g<grade>-l<lesson>-<kind>-<n>`. */
  id: string;
  lessonId: string;
};
export type PickFigureActivity = Base & { kind: 'pick-figure'; ask: Ask; choices: readonly Figure[] };
export type ColourMixActivity = Base & { kind: 'colour-mix'; a: ColourName; b: ColourName; choices: readonly ColourName[] };
export type SortActivity = Base & { kind: 'sort'; rule: SortRule; items: readonly Figure[] };
export type ArtActivity = PickFigureActivity | ColourMixActivity | SortActivity;
export type ArtActivityKind = ArtActivity['kind'];

export type Grade = 1 | 2 | 3 | 4 | 5 | 7 | 8;
export const L = (g: Grade, n: number) => `kbl-g${g}-arts-s1-nccd-u1_l${n}`;

export const line = (style: StrokeStyle, orientation: Orientation = 'horizontal', weight: 1 | 2 | 3 = 2): Figure => ({ kind: 'stroke', style, weight, orientation });
export const shp = (shape: ShapeName, colour: ColourName, size: Size = 2): Figure => ({ kind: 'shape', token: { shape, size, colour } });
export const sw = (colour: ColourName, tone: Tone = 2): Figure => ({ kind: 'swatch', colour, tone });
export const poly = (name: keyof typeof POLYS, colour: ColourName = 'blue'): Figure => ({ kind: 'poly', points: POLYS[name], colour });
export const scene = (shape: ShapeName, colour: ColourName, size: Size, y: number): Figure => ({ kind: 'scene', token: { shape, size, colour }, y });
export const ramp = (colour: ColourName, ...tones: Tone[]): Figure => ({ kind: 'ramp', colour, tones });
export const tk = (shape: ShapeName, size: Size, colour: ColourName): Token => ({ shape, size, colour });
export const row = (...tokens: Token[]): Figure => ({ kind: 'row', tokens });

export const pick = (g: Grade, n: number, i: number, ask: Ask, ...choices: Figure[]): PickFigureActivity =>
  ({ kind: 'pick-figure', id: `g${g}-l${n}-pick-${i}`, lessonId: L(g, n), ask, choices });
export const mixing = (g: Grade, n: number, i: number, a: ColourName, b: ColourName, ...choices: ColourName[]): ColourMixActivity =>
  ({ kind: 'colour-mix', id: `g${g}-l${n}-mix-${i}`, lessonId: L(g, n), a, b, choices });
export const sorting = (g: Grade, n: number, i: number, rule: SortRule, ...items: Figure[]): SortActivity =>
  ({ kind: 'sort', id: `g${g}-l${n}-sort-${i}`, lessonId: L(g, n), rule, items });

export const HORIZONTAL: Ask = { type: 'orientation', orientation: 'horizontal' };
export const VERTICAL: Ask = { type: 'orientation', orientation: 'vertical' };
export const NEAR: Ask = { type: 'distance', value: 'near' };
export const FAR: Ask = { type: 'distance', value: 'far' };
export const SYMMETRIC: Ask = { type: 'symmetric', value: true };
export const NOT_SYMMETRIC: Ask = { type: 'symmetric', value: false };
export const REPEATS: Ask = { type: 'repeats', value: true };
export const NO_REPEAT: Ask = { type: 'repeats', value: false };
export const DARKEST: Ask = { type: 'tone', which: 'darkest' };
export const LIGHTEST: Ask = { type: 'tone', which: 'lightest' };
export const GRADATION: Ask = { type: 'gradation' };
export const ODD: Ask = { type: 'odd' };
export const colourAsk = (colour: ColourName): Ask => ({ type: 'colour', colour });
export const shapeAsk = (shape: ShapeName): Ask => ({ type: 'shape', shape });
export const styleAsk = (style: StrokeStyle): Ask => ({ type: 'stroke-style', style });
