/**
 * Figure-bearing questions for the data lessons (spec 2026-12-06, slice 4): reading a picture graph (Grades 1–2) and a
 * bar graph (Grades 3–4), counting a dot plot (Grade 4) and reading a stem-and-leaf plot (Grade 7). Each draft is built
 * from ONE parameter set: the figure draws it, and the answer is worked out from the figure's own numbers.
 *
 * What the picture carries is not in the stem. A chart prints its scale (a bar chart's gridlines, a picture graph's
 * key) and never a datum as a label, so the stems below state no number the student is to read: «كم عدد القطط؟» and
 * never «القطط ٤ فكم…». The one number a stem may carry is a place to look, never a thing to read: the axis value of
 * `dot_count` («فوق العدد ٣») and the stem of `stem_count` («أمام الساق ٢»). Each is named in the test.
 *
 * Two questions are never asked, because the figure's alt text states the answer: the smallest, largest or range of a
 * dot plot (the alt gives its axis range) and «كم ساقًا؟» of a stem-and-leaf plot (the alt gives the number of stems),
 * ruling R-E. `chartFigure.test.ts` asserts that no family asks them. A mean is not asked either (only a mean that is
 * exactly representable in one decimal is a determined key), and neither is the range.
 *
 * Category names are the only free text in a figure, and a figure holds one set of names, so an English stem names the
 * category in English and gives the label as drawn in guillemets; a question whose key IS a name asks for it «as
 * written in the figure» (the same convention as the bank's other Arabic-named answers).
 *
 * The distractors are the figure's own neighbours: the adjacent bar or row, the wrong operation, the key forgotten
 * (symbols counted, not what they stand for), a symbol or a gridline too many or too few. The answer is never `verified`
 * and carries no `check`: nothing has checked it (CLAUDE.md, *Things that have bitten before*).
 *
 * Imports are leaves only (`topicKit`, `@workspace/figure` types): `early.ts` and `stats.ts` import this file.
 */
