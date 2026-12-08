import type { ChartFigure } from '../index.ts';

// Fixtures later tasks import (they live here so a file that only needs them does not re-run the gate tests).

/** Fruit sold, step 2: values 6, 10, 4, 6 (no value + 1 is something the chart determines, and the mean 6.5 is not a whole number). */
export const BAR_FRUIT = {
  kind: 'chart', mode: 'bar', step: 2,
  items: [{ name: 'تفاح', value: 6 }, { name: 'موز', value: 10 }, { name: 'برتقال', value: 4 }, { name: 'عنب', value: 6 }],
};
/** Five columns on a scale of ten with two empty ones (the tallest is 50, five intervals; the axis runs to 60). Latin names. */
export const BAR_SPARSE = {
  kind: 'chart', mode: 'bar', step: 10,
  items: [{ name: 'Cats', value: 0 }, { name: 'Dogs', value: 10 }, { name: 'Birds', value: 50 }, { name: 'Fish', value: 20 }, { name: 'Cows', value: 0 }],
};
/** Pets, one star stands for 2: 8, 6 and 10 animals. */
export const PICTO_PETS = {
  kind: 'chart', mode: 'picto', symbol: 'star', each: 2,
  items: [{ name: 'قطط', n: 4 }, { name: 'كلاب', n: 3 }, { name: 'طيور', n: 5 }],
};
/** Two rows of circles, one circle standing for one child: 6 boys and 4 girls. */
export const PICTO_TWO = {
  kind: 'chart', mode: 'picto', symbol: 'circle', each: 1,
  items: [{ name: 'ولد', n: 6 }, { name: 'بنت', n: 4 }],
};

// A seeded generator, so a failure names its figure.
function rng(seed: number) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  return { rnd, int, pick };
}

/** Names of at most 8 characters (a bar's limit), Arabic or Latin, distinct within each list. */
export const SHORT_NAMES = [
  ['تفاح', 'موز', 'برتقال', 'عنب', 'فراولة', 'مشمش', 'خوخ', 'كرز', 'تين', 'رمان'],
  ['Cats', 'Dogs', 'Birds', 'Fish', 'Cows', 'Hens', 'Ducks', 'Goats'],
] as const;
/** Names up to the picto limit of 14 characters, spaces included. */
export const LONG_NAMES = [
  ['سيارات حمراء', 'دراجات هوائية', 'قطط صغيرة', 'كلاب كبيرة', 'طيور ملونة', 'أسماك الزينة', 'أشجار عالية', 'ورود جميلة', 'تفاح'],
  ['Red cars', 'Blue bicycles', 'Little cats', 'Big dogs', 'Green birds', 'Gold fish', 'Tall trees', 'Pink roses'],
] as const;

const shuffle = <T,>(xs: readonly T[], r: ReturnType<typeof rng>): T[] => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = r.int(0, i); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
};

/** A random VALID bar chart: 2-6 columns, a step from the set, the tallest at 1-9 intervals (the axis adds one more), never all zero. */
export function randomBar(seed: number): Extract<ChartFigure, { mode: 'bar' }> {
  const r = rng(seed);
  const names = shuffle(r.pick(SHORT_NAMES), r);
  const n = r.int(2, 6);
  const step = r.pick([1, 2, 5, 10, 20, 25, 50] as const);
  const top = Math.min(9, Math.floor(100 / step));
  const intervals = r.int(1, top);
  const counts = Array.from({ length: n }, () => r.int(0, intervals));
  counts[r.int(0, n - 1)] = intervals;
  return { kind: 'chart', mode: 'bar', step, items: counts.map((k, i) => ({ name: names[i]!, value: k * step })) };
}

/** A random VALID pictograph: 2-8 rows, each row 0-10 symbols, 1-40 in all, names up to 14 characters. */
export function randomPicto(seed: number): Extract<ChartFigure, { mode: 'picto' }> {
  const r = rng(seed);
  const names = shuffle(r.pick(LONG_NAMES), r);
  const rows = r.int(2, 8);
  const ns = Array.from({ length: rows }, () => r.int(0, 10));
  let total = ns.reduce((a, b) => a + b, 0);
  for (let i = 0; total > 40; i = (i + 1) % rows) if (ns[i]! > 0) { ns[i]!--; total--; }
  if (total === 0) ns[0] = 1;
  return {
    kind: 'chart', mode: 'picto', symbol: r.pick(['star', 'circle', 'square'] as const), each: r.pick([1, 2, 5, 10] as const),
    items: ns.map((n, i) => ({ name: names[i]!, n })),
  };
}
