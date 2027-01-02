/**
 * What each ask means, computed from the figure. An activity stores no answer: it lists its choices and an ask, and the
 * answer is the one choice for which `matches` is true. `answerIndex` returns that choice's index, or -1 unless exactly one matches.
 */
import { PRIMARY, SECONDARY, complementOf, luminance, temperature, toneHex, type ColourName, type Tone } from './colours.ts';
import { figuresEqual, type Copy, type Figure, type HatchAngle, type Orientation, type Point, type Seg, type ShapeName, type Side, type Spacing, type StrokeStyle, type Token } from './figure.ts';

/** True when the points mirror onto themselves about x = 0. A point-set test: right for the curated outlines in `POLYS`. */
export function isSymmetric(points: readonly Point[]): boolean {
  const key = (x: number, y: number) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
  const a = points.map(([x, y]) => key(x, y)).sort();
  const b = points.map(([x, y]) => key(-x, y)).sort();
  return a.every((k, i) => k === b[i]);
}

export type Distance = 'near' | 'far';
/** Large and low on the page is near; small and high is far. Anything between is not asked about, so the cues never disagree. */
export function distanceOf(token: Token, y: number): Distance | null {
  if (token.size === 3 && y >= 0.7) return 'near';
  if (token.size === 1 && y <= 0.35) return 'far';
  return null;
}

const tokenKey = (t: Token): string => `${t.shape}/${t.size}/${t.colour}`;

/** A row repeats when a unit of up to half its length tiles it, and the unit is not a single token. Needs at least four tokens. */
export function repeats(tokens: readonly Token[]): boolean {
  const keys = tokens.map(tokenKey);
  if (keys.length < 4 || new Set(keys).size < 2) return false;
  for (let p = 2; p <= keys.length / 2; p++) {
    if (new Set(keys.slice(0, p)).size >= 2 && keys.every((k, i) => k === keys[i % p])) return true;
  }
  return false;
}

/** Strictly lighter-to-darker or darker-to-lighter, at least three steps. */
export function isGradation(tones: readonly number[]): boolean {
  if (tones.length < 3) return false;
  const up = tones.every((t, i) => i === 0 || t > tones[i - 1]!);
  const down = tones.every((t, i) => i === 0 || t < tones[i - 1]!);
  return up || down;
}

const norm360 = (a: number): number => ((a % 360) + 360) % 360;

/** Three or more copies of one motif at equal angular gaps. */
export function isRadial(copies: readonly Copy[]): boolean {
  if (copies.length < 3) return false;
  const key = tokenKey(copies[0]!.token);
  if (!copies.every((c) => tokenKey(c.token) === key)) return false;
  const angles = copies.map((c) => norm360(c.angle)).sort((a, b) => a - b);
  const want = 360 / copies.length;
  return angles.every((a, i) => {
    const gap = i === angles.length - 1 ? angles[0]! + 360 - a : angles[i + 1]! - a;
    return Math.abs(gap - want) < 0.5;
  });
}

/**
 * The same object (one shape, one colour) in at least three steps whose size changes one way only, from one end to the
 * other: all non-increasing or all non-decreasing, and the two ends differ. It never turns back, so a mound is not it.
 * Which end is the far one depends on the child's reading direction, so neither direction is privileged.
 */
export function isReceding(tokens: readonly Token[]): boolean {
  if (tokens.length < 3) return false;
  const first = tokens[0]!;
  if (!tokens.every((t) => t.shape === first.shape && t.colour === first.colour)) return false;
  const last = tokens[tokens.length - 1]!;
  if (first.size === last.size) return false;
  const shrinking = tokens.every((t, i) => i === 0 || t.size <= tokens[i - 1]!.size);
  const growing = tokens.every((t, i) => i === 0 || t.size >= tokens[i - 1]!.size);
  return shrinking || growing;
}

/** One colour in at least two tones, in a strip of at least three. */
export function isMonochrome(swatches: readonly { colour: ColourName; tone: Tone }[]): boolean {
  return swatches.length >= 3 && swatches.every((s) => s.colour === swatches[0]!.colour) && new Set(swatches.map((s) => s.tone)).size >= 2;
}

/** The shadow falls away from the light. */
export const shadowIsRight = (light: Side, shadowSide: Side): boolean => light !== shadowSide;
/** A lower light (height 1) casts a longer shadow. The order is the rule; no angles are computed. */
export const shadowLength = (height: 1 | 2 | 3): number => 4 - height;
/** More directions or tighter spacing is darker. */
export const hatchDarkness = (directions: readonly HatchAngle[], spacing: Spacing): number => directions.length * (4 - spacing);

/** Exactly one object differs from a group of at least two identical ones. */
export function hasDominant(tokens: readonly Token[]): boolean {
  if (tokens.length < 3) return false;
  const counts = new Map<string, number>();
  for (const t of tokens) counts.set(tokenKey(t), (counts.get(tokenKey(t)) ?? 0) + 1);
  if (counts.size !== 2) return false;
  const sizes = [...counts.values()].sort((a, b) => a - b);
  return sizes[0] === 1 && sizes[1]! >= 2;
}

