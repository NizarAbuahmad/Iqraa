/**
 * Shade it: one colour in several tones, dealt out of order. The child swaps swatches until they run from the lightest to the
 * darkest. The right order is the tones sorted (`shadeSolution`), derived and never stored; a tone's rank is never part of the
 * puzzle. `colours.ts` makes a higher tone darker (a test pins that the luminance falls for every colour).
 */
import { COLOUR_NAMES, type ColourName, type Tone } from '../colours.ts';
import { pick, seeded, shuffle } from './rng.ts';

export type ShadeGrade = 4 | 5;
export const isShadeGrade = (g: number): g is ShadeGrade => g === 4 || g === 5;

export type ShadePuzzle = { grade: ShadeGrade; colour: ColourName; /** Left to right, as dealt. */ order: readonly Tone[] };

const TONES: readonly Tone[] = [0, 1, 2, 3, 4];
const COUNT: Record<ShadeGrade, number> = { 4: 3, 5: 5 };

const inOrder = (xs: readonly Tone[]): boolean => xs.every((x, i) => i === 0 || xs[i - 1]! < x);

export function shadePuzzle(grade: number, seed: number): ShadePuzzle {
  if (!isShadeGrade(grade)) throw new RangeError(`the shade toy covers Grades 4 and 5, not ${grade}`);
  const r = seeded(seed);
  const colour = pick(r, COLOUR_NAMES);
  for (let tries = 0; tries < 200; tries++) {
    const order = shuffle(r, TONES).slice(0, COUNT[grade]);
    if (!inOrder(order)) return { grade, colour, order };
  }
  throw new Error(`shadePuzzle: no dealable puzzle for grade ${grade} seed ${seed}`);
}

/** Lightest (tone 0) to darkest (tone 4). */
export const shadeSolution = (p: ShadePuzzle): Tone[] => [...p.order].sort((a, b) => a - b);

/** The places of the child's row that are not where they belong. Empty means solved. */
export function checkShade(p: ShadePuzzle, current: readonly Tone[]): number[] {
  if (current.length !== p.order.length) throw new RangeError(`the row must have ${p.order.length} swatches`);
  const want = shadeSolution(p);
  const wrong: number[] = [];
  want.forEach((t, i) => { if (current[i] !== t) wrong.push(i); });
  return wrong;
}
