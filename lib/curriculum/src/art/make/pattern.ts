/**
 * Continue the pattern: a row of tokens whose last few places are blank. The unit that repeats is chosen by grade; the
 * continuation is derived from it (`patternSolution`), never stored. A seed whose visible part is also explained by a
 * different period that continues the row differently is rejected, so every dealt puzzle has exactly one right answer.
 */
import { COLOUR_NAMES } from '../colours.ts';
import type { ShapeName, Token } from '../figure.ts';
import { int, pick, seeded, shuffle } from './rng.ts';
import { isMakeGrade, type MakeGrade } from './mirror.ts';

export type PatternPuzzle = {
  grade: MakeGrade;
  /** One full repeat of the pattern. */
  unit: readonly Token[];
  /** The visible part of the row: at least two full repeats. */
  shown: readonly Token[];
  /** How many places are blank after `shown`. */
  blanks: number;
  /** What the child may place: the unit's distinct tokens, once each, shuffled. */
  tray: readonly Token[];
};

const UNITS: Record<MakeGrade, readonly string[]> = {
  1: ['AB'],
  2: ['AB', 'AAB', 'ABB', 'ABC'],
  3: ['ABC', 'ABCD', 'AABB', 'ABAC'],
};
const BLANKS: Record<MakeGrade, readonly [number, number]> = { 1: [2, 3], 2: [2, 4], 3: [3, 5] };
/** Shown + blank places in one row, so it fits two lines on a phone. */
const MAX_LEN = 12;
const SHAPES: readonly ShapeName[] = ['circle', 'square', 'triangle', 'rectangle'];

export const tokenKey = (t: Token): string => `${t.shape}/${t.size}/${t.colour}`;

/** True when some shorter period explains `shown` but would continue the row differently from the unit. */
export function ambiguous(shown: readonly Token[], continuation: readonly Token[]): boolean {
  const keys = shown.map(tokenKey);
  const want = continuation.map(tokenKey);
  // The search stops at half the visible length: a longer «period» would show fewer than two repeats of itself.
  for (let q = 1; q <= Math.floor(keys.length / 2); q++) {
    if (!keys.every((k, i) => k === keys[i % q])) continue;
    if (want.some((k, i) => k !== keys[(keys.length + i) % q])) return true;
  }
  return false;
}

export function patternPuzzle(grade: number, seed: number): PatternPuzzle {
  if (!isMakeGrade(grade)) throw new RangeError(`the art make toys cover Grades 1-3, not ${grade}`);
  const r = seeded(seed);
  for (let tries = 0; tries < 200; tries++) {
    const code = pick(r, UNITS[grade]);
    const letters = [...new Set(code)];
    const colours = shuffle(r, COLOUR_NAMES).slice(0, letters.length);
    const shapes = shuffle(r, SHAPES).slice(0, letters.length);
    const token = new Map(letters.map((l, i) => [l, { shape: shapes[i]!, size: 2, colour: colours[i]! } as Token]));
    const unit = [...code].map((l) => token.get(l)!);
    const shownLen = 2 * unit.length + (unit.length < 4 ? int(r, unit.length) : 0);
    const [lo, hi] = BLANKS[grade];
    const blanks = Math.min(lo + int(r, hi - lo + 1), MAX_LEN - shownLen);
    const shown = Array.from({ length: shownLen }, (_, i) => unit[i % unit.length]!);
    const continuation = Array.from({ length: blanks }, (_, i) => unit[(shownLen + i) % unit.length]!);
    if (blanks < 1 || ambiguous(shown, continuation)) continue;
    const tray = shuffle(r, letters.map((l) => token.get(l)!));
    return { grade, unit, shown, blanks, tray };
  }
  throw new Error(`patternPuzzle: no dealable puzzle for grade ${grade} seed ${seed}`);
}

/** What the blanks should hold, in order. */
export const patternSolution = (p: PatternPuzzle): Token[] =>
  Array.from({ length: p.blanks }, (_, i) => p.unit[(p.shown.length + i) % p.unit.length]!);

/** The blanks (by index) that do not hold what the pattern needs; an empty blank is wrong. Empty result means solved. */
export function checkPattern(p: PatternPuzzle, filled: readonly (Token | null)[]): number[] {
  if (filled.length !== p.blanks) throw new RangeError(`the filled row must have ${p.blanks} places`);
  const sol = patternSolution(p);
  const wrong: number[] = [];
  sol.forEach((t, i) => {
    const got = filled[i];
    if (!got || tokenKey(got) !== tokenKey(t)) wrong.push(i);
  });
  return wrong;
}