/** A bigger or smaller copy of the rectangle: the same ratio, not the same size. */
export const sameProportion = (w: number, h: number, refW: number, refH: number): boolean => w * refH === h * refW && !(w === refW && h === refH);

const PERSP_TOL = 0.04;
/** Below this the edges are (nearly) parallel: the sum of the squared sines of the angles between every pair. */
const PERSP_SPREAD = 0.05;

/** Distance from `p` to the whole line through an edge (not the segment). */
export function lineDistance(edge: Seg, p: Point): number {
  const [a, b] = edge;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  return Math.abs((-dy / len) * (p[0] - a[0]) + (dx / len) * (p[1] - a[1]));
}

/**
 * The point the lines through the edges come closest to (least squares), or null when fewer than two edges have a length or
 * they are all (nearly) parallel.
 */
export function meetingPoint(edges: readonly Seg[]): Point | null {
  let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0, used = 0;
  for (const [p, q] of edges) {
    const dx = q[0] - p[0], dy = q[1] - p[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    const nx = -dy / len, ny = dx / len;
    const c = nx * p[0] + ny * p[1];
    a11 += nx * nx; a12 += nx * ny; a22 += ny * ny; b1 += nx * c; b2 += ny * c;
    used++;
  }
  if (used < 2) return null;
  const det = a11 * a22 - a12 * a12;
  if (det < PERSP_SPREAD) return null;
  return [(a22 * b1 - a12 * b2) / det, (a11 * b2 - a12 * b1) / det];
}

/** At least three edges, not all parallel, whose lines all pass within a small margin of one common point. */
export function edgesMeet(edges: readonly Seg[]): boolean {
  if (edges.length < 3) return false;
  const p = meetingPoint(edges);
  return p !== null && edges.every((e) => lineDistance(e, p) <= PERSP_TOL);
}

/** The edges meet, and the meeting point is on the horizon line. */
export function onHorizon(fig: { horizon: number; edges: readonly Seg[] }): boolean {
  const p = edgesMeet(fig.edges) ? meetingPoint(fig.edges) : null;
  return p !== null && Math.abs(p[1] - fig.horizon) <= PERSP_TOL;
}

/** Where the meeting point sits across the picture, or null when the edges do not meet. The middle is |x| <= 0.15. */
export function vpSide(edges: readonly Seg[]): 'left' | 'centre' | 'right' | null {
  const p = edgesMeet(edges) ? meetingPoint(edges) : null;
  return p === null ? null : p[0] < -0.15 ? 'left' : p[0] > 0.15 ? 'right' : 'centre';
}

export type Ask =
  | { type: 'stroke-style'; style: StrokeStyle }
  | { type: 'orientation'; orientation: Orientation }
  | { type: 'weight'; weight: 'thick' | 'thin' }
  | { type: 'shape'; shape: ShapeName }
  | { type: 'colour'; colour: ColourName }
  | { type: 'symmetric'; value: boolean }
  | { type: 'distance'; value: Distance }
  | { type: 'repeats'; value: boolean }
  | { type: 'tone'; which: 'darkest' | 'lightest' }
  | { type: 'gradation' }
  | { type: 'odd' }
  | { type: 'radial'; value: boolean }
  | { type: 'radial-count'; n: number }
  | { type: 'depth' }
  | { type: 'receding' }
  | { type: 'monochrome'; value: boolean }
  | { type: 'shadow-side' }
  | { type: 'shadow-length'; which: 'longest' | 'shortest' }
  | { type: 'dominant'; value: boolean }
  | { type: 'hatch'; directions: 'one' | 'two' }
  | { type: 'hatch-dark'; which: 'darkest' | 'lightest' }
  | { type: 'space'; which: 'positive' | 'negative' }
  | { type: 'complementary'; value: boolean }
  | { type: 'complement-of'; colour: ColourName }
  | { type: 'proportion'; w: number; h: number }
  | { type: 'converge'; value: boolean }
  | { type: 'vp-on-horizon' }
  | { type: 'vp-side'; side: 'left' | 'centre' | 'right' };

const colourOf = (f: Figure): ColourName | null =>
  f.kind === 'shape' || f.kind === 'scene' ? f.token.colour : f.kind === 'poly' || f.kind === 'swatch' || f.kind === 'ramp' ? f.colour : null;

const lum = (f: Figure): number | null => (f.kind === 'swatch' ? luminance(toneHex(f.colour, f.tone)) : null);

/** Does `figure` (one of `all`, the choices on screen) have the property the ask names? */
export function matches(ask: Ask, figure: Figure, all: readonly Figure[]): boolean {
  switch (ask.type) {
    case 'stroke-style': return figure.kind === 'stroke' && figure.style === ask.style;
    case 'orientation': return figure.kind === 'stroke' && figure.orientation === ask.orientation;
    case 'weight': return figure.kind === 'stroke' && figure.weight === (ask.weight === 'thick' ? 3 : 1);
    case 'shape': return figure.kind === 'shape' && figure.token.shape === ask.shape;
    case 'colour': return colourOf(figure) === ask.colour;
    case 'symmetric': return figure.kind === 'poly' && isSymmetric(figure.points) === ask.value;
    case 'distance': return figure.kind === 'scene' && distanceOf(figure.token, figure.y) === ask.value;
    case 'repeats': return figure.kind === 'row' && repeats(figure.tokens) === ask.value;
    case 'gradation': return figure.kind === 'ramp' && isGradation(figure.tones);
    case 'tone': {
      const mine = lum(figure);
      const all2 = all.map(lum);
      if (mine === null || all2.some(l => l === null)) return false;
      const target = ask.which === 'darkest' ? Math.min(...(all2 as number[])) : Math.max(...(all2 as number[]));
      return mine === target;
    }
    case 'odd': {
      const others = all.filter(f => f !== figure);
      return others.length >= 2 && others.every(o => figuresEqual(o, others[0]!)) && !figuresEqual(figure, others[0]!);
    }
    case 'radial': return figure.kind === 'radial' && isRadial(figure.copies) === ask.value;
    case 'radial-count': return figure.kind === 'radial' && isRadial(figure.copies) && figure.copies.length === ask.n;
    case 'depth': return figure.kind === 'road' && figure.converge;
    case 'receding': return figure.kind === 'row' && isReceding(figure.tokens);
    case 'monochrome': return figure.kind === 'strip' && isMonochrome(figure.swatches) === ask.value;
    case 'shadow-side': return figure.kind === 'shadow' && shadowIsRight(figure.light, figure.shadowSide);
    case 'shadow-length': {
      if (figure.kind !== 'shadow') return false;
      const lens = all.map((f) => (f.kind === 'shadow' ? shadowLength(f.height) : NaN));
      if (lens.some(Number.isNaN)) return false;
      const target = ask.which === 'longest' ? Math.max(...lens) : Math.min(...lens);
      return shadowLength(figure.height) === target;
    }
    case 'dominant': return figure.kind === 'row' && hasDominant(figure.tokens) === ask.value;
    case 'hatch': return figure.kind === 'hatch' && (ask.directions === 'one' ? figure.directions.length === 1 : figure.directions.length >= 2);
    case 'hatch-dark': {
      if (figure.kind !== 'hatch') return false;
      const dark = all.map((f) => (f.kind === 'hatch' ? hatchDarkness(f.directions, f.spacing) : NaN));
      if (dark.some(Number.isNaN)) return false;
      const target = ask.which === 'darkest' ? Math.max(...dark) : Math.min(...dark);
      return hatchDarkness(figure.directions, figure.spacing) === target;
    }
    case 'space': return figure.kind === 'space' && figure.filled === (ask.which === 'positive' ? 'shape' : 'around');
    case 'complementary': return figure.kind === 'pair' && (complementOf(figure.a) === figure.b) === ask.value;
    case 'complement-of': return figure.kind === 'swatch' && figure.colour === complementOf(ask.colour);
    case 'proportion': return figure.kind === 'rect' && sameProportion(figure.w, figure.h, ask.w, ask.h);
    case 'converge': return figure.kind === 'persp' && edgesMeet(figure.edges) === ask.value;
    case 'vp-on-horizon': return figure.kind === 'persp' && onHorizon(figure);
    case 'vp-side': return figure.kind === 'persp' && vpSide(figure.edges) === ask.side;
  }
}

/** The index of the one matching choice, or -1 when there is not exactly one. */
export function answerIndex(ask: Ask, choices: readonly Figure[]): number {
  const hits = choices.map((c, i) => (matches(ask, c, choices) ? i : -1)).filter(i => i >= 0);
  return hits.length === 1 ? hits[0]! : -1;
}

export type SortRule = { type: 'temperature' } | { type: 'primary-secondary' } | { type: 'value' };

/** Which of the rule's two bins an item belongs in (0 = first label), or null when the rule does not cover it. */
export function binOf(rule: SortRule, item: Figure): 0 | 1 | null {
  const colour = colourOf(item);
  switch (rule.type) {
    case 'temperature': {
      const t = colour ? temperature(colour) : null;
      return t === 'warm' ? 0 : t === 'cool' ? 1 : null;
    }
    case 'primary-secondary':
      return colour && PRIMARY.includes(colour) ? 0 : colour && SECONDARY.includes(colour) ? 1 : null;
    case 'value':
      return item.kind === 'swatch' ? (item.tone <= 1 ? 0 : item.tone >= 3 ? 1 : null) : null;
  }
}
