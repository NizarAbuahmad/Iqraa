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

/** Quiz marks on an axis 4..10, 14 dots: values 4, 6×3, 7×3, 8×4, 9×2, 10. Mode 8, median 7.5 (an even count, ending in .5), mean 103/14 (not one decimal). */
export const DOT_QUIZ = { kind: 'chart', mode: 'dot', from: 4, to: 10, counts: [1, 0, 3, 3, 4, 2, 1] };
/** An axis wider than its data and a TIE for the mode: values 2×3, 3, 4×3 on 1..5 (nothing at either end). Median 3, mean 3. */
export const DOT_SPARSE = { kind: 'chart', mode: 'dot', from: 1, to: 5, counts: [0, 3, 1, 3, 0] };
/** Ages: 12 15 18 / 20 23 23 24 27 / 31 34 / 42 49. 12 values, median 23.5, mode 23, mean 26.5, range 37. */
export const STEM_AGES = {
  kind: 'chart', mode: 'stem-leaf',
  rows: [{ stem: 1, leaves: [2, 5, 8] }, { stem: 2, leaves: [0, 3, 3, 4, 7] }, { stem: 3, leaves: [1, 4] }, { stem: 4, leaves: [2, 9] }],
};
/** An empty stem in the middle (legal): 4 7 / 10 12 12 / (nothing in the twenties) / 35. 6 values, median 11, mode 12. */
export const STEM_EMPTY_ROW = {
  kind: 'chart', mode: 'stem-leaf',
  rows: [{ stem: 0, leaves: [4, 7] }, { stem: 1, leaves: [0, 2, 2] }, { stem: 2, leaves: [] }, { stem: 3, leaves: [5] }],
};

/** A random VALID dot plot: an axis of 2-13 integers (from 0..100), 0-8 dots on each, 1-40 in all. */
export function randomDot(seed: number): Extract<ChartFigure, { mode: 'dot' }> {
  const r = rng(seed);
  const span = r.int(1, 12);
  const from = r.int(0, 100 - span);
  const counts = Array.from({ length: span + 1 }, () => r.int(0, 8));
  let total = counts.reduce((a, b) => a + b, 0);
  for (let i = 0; total > 40; i = (i + 1) % counts.length) if (counts[i]! > 0) { counts[i]!--; total--; }
  if (total === 0) counts[r.int(0, span)] = 1;
  return { kind: 'chart', mode: 'dot', from, to: from + span, counts };
}

/** A random VALID stem-and-leaf plot: 2-8 consecutive stems (0..99), sorted leaves 0..9, at most 10 a row, 1-40 in all; a middle row may be empty. */
export function randomStem(seed: number): Extract<ChartFigure, { mode: 'stem-leaf' }> {
  const r = rng(seed);
  const n = r.int(2, 8);
  const first = r.int(0, 99 - (n - 1));
  const rows = Array.from({ length: n }, (_, i) => ({
    stem: first + i,
    leaves: Array.from({ length: r.int(0, 10) }, () => r.int(0, 9)).sort((a, b) => a - b),
  }));
  let total = rows.reduce((a, row) => a + row.leaves.length, 0);
  for (let i = 0; total > 40; i = (i + 1) % n) if (rows[i]!.leaves.length > 0) { rows[i]!.leaves.pop(); total--; }
  if (total === 0) rows[r.int(0, n - 1)]!.leaves = [r.int(0, 9)];
  return { kind: 'chart', mode: 'stem-leaf', rows };
}

