import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chartAnswerAgrees, figureAnswerAgrees, figureLeaksAnswer, resolveFigure, type ChartFigure } from '@workspace/figure';
import { CHART_FAMILIES, CHART_FIGURE_P, chartFigureDraft, readDataChartFamilies, type ChartFamily } from '../chartFigure.ts';
import { EARLY_TOPICS } from '../early.ts';
import { STATS_TOPICS } from '../stats.ts';
import { topicFor } from '../topics.ts';
import { TIERS, seeded } from './chartGolden.ts';
import type { Draft } from '../topicKit.ts';

type Bar = Extract<ChartFigure, { mode: 'bar' }>;
type Picto = Extract<ChartFigure, { mode: 'picto' }>;
type Dot = Extract<ChartFigure, { mode: 'dot' }>;
type Stem = Extract<ChartFigure, { mode: 'stem-leaf' }>;

const N = 200;
/** The grades each family serves (the brief: pictographs 1–2, bars 3–4, dots 4, stem-and-leaf 7; difference and total of a pictograph are Grade 2's). */
const GRADES: Record<ChartFamily, number[]> = {
  picto_count: [1, 2], picto_most: [1, 2], picto_diff: [2], picto_total: [2],
  bar_value: [3, 4], bar_most: [3, 4], bar_diff: [3, 4], bar_total: [3, 4],
  dot_count: [4], dot_mode: [4], dot_total: [4],
  stem_count: [7], stem_total: [7], stem_extreme: [7], stem_mode: [7], stem_median: [7],
};
const draws = (family: ChartFamily, grade: number, n = N) =>
  Array.from({ length: n }, (_, i) => chartFigureDraft(seeded(i * 104729 + 5 + grade), TIERS[i % 3]!, family, { grade }));
const CASES: Array<{ family: ChartFamily; grade: number; d: Draft; diff: (typeof TIERS)[number] }> = CHART_FAMILIES.flatMap(family =>
  GRADES[family].flatMap(grade => draws(family, grade).map((d, i) => ({ family, grade, d, diff: TIERS[i % 3]! }))));

const fig = <F extends ChartFigure>(d: Draft) => d.visual as F;
const digitRuns = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const MARKS = /[★●○☆■□▲✓✗]/u;
/** Where a name first appears in the stem, in stem order. */
const namesIn = (stem: string, names: string[]) => names.filter(n => stem.includes(n)).sort((a, b) => stem.indexOf(a) - stem.indexOf(b));
const wantsMost = (ar: string) => /الأكثر|أكبر عدد/.test(ar);

/**
 * The numbers a figure holds that a stem must not state, as the stem-leak test sees them. Every mode of the figure has a
 * branch (slice 4b added six), and a mode with none THROWS, so a stem-leak test can never pass vacuously by seeing an
 * empty set (the typechecker also fails an unhandled mode: `unhandled` is `never`).
 */
function figureNumbers(f: ChartFigure): Set<number> {
  switch (f.mode) {
    case 'bar': return new Set([...f.items.map(i => i.value), f.items.length]);
    case 'picto': return new Set([...f.items.map(i => i.n), ...f.items.map(i => i.n * f.each), f.items.length]);
    case 'dot': return new Set([...f.counts, f.counts.length, ...f.counts.flatMap((c, i) => (c > 0 ? [f.from + i] : []))]);
    case 'stem-leaf':
      return new Set([...f.rows.flatMap(r => r.leaves.map(l => 10 * r.stem + l)), ...f.rows.flatMap(r => r.leaves), ...f.rows.map(r => r.leaves.length), f.rows.length]);
    case 'tally': return new Set([...f.items.map(i => i.n), sum(f.items.map(i => i.n)), f.items.length]);
    case 'line': return new Set([...f.items.map(i => i.value), f.items.length]);
    case 'double-bar': return new Set([...f.items.flatMap(i => [i.a, i.b, i.a + i.b, Math.abs(i.a - i.b)]), f.items.length]);
    case 'pie': return new Set([...f.items.map(i => i.value), f.items.length, ...(f.total === undefined ? [] : [f.total])]);
    case 'histogram': return new Set([...f.counts, f.counts.length, f.width]);
    case 'box': return new Set([f.min, f.q1, f.median, f.q3, f.max]);
    // An ogive's plotted data are its cumulative values (and the class frequencies they differ by); its boundaries are printed, so a stem may state them.
    case 'ogive': return new Set([...f.cum, ...f.cum.map((c, i) => c - (i === 0 ? 0 : f.cum[i - 1]!)), f.cum.length]);
    // A density histogram's plotted data are its densities (and the frequencies they give, and the total); its edges are printed, so a stem may state them.
    case 'density-histogram': { const fr = f.densities.map((d, i) => d * (f.edges[i + 1]! - f.edges[i]!)); return new Set([...f.densities, ...fr, fr.reduce((a, b) => a + b, 0), f.densities.length]); }
    default: {
      const unhandled: never = f;
      throw new Error(`figureNumbers: no branch for ${JSON.stringify(unhandled)}`);
    }
  }
}

