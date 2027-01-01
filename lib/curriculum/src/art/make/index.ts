export * from './rng.ts';
export * from './mirror.ts';
export * from './pattern.ts';
export * from './spin.ts';
export * from './shade.ts';
import { isMakeGrade } from './mirror.ts';
import { isSpinGrade } from './spin.ts';

/** The art room's «make» toys. Append, never insert: the order is the shelf's order and the store's keys. */
export const MAKE_TOYS = ['mirror', 'pattern', 'spin', 'shade'] as const;
export type MakeToy = (typeof MAKE_TOYS)[number];

/** The toys a grade's shelf shows: Grades 1-3 the mirror and the pattern, Grades 4-5 the wheel and the shades, else none. */
export const toysForGrade = (g: number): readonly MakeToy[] => (isMakeGrade(g) ? ['mirror', 'pattern'] : isSpinGrade(g) ? ['spin', 'shade'] : []);

/** A cell the child may paint, drawn a shade off the paper (1.16:1, only a hint). The meaning is carried by the mirror line and the dashed/ringed cells, not by this shade. */
export const MAKE_FREE = '#ECE9DF';
