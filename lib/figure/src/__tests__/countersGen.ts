import type { CountersFigure } from '../index.ts';

// Fixtures later tasks import (they live here so a file that only needs them does not re-run the gate tests).

/** 34: three tens rods and four ones cubes. */
export const COUNTERS_TENS = { kind: 'counters', mode: 'base-ten', tens: 3, ones: 4 };
/** A ten-frame with six cells filled (and four empty). */
export const COUNTERS_FRAME = { kind: 'counters', mode: 'ten-frame', filled: 6 };
/** 15 circles with 6 crossed out: 15 - 6 = 9. */
export const COUNTERS_TAKEN = { kind: 'counters', mode: 'groups', shape: 'circle', groups: [{ n: 15, crossed: 6 }] };
/** Two groups of squares, none crossed out: 7 and 5. */
export const COUNTERS_TWO = { kind: 'counters', mode: 'groups', shape: 'square', groups: [{ n: 7 }, { n: 5 }] };

// A seeded generator, so a failure names its figure.
function rng(seed: number) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  return { rnd, int, pick };
}

/** A random VALID counters figure of any mode. */
export function randomCounters(seed: number): CountersFigure {
  const r = rng(seed);
  const mode = r.pick(['base-ten', 'ten-frame', 'groups'] as const);
  if (mode === 'base-ten') {
    for (;;) {
      const tens = r.int(0, 9);
      const ones = r.int(0, 9);
      if (tens + ones > 0) return { kind: 'counters', mode, tens, ones };
    }
  }
  if (mode === 'ten-frame') {
    if (r.rnd() < 0.5) return { kind: 'counters', mode, filled: r.int(0, 10) };
    const frames = r.pick([1, 2] as const);
    return { kind: 'counters', mode, filled: r.int(0, 10 * frames), frames };
  }
  const shape = r.pick(['circle', 'square', 'star'] as const);
  let left = 20;
  const count = r.int(1, 4);
  const groups: { n: number; crossed?: number }[] = [];
  for (let i = 0; i < count; i++) {
    const n = r.int(1, Math.max(1, left - (count - 1 - i)));
    left -= n;
    groups.push(r.rnd() < 0.5 ? { n, crossed: r.int(0, n) } : { n });
  }
  return { kind: 'counters', mode, shape, groups };
}