/** The answer, worked out again from the figure's own numbers and the stem (never from the generator's variables). */
function recompute(family: ChartFamily, d: Draft): string {
  const stem = d.ar;
  switch (family) {
    case 'picto_count': {
      const f = fig<Picto>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 1, stem);
      return String(f.items.find(i => i.name === hit[0])!.n * f.each);
    }
    case 'picto_most': {
      const f = fig<Picto>(d);
      const v = f.items.map(i => i.n * f.each);
      const want = wantsMost(stem) ? Math.max(...v) : Math.min(...v);
      assert.equal(v.filter(x => x === want).length, 1, 'the extreme row is one row');
      return f.items[v.indexOf(want)]!.name;
    }
    case 'picto_diff': {
      const f = fig<Picto>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 2, stem);
      const [a, b] = hit.map(n => f.items.find(i => i.name === n)!.n * f.each) as [number, number];
      assert.ok(a > b, 'the stem asks how much MORE the first is');
      return String(a - b);
    }
    case 'picto_total': return String(sum(fig<Picto>(d).items.map(i => i.n)) * fig<Picto>(d).each);
    case 'bar_value': {
      const f = fig<Bar>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 1, stem);
      return String(f.items.find(i => i.name === hit[0])!.value);
    }
    case 'bar_most': {
      const f = fig<Bar>(d);
      const v = f.items.map(i => i.value);
      const want = wantsMost(stem) ? Math.max(...v) : Math.min(...v);
      assert.equal(v.filter(x => x === want).length, 1);
      return f.items[v.indexOf(want)]!.name;
    }
    case 'bar_diff': {
      const f = fig<Bar>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 2, stem);
      const [a, b] = hit.map(n => f.items.find(i => i.name === n)!.value) as [number, number];
      assert.ok(a > b);
      return String(a - b);
    }
    case 'bar_total': return String(sum(fig<Bar>(d).items.map(i => i.value)));
    case 'dot_count': {
      const f = fig<Dot>(d);
      const at = digitRuns(stem);
      assert.equal(at.length, 1, stem);
      assert.ok(at[0]! >= f.from && at[0]! <= f.to, 'the threshold is an axis value');
      return String(f.counts[at[0]! - f.from]);
    }
    case 'dot_mode': {
      const f = fig<Dot>(d);
      const top = Math.max(...f.counts);
      assert.equal(f.counts.filter(c => c === top).length, 1, 'one tallest stack');
      return String(f.from + f.counts.indexOf(top));
    }
    case 'dot_total': return String(sum(fig<Dot>(d).counts));
    case 'stem_count': {
      const f = fig<Stem>(d);
      const at = digitRuns(stem);
      assert.equal(at.length, 1, stem);
      const row = f.rows.find(r => r.stem === at[0]);
      assert.ok(row, 'the stem asked about is one of the figure');
      return String(row.leaves.length);
    }
    case 'stem_total': return String(sum(fig<Stem>(d).rows.map(r => r.leaves.length)));
    case 'stem_extreme': {
      const xs = fig<Stem>(d).rows.flatMap(r => r.leaves.map(l => 10 * r.stem + l));
      return String(/أعلى/.test(stem) ? Math.max(...xs) : Math.min(...xs));
    }
    case 'stem_mode': {
      const xs = fig<Stem>(d).rows.flatMap(r => r.leaves.map(l => 10 * r.stem + l));
      const tally = new Map<number, number>();
      for (const x of xs) tally.set(x, (tally.get(x) ?? 0) + 1);
      const top = Math.max(...tally.values());
      const modes = [...tally].filter(([, c]) => c === top).map(([v]) => v);
      assert.equal(modes.length, 1, 'one mode');
      assert.ok(top >= 2, 'the mode occurs twice or more');
      return String(modes[0]);
    }
    case 'stem_median': {
      const xs = fig<Stem>(d).rows.flatMap(r => r.leaves.map(l => 10 * r.stem + l)).sort((a, b) => a - b);
      const n = xs.length;
      const m = n % 2 ? xs[(n - 1) / 2]! : (xs[n / 2 - 1]! + xs[n / 2]!) / 2;
      return Number.isInteger(m) ? String(m) : m.toFixed(1);
    }
  }
}

