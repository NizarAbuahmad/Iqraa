export * from './rng.ts';
export * from './mirror.ts';
export * from './pattern.ts';

/** The art room's «make» toys. Append, never insert: the order is the shelf's order and the store's keys. */
export const MAKE_TOYS = ['mirror', 'pattern'] as const;
export type MakeToy = (typeof MAKE_TOYS)[number];

/** A cell the child may paint, drawn a shade off the paper so it reads as «your side» without relying on colour alone. */
export const MAKE_FREE = '#ECE9DF';
