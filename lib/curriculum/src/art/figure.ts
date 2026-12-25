/**
 * A figure is a value with no pixels in it: the app draws it (`components/art/ArtFigure.tsx`) and the rules in `rules.ts`
 * read it, so the picture a child sees and the key that grades it come from the same data.
 */
import type { ColourName, Tone } from './colours.ts';

export type StrokeStyle = 'straight' | 'curved' | 'zigzag' | 'dotted';
export type Orientation = 'horizontal' | 'vertical';
export type ShapeName = 'circle' | 'square' | 'triangle' | 'rectangle';
export type Size = 1 | 2 | 3;
export type Token = { shape: ShapeName; size: Size; colour: ColourName };
/** A point in [-1, 1] on both axes, y down, so the vertical mirror axis is x = 0. */
export type Point = readonly [number, number];

export type Figure =
  | { kind: 'stroke'; style: StrokeStyle; weight: 1 | 2 | 3; orientation: Orientation }
  | { kind: 'shape'; token: Token }
  | { kind: 'poly'; points: readonly Point[]; colour: ColourName }
  /** One object standing on the ground line: `y` 0 is far (high on the page), 1 is near (low). */
  | { kind: 'scene'; token: Token; y: number }
  | { kind: 'row'; tokens: readonly Token[] }
  | { kind: 'ramp'; colour: ColourName; tones: readonly Tone[] }
  | { kind: 'swatch'; colour: ColourName; tone: Tone };

export const figuresEqual = (a: Figure, b: Figure): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Outlines for the symmetry lessons. The first four mirror exactly about x = 0; the last four do not. */
export const POLYS = {
  house: [[-0.8, 0.8], [-0.8, -0.2], [0, -0.9], [0.8, -0.2], [0.8, 0.8]],
  arrow: [[0, -0.9], [0.7, 0], [0.3, 0], [0.3, 0.9], [-0.3, 0.9], [-0.3, 0], [-0.7, 0]],
  diamond: [[0, -0.9], [0.7, 0], [0, 0.9], [-0.7, 0]],
  tree: [[0, -0.9], [0.6, -0.2], [0.3, -0.2], [0.8, 0.5], [0.2, 0.5], [0.2, 0.9], [-0.2, 0.9], [-0.2, 0.5], [-0.8, 0.5], [-0.3, -0.2], [-0.6, -0.2]],
  lopsidedHouse: [[-0.8, 0.8], [-0.8, -0.2], [-0.2, -0.9], [0.8, -0.2], [0.8, 0.8]],
  flag: [[-0.7, -0.9], [0.8, -0.4], [-0.7, 0.1], [-0.7, 0.9], [-0.9, 0.9], [-0.9, -0.9]],
  slantedArrow: [[0.2, -0.9], [0.8, -0.1], [0.4, -0.1], [0.4, 0.9], [-0.3, 0.9], [-0.3, -0.1], [-0.7, -0.1]],
  stairs: [[-0.8, 0.8], [-0.8, 0.2], [-0.2, 0.2], [-0.2, -0.4], [0.4, -0.4], [0.4, -0.9], [0.8, -0.9], [0.8, 0.8]],
} as const satisfies Record<string, readonly Point[]>;
