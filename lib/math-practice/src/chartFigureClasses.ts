/**
 * Figure-bearing questions for three class-interval lessons (question figures slice 4c, spec 2026-12-11):
 *  - G6 «الجداول والمخططات التكرارية ذات الفئات» (`grouped_g6`): a histogram of equal classes, the existing `histogram` mode (R-N);
 *  - G10 «المنحنى التكراري التراكمي» (`cumulative`): a cumulative frequency curve, mode `ogive` (R-O);
 *  - G9 «المدرجات التكرارية» (`histogram_g9` kind 4): a histogram of unequal classes, mode `density-histogram` (R-P).
 * The rules of `chartFigure.ts` and `chartFigureMore.ts`: one parameter set per draft, the figure draws it, the answer is worked out
 * from the figure's own numbers, the stem states no datum (only class boundaries, which the drawing prints), and a numeric key is
 * never a printed boundary, the step, or a number the alt text states. Never `verified`, never a `check`: nothing has checked it.
 *
 * R-O: an ogive question asks only the total, a cumulative frequency at a printed boundary, or one class's frequency. The median,
 * quartiles and percentiles of `cumulative` stay words. R-P: a density question asks a class's frequency, the total, or the densest
 * class, never a density on its own.
 *
 * Imports are leaves only (`chartFigure.ts`, `topicKit.ts`, `@workspace/figure` types): `stats.ts` and `lessonFits.ts` import this file.
 */
