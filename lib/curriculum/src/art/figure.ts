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
/** A line segment between two points. */
export type Seg = readonly [Point, Point];
export type Side = 'left' | 'right';
export type Spacing = 1 | 2 | 3;
/** The four line directions a hatched patch can use, in degrees. */
export type HatchAngle = 0 | 45 | 90 | 135;
/** One copy of a motif, `angle` in degrees clockwise from the top of the design. */
export type Copy = { token: Token; angle: number };

export type Figure =
  | { kind: 'stroke'; style: StrokeStyle; weight: 1 | 2 | 3; orientation: Orientation }
  | { kind: 'shape'; token: Token }
  | { kind: 'poly'; points: readonly Point[]; colour: ColourName }
  /** One object standing on the ground line: `y` 0 is far (high on the page), 1 is near (low). */
  | { kind: 'scene'; token: Token; y: number }
  | { kind: 'row'; tokens: readonly Token[] }
  | { kind: 'ramp'; colour: ColourName; tones: readonly Tone[] }
  | { kind: 'swatch'; colour: ColourName; tone: Tone }
  /** Copies of a motif around a centre. */
  | { kind: 'radial'; copies: readonly Copy[] }
  /** Two lines going away: they meet at a vanishing point when `converge`, else stay parallel. */
  | { kind: 'road'; converge: boolean }
  /** A row of swatches. */
  | { kind: 'strip'; swatches: readonly { colour: ColourName; tone: Tone }[] }
  /** An object lit from `light`; `height` 1 is a low light, 3 a high one; the shadow falls on `shadowSide`. */
  | { kind: 'shadow'; token: Token; light: Side; height: 1 | 2 | 3; shadowSide: Side }
  /** A square patch of pencil lines in one or more directions; `spacing` 1 is tight, 3 is wide. */
  | { kind: 'hatch'; directions: readonly HatchAngle[]; spacing: Spacing }
  /** A silhouette with either the shape or the space around it coloured. */
  | { kind: 'space'; points: readonly Point[]; colour: ColourName; filled: 'shape' | 'around' }
  /** Two swatches side by side. */
  | { kind: 'pair'; a: ColourName; b: ColourName }
  /** A rectangle w × h in small whole units (1-10), drawn at 8 points per unit. */
  | { kind: 'rect'; w: number; h: number }
  /**
   * A one-point perspective drawing: a horizon line at height `horizon`, the receding `edges` (read by the rules, which extend
   * them and look for where they meet), and `outline` (drawn, never read). `vp` is the builder's intent, for builders and tests
   * only: no rule reads it, so a key can never disagree with the lines on the page.
   */
  | { kind: 'persp'; horizon: number; vp: Point; edges: readonly Seg[]; outline: readonly Seg[] };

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
