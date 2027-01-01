export * from './rng.ts';
export * from './mirror.ts';
export * from './pattern.ts';
export * from './spin.ts';
export * from './shade.ts';

/** The art room's «make» toys. Append, never insert: the order is the shelf's order and the store's keys. */
export const MAKE_TOYS = ['mirror', 'pattern'] as const;
export type MakeToy = (typeof MAKE_TOYS)[number];

/** A cell the child may paint, drawn a shade off the paper (1.16:1, only a hint). The meaning is carried by the mirror line and the dashed/ringed cells, not by this shade. */
export const MAKE_FREE = '#ECE9DF';