/** Cars counted at a crossing: 7, 12, 5, 3 tallies (27 in all). Two full groups of five and a remainder in the first rows; nothing is a datum the chart prints. */
export const TALLY_CARS = {
  kind: 'chart', mode: 'tally',
  items: [{ name: 'حمراء', n: 7 }, { name: 'زرقاء', n: 12 }, { name: 'بيضاء', n: 5 }, { name: 'سوداء', n: 3 }],
};
/** An empty row, a row of exactly five groups (25, the most) and a single stroke; Latin names. 36 in all. */
export const TALLY_SPARSE = {
  kind: 'chart', mode: 'tally',
  items: [{ name: 'Cats', n: 0 }, { name: 'Dogs', n: 25 }, { name: 'Birds', n: 1 }, { name: 'Fish', n: 10 }],
};
/** Noon temperature on five days, step 5: 10, 15, 25, 20, 30. The axis runs to 35 (one step above the tallest). */
export const LINE_TEMP = {
  kind: 'chart', mode: 'line', step: 5,
  items: [{ name: 'الأحد', value: 10 }, { name: 'الاثنين', value: 15 }, { name: 'الثلاثاء', value: 25 }, { name: 'الأربعاء', value: 20 }, { name: 'الخميس', value: 30 }],
};
/** Values on both edges of the axis (0, and the highest the step allows) and a flat run: 0, 9, 9, 3 on a step of 1 (nine intervals, the axis runs to 10). Latin names. */
export const LINE_FLAT_EDGE = {
  kind: 'chart', mode: 'line', step: 1,
  items: [{ name: 'Jan', value: 0 }, { name: 'Feb', value: 9 }, { name: 'Mar', value: 9 }, { name: 'Apr', value: 3 }],
};
/** Pupils choosing a sport, boys against girls, step 5; no category is a tie. */
export const DBAR_SPORTS = {
  kind: 'chart', mode: 'double-bar', step: 5, series: ['أولاد', 'بنات'],
  items: [{ name: 'كرة', a: 20, b: 10 }, { name: 'سباحة', a: 15, b: 25 }, { name: 'جري', a: 30, b: 5 }],
};
/** The widest legal one: 4 categories of 8 letters, series names of 10, nine intervals of ten (the axis runs to 100), a zero and no ties. */
export const DBAR_TIGHT = {
  kind: 'chart', mode: 'double-bar', step: 10, series: ['This month', 'Last month'],
  items: [{ name: 'Football', a: 90, b: 40 }, { name: 'Swimming', a: 0, b: 60 }, { name: 'Handball', a: 30, b: 80 }, { name: 'Cycling', a: 70, b: 20 }],
};

/** Series names (a legend), at most 10 characters, two to a pair. */
export const SERIES_NAMES = [['أولاد', 'بنات'], ['صباحا', 'مساء'], ['Boys', 'Girls'], ['This month', 'Last month']] as const;

/** A random VALID tally chart: 2-6 rows, 0-25 tallies a row, 1-80 in all, names up to 8 characters. */
export function randomTally(seed: number): Extract<ChartFigure, { mode: 'tally' }> {
  const r = rng(seed);
  const names = shuffle(r.pick(SHORT_NAMES), r);
  const rows = r.int(2, 6);
  const ns = Array.from({ length: rows }, () => r.int(0, 25));
  let total = ns.reduce((a, b) => a + b, 0);
  for (let i = 0; total > 80; i = (i + 1) % rows) if (ns[i]! > 0) { ns[i]!--; total--; }
  if (total === 0) ns[0] = 1;
  return { kind: 'chart', mode: 'tally', items: ns.map((n, i) => ({ name: names[i]!, n })) };
}

/** A random VALID line graph: 3-6 points, a step from the set, the tallest at 1-9 intervals, never all equal. */
export function randomLine(seed: number): Extract<ChartFigure, { mode: 'line' }> {
  const r = rng(seed);
  const names = shuffle(r.pick(SHORT_NAMES), r);
  const n = r.int(3, 6);
  const step = r.pick([1, 2, 5, 10, 20, 25, 50] as const);
  const intervals = r.int(1, Math.min(9, Math.floor(100 / step)));
  const ks = Array.from({ length: n }, () => r.int(0, intervals));
  ks[r.int(0, n - 1)] = intervals;
  if (ks.every(k => k === ks[0])) ks[(ks.indexOf(intervals) + 1) % n] = 0;
  return { kind: 'chart', mode: 'line', step, items: ks.map((k, i) => ({ name: names[i]!, value: k * step })) };
}

/** A random VALID double bar graph: 2-4 categories × 2 series, a step from the set, the tallest at 1-9 intervals, never all zero, never a tie in every category. */
export function randomDbar(seed: number): Extract<ChartFigure, { mode: 'double-bar' }> {
  const r = rng(seed);
  const names = shuffle(r.pick(SHORT_NAMES), r);
  const series = r.pick(SERIES_NAMES);
  const n = r.int(2, 4);
  const step = r.pick([1, 2, 5, 10, 20, 25, 50] as const);
  const intervals = r.int(1, Math.min(9, Math.floor(100 / step)));
  const pairs = Array.from({ length: n }, () => [r.int(0, intervals), r.int(0, intervals)] as [number, number]);
  const at = r.int(0, n - 1);
  pairs[at] = [intervals, r.int(0, intervals - 1)];
  return {
    kind: 'chart', mode: 'double-bar', step, series: [series[0], series[1]],
    items: pairs.map(([a, b], i) => ({ name: names[i]!, a: a * step, b: b * step })),
  };
}

