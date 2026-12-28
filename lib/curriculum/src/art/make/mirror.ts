/**
 * Finish the mirror: a grid mirrored about its vertical centre line. The left half (and the centre column when the
 * width is odd) is given; the child paints the right half. The answer is derived (`mirrorSolution`), never stored.
 */
import { COLOUR_NAMES, type ColourName } from '../colours.ts';
import { int, seeded, shuffle } from './rng.ts';

export type MakeGrade = 1 | 2 | 3;
export const isMakeGrade = (g: number): g is MakeGrade => g === 1 || g === 2 || g === 3;

export type Cell = ColourName | null;
export type CellRef = { row: number; col: number };

export type MirrorPuzzle = {
  grade: MakeGrade;
  w: number;
  h: number;
  /** The colours the child may paint with (one in Grade 1). */
  colours: readonly ColourName[];
  /** `h` rows × `givenCols(w)` columns: the left half, plus the centre column when `w` is odd. */
  given: readonly (readonly Cell[])[];
};

const SIZE: Record<MakeGrade, { w: number; h: number; colours: number }> = {
  1: { w: 4, h: 4, colours: 1 },
  2: { w: 5, h: 5, colours: 2 },
  3: { w: 6, h: 6, colours: 3 },
};

/** Columns that are given: the left half, and the centre column when the width is odd (it is its own mirror). */
export const givenCols = (w: number): number => Math.ceil(w / 2);
/** Columns the child paints: the right half. */
export const freeCols = (w: number): number => Math.floor(w / 2);

export function mirrorPuzzle(grade: number, seed: number): MirrorPuzzle {
  if (!isMakeGrade(grade)) throw new RangeError(`the art make toys cover Grades 1-3, not ${grade}`);
  const { w, h, colours: n } = SIZE[grade];
  const r = seeded(seed);
  const colours = shuffle(r, COLOUR_NAMES).slice(0, n);
  const gc = givenCols(w);
  const fc = freeCols(w);
  // The first `fc` columns are the ones that get mirrored; they must hold something to copy.
  const need = Math.ceil((h * fc) / 3);
  for (let tries = 0; tries < 1000; tries++) {
    const given = Array.from({ length: h }, () => Array.from({ length: gc }, (): Cell => (r() < 0.55 ? colours[int(r, colours.length)]! : null)));
    let filled = 0;
    for (const row of given) for (let c = 0; c < fc; c++) if (row[c] !== null) filled++;
    if (filled >= need) return { grade, w, h, colours, given };
  }
  throw new Error(`mirrorPuzzle: no dealable puzzle for grade ${grade} seed ${seed}`);
}

/** The right half the child should paint: `h` rows × `freeCols(w)` columns. */
export function mirrorSolution(p: MirrorPuzzle): Cell[][] {
  const gc = givenCols(p.w);
  return p.given.map((row) => Array.from({ length: freeCols(p.w) }, (_, j): Cell => row[p.w - 1 - (gc + j)]!));
}

export const emptyMirror = (p: MirrorPuzzle): Cell[][] => Array.from({ length: p.h }, () => Array.from({ length: freeCols(p.w) }, (): Cell => null));

/** The cells of the child's right half that are not what the mirror needs. Empty means solved. */
export function checkMirror(p: MirrorPuzzle, filled: readonly (readonly Cell[])[]): CellRef[] {
  const fc = freeCols(p.w);
  if (filled.length !== p.h || filled.some((row) => row.length !== fc)) throw new RangeError(`the filled grid must be ${p.h} rows of ${fc}`);
  const wrong: CellRef[] = [];
  mirrorSolution(p).forEach((row, r) => row.forEach((v, c) => {
    if (filled[r]![c] !== v) wrong.push({ row: r, col: c });
  }));
  return wrong;
}
