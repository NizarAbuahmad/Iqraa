import type { NumberLineFigure } from '../index.ts';

// Fixtures later tasks import (they live here so a file that only needs them does not re-run the gate tests).
const chain = (...ticks: number[]) => ticks.slice(1).map((to, i) => ({ from: ticks[i]!, to }));

/** 6 + 5: start given, five jumps right, land on an unknown. */
export const LINE_JUMP_ADD = {
  kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends',
  points: [{ at: 6, show: 'given' }, { at: 11, show: 'unknown', letter: '?' }],
  jumps: chain(6, 7, 8, 9, 10, 11),
};
/** 15 − 4: start given, four jumps left, land on an unknown. */
export const LINE_JUMP_SUB = {
  kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends',
  points: [{ at: 15, show: 'given' }, { at: 11, show: 'unknown', letter: '?' }],
  jumps: chain(15, 14, 13, 12, 11),
};
/** One unknown point on a line of tens. */
export const LINE_POINT = {
  kind: 'number-line', from: 200, to: 300, step: 10, labels: 'ends',
  points: [{ at: 240, show: 'unknown', letter: '?' }],
};
/** Both ends of a five-jump chain are given and nothing is unknown: «how many jumps?». */
export const LINE_COUNT_JUMPS = {
  kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends',
  points: [{ at: 4, show: 'given' }, { at: 9, show: 'given' }],
  jumps: chain(4, 5, 6, 7, 8, 9),
};

// A seeded generator, so a failure names its line.
export function lineRng(seed: number) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  return { rnd, int, pick };
}

const STEPS = [1, 2, 5, 10, 20, 50, 100] as const;

/**
 * A random VALID number line. `unknown: true` puts one unknown point on it (never on an end tick, and the
 * labels are then `ends` or `none`, never `every`); `unknown: false` has none; absent, it is a coin toss.
 */
export function randomLine(seed: number, opts?: { unknown?: boolean }): NumberLineFigure {
  const r = lineRng(seed);
  const wantUnknown = opts?.unknown ?? r.rnd() < 0.5;
  for (;;) {
    const step = r.pick(STEPS);
    const maxN = Math.min(20, Math.floor(1000 / step));
    const n = r.int(wantUnknown ? 3 : 2, maxN);
    if (n < (wantUnknown ? 3 : 2)) continue;
    const from = step * r.int(0, Math.floor((1000 - n * step) / step));
    const to = from + n * step;
    const tick = (i: number) => from + i * step;
    const labels = wantUnknown ? r.pick(['ends', 'none'] as const) : r.pick(['ends', 'none', 'every'] as const);

    const used = new Set<number>();
    const points: NonNullable<NumberLineFigure['points']> = [];
    if (wantUnknown) {
      const i = r.int(1, n - 1);
      used.add(i);
      points.push({ at: tick(i), show: 'unknown', letter: '?' });
    }
    for (let k = r.int(0, 2); k > 0; k--) {
      const i = r.int(0, n);
      if (used.has(i)) continue;
      used.add(i);
      points.push({ at: tick(i), show: 'given' });
    }
    let jumps: { from: number; to: number }[] | undefined;
    if (r.rnd() < 0.55) {
      const dir = r.pick([1, -1] as const);
      const lens: number[] = [];
      for (let k = r.int(1, 10); k > 0; k--) lens.push(r.int(1, 3));
      while (lens.reduce((a, b) => a + b, 0) > n) lens.pop();
      if (lens.length > 0) {
        const total = lens.reduce((a, b) => a + b, 0);
        let i = dir === 1 ? r.int(0, n - total) : r.int(total, n);
        jumps = lens.map(len => { const a = i; i += dir * len; return { from: tick(a), to: tick(i) }; });
      }
    }
    if (points.length === 0 && !jumps) continue;
    return { kind: 'number-line', from, to, step, labels, ...(points.length > 0 ? { points } : {}), ...(jumps ? { jumps } : {}) };
  }
}
