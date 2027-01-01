/**
 * Spin it: a round design of `wedges` equal wedges, each with an inner and an outer cell. The top wedge (wedge 0) is given
 * in full; the child paints the rest so every wedge repeats it, which is what circular symmetry is (one motif at equal turns
 * around a centre). The answer is the copy (`spinSolution`), derived and never stored, so every dealt puzzle has exactly one
 * right fill.
 */
import { COLOUR_NAMES, type ColourName } from '../colours.ts';
import type { ShapeName } from '../figure.ts';
import { int, pick, seeded, shuffle } from './rng.ts';

export type SpinGrade = 4 | 5;
export const isSpinGrade = (g: number): g is SpinGrade => g === 4 || g === 5;

export type SpinCell = ColourName | null;
/** 0 is the inner ring, 1 the outer ring. */
export type Ring = 0 | 1;
export type SpinRef = { wedge: number; ring: Ring };

export type SpinPuzzle = {
  grade: SpinGrade;
  wedges: number;
  /** The colours the child may paint with. */
  colours: readonly ColourName[];
  /** `shapes[i]` is drawn in every cell painted `colours[i]`, so the match never rests on colour alone. */
  shapes: readonly ShapeName[];
  /** `wedges` rows of [inner, outer]. Row 0 is complete; every other row gives at most one cell, equal to row 0's. */
  given: readonly (readonly [SpinCell, SpinCell])[];
};

const SIZE: Record<SpinGrade, { wedges: number; colours: number }> = { 4: { wedges: 4, colours: 2 }, 5: { wedges: 6, colours: 3 } };
const SHAPES: readonly ShapeName[] = ['circle', 'square', 'triangle', 'rectangle'];
/** The chance that one of the two cells of a non-top wedge is given. */
const REVEAL = 0.6;

export function spinPuzzle(grade: number, seed: number): SpinPuzzle {
  if (!isSpinGrade(grade)) throw new RangeError(`the spin toy covers Grades 4 and 5, not ${grade}`);
  const { wedges, colours: n } = SIZE[grade];
  const r = seeded(seed);
  const colours = shuffle(r, COLOUR_NAMES).slice(0, n);
  const shapes = shuffle(r, SHAPES).slice(0, n);
  const inner = colours[int(r, n)]!;
  const outer = pick(r, colours.filter((c) => c !== inner));
  const given: [SpinCell, SpinCell][] = [[inner, outer]];
  for (let w = 1; w < wedges; w++) {
    const row: [SpinCell, SpinCell] = [null, null];
    if (r() < REVEAL) {
      const ring = int(r, 2) as Ring;
      row[ring] = ring === 0 ? inner : outer;
    }
    given.push(row);
  }
  return { grade, wedges, colours, shapes, given };
}

/** Every wedge is a copy of the top one. */
export function spinSolution(p: SpinPuzzle): [SpinCell, SpinCell][] {
  const [inner, outer] = p.given[0]!;
  return Array.from({ length: p.wedges }, (): [SpinCell, SpinCell] => [inner, outer]);
}

/** What the child starts with: the given cells, as a copy they may change. */
export const emptySpin = (p: SpinPuzzle): [SpinCell, SpinCell][] => p.given.map((row): [SpinCell, SpinCell] => [row[0], row[1]]);

/** The cells of the child's fill that are not what the copy needs. Empty means solved. */
export function checkSpin(p: SpinPuzzle, filled: readonly (readonly [SpinCell, SpinCell])[]): SpinRef[] {
  if (filled.length !== p.wedges) throw new RangeError(`the filled wheel must have ${p.wedges} wedges`);
  const wrong: SpinRef[] = [];
  spinSolution(p).forEach((row, wedge) => {
    for (const ring of [0, 1] as const) if (filled[wedge]![ring] !== row[ring]) wrong.push({ wedge, ring });
  });
  return wrong;
}