/** Favourite sport, percent; the third sector (20) is the unknown. No printed share equals it (40, 25, 15), so no key is a leak. */
export const PIE_SPORTS = {
  kind: 'chart', mode: 'pie', unit: 'percent',
  items: [{ name: 'كرة', value: 40 }, { name: 'سباحة', value: 25 }, { name: 'جري', value: 20 }, { name: 'تنس', value: 15 }],
  unknown: 2,
};
/** Degrees, five sectors (two of 45), a printed total of 72 (counts 24 18 12 9 9), the third sector (60) the unknown. Latin names. */
export const PIE_DEGREES = {
  kind: 'chart', mode: 'pie', unit: 'degree',
  items: [{ name: 'Maths', value: 120 }, { name: 'Science', value: 90 }, { name: 'Art', value: 60 }, { name: 'Music', value: 45 }, { name: 'Sport', value: 45 }],
  unknown: 2, total: 72,
};
/** Two sectors, every one labelled (no unknown). */
export const PIE_TWO = {
  kind: 'chart', mode: 'pie', unit: 'percent',
  items: [{ name: 'نعم', value: 65 }, { name: 'لا', value: 35 }],
};
/** Heights in cm: classes 140-149 … 180-189, step 5 (counts 5 15 30 20 10, 80 in all). */
export const HIST_HEIGHTS = { kind: 'chart', mode: 'histogram', step: 5, from: 140, width: 10, counts: [5, 15, 30, 20, 10] };
/** The edge: eight classes of 12 ending at 995, three-digit labels at both ends, an empty class, step 2 (the tallest is 8 steps). */
export const HIST_EDGE = { kind: 'chart', mode: 'histogram', step: 2, from: 900, width: 12, counts: [4, 0, 10, 16, 12, 8, 2, 6] };
/** Marks on an axis 0..50 by 5: 5, 15, 25, 35, 45. Every mark is on a tick (so every mark is also an axis label). */
export const BOX_MARKS = { kind: 'chart', mode: 'box', from: 0, to: 50, tick: 5, min: 5, q1: 15, median: 25, q3: 35, max: 45 };
/** A narrow box on a 12-interval axis 20..32 by 1: the median sits on the lower quartile, a long upper whisker. */
export const BOX_NARROW = { kind: 'chart', mode: 'box', from: 20, to: 32, tick: 1, min: 21, q1: 25, median: 25, q3: 26, max: 31 };

/** A random VALID pie: 2-6 sectors, percent or degrees, at most one unknown, optionally a total. */
export function randomPie(seed: number): Extract<ChartFigure, { mode: 'pie' }> {
  const r = rng(seed);
  const names = shuffle(r.pick(SHORT_NAMES), r);
  const n = r.int(2, 6);
  const degree = r.rnd() < 0.5;
  const unitsTotal = degree ? 72 : 100;
  const parts: number[] = [];
  let left = unitsTotal;
  for (let i = 0; i < n - 1; i++) {
    const v = r.int(1, left - (n - 1 - i));
    parts.push(v);
    left -= v;
  }
  parts.push(left);
  const items = shuffle(parts, r).map((v, i) => ({ name: names[i]!, value: degree ? v * 5 : v }));
  return {
    kind: 'chart', mode: 'pie', unit: degree ? 'degree' : 'percent', items,
    ...(r.rnd() < 0.6 ? { unknown: r.int(0, n - 1) } : {}),
    ...(r.rnd() < 0.4 ? { total: r.int(1, 1000) } : {}),
  };
}

/** A random VALID histogram: 2-8 classes, a step from the set, the tallest at 1-9 steps, never all zero, the last class ends at or below 999. */
export function randomHist(seed: number): Extract<ChartFigure, { mode: 'histogram' }> {
  const r = rng(seed);
  const n = r.int(2, 8);
  const from = r.int(0, 900);
  const width = r.int(1, Math.min(100, Math.floor((1000 - from) / n)));
  const step = r.pick([1, 2, 5, 10, 20, 25, 50] as const);
  const intervals = r.int(1, Math.min(9, Math.floor(100 / step)));
  const ks = Array.from({ length: n }, () => r.int(0, intervals));
  ks[r.int(0, n - 1)] = intervals;
  return { kind: 'chart', mode: 'histogram', step, from, width, counts: ks.map(k => k * step) };
}