describe('chartFigureDraft', () => {
  it('draws every family', () => {
    assert.deepEqual([...CHART_FAMILIES].sort(), [
      'bar_diff', 'bar_most', 'bar_total', 'bar_value', 'dot_count', 'dot_mode', 'dot_total', 'picto_count', 'picto_diff', 'picto_most', 'picto_total',
      'stem_count', 'stem_extreme', 'stem_median', 'stem_mode', 'stem_total',
    ]);
    assert.equal(CHART_FIGURE_P, 0.4);
  });

  it('every figure passes the gate unchanged', () => {
    for (const { family, d } of CASES) assert.deepEqual(resolveFigure(d.visual), d.visual, `${family}: ${d.en}`);
  });

  it('the answer is recomputed from the figure, separately from the generator', () => {
    for (const { family, d } of CASES) assert.equal(d.answer, recompute(family, d), `${family}: ${d.ar} ${JSON.stringify(d.visual)}`);
  });

  it('a numeric answer is one the figure determines (the gate agrees) and nothing leaks', () => {
    let numeric = 0;
    for (const { family, d } of CASES) {
      if (!/^[\d.]+$/.test(d.answer)) continue;
      numeric++;
      assert.equal(chartAnswerAgrees(fig(d), d.answer), true, `${family}: ${d.answer}`);
      assert.equal(figureAnswerAgrees(fig(d), d.answer), true);
      assert.equal(figureLeaksAnswer(fig(d), d.answer), false);
    }
    assert.ok(numeric > 1000);
  });

  it('exactly one option is the key: three distinct wrong ones, none equal in value', () => {
    for (const { family, d } of CASES) {
      assert.equal(d.wrongs.length, 3, `${family}: ${d.en}`);
      assert.ok(!d.wrongs.includes(d.answer));
      assert.equal(new Set([d.answer, ...d.wrongs]).size, 4, `${family}: options are distinct`);
      if (/^[\d.]+$/.test(d.answer)) for (const w of d.wrongs) assert.notEqual(Number(w), Number(d.answer));
    }
  });

  it('a key that is a name is a name the figure holds, and the wrong ones differ from it', () => {
    for (const { family, d } of CASES) {
      if (family !== 'picto_most' && family !== 'bar_most') continue;
      const names = (d.visual as Bar | Picto).items.map(i => i.name);
      assert.ok(names.includes(d.answer), d.answer);
      // the figure's other names come first: with four or more categories no option is a name the figure lacks
      const others = names.filter(n => n !== d.answer);
      if (others.length >= 3) assert.ok(d.wrongs.every(w => others.includes(w)), `${family}: ${d.wrongs}`);
    }
  });

  it('the stem states no number the figure draws as the thing to read; the one allowed number is named', () => {
    for (const { family, d } of CASES) {
      const f = fig(d);
      for (const text of [d.ar, d.en]) {
        const runs = digitRuns(text);
        if (family === 'dot_count') {
          // the one exception for a dot plot: the value to look above, an axis value
          assert.equal(runs.length, 1, text);
          assert.ok(runs[0]! >= (f as Dot).from && runs[0]! <= (f as Dot).to, text);
        } else if (family === 'stem_count') {
          // the one exception for a stem-and-leaf plot: the stem to look beside, one of its printed stems
          assert.equal(runs.length, 1, text);
          assert.ok((f as Stem).rows.some(r => r.stem === runs[0]), text);
        } else {
          assert.deepEqual(runs, [], `${family}: ${text}`);
        }
      }
      // belt and braces: whatever digits there are, none but the named exception is a figure number
      if (family !== 'dot_count' && family !== 'stem_count') {
        for (const x of digitRuns(d.ar + ' ' + d.en)) assert.ok(!figureNumbers(f).has(x), `${family}: ${x}`);
      }
    }
  });

  it('a stem and its options never type a mark, list data or hold a leaf string', () => {
    for (const { d } of CASES) {
      for (const text of [d.ar, d.en, ...d.wrongs, d.answer]) {
        assert.ok(!MARKS.test(text), text);
        assert.ok(!/\d[\s،,]+\d/.test(d.ar) && !/\d[\s،,]+\d/.test(d.en), `no list of numbers in a stem: ${d.en}`);
      }
      // the stem-and-leaf header is two texts, never one «الساق | الورقة» string
      assert.ok(!/الساق\s*\|\s*الورقة/.test(d.ar + d.en));
      assert.ok(!d.ar.includes('|') && !d.en.includes('|'));
    }
  });

  it('English is built from the same figure: no digit, mark or list in it that Arabic lacks, and a name-keyed question says so', () => {
    for (const { family, d } of CASES) {
      assert.ok(d.en.length > 20 && d.ar.length > 20);
      assert.ok(/[A-Za-z]/.test(d.en));
      assert.deepEqual(digitRuns(d.en), digitRuns(d.ar), family);
      if (family === 'picto_most' || family === 'bar_most') assert.match(d.en, /as written in the figure/);
    }
  });

  it('is never verified: no check, no verification source, nothing but the draft keys', () => {
    for (const { d } of CASES) {
      const extra = Object.keys(d).filter(k => !['eq', 'answer', 'wrongs', 'ar', 'en', 'visual', 'word'].includes(k));
      assert.deepEqual(extra, []);
      for (const k of ['verified', 'check', 'verificationSource']) assert.ok(!(k in d));
    }
  });

  it('a family appears for every grade it serves, and two draws differ', () => {
    for (const family of CHART_FAMILIES) {
      for (const grade of GRADES[family]) {
        const ds = draws(family, grade);
        assert.ok(new Set(ds.map(d => d.eq)).size > 20, `${family}/${grade}`);
        assert.ok(ds.every(d => d.eq.startsWith(`chart ${family} `)), `${family}: the eq names the family`);
      }
    }
  });

  it('never asks the smallest, largest or range of a dot plot, nor the number of stems (ruling R-E)', () => {
    assert.ok(CHART_FAMILIES.every(f => !/range|min|max|extreme|stems?_(rows|number)/.test(f) || f === 'stem_extreme'));
    for (const { family, d } of CASES) {
      if (family.startsWith('dot_')) {
        assert.ok(!/المدى|أصغر قيمة|أكبر قيمة|أقل قيمة|أعلى قيمة|أدنى|أقل عدد|أصغر عدد/.test(d.ar), d.ar);
        assert.ok(!/range|smallest|largest|lowest|highest|minimum|maximum/i.test(d.en), d.en);
      }
      if (family.startsWith('stem_')) {
        assert.ok(!/كم ساق|عدد السيقان|المدى/.test(d.ar), d.ar);
        assert.ok(!/how many stems|number of stems|range/i.test(d.en), d.en);
      }
      // a mean is only determined when it is exactly one decimal: none is asked
      assert.ok(!/الوسط الحسابي|المتوسط/.test(d.ar) && !/\bmean\b|average/i.test(d.en));
    }
    // and the key of a dot question is never the data's own minimum or maximum by construction of the question: it is a count, a mode or a total
    assert.deepEqual(CHART_FAMILIES.filter(f => f.startsWith('dot_')), ['dot_count', 'dot_mode', 'dot_total']);
  });

  it('a dot plot and a stem-and-leaf plot never make two options the same', () => {
    for (const { family, d } of CASES) {
      if (family.startsWith('dot_')) {
        const f = fig<Dot>(d);
        assert.ok(f.counts.filter(c => c > 0).length >= 3 && new Set(f.counts.filter(c => c > 0)).size >= 2, 'not all rows equal');
      }
      if (family.startsWith('stem_')) {
        const f = fig<Stem>(d);
        assert.ok(f.rows.every(r => r.leaves.length >= 1) && f.rows.length >= 3);
        assert.ok(new Set(f.rows.flatMap(r => r.leaves.map(l => 10 * r.stem + l))).size >= 3);
      }
    }
  });

  it('tiers change sizes inside the limits: easy is three or four items and small, hard is six items or a wider spread', () => {
    const by = (family: ChartFamily, grade: number, diff: string) => CASES.filter(c => c.family === family && c.grade === grade && c.diff === diff).map(c => c.d.visual as ChartFigure);
    for (const family of ['bar_value', 'bar_total'] as const) {
      for (const f of by(family, 3, 'easy') as Bar[]) {
        assert.ok(f.items.length >= 3 && f.items.length <= 4);
        assert.ok(Math.max(...f.items.map(i => i.value)) <= 10);
      }
      for (const f of by(family, 4, 'hard') as Bar[]) {
        assert.equal(f.items.length, 6);
        assert.ok([5, 10].includes(f.step));
        assert.ok(Math.max(...f.items.map(i => i.value)) >= 30);
      }
    }
    for (const f of by('picto_total', 2, 'easy') as Picto[]) assert.ok(f.items.length >= 3 && f.items.length <= 4 && f.each <= 2 && Math.max(...f.items.map(i => i.n)) <= 6);
    for (const f of by('picto_total', 2, 'hard') as Picto[]) assert.ok(f.items.length === 6 && (f.each === 2 || f.each === 5));
    // Grade 1 counts symbols one for one, whatever the tier
    for (const { family, grade, d } of CASES) if (grade === 1) assert.equal((d.visual as Picto).each, 1, family);
    for (const f of by('dot_total', 4, 'easy') as Dot[]) assert.equal(f.to - f.from, 4);
    for (const f of by('dot_total', 4, 'hard') as Dot[]) assert.equal(f.to - f.from, 7);
    for (const f of by('stem_total', 7, 'easy') as Stem[]) assert.equal(f.rows.length, 3);
    for (const f of by('stem_total', 7, 'hard') as Stem[]) assert.equal(f.rows.length, 5);
  });

  it('is a function of the seed', () => {
    for (const family of CHART_FAMILIES) {
      const g = GRADES[family][0]!;
      assert.deepEqual(chartFigureDraft(seeded(7), 'medium', family, { grade: g }), chartFigureDraft(seeded(7), 'medium', family, { grade: g }));
    }
  });
});