import type { ChartFigure } from '@workspace/figure';
import { AS_DRAWN, byNearness, sum } from './chartFigure.ts';
import { int, pick, wrongsFrom, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';

export const CLASS_FAMILIES = [
  'g6hist_total', 'g6hist_tallest', 'g6hist_from',
  'ogive_total', 'ogive_at', 'ogive_class',
  'dens_freq', 'dens_total', 'dens_densest',
] as const;
export type ClassFamily = (typeof CLASS_FAMILIES)[number];
export const OGIVE_FAMILIES = ['ogive_total', 'ogive_at', 'ogive_class'] as const satisfies readonly ClassFamily[];
export const DENSITY_FAMILIES = ['dens_freq', 'dens_total', 'dens_densest'] as const satisfies readonly ClassFamily[];

/**
 * The families the `grouped` factory (`stats.ts`) may turn a Grade 6 kind into: kind 1 (how many from / below a mark) and kind 2
 * (a histogram's total, its tallest bar). A pure lookup, asked AFTER the kind is chosen; the caller also requires `grade === 6`.
 */
export function groupedClassFamilies(kind: number): readonly ClassFamily[] {
  return kind === 1 ? ['g6hist_from'] : kind === 2 ? ['g6hist_total', 'g6hist_tallest'] : [];
}

const eqOf = (family: ClassFamily, ...parts: Array<number | string | number[]>) => `chart ${family} ${parts.map(p => (Array.isArray(p) ? p.join(',') : String(p))).join(' ')}`;
/**
 * Whole-number wrong options for a COUNT: never «0» or less (a figured question that offers «0» as an option is a free elimination, and a
 * class never holds nothing in the options a student sees), and the filler steps above the key stay above zero too.
 */
const ints = (key: number, cands: number[]) => wrongsFrom(String(key), cands.filter(c => Number.isInteger(c) && c > 0).map(String), k => (key + k > 0 ? String(key + k) : ''));
const BOUNDS_EN = ' (answer with the class\'s two boundaries, as drawn)';

// ─── Grade 6: a histogram of equal classes (mode `histogram`) ───────────────

/** The two things the template's own stems count (`grouped`: «علامات طلاب صف في اختبار», «أطوال نباتات بالسنتيمتر»). */
const G6_CTX = [
  { what: 'علامات طلاب صف في اختبار', noun: 'الطلاب', whatEn: "a class's test marks" },
  { what: 'أطوال نباتات بالسنتيمتر', noun: 'النباتات', whatEn: 'plant heights in cm' },
];

function g6HistDraft(rng: Rng, diff: D, family: 'g6hist_total' | 'g6hist_tallest' | 'g6hist_from'): Draft {
  const ctx = pick(rng, G6_CTX);
  const w = pick(rng, [5, 10]);
  const s0 = w * int(rng, 0, 3);
  const n = diff === 'easy' ? 4 : 5; // the template's sizes (`grouped`: span(diff, 4, 5, 5))
  const step = diff === 'easy' ? 1 : 2; // counts 1..8 on a scale of one, or 2..16 on a scale of two (the bank draws 1..12)
  const starts = Array.from({ length: n }, (_, i) => s0 + i * w);
  const stated = [s0, s0 + n * w - 1, step]; // the histogram alt text states its span and step
  let counts: number[] = [];
  let ask: { i: number; up: boolean; key: number } | undefined;
  for (let tries = 0; tries < 5000 && counts.length === 0; tries++) {
    const c = Array.from({ length: n }, () => int(rng, 1, 8) * step);
    const top = Math.max(...c);
    if (c.filter(x => x === top).length !== 1) continue;
    if (family === 'g6hist_total' && (stated.includes(sum(c)) || starts.includes(sum(c)))) continue;
    if (family === 'g6hist_from') {
      const options = starts.flatMap((m, i) => (i === 0 ? [] : ([true, false] as const).flatMap(up => {
        const key = up ? sum(c.slice(i)) : sum(c.slice(0, i));
        return stated.includes(key) || starts.includes(key) ? [] : [{ i, up, key }];
      })));
      if (options.length === 0) continue;
      ask = options[int(rng, 0, options.length - 1)];
    }
    counts = c;
  }
  if (counts.length === 0) throw new Error('g6HistDraft: no counts found');
  const visual: ChartFigure = { kind: 'chart', mode: 'histogram', step, from: s0, width: w, counts };
  const label = (a: number) => `${a}–${a + w - 1}`;
  const total = sum(counts);
  const top = Math.max(...counts);
  const head = { ar: `يبيّن المدرج التكراري المجاور ${ctx.what}.`, en: `The histogram shows ${ctx.whatEn}.` };
  if (family === 'g6hist_total') {
    return { eq: eqOf(family, step, w, s0, counts), answer: String(total), wrongs: ints(total, [total - counts[0]!, top, total + w, n * top, total + step]), ar: `${head.ar} ما عدد ${ctx.noun} الكلي؟`, en: `${head.en} How many are there in all?`, visual };
  }
  if (family === 'g6hist_tallest') {
    const at = counts.indexOf(top);
    return { eq: eqOf(family, step, w, s0, counts), answer: label(starts[at]!), wrongs: byNearness(counts, at).slice(0, 3).map(j => label(starts[j]!)), ar: `${head.ar} ما الفئة التي يمثلها أطول عمود؟`, en: `${head.en} Which class has the tallest bar?${AS_DRAWN}`, visual };
  }
  const { i, up, key } = ask!;
  return {
    eq: eqOf(family, step, w, s0, counts, i, up ? 'up' : 'below'),
    answer: String(key),
    wrongs: ints(key, [total - key, key + counts[i]!, key - counts[i - 1]!, total, key + step]),
    ar: up ? `${head.ar} ما عدد ${ctx.noun} في الفئات من ${starts[i]} فأكثر؟` : `${head.ar} ما عدد ${ctx.noun} في الفئات الأقل من ${starts[i]}؟`,
    en: `${head.en} How many are in the classes ${up ? `from ${starts[i]} up` : `below ${starts[i]}`}?`,
    visual,
  };
}

// ─── Grade 10: the cumulative frequency curve (mode `ogive`) ─────────────────

/**
 * `max` is the largest class boundary the world can print: a test mark is out of 100, a customer waits at most two hours, a taxi covers
 * at most a couple of hundred kilometres in a day. The context is chosen AFTER the span, from the worlds the span fits in.
 */
const OGIVE_CTX = [
  { what: 'علامات طلبة صف في اختبار', noun: 'الطلبة', whatEn: "a class's test marks", max: 100 },
  { what: 'أزمنة انتظار زبائن بالدقيقة', noun: 'الزبائن', whatEn: "customers' waiting times in minutes", max: 120 },
  { what: 'مسافات يقطعها سائقو سيارات الأجرة في يوم بالكيلومتر', noun: 'السائقين', whatEn: 'the distances taxi drivers cover in a day, in km', max: 200 },
];

function ogiveDraft(rng: Rng, diff: D, family: (typeof OGIVE_FAMILIES)[number]): Draft {
  const w = pick(rng, [10, 20]); // the template's widths (`cumulative`)
  const s0 = w * int(rng, 0, 2);
  const n = diff === 'easy' ? 4 : diff === 'medium' ? 5 : 6; // the template's sizes
  const ctx = pick(rng, OGIVE_CTX.filter(c => s0 + n * w <= c.max)); // the taxi world takes every span (at most 160)
  // every point on a gridline (finding F4). A scale of 10 only with classes of 20: with classes of 10 every gridline value would be a
  // printed boundary, and a key may not equal one, so a hard paper on classes of 10 keeps the scale of 5.
  const step = diff === 'hard' && w === 20 ? 10 : 5;
  const edges = Array.from({ length: n + 1 }, (_, i) => s0 + i * w);
  const printed = [...edges, step]; // the boundaries are printed; the alt text states the first, the last and the step
  const free = (k: number) => k > 0 && !printed.includes(k);
  for (let tries = 0; tries < 5000; tries++) {
    const f = Array.from({ length: n }, () => int(rng, 0, 3) * step);
    const total = sum(f);
    if (total === 0 || total / step > 9) continue;
    if (f.filter(x => x === 0).length > 1) continue; // no curve that lies flat for most of the paper
    const cum = f.map((_, i) => sum(f.slice(0, i + 1)));
    const visual: ChartFigure = { kind: 'chart', mode: 'ogive', step, from: s0, width: w, cum };
    const head = { ar: `يبيّن المنحنى التكراري التراكمي المجاور ${ctx.what}.`, en: `The cumulative frequency curve shows ${ctx.whatEn}.` };
    if (family === 'ogive_total') {
      if (!free(total)) continue;
      return { eq: eqOf(family, step, w, s0, cum), answer: String(total), wrongs: ints(total, [cum[n - 2]!, total + step, total - step, total + f[n - 1]!, n * step, total + 2 * step, total - 2 * step]), ar: `${head.ar} ما عدد ${ctx.noun} الكلي؟`, en: `${head.en} How many are there in all?`, visual };
    }
    if (family === 'ogive_at') {
      // an interior upper boundary: edges[i] for i in 1..n-1, whose point is cum[i - 1]
      const options = Array.from({ length: n - 1 }, (_, k) => k + 1).filter(i => free(cum[i - 1]!) && cum[i - 1] !== total);
      if (options.length === 0) continue;
      const i = options[int(rng, 0, options.length - 1)]!;
      const key = cum[i - 1]!;
      return { eq: eqOf(family, step, w, s0, cum, i), answer: String(key), wrongs: ints(key, [cum[i]!, i >= 2 ? cum[i - 2]! : key + step, f[i - 1]!, key + step, key - step, key + 2 * step]), ar: `${head.ar} ما التكرار التراكمي المقابل للحد الأعلى ${edges[i]}؟`, en: `${head.en} What is the cumulative frequency at the upper boundary ${edges[i]}?`, visual };
    }
    // ogive_class: a class that is not the first, so the frequency is the difference of two points
    const options = Array.from({ length: n - 1 }, (_, k) => k + 1).filter(j => free(f[j]!) && cum[j - 1]! > 0);
    if (options.length === 0) continue;
    const j = options[int(rng, 0, options.length - 1)]!;
    const key = f[j]!;
    return { eq: eqOf(family, step, w, s0, cum, j), answer: String(key), wrongs: ints(key, [cum[j]!, cum[j - 1]!, key + step, key - step, total - key, key + 2 * step]), ar: `${head.ar} ما تكرار الفئة من ${edges[j]} إلى أقل من ${edges[j + 1]}؟`, en: `${head.en} What is the frequency of the class from ${edges[j]} to under ${edges[j + 1]}?`, visual };
  }
  throw new Error('ogiveDraft: no curve found');
}

// ─── Grade 9: a histogram of unequal classes (mode `density-histogram`) ─────

/**
 * `max` is the largest edge the world can print and `maxWidth` (ages only) the widest class a survey of ages would draw. The context is
 * chosen once the edges are drawn, from the worlds they fit in; the viewing-time world fits every span (at most 240).
 */
const DENS_CTX = [
  { what: 'أزمنة مشاهدة التلفاز بالدقيقة', noun: 'الأشخاص', whatEn: 'television viewing times in minutes', max: 240, maxWidth: 40 },
  { what: 'أعمار المشاركين في مسح بالسنة', noun: 'المشاركين', whatEn: 'the ages of people in a survey, in years', max: 100, maxWidth: 20 },
  { what: 'كتل طرود بالكيلوغرام', noun: 'الطرود', whatEn: 'parcel masses in kg', max: 60, maxWidth: 40 },
];

function densityDraft(rng: Rng, diff: D, family: (typeof DENSITY_FAMILIES)[number]): Draft {
  const unit = pick(rng, [5, 10]); // widths unit, 2·unit, 4·unit: the bank's 5, 10, 20 and the gate's ratio 4
  // the label question needs three other classes to offer as wrong options, so it never draws fewer than four
  const n = diff === 'easy' ? (family === 'dens_densest' ? 4 : 3) : diff === 'medium' ? 4 : 5;
  const step = diff === 'hard' ? 2 : 1;
  for (let tries = 0; tries < 5000; tries++) {
    const mult = Array.from({ length: n }, () => pick(rng, [1, 2, 4]));
    if (mult.every(m => m === mult[0])) continue;
    const edges = [unit * int(rng, 0, 4)];
    for (const m of mult) edges.push(edges[edges.length - 1]! + m * unit);
    const widths = mult.map(m => m * unit);
    const ctx = pick(rng, DENS_CTX.filter(c => edges[n]! <= c.max && Math.max(...widths) <= c.maxWidth));
    const dens = Array.from({ length: n }, () => int(rng, 1, 8) * step);
    const freq = dens.map((v, i) => v * widths[i]!);
    const total = sum(freq);
    if (total > 999) continue;
    const top = Math.max(...dens);
    const densest = dens.indexOf(top);
    if (dens.lastIndexOf(top) !== densest) continue; // one tallest bar
    const most = freq.indexOf(Math.max(...freq));
    const printed = [...edges, step];
    const visual: ChartFigure = { kind: 'chart', mode: 'density-histogram', step, edges, densities: dens };
    const head = { ar: `يبيّن المدرج التكراري المجاور ${ctx.what}، وارتفاع كل عمود فيه هو الكثافة التكرارية للفئة.`, en: `The histogram shows ${ctx.whatEn}; the height of each bar is the class's frequency density.` };
    const label = (i: number) => `${edges[i]}–${edges[i + 1]}`;
    if (family === 'dens_densest') {
      if (most === densest || freq.filter(x => x === freq[most]).length !== 1) continue; // the tallest bar is NOT the class with the most
      const wrongs = [label(most), ...byNearness(dens, densest).filter(j => j !== most).map(label)].slice(0, 3);
      return { eq: eqOf(family, step, edges, dens), answer: label(densest), wrongs, ar: `${head.ar} ما الفئة التي لها أكبر كثافة تكرارية؟`, en: `${head.en} Which class has the greatest frequency density?${BOUNDS_EN}`, visual };
    }
    if (family === 'dens_total') {
      if (printed.includes(total)) continue;
      return { eq: eqOf(family, step, edges, dens), answer: String(total), wrongs: ints(total, [sum(dens), total - freq[0]!, total + freq[n - 1]!, sum(dens) * unit]), ar: `${head.ar} ما عدد ${ctx.noun} الكلي؟`, en: `${head.en} How many are there in all?`, visual };
    }
    const options = freq.map((_, i) => i).filter(i => !printed.includes(freq[i]!));
    if (options.length === 0) continue;
    const i = options[int(rng, 0, options.length - 1)]!;
    const key = freq[i]!;
    // slips: the height read as the frequency, a density one step off, the width added instead of multiplied
    return { eq: eqOf(family, step, edges, dens, i), answer: String(key), wrongs: ints(key, [dens[i]!, (dens[i]! + step) * widths[i]!, ...(dens[i]! > step ? [(dens[i]! - step) * widths[i]!] : []), dens[i]! + widths[i]!, (dens[i]! + 2 * step) * widths[i]!]), ar: `${head.ar} ما تكرار الفئة من ${edges[i]} إلى أقل من ${edges[i + 1]}؟`, en: `${head.en} What is the frequency of the class from ${edges[i]} to under ${edges[i + 1]}?`, visual };
  }
  throw new Error('densityDraft: no histogram found');
}

/** A figure question for `family`, from one parameter set; `diff` varies sizes inside the gate's limits. */
export function classChartDraft(rng: Rng, diff: D, family: ClassFamily): Draft {
  switch (family) {
    case 'g6hist_total': case 'g6hist_tallest': case 'g6hist_from': return g6HistDraft(rng, diff, family);
    case 'ogive_total': case 'ogive_at': case 'ogive_class': return ogiveDraft(rng, diff, family);
    case 'dens_freq': case 'dens_total': case 'dens_densest': return densityDraft(rng, diff, family);
  }
}