/** A random VALID box plot: an axis of 1-12 intervals of 1, 2, 5 or 10 inside 0..200, five marks on ticks with min < max. */
export function randomBox(seed: number): Extract<ChartFigure, { mode: 'box' }> {
  const r = rng(seed);
  const tick = r.pick([1, 2, 5, 10] as const);
  const intervals = r.int(1, 12);
  const first = r.int(0, Math.floor((200 - intervals * tick) / tick));
  const ks = Array.from({ length: 5 }, () => r.int(0, intervals)).sort((a, b) => a - b);
  if (ks[0] === ks[4]) { if (ks[4]! < intervals) ks[4] = ks[4]! + 1; else ks[0] = ks[0]! - 1; ks.sort((a, b) => a - b); }
  const at = (k: number) => (first + k) * tick;
  return {
    kind: 'chart', mode: 'box', from: first * tick, to: (first + intervals) * tick, tick,
    min: at(ks[0]!), q1: at(ks[1]!), median: at(ks[2]!), q3: at(ks[3]!), max: at(ks[4]!),
  };
}

/** Marks of 40 pupils in classes of 10 from 20: frequencies 5, 5, 10, 10, 10 → cumulative 5, 10, 20, 30, 40 on a scale of 5 (8 steps; the axis runs to 45). */
export const OGIVE_MARKS = { kind: 'chart', mode: 'ogive', step: 5, from: 20, width: 10, cum: [5, 10, 20, 30, 40] };
/** The live clause's worked example (`MORE_CHART_EXAMPLES.ogive`): classes of 10 from 15, a scale of 10, frequencies 20, 10, 10, 20, 20. No cumulative value is a printed boundary (15, 25 … 65) or the step. */
export const OGIVE_LIVE = { kind: 'chart', mode: 'ogive', step: 10, from: 15, width: 10, cum: [20, 30, 40, 60, 80] };
/** Eight classes of 20 from 0 with an empty first and last class (flat segments), total 90 = 9 steps of 10: the gate's edge. */
export const OGIVE_FLAT = { kind: 'chart', mode: 'ogive', step: 10, from: 0, width: 20, cum: [0, 10, 10, 40, 60, 80, 90, 90] };

/** A random VALID ogive: 3-8 classes, a step from the set, non-decreasing multiples of the step, the total 1-9 steps and at most 200. */
export function randomOgive(seed: number): Extract<ChartFigure, { mode: 'ogive' }> {
  const r = rng(seed);
  const n = r.int(3, 8);
  const step = r.pick([1, 2, 5, 10, 20] as const);
  const width = r.pick([1, 2, 5, 10, 20, 25, 50] as const);
  const from = 10 * r.int(0, Math.floor((1000 - n * width) / 10 / 2));
  const topSteps = Math.min(9, Math.floor(200 / step));
  const total = r.int(1, topSteps);
  const marks = Array.from({ length: n - 1 }, () => r.int(0, total)).sort((a, b) => a - b);
  const cum = [...marks, total].map(k => k * step);
  return { kind: 'chart', mode: 'ogive', step, from, width, cum };
}

/** Television time in minutes: classes 0–10, 10–20, 20–40, 40–60 (widths 10, 10, 20, 20), densities 2, 5, 4, 1 → frequencies 20, 50, 80, 20 (total 170). The densest class (10–20) is NOT the one with the most (20–40): the lesson's point. */
export const DENSITY_TV = { kind: 'chart', mode: 'density-histogram', step: 1, edges: [0, 10, 20, 40, 60], densities: [2, 5, 4, 1] };
/** Six classes from 100 to 500 (widths 50, 50, 100, 100, 50, 50), an empty last class, total 900: the class-count and total edges. */
export const DENSITY_WIDE = { kind: 'chart', mode: 'density-histogram', step: 1, edges: [100, 150, 200, 300, 400, 450, 500], densities: [1, 2, 4, 3, 1, 0] };

/** A random VALID density histogram: 3-6 classes of widths unit × (1..4), not all equal; densities multiples of the step, not all zero; total ≤ 999. */
export function randomDensity(seed: number): Extract<ChartFigure, { mode: 'density-histogram' }> {
  const r = rng(seed);
  for (;;) {
    const n = r.int(3, 6);
    const unit = r.pick([1, 2, 5, 10] as const);
    const mult = Array.from({ length: n }, () => r.int(1, 4));
    if (mult.every(m => m === mult[0])) continue;
    const edges = [5 * r.int(0, 20)];
    for (const m of mult) edges.push(edges[edges.length - 1]! + m * unit);
    const step = r.pick([1, 2, 5, 10] as const);
    const densities = Array.from({ length: n }, () => r.int(0, 9) * step);
    if (densities.every(d => d === 0)) continue;
    if (densities.reduce((s, d, i) => s + d * (edges[i + 1]! - edges[i]!), 0) > 999) continue;
    return { kind: 'chart', mode: 'density-histogram', step, edges, densities };
  }
}