describe('what the options give away', () => {
  const many = (family: ChartFamily, grade: number, n = 3000) =>
    Array.from({ length: n }, (_, i) => chartFigureDraft(seeded(i * 31 + 1), TIERS[i % 3]!, family, { grade }));
  const hasDecimal = (s: string) => s.includes('.');
  const digits = (s: string) => s.replace('.', '').length;

  it('the key never stands alone in its shape: every option of a numeric question is a decimal, or none is (a median ending in .5 among whole numbers is no key)', () => {
    // Formulated so it cannot be gamed from either side: all four options share the key's decimal-ness, so neither
    // "the only option with a point" nor "the only whole one" picks the key out.
    let decimalKeys = 0;
    let wholeKeys = 0;
    for (const family of CHART_FAMILIES) {
      for (const grade of GRADES[family]) {
        for (const d of many(family, grade)) {
          if (!/^[\d.]+$/.test(d.answer)) continue;
          for (const w of d.wrongs) assert.equal(hasDecimal(w), hasDecimal(d.answer), `${family}: ${d.answer} among ${d.wrongs}`);
          if (hasDecimal(d.answer)) decimalKeys++; else wholeKeys++;
        }
      }
    }
    assert.ok(decimalKeys > 200 && wholeKeys > 10000, `${decimalKeys} decimal keys, ${wholeKeys} whole`);
  });

  it('a median ending in .5 has three wrong options that end in .5 too; a whole median has whole ones', () => {
    let half = 0;
    for (const d of many('stem_median', 7)) {
      const key = Number(d.answer);
      if (Number.isInteger(key)) { assert.ok(d.wrongs.every(w => Number.isInteger(Number(w)) && !w.includes('.')), `${d.answer}: ${d.wrongs}`); continue; }
      half++;
      assert.match(d.answer, /^\d+\.5$/);
      for (const w of d.wrongs) assert.match(w, /^\d+\.5$/, `${d.answer}: ${d.wrongs}`);
    }
    assert.ok(half > 200);
  });

  it('the key is rarely the only option of its length, and not more often than chance in any family', () => {
    for (const family of CHART_FAMILIES) {
      for (const grade of GRADES[family]) {
        const ds = many(family, grade).filter(d => /^[\d.]+$/.test(d.answer));
        const odd = ds.filter(d => [d.answer, ...d.wrongs].filter(o => digits(o) === digits(d.answer)).length === 1).length;
        assert.ok(odd <= ds.length * 0.05, `${family}/${grade}: ${odd} of ${ds.length}`);
      }
    }
  });

  it('the number a stem states (the axis value, the stem) is never the key', () => {
    for (const family of ['dot_count', 'stem_count'] as const) {
      for (const d of many(family, GRADES[family][0]!, 3000)) {
        const stated = digitRuns(d.ar);
        assert.equal(stated.length, 1);
        assert.notEqual(String(stated[0]), d.answer, `${family}: ${d.ar} -> ${d.answer}`);
        assert.notEqual(String(digitRuns(d.en)[0]), d.answer);
      }
    }
  });
});