import type { ChartFigure } from '@workspace/figure';
import { int, numWrongs, pick, wrongsFrom, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';

export const CHART_FAMILIES = [
  'picto_count', 'picto_most', 'picto_diff', 'picto_total',
  'bar_value', 'bar_most', 'bar_diff', 'bar_total',
  'dot_count', 'dot_mode', 'dot_total',
  'stem_count', 'stem_total', 'stem_extreme', 'stem_mode', 'stem_median',
] as const;
export type ChartFamily = (typeof CHART_FAMILIES)[number];

/** The share of draws a hooked template turns into a figure question when the caller can show one (as the shapes: 0.4). */
export const CHART_FIGURE_P = 0.4;

export interface ChartDraftOptions {
  /** `picto_*`: Grade 1 counts symbols one for one; Grade 2 reads a key («★ = ٢»). Default Grade 2. */
  grade?: number;
}

/**
 * The families the multi-kind `readData` factory (`stats.ts`) may turn one of its kinds into, by grade and kind. A pure
 * lookup, so the hook can ask it AFTER the kind is chosen and draw nothing when the answer is «none» or figures are off.
 * Grades 1–2: the picture kinds (0 and 1 the most / the least, 3 the total, 5 the difference of two rows); the tally
 * kinds and 7 («how many pictures to draw») stay words. Grades 3–4: the bar kinds 8 and 9 (a bar «in words with no data
 * in the stem»), which the drawing makes answerable; the table kinds 0–3 stay words.
 */
export function readDataChartFamilies(grade: number, kind: number): readonly ChartFamily[] {
  if (grade <= 2) return kind === 0 || kind === 1 ? ['picto_most', 'picto_count'] : kind === 3 ? ['picto_total'] : kind === 5 ? ['picto_diff'] : [];
  return kind === 8 || kind === 9 ? ['bar_value', 'bar_most', 'bar_diff', 'bar_total'] : [];
}

// ─── what a chart is about ───────────────────────────────────────────────────

/** What a bar or picture graph counts. Names are letters and spaces only, at most 8 characters (a bar's limit). */
interface Subject {
  topicAr: string; topicEn: string;
  names: Array<[string, string]>;
  /** The question that reads one row or column. */
  countAr: (n: string) => string; countEn: (en: string, ar: string) => string;
  diffAr: (a: string, b: string) => string; diffEn: (a: string, b: string) => string;
  totalAr: string; totalEn: string;
  mostAr: string; leastAr: string; mostEn: string; leastEn: string;
}
const things = (topicAr: string, topicEn: string, names: Array<[string, string]>, totalAr: string, totalEn: string): Subject => ({
  topicAr, topicEn, names,
  countAr: n => `كم عدد ${n}؟`,
  countEn: (en, ar) => `How many ${en} («${ar}») are there?`,
  diffAr: (a, b) => `بكم يزيد عدد ${a} على عدد ${b}؟`,
  diffEn: (a, b) => `How many more ${a} than ${b} are there?`,
  totalAr, totalEn,
  mostAr: 'أي نوع منها هو الأكثر عددًا؟', leastAr: 'أي نوع منها هو الأقل عددًا؟',
  mostEn: 'Which kind is the most numerous?', leastEn: 'Which kind is the least numerous?',
});
const SUBJECTS: Subject[] = [
  things('عدد الحيوانات الأليفة التي يملكها طلاب الصف', 'the number of pets the pupils of a class own',
    [['القطط', 'cats'], ['الكلاب', 'dogs'], ['الأرانب', 'rabbits'], ['العصافير', 'birds'], ['الأسماك', 'fish'], ['السلاحف', 'turtles']],
    'كم حيوانًا أليفًا في الشكل كله؟', 'How many pets are there in the whole figure?'),
  things('عدد حبات الفاكهة التي باعها محل في أسبوع', 'the number of pieces of fruit a shop sold in a week',
    [['التفاح', 'apples'], ['الموز', 'bananas'], ['البرتقال', 'oranges'], ['العنب', 'grapes'], ['الكرز', 'cherries'], ['الفراولة', 'strawberries']],
    'كم حبة فاكهة بيعت في الأسبوع كله؟', 'How many pieces of fruit were sold in the whole week?'),
  things('عدد الأدوات المدرسية في مكتبة الصف', 'the number of school items in the class library',
    [['الكتب', 'books'], ['الأقلام', 'pencils'], ['الدفاتر', 'notebooks'], ['المساطر', 'rulers'], ['الحقائب', 'bags'], ['الألوان', 'crayons']],
    'كم أداة مدرسية في الشكل كله؟', 'How many school items are there in the whole figure?'),
  {
    topicAr: 'عدد الطلاب الذين يفضلون كل رياضة', topicEn: 'the number of pupils who prefer each sport',
    names: [['السباحة', 'swimming'], ['الجري', 'running'], ['التنس', 'tennis'], ['كرة سلة', 'basketball'], ['كرة قدم', 'football'], ['الجمباز', 'gymnastics']],
    countAr: n => `كم طالبًا يفضّل ${n}؟`,
    countEn: (en, ar) => `How many pupils prefer ${en} («${ar}»)?`,
    diffAr: (a, b) => `بكم يزيد عدد الطلاب الذين يفضلون ${a} على عدد الذين يفضلون ${b}؟`,
    diffEn: (a, b) => `How many more pupils prefer ${a} than ${b}?`,
    totalAr: 'كم طالبًا في الشكل كله؟', totalEn: 'How many pupils are there in the whole figure?',
    mostAr: 'أي رياضة يفضلها أكبر عدد من الطلاب؟', leastAr: 'أي رياضة يفضلها أقل عدد من الطلاب؟',
    mostEn: 'Which sport do the most pupils prefer?', leastEn: 'Which sport do the fewest pupils prefer?',
  },
];

/** Where the key is a category name: «as written in the figure», because the figure holds one set of names. */
export const AS_DRAWN = ' (answer as written in the figure)';
/** An English name with its drawn label. */
export const label = (n: [string, string]) => `${n[1]} («${n[0]}»)`;

// ─── small helpers ───────────────────────────────────────────────────────────

export const shuffle = <X,>(rng: Rng, xs: readonly X[]): X[] => {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = int(rng, 0, i); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
};
/** `k` distinct integers from `lo..hi`, in random order. */
export const distinct = (rng: Rng, k: number, lo: number, hi: number): number[] =>
  shuffle(rng, Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, k);
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const ints = (ans: number, cands: number[]) => numWrongs(ans, cands.filter(Number.isInteger));
const n1 = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
/** Three wrong names: the figure's other categories first (those with the nearest value first), then names the context has that the figure has not. */
export function nameWrongs(key: string, nearest: string[], pool: string[]): string[] {
  const out: string[] = [];
  for (const s of [...nearest, ...pool]) if (s !== key && !out.includes(s)) out.push(s);
  return out.slice(0, 3);
}
/** The other entries of `xs` in order of how near their value is to `at`'s (ties: the lower position first). */
export const byNearness = (values: number[], at: number): number[] =>
  values.map((v, i) => i).filter(i => i !== at).sort((a, b) => Math.abs(values[a]! - values[at]!) - Math.abs(values[b]! - values[at]!) || a - b);

const eqOf = (family: ChartFamily, ...parts: Array<number | string | number[]>) => `chart ${family} ${parts.map(p => (Array.isArray(p) ? p.join(',') : String(p))).join(' ')}`;

// ─── picture graphs (Grades 1–2) ─────────────────────────────────────────────

interface Rows { subject: Subject; chosen: Array<[string, string]>; ns: number[]; each: number; symbol: 'star' | 'circle' | 'square' }

function pictoRows(rng: Rng, diff: D, grade: number): Rows {
  const first = grade <= 1;
  const k = first ? (diff === 'easy' ? 3 : diff === 'medium' ? 4 : 5) : diff === 'easy' ? int(rng, 3, 4) : diff === 'medium' ? int(rng, 4, 5) : 6;
  const each = first ? 1 : pick(rng, diff === 'easy' ? [1, 2] : diff === 'medium' ? [2] : [2, 5]);
  const top = first ? (diff === 'easy' ? 5 : diff === 'medium' ? 7 : 9) : diff === 'easy' ? 6 : diff === 'medium' ? 8 : 10;
  const subject = pick(rng, SUBJECTS);
  const chosen = shuffle(rng, subject.names).slice(0, k);
  for (;;) {
    // distinct row lengths: the longest and the shortest are one row each, and no two rows are the same number
    const ns = distinct(rng, k, 1, top);
    if (sum(ns) <= 40) return { subject, chosen, ns, each, symbol: pick(rng, ['star', 'circle', 'square'] as const) };
  }
}
const pictoFigure = (r: Rows): ChartFigure => ({ kind: 'chart', mode: 'picto', symbol: r.symbol, each: r.each, items: r.chosen.map((c, i) => ({ name: c[0], n: r.ns[i]! })) });
const pictoIntro = (s: Subject) => ({ ar: `يبين التمثيل بالصور المجاور ${s.topicAr}.`, en: `The picture graph shows ${s.topicEn}.` });

function pictoDraft(rng: Rng, diff: D, family: ChartFamily, grade: number): Draft {
  const r = pictoRows(rng, diff, grade);
  const { subject: s, chosen, ns, each } = r;
  const v = ns.map(n => n * each);
  const intro = pictoIntro(s);
  const visual = pictoFigure(r);
  const outside = s.names.filter(c => !chosen.includes(c)).map(c => c[0]);
  switch (family) {
    case 'picto_count': {
      const i = int(rng, 0, chosen.length - 1);
      const key = v[i]!;
      return {
        eq: eqOf(family, each, ns, i),
        answer: String(key),
        // slips: the symbols counted and not what they stand for, one symbol too many or too few, the next row
        wrongs: ints(key, [...(each > 1 ? [ns[i]!] : []), key + each, key - each, ...byNearness(v, i).map(j => v[j]!)]),
        ar: `${intro.ar} ${s.countAr(chosen[i]![0])}`,
        en: `${intro.en} ${s.countEn(chosen[i]![1], chosen[i]![0])}`,
        visual,
      };
    }
    case 'picto_most': {
      const most = rng() < 0.5;
      const at = v.indexOf(most ? Math.max(...v) : Math.min(...v));
      const key = chosen[at]![0];
      return {
        eq: eqOf(family, each, ns, most ? 'most' : 'least'),
        answer: key,
        wrongs: nameWrongs(key, byNearness(v, at).map(j => chosen[j]![0]), outside),
        ar: `${intro.ar} ${most ? s.mostAr : s.leastAr}`,
        en: `${intro.en} ${most ? s.mostEn : s.leastEn}${AS_DRAWN}`,
        visual,
      };
    }
    case 'picto_diff': {
      const o = shuffle(rng, v.map((_, x) => x));
      const [i, j] = (v[o[0]!]! > v[o[1]!]! ? [o[0]!, o[1]!] : [o[1]!, o[0]!]) as [number, number];
      const key = v[i]! - v[j]!;
      return {
        eq: eqOf(family, each, ns, i, j),
        answer: String(key),
        // slips: the rows added, the symbols' difference with the key forgotten, one symbol off, the longer row alone
        wrongs: ints(key, [v[i]! + v[j]!, ...(each > 1 ? [ns[i]! - ns[j]!] : []), key + each, key - each, v[i]!]),
        ar: `${intro.ar} ${s.diffAr(chosen[i]![0], chosen[j]![0])}`,
        en: `${intro.en} ${s.diffEn(label(chosen[i]!), label(chosen[j]!))}`,
        visual,
      };
    }
    default: { // picto_total
      const key = sum(v);
      return {
        eq: eqOf(family, each, ns),
        answer: String(key),
        // slips: the symbols counted and not what they stand for, one symbol off, a row missed, the longest row alone
        wrongs: ints(key, [...(each > 1 ? [sum(ns)] : []), key + each, key - each, key - Math.min(...v), Math.max(...v)]),
        ar: `${intro.ar} ${s.totalAr}`,
        en: `${intro.en} ${s.totalEn}`,
        visual,
      };
    }
  }
}

// ─── bar graphs (Grades 3–4) ─────────────────────────────────────────────────

interface Bars { subject: Subject; chosen: Array<[string, string]>; units: number[]; step: number }

function barRows(rng: Rng, diff: D): Bars {
  const k = diff === 'easy' ? int(rng, 3, 4) : diff === 'medium' ? int(rng, 4, 5) : 6;
  const step = pick(rng, diff === 'easy' ? [1, 2] : diff === 'medium' ? [2, 5, 10] : [5, 10]);
  // the tallest is at most 8 steps: the axis runs one step above it and the gate allows 9
  const top = diff === 'easy' ? 5 : diff === 'medium' ? 7 : 8;
  const subject = pick(rng, SUBJECTS);
  return { subject, chosen: shuffle(rng, subject.names).slice(0, k), units: distinct(rng, k, 1, Math.min(top, Math.floor(100 / step))), step };
}
const barFigure = (b: Bars): ChartFigure => ({ kind: 'chart', mode: 'bar', step: b.step, items: b.chosen.map((c, i) => ({ name: c[0], value: b.units[i]! * b.step })) });

function barDraft(rng: Rng, diff: D, family: ChartFamily): Draft {
  const b = barRows(rng, diff);
  const { subject: s, chosen, step } = b;
  const v = b.units.map(u => u * step);
  const intro = { ar: `يبين التمثيل بالأعمدة المجاور ${s.topicAr}.`, en: `The bar graph shows ${s.topicEn}.` };
  const visual = barFigure(b);
  const outside = s.names.filter(c => !chosen.includes(c)).map(c => c[0]);
  switch (family) {
    case 'bar_value': {
      const i = int(rng, 0, chosen.length - 1);
      const key = v[i]!;
      return {
        eq: eqOf(family, step, v, i),
        answer: String(key),
        // slips: the neighbouring columns, a gridline too high or too low
        wrongs: ints(key, [...[i - 1, i + 1].filter(j => j >= 0 && j < v.length).map(j => v[j]!), key + step, key - step, ...byNearness(v, i).map(j => v[j]!)]),
        ar: `${intro.ar} ${s.countAr(chosen[i]![0])}`,
        en: `${intro.en} ${s.countEn(chosen[i]![1], chosen[i]![0])}`,
        visual,
      };
    }
    case 'bar_most': {
      const most = rng() < 0.5;
      const at = v.indexOf(most ? Math.max(...v) : Math.min(...v));
      const key = chosen[at]![0];
      return {
        eq: eqOf(family, step, v, most ? 'most' : 'least'),
        answer: key,
        wrongs: nameWrongs(key, byNearness(v, at).map(j => chosen[j]![0]), outside),
        ar: `${intro.ar} ${most ? s.mostAr : s.leastAr}`,
        en: `${intro.en} ${most ? s.mostEn : s.leastEn}${AS_DRAWN}`,
        visual,
      };
    }
    case 'bar_diff': {
      const o = shuffle(rng, v.map((_, x) => x));
      const [i, j] = (v[o[0]!]! > v[o[1]!]! ? [o[0]!, o[1]!] : [o[1]!, o[0]!]) as [number, number];
      const key = v[i]! - v[j]!;
      return {
        eq: eqOf(family, step, v, i, j),
        answer: String(key),
        // slips: the columns added, a gridline off, the taller column alone
        wrongs: ints(key, [v[i]! + v[j]!, key + step, key - step, v[i]!]),
        ar: `${intro.ar} ${s.diffAr(chosen[i]![0], chosen[j]![0])}`,
        en: `${intro.en} ${s.diffEn(label(chosen[i]!), label(chosen[j]!))}`,
        visual,
      };
    }
    default: { // bar_total
      const key = sum(v);
      return {
        eq: eqOf(family, step, v),
        answer: String(key),
        // slips: a column missed, a gridline off, the tallest alone
        wrongs: ints(key, [key - Math.min(...v), key + step, key - step, Math.max(...v)]),
        ar: `${intro.ar} ${s.totalAr}`,
        en: `${intro.en} ${s.totalEn}`,
        visual,
      };
    }
  }
}

// ─── dot plots (Grade 4) ─────────────────────────────────────────────────────

/** What a Grade 4 dot plot counts: one dot per pupil. */
const DOT_DATA: Array<{ ar: string; en: string }> = [
  { ar: 'عدد الساعات التي قضاها كل طالب في القراءة خلال أسبوع', en: 'how many hours each pupil spent reading in a week' },
  { ar: 'عدد الكتب التي قرأها كل طالب خلال شهر', en: 'how many books each pupil read in a month' },
];

function dotDraft(rng: Rng, diff: D, family: ChartFamily): Draft {
  const d = pick(rng, DOT_DATA);
  const from = diff === 'hard' ? pick(rng, [0, 1]) : 1;
  const to = from + (diff === 'easy' ? 4 : diff === 'medium' ? 5 : 7);
  const maxC = diff === 'easy' ? 4 : diff === 'medium' ? 5 : 6;
  let counts: number[];
  const tallest = () => Math.max(...counts);
  // `dot_count` states an axis value and keys a count: a stack whose count is its own value would state the key
  const askable = () => family !== 'dot_count' || counts.some((c, i) => c > 0 && c !== from + i);
  do counts = Array.from({ length: to - from + 1 }, () => int(rng, 0, maxC));
  while (counts.filter(c => c > 0).length < 3 || counts.filter(c => c === tallest()).length > 1 || sum(counts) < 6 || sum(counts) > 40 || !askable());
  const visual: ChartFigure = { kind: 'chart', mode: 'dot', from, to, counts };
  const intro = { ar: `يبين التمثيل بالنقاط المجاور ${d.ar}، ولكل طالب نقطة.`, en: `The dot plot shows ${d.en}, with a dot for each pupil.` };
  const total = sum(counts);
  switch (family) {
    case 'dot_count': {
      // a value with dots over it; the value is where to look (an axis value), never what is read
      const at = pick(rng, counts.map((c, i) => (c > 0 && c !== from + i ? i : -1)).filter(i => i >= 0));
      const key = counts[at]!;
      const value = from + at;
      return {
        eq: eqOf(family, from, counts, at),
        answer: String(key),
        // slips: the neighbouring stacks, the value read as the count, one dot off
        wrongs: ints(key, [...[at - 1, at + 1].filter(j => j >= 0 && j < counts.length).map(j => counts[j]!), value, key + 1, key - 1]),
        ar: `${intro.ar} كم نقطة فوق العدد ${value}؟`,
        en: `${intro.en} How many dots are above ${value}?`,
        visual,
      };
    }
    case 'dot_mode': {
      const at = counts.indexOf(tallest());
      const key = from + at;
      const second = counts.map((c, i) => [c, i] as const).filter(([, i]) => i !== at).sort((a, b) => b[0] - a[0] || a[1] - b[1])[0]![1];
      return {
        eq: eqOf(family, from, counts),
        answer: String(key),
        // slips: the neighbouring values, the next tallest stack, the height of the tallest stack read as a value
        wrongs: ints(key, [from + second, key + 1, key - 1, tallest()]),
        ar: `${intro.ar} ما العدد الذي فوقه أكبر عدد من النقاط؟`,
        en: `${intro.en} Which number has the most dots above it?`,
        visual,
      };
    }
    default: { // dot_total
      return {
        eq: eqOf(family, from, counts),
        answer: String(total),
        // slips: one dot off, the number of values, the tallest stack, the values that have dots
        wrongs: ints(total, [total + 1, total - 1, counts.length, tallest(), counts.filter(c => c > 0).length]),
        ar: `${intro.ar} كم طالبًا في المجموعة كلها؟`,
        en: `${intro.en} How many pupils are in the whole group?`,
        visual,
      };
    }
  }
}

// ─── stem-and-leaf plots (Grade 7) ───────────────────────────────────────────

const STEM_INTRO = {
  ar: 'يبين التمثيل بالساق والورقة المجاور علامات مجموعة من الطلاب في اختبار (الساق للعشرات والورقة للآحاد).',
  en: "The stem-and-leaf plot shows a group of pupils' marks in a test (the stem is the tens and the leaf is the ones).",
};

/** Rows of consecutive stems, every one with a leaf, as many leaves in all as the tier asks (no row holds more than ten). */
function stemRows(rng: Rng, diff: D, ok: (xs: number[], rows: Array<{ stem: number; leaves: number[] }>) => boolean): Array<{ stem: number; leaves: number[] }> {
  const R = diff === 'easy' ? 3 : diff === 'medium' ? 4 : 5;
  const n = diff === 'easy' ? int(rng, 9, 11) : diff === 'medium' ? int(rng, 11, 13) : int(rng, 13, 16);
  for (;;) {
    const s0 = int(rng, 1, 6 - R);
    const sizes = Array.from({ length: R }, () => 1);
    for (let k = R; k < n; k++) sizes[int(rng, 0, R - 1)]!++;
    if (sizes.some(z => z > 10)) continue;
    const rows = sizes.map((z, i) => ({ stem: s0 + i, leaves: Array.from({ length: z }, () => int(rng, 0, 9)).sort((a, b) => a - b) }));
    if (ok(rows.flatMap(r => r.leaves.map(l => 10 * r.stem + l)), rows)) return rows;
  }
}
const freqOf = (xs: number[]) => { const m = new Map<number, number>(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return m; };
/** A single value that occurs most, twice or more. */
const uniqueMode = (xs: number[]): number | null => {
  const f = freqOf(xs);
  const top = Math.max(...f.values());
  const at = [...f].filter(([, c]) => c === top).map(([v]) => v);
  return top >= 2 && at.length === 1 ? at[0]! : null;
};
const medianOf = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

function stemDraft(rng: Rng, diff: D, family: ChartFamily): Draft {
  // `stem_count` states a stem and keys a leaf count: some row must have a count other than its own stem
  const rows = stemRows(rng, diff, (xs, rs) => (family !== 'stem_mode' || uniqueMode(xs) !== null) && (family !== 'stem_count' || rs.some(r => r.leaves.length !== r.stem)));
  const visual: ChartFigure = { kind: 'chart', mode: 'stem-leaf', rows };
  const xs = rows.flatMap(r => r.leaves.map(l => 10 * r.stem + l));
  const sorted = [...xs].sort((a, b) => a - b);
  const n = xs.length;
  const eq = eqOf(family, rows.map(r => `${r.stem}:${r.leaves.join('')}`).join(' '));
  switch (family) {
    case 'stem_count': {
      const row = pick(rng, rows.filter(r => r.leaves.length !== r.stem));
      const key = row.leaves.length;
      return {
        eq,
        answer: String(key),
        // slips: the other rows' leaf counts, every leaf, one leaf off
        wrongs: ints(key, [...rows.filter(r => r !== row).map(r => r.leaves.length), n, key + 1, key - 1]),
        ar: `${STEM_INTRO.ar} كم ورقة أمام الساق ${row.stem}؟`,
        en: `${STEM_INTRO.en} How many leaves are next to the stem ${row.stem}?`,
        visual,
      };
    }
    case 'stem_total':
      return {
        eq,
        answer: String(n),
        // slips: one leaf off, the number of stems, the longest row alone
        wrongs: ints(n, [n + 1, n - 1, rows.length, Math.max(...rows.map(r => r.leaves.length))]),
        ar: `${STEM_INTRO.ar} كم طالبًا في المجموعة؟`,
        en: `${STEM_INTRO.en} How many pupils are in the group?`,
        visual,
      };
    case 'stem_extreme': {
      const high = rng() < 0.5;
      const key = high ? sorted[n - 1]! : sorted[0]!;
      const stem = Math.floor(key / 10);
      const distinctSorted = [...new Set(sorted)];
      const next = high ? distinctSorted[distinctSorted.length - 2] : distinctSorted[1];
      return {
        eq,
        answer: String(key),
        // slips: the next value in, the stem alone, the leaf alone, the digit of the wrong stem
        wrongs: ints(key, [...(next === undefined ? [] : [next]), stem * 10, key % 10, key + (high ? -10 : 10), key + (high ? -1 : 1)]),
        ar: `${STEM_INTRO.ar} ما ${high ? 'أعلى' : 'أدنى'} علامة؟`,
        en: `${STEM_INTRO.en} What is the ${high ? 'highest' : 'lowest'} mark?`,
        visual,
      };
    }
    case 'stem_mode': {
      const key = uniqueMode(xs)!;
      const f = freqOf(xs);
      const rest = [...f].filter(([v]) => v !== key).sort((a, b) => b[1] - a[1] || Math.abs(a[0] - key) - Math.abs(b[0] - key)).map(([v]) => v);
      return {
        eq,
        answer: String(key),
        // slips: the next most frequent values, the neighbouring marks, the middle or the highest mark
        wrongs: ints(key, [...rest.slice(0, 2), key + 1, key - 1, medianOf(xs), sorted[n - 1]!]),
        ar: `${STEM_INTRO.ar} ما المنوال لهذه العلامات؟`,
        en: `${STEM_INTRO.en} What is the mode of these marks?`,
        visual,
      };
    }
    default: { // stem_median
      const md = medianOf(xs);
      const mid = n >> 1;
      // Every option has the key's shape: a median that ends in .5 is only ever among options that end in .5, and a whole
      // median among whole ones, so no option is the only one with a point.
      const half = !Number.isInteger(md);
      const around = half
        // the half-marks around the middle: the middle of the neighbouring pairs, and a mark or two off
        ? [(sorted[mid - 2]! + sorted[mid - 1]!) / 2, (sorted[mid]! + sorted[mid + 1]!) / 2, md + 1, md - 1, md + 2, md - 2].filter(v => !Number.isInteger(v))
        // the neighbours of the middle mark and the ends
        : [sorted[mid - 1]!, sorted[mid]!, sorted[mid + 1]!, sorted[n - 1]!, sorted[0]!].filter(Number.isInteger);
      return {
        eq,
        answer: n1(md),
        wrongs: wrongsFrom(n1(md), around.map(n1), k => n1(md + k)),
        ar: `${STEM_INTRO.ar} ما وسيط هذه العلامات؟`,
        en: `${STEM_INTRO.en} What is the median of these marks?`,
        visual,
      };
    }
  }
}

/**
 * A figure question for `family`, from one parameter set. `diff` varies the sizes inside the gate's limits: an easy
 * chart has three or four items and small values, a hard one six items (rows, columns) or a wider spread.
 */
export function chartFigureDraft(rng: Rng, diff: D, family: ChartFamily, opts: ChartDraftOptions = {}): Draft {
  switch (family) {
    case 'picto_count': case 'picto_most': case 'picto_diff': case 'picto_total': return pictoDraft(rng, diff, family, opts.grade ?? 2);
    case 'bar_value': case 'bar_most': case 'bar_diff': case 'bar_total': return barDraft(rng, diff, family);
    case 'dot_count': case 'dot_mode': case 'dot_total': return dotDraft(rng, diff, family);
    case 'stem_count': case 'stem_total': case 'stem_extreme': case 'stem_mode': case 'stem_median': return stemDraft(rng, diff, family);
  }
}
