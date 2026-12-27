/**
 * What each ask means, computed from the figure. An activity stores no answer: it lists its choices and an ask, and the
 * answer is the one choice for which `matches` is true. `answerIndex` returns that choice's index, or -1 unless exactly one matches.
 */
import { PRIMARY, SECONDARY, luminance, temperature, toneHex, type ColourName } from './colours.ts';
import { figuresEqual, type Figure, type Orientation, type Point, type ShapeName, type StrokeStyle, type Token } from './figure.ts';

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
  | { type: 'odd' };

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
  }
}

/** The index of the one matching choice, or -1 when there is not exactly one. */
export function answerIndex(ask: Ask, choices: readonly Figure[]): number {
  const hits = choices.map((c, i) => (matches(ask, c, choices) ? i : -1)).filter(i => i >= 0);
  return hits.length === 1 ? hits[0]! : -1;
}

export type SortRule = { type: 'temperature' } | { type: 'primary-secondary' };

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
  }
}