describe('the hooks', () => {
  const ALL = [...EARLY_TOPICS, ...STATS_TOPICS];
  const make = (id: string, grade: number, diff: (typeof TIERS)[number], seed: number, figures: boolean) => {
    const t = ALL.find(x => x.id === id)!;
    return t.make({ rng: seeded(seed * 7919 + 11), diff, grade, ...(figures ? { figures: true } : {}) });
  };
  const familiesOf = (id: string, grade: number) => {
    const seen = new Set<string>();
    for (let s = 0; s < 400; s++) {
      const d = make(id, grade, TIERS[s % 3]!, s, true);
      if (d.visual?.kind === 'chart') seen.add(d.eq.split(' ')[1]!);
    }
    return [...seen].sort();
  };

  it('each lesson title reaches the template that is hooked for it', () => {
    const want: Array<[string, number, string]> = [
      ['تفسير بيانات ممثلة بالصور', 1, 'picto_read_g1'], ['تمثيل البيانات بالصور', 1, 'picto_make_g1'],
      ['تمثيل البيانات بالصور', 2, 'read_data_g12'], ['تفسير البيانات الممثلة بالصور', 2, 'read_data_g12'],
      ['تمثيل البيانات بالأعمدة', 3, 'read_data_g34'], ['تفسير البيانات الممثلة بالأعمدة', 3, 'read_data_g34'], ['تمثيل البيانات بالأعمدة', 4, 'read_data_g34'],
      ['تمثيل البيانات بالنقاط', 4, 'dot_plot_g4'], ['التمثيل بالساق والورقة', 7, 'stem_leaf'],
    ];
    for (const [title, grade, id] of want) assert.equal(topicFor(title, grade)?.id, id, `${grade} ${title}`);
  });

  it('with figures on, a hooked template sometimes draws a chart question and every family it serves turns up', () => {
    assert.deepEqual(familiesOf('picto_read_g1', 1), ['picto_count', 'picto_most']);
    assert.deepEqual(familiesOf('picto_make_g1', 1), ['picto_count', 'picto_most']);
    assert.deepEqual(familiesOf('read_data_g12', 2), ['picto_count', 'picto_diff', 'picto_most', 'picto_total']);
    assert.deepEqual(familiesOf('read_data_g34', 3), ['bar_diff', 'bar_most', 'bar_total', 'bar_value']);
    assert.deepEqual(familiesOf('read_data_g34', 4), ['bar_diff', 'bar_most', 'bar_total', 'bar_value']);
    assert.deepEqual(familiesOf('dot_plot_g4', 4), ['dot_count', 'dot_mode', 'dot_total']);
    assert.deepEqual(familiesOf('stem_leaf', 7), ['stem_count', 'stem_extreme', 'stem_median', 'stem_mode', 'stem_total']);
  });

  it('a hooked figure draw is the family\'s own draft (key, options and figure agree) and a word draw is left alone', () => {
    // the bar kinds are two of the six the factory draws, so its share is about a third of the constant
    for (const [id, grade, least] of [['picto_read_g1', 1, 80], ['read_data_g12', 2, 60], ['read_data_g34', 4, 20], ['dot_plot_g4', 4, 80], ['stem_leaf', 7, 80]] as const) {
      let seen = 0;
      for (let s = 0; s < 300; s++) {
        const d = make(id, grade, TIERS[s % 3]!, s, true);
        if (d.visual?.kind !== 'chart') continue;
        seen++;
        const family = d.eq.split(' ')[1] as ChartFamily;
        assert.ok(CHART_FAMILIES.includes(family));
        assert.equal(d.answer, recompute(family, d), `${id}: ${d.ar}`);
        assert.deepEqual(resolveFigure(d.visual), d.visual);
      }
      assert.ok(seen > least, `${id}: ${seen} figure draws in 300`);
    }
  });

  it('the share of figure draws is about the constant, not the whole template', () => {
    // dot plot: the hook is the first statement, so the share is the constant itself
    let n = 0;
    for (let s = 0; s < 1000; s++) if (make('dot_plot_g4', 4, 'medium', s, true).visual) n++;
    assert.ok(n > 330 && n < 470, String(n));
  });

  it('a template that is not hooked never draws a chart, and a hooked kind that stays words stays words', () => {
    // `read_data_tally_g2` is the same factory, hooked for its kind 11 by slice 4b (`chartFigureMore.test.ts`)
    const hooked = new Set(['picto_read_g1', 'picto_make_g1', 'read_data_g12', 'read_data_g34', 'read_data_tally_g2', 'dot_plot_g4', 'stem_leaf',
      // hooked by slice 4c (`chartFigureClasses.test.ts`): `grouped_g6` (kinds 1 and 2, Grade 6 only) and `cumulative` (kind 0)
      'grouped_g6', 'cumulative']);
    for (const t of ALL) {
      if (hooked.has(t.id)) continue;
      for (let s = 0; s < 20; s++) {
        const grade = t.grades[0]!;
        const d = t.make({ rng: seeded(s + 1), diff: TIERS[s % 3]!, grade, figures: true });
        assert.notEqual(d.visual?.kind, 'chart', t.id);
      }
    }
  });

  it('the kinds the factory keeps as words are the tally and table kinds', () => {
    assert.deepEqual(readDataChartFamilies(2, 0), ['picto_most', 'picto_count']);
    assert.deepEqual(readDataChartFamilies(2, 3), ['picto_total']);
    assert.deepEqual(readDataChartFamilies(2, 5), ['picto_diff']);
    for (const k of [2, 4, 6, 7, 8, 9, 10, 11]) assert.deepEqual(readDataChartFamilies(2, k), [], `grade 2 kind ${k}`);
    assert.deepEqual(readDataChartFamilies(3, 8), ['bar_value', 'bar_most', 'bar_diff', 'bar_total']);
    assert.deepEqual(readDataChartFamilies(4, 9), ['bar_value', 'bar_most', 'bar_diff', 'bar_total']);
    for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) assert.deepEqual(readDataChartFamilies(4, k), [], `grade 4 kind ${k}`);
  });

  it('with figures off the draw has no figure (the golden test proves it is byte for byte what it was)', () => {
    for (const [id, grade] of [['picto_read_g1', 1], ['picto_make_g1', 1], ['read_data_g12', 2], ['read_data_g34', 3], ['dot_plot_g4', 4], ['stem_leaf', 7]] as const) {
      for (let s = 0; s < 100; s++) assert.equal(make(id, grade, TIERS[s % 3]!, s, false).visual, undefined, id);
    }
  });
});
