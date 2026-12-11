import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chartAnswerAgrees, figureAltText, figureAnswerAgrees, figureLeaksAnswer, resolveFigure, type ChartFigure } from '@workspace/figure';
import { CHART_FIGURE_P } from '../chartFigure.ts';
import { MORE_FAMILIES, chartMoreDraft, readDataMoreFamilies, type MoreFamily } from '../chartFigureMore.ts';
import { SURVEY_TOTALS } from '../chartFigureMore.ts';
import { STATS_TOPICS } from '../stats.ts';
import { G5_TOPICS } from '../g5.ts';
import { GEOMETRY_TOPICS } from '../geometry.ts';
import { G8_TOPICS } from '../g8.ts';
import { LESSON_FIT_TOPICS } from '../lessonFits.ts';
import { topicFor } from '../topics.ts';
import { TIERS, seeded } from './chartMoreGolden.ts';
import type { Draft } from '../topicKit.ts';

type Tally = Extract<ChartFigure, { mode: 'tally' }>;
type Line = Extract<ChartFigure, { mode: 'line' }>;
type Dbar = Extract<ChartFigure, { mode: 'double-bar' }>;
type Pie = Extract<ChartFigure, { mode: 'pie' }>;
type Hist = Extract<ChartFigure, { mode: 'histogram' }>;
type Box = Extract<ChartFigure, { mode: 'box' }>;

const N = 200;
/** The grade each family serves: the tally lesson is Grade 2's, the line graph and the double bar graph are Grade 5's, the pie Grade 6's, the box plot Grade 8's, the histogram Grade 9's. */
const GRADES: Record<MoreFamily, number> = {
  tally_count: 2, tally_diff: 2, tally_most: 2,
  line_value: 5, line_extreme: 5, line_rise: 5, line_diff: 5,
  dbar_total: 5, dbar_gap: 5, dbar_widest: 5, dbar_lead: 5,
  pie_missing: 6, pie_count: 6,
  box_range: 8, box_iqr: 8, box_median: 8,
  hist_total: 9, hist_tallest: 9, hist_from: 9,
};
/** The mode a family draws. */
const modeOf = (family: MoreFamily) => family.startsWith('tally') ? 'tally' : family.startsWith('line') ? 'line' : family.startsWith('dbar') ? 'double-bar' : family.startsWith('pie') ? 'pie' : family.startsWith('box') ? 'box' : 'histogram';
/** A key that is a number: «12», or a degree pie's «60°». */
const NUMERIC = /^\d+°?$/;
const numOf = (s: string) => Number(s.replace('°', ''));
const draws = (family: MoreFamily, n = N) =>
  Array.from({ length: n }, (_, i) => chartMoreDraft(seeded(i * 104729 + 5 + GRADES[family]), TIERS[i % 3]!, family, { grade: GRADES[family] }));
const CASES: Array<{ family: MoreFamily; d: Draft; diff: (typeof TIERS)[number] }> = MORE_FAMILIES.flatMap(family =>
  draws(family).map((d, i) => ({ family, d, diff: TIERS[i % 3]! })));

const fig = <F extends ChartFigure>(d: Draft) => d.visual as F;
const digitRuns = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const MARKS = /[★●○☆■□▲✓✗|]/u;
/** Where a name first appears in the stem, in stem order. */
const namesIn = (stem: string, names: string[]) => names.filter(n => stem.includes(n)).sort((a, b) => stem.indexOf(a) - stem.indexOf(b));
const wantsMost = (ar: string) => /الأكثر|أكبر عدد|أعلى|الأكبر/.test(ar);
const MEANINGFUL = /^[\d.]+°?$/;

/** The numbers a figure holds that a stem must not state, as the stem-leak test sees them. Every mode is handled; an unknown one THROWS, so the test can never pass without looking. */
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
function recompute(family: MoreFamily, d: Draft): string {
  const stem = d.ar;
  switch (family) {
    case 'tally_count': {
      const f = fig<Tally>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 1, stem);
      return String(f.items.find(i => i.name === hit[0])!.n);
    }
    case 'tally_diff': {
      const f = fig<Tally>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 2, stem);
      const [a, b] = hit.map(n => f.items.find(i => i.name === n)!.n) as [number, number];
      assert.ok(a > b, 'the stem asks how much MORE the first is');
      return String(a - b);
    }
    case 'tally_most': {
      const f = fig<Tally>(d);
      const v = f.items.map(i => i.n);
      const want = wantsMost(stem) ? Math.max(...v) : Math.min(...v);
      assert.equal(v.filter(x => x === want).length, 1, 'the extreme row is one row');
      return f.items[v.indexOf(want)]!.name;
    }
    case 'line_value': {
      const f = fig<Line>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 1, stem);
      return String(f.items.find(i => i.name === hit[0])!.value);
    }
    case 'line_extreme': {
      const f = fig<Line>(d);
      const v = f.items.map(i => i.value);
      const want = wantsMost(stem) ? Math.max(...v) : Math.min(...v);
      assert.equal(v.filter(x => x === want).length, 1, 'the extreme point is one point');
      return f.items[v.indexOf(want)]!.name;
    }
    case 'line_rise': {
      const f = fig<Line>(d);
      const v = f.items.map(i => i.value);
      const rises = v.slice(1).map((x, i) => x - v[i]!);
      const best = Math.max(...rises);
      assert.ok(best > 0);
      assert.equal(rises.filter(r => r === best).length, 1, 'the largest rise is one pair');
      const at = rises.indexOf(best);
      return `من ${f.items[at]!.name} إلى ${f.items[at + 1]!.name}`;
    }
    case 'line_diff': {
      const f = fig<Line>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 2, stem);
      const [a, b] = hit.map(n => f.items.find(i => i.name === n)!.value) as [number, number];
      assert.ok(a > b, 'the stem asks how much MORE the first is');
      return String(a - b);
    }
    case 'dbar_total': {
      const f = fig<Dbar>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 1, stem);
      const it = f.items.find(i => i.name === hit[0])!;
      return String(it.a + it.b);
    }
    case 'dbar_gap': {
      const f = fig<Dbar>(d);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 1, stem);
      const it = f.items.find(i => i.name === hit[0])!;
      // the series named first in the stem is the one that is ahead («بكم يزيد عدد … على عدد …»)
      const named = namesIn(stem, [...f.series]);
      assert.equal(named.length, 2, stem);
      const first = named[0] === f.series[0] ? it.a : it.b;
      const second = named[0] === f.series[0] ? it.b : it.a;
      assert.ok(first > second, 'the first series named leads in this category');
      return String(first - second);
    }
    case 'dbar_widest': {
      const f = fig<Dbar>(d);
      const gaps = f.items.map(i => Math.abs(i.a - i.b));
      const top = Math.max(...gaps);
      assert.equal(gaps.filter(g => g === top).length, 1, 'the widest gap is one category');
      return f.items[gaps.indexOf(top)]!.name;
    }
    case 'dbar_lead': {
      const f = fig<Dbar>(d);
      const named = namesIn(stem, [...f.series]);
      assert.equal(named.length, 2, stem);
      const firstIsA = named[0] === f.series[0];
      const leads = f.items.filter(i => (firstIsA ? i.a > i.b : i.b > i.a));
      assert.equal(leads.length, 1, 'exactly one category where the first series named is ahead');
      return leads[0]!.name;
    }
    case 'pie_missing': {
      const f = fig<Pie>(d);
      assert.equal(f.unit, 'degree');
      assert.notEqual(f.unknown, undefined);
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.deepEqual(hit, [f.items[f.unknown!]!.name], stem);
      return `${360 - sum(f.items.filter((_, i) => i !== f.unknown).map(i => i.value))}°`;
    }
    case 'pie_count': {
      const f = fig<Pie>(d);
      assert.equal(f.unknown, undefined, 'every sector is labelled');
      const hit = namesIn(stem, f.items.map(i => i.name));
      assert.equal(hit.length, 1, stem);
      return String((f.items.find(i => i.name === hit[0])!.value * f.total!) / 360);
    }
    case 'box_range': case 'box_iqr': case 'box_median': {
      const f = fig<Box>(d);
      if (/المدى الربيعي/.test(stem)) return String(f.q3 - f.q1);
      if (/المدى/.test(stem)) return String(f.max - f.min);
      assert.match(stem, /الوسيط/);
      return String(f.median);
    }
    case 'hist_total': return String(sum(fig<Hist>(d).counts));
    case 'hist_tallest': {
      const f = fig<Hist>(d);
      const top = Math.max(...f.counts);
      assert.equal(f.counts.filter(c => c === top).length, 1, 'the tallest bar is one bar');
      const i = f.counts.indexOf(top);
      return `${f.from + i * f.width}–${f.from + (i + 1) * f.width - 1}`;
    }
    case 'hist_from': {
      const f = fig<Hist>(d);
      const m = digitRuns(stem);
      assert.equal(m.length, 1, stem);
      const i = (m[0]! - f.from) / f.width;
      assert.ok(Number.isInteger(i) && i >= 1 && i < f.counts.length, `${m[0]} is a class lower bound`);
      return String(/فأكثر/.test(stem) ? sum(f.counts.slice(i)) : sum(f.counts.slice(0, i)));
    }
  }
}

describe('chartMoreDraft', () => {
  it('draws every family', () => {
    assert.deepEqual([...MORE_FAMILIES].sort(), [
      'box_iqr', 'box_median', 'box_range', 'dbar_gap', 'dbar_lead', 'dbar_total', 'dbar_widest',
      'hist_from', 'hist_tallest', 'hist_total', 'line_diff', 'line_extreme', 'line_rise', 'line_value',
      'pie_count', 'pie_missing', 'tally_count', 'tally_diff', 'tally_most',
    ]);
    assert.equal(CHART_FIGURE_P, 0.4);
  });

  it('every figure passes the gate unchanged', () => {
    for (const { family, d } of CASES) assert.deepEqual(resolveFigure(d.visual), d.visual, `${family}: ${d.en}`);
  });

  it('each family draws its own mode', () => {
    for (const { family, d } of CASES) {
      assert.equal((d.visual as ChartFigure).mode, modeOf(family), family);
    }
  });

  it('the answer is recomputed from the figure, separately from the generator', () => {
    for (const { family, d } of CASES) assert.equal(d.answer, recompute(family, d), `${family}: ${d.ar} ${JSON.stringify(d.visual)}`);
  });

  it('a numeric answer is one the figure determines (the gate agrees) and nothing leaks', () => {
    let numeric = 0;
    for (const { family, d } of CASES) {
      if (!MEANINGFUL.test(d.answer)) continue;
      numeric++;
      assert.equal(chartAnswerAgrees(fig(d), d.answer), true, `${family}: ${d.answer} ${JSON.stringify(d.visual)}`);
      assert.equal(figureAnswerAgrees(fig(d), d.answer), true);
      assert.equal(figureLeaksAnswer(fig(d), d.answer), false);
    }
    assert.ok(numeric > 2000, String(numeric));
  });

  it('exactly one option is the key: three distinct wrong ones, none equal in value', () => {
    for (const { family, d } of CASES) {
      assert.equal(d.wrongs.length, 3, `${family}: ${d.en}`);
      assert.ok(!d.wrongs.includes(d.answer));
      assert.equal(new Set([d.answer, ...d.wrongs]).size, 4, `${family}: options are distinct`);
      if (MEANINGFUL.test(d.answer)) for (const w of d.wrongs) assert.notEqual(numOf(w), numOf(d.answer));
    }
  });

  it('a key that is a name is a name the figure holds, and a line_rise key and its options all have the «من … إلى …» shape', () => {
    for (const { family, d } of CASES) {
      if (family === 'tally_most' || family === 'line_extreme' || family === 'dbar_widest' || family === 'dbar_lead') {
        const names = (d.visual as Tally | Line | Dbar).items.map(i => i.name);
        assert.ok(names.includes(d.answer), `${family}: ${d.answer}`);
        // the figure's other names come first: with four or more categories no option is a name the figure lacks
        const others = names.filter(n => n !== d.answer);
        if (others.length >= 3) assert.ok(d.wrongs.every(w => others.includes(w)), `${family}: ${d.wrongs}`);
        assert.match(d.en, /as written in the figure/);
      }
      if (family === 'line_rise') {
        const names = (d.visual as Line).items.map(i => i.name);
        for (const o of [d.answer, ...d.wrongs]) {
          const m = /^من (.+) إلى (.+)$/.exec(o);
          assert.ok(m, o);
          assert.ok(names.includes(m[1]!) && names.includes(m[2]!), `${o}: names the figure holds`);
        }
        assert.match(d.en, /«من … إلى …».*written as in the figure/);
      }
    }
  });

  it('the stem states no number at all (but the threshold a «from … up» question names, a class bound the drawing prints), and so none the figure plots; no typed mark, list or leaf string', () => {
    for (const { family, d } of CASES) {
      const f = fig(d);
      if (family === 'hist_from') {
        // the one number: where to start counting, an axis label (a class lower bound) — and never a bar's count (final review M5)
        const h = fig<Hist>(d);
        for (const text of [d.ar, d.en]) {
          const m = digitRuns(text);
          assert.equal(m.length, 1, text);
          assert.ok(h.counts.some((_, i) => i >= 1 && h.from + i * h.width === m[0]), `${text}: a class lower bound`);
          assert.ok(!h.counts.includes(m[0]!), `${text}: the threshold is also a bar count ${JSON.stringify(h.counts)}`);
        }
        continue;
      }
      for (const text of [d.ar, d.en]) assert.deepEqual(digitRuns(text), [], `${family}: ${text}`);
      for (const x of digitRuns(d.ar + ' ' + d.en)) assert.ok(!figureNumbers(f).has(x), `${family}: ${x}`);
      for (const text of [d.ar, d.en, ...d.wrongs, d.answer]) assert.ok(!MARKS.test(text), text);
    }
  });

  it('English is built from the same figure, with no digit or mark Arabic lacks', () => {
    for (const { d } of CASES) {
      assert.ok(d.en.length > 20 && d.ar.length > 20);
      assert.ok(/[A-Za-z]/.test(d.en));
      assert.deepEqual(digitRuns(d.en), digitRuns(d.ar));
    }
  });

  it('is never verified: no check, no verification source, nothing but the draft keys', () => {
    for (const { d } of CASES) {
      const extra = Object.keys(d).filter(k => !['eq', 'answer', 'wrongs', 'ar', 'en', 'visual', 'word'].includes(k));
      assert.deepEqual(extra, []);
      for (const k of ['verified', 'check', 'verificationSource']) assert.ok(!(k in d));
    }
  });

  it('a family draws differently every time, and its eq names it', () => {
    for (const family of MORE_FAMILIES) {
      const ds = draws(family);
      assert.ok(new Set(ds.map(d => d.eq)).size > 20, family);
      assert.ok(ds.every(d => d.eq.startsWith(`chart ${family} `)), `${family}: the eq names the family`);
    }
  });

  it('a unique extreme, a unique widest gap, a unique lead and a unique rise (the stem has one answer)', () => {
    for (const { family, d } of CASES) {
      if (family === 'line_extreme') {
        const v = fig<Line>(d).items.map(i => i.value);
        assert.equal(v.filter(x => x === Math.max(...v)).length, 1);
        assert.equal(v.filter(x => x === Math.min(...v)).length, 1);
      }
      if (family === 'line_rise') {
        const v = fig<Line>(d).items.map(i => i.value);
        const rises = v.slice(1).map((x, i) => x - v[i]!);
        assert.equal(rises.filter(r => r === Math.max(...rises)).length, 1);
      }
      if (family === 'dbar_widest' || family === 'dbar_lead') {
        const f = fig<Dbar>(d);
        const gaps = f.items.map(i => Math.abs(i.a - i.b));
        assert.ok(gaps.every(g => g > 0), 'no category is a tie');
        if (family === 'dbar_widest') assert.equal(gaps.filter(g => g === Math.max(...gaps)).length, 1);
        assert.ok(f.items.length >= 3, 'three categories or more');
      }
      if (family === 'tally_most') assert.ok(fig<Tally>(d).items.length >= 3);
    }
  });

  it('no two plotted values make an option the same as another (a tally, line or double bar never repeats a value in the answered rows)', () => {
    for (const { family, d } of CASES) {
      if (family === 'tally_count' || family === 'tally_diff' || family === 'tally_most') {
        const n = fig<Tally>(d).items.map(i => i.n);
        assert.equal(new Set(n).size, n.length, 'the rows are all different');
        assert.ok(n.every(x => x >= 1));
      }
    }
  });

  it('a tally draws strokes only: the figure holds names (8 letters at most) and counts, the groups of five are the renderer\'s', () => {
    for (const { family, d } of CASES) {
      if (!family.startsWith('tally')) continue;
      const f = fig<Tally>(d);
      assert.ok(f.items.every(i => i.name.length <= 8 && i.n <= 25));
      assert.ok(sum(f.items.map(i => i.n)) <= 80);
    }
  });

  it('tiers change sizes inside the limits', () => {
    const by = (family: MoreFamily, diff: string) => CASES.filter(c => c.family === family && c.diff === diff).map(c => c.d.visual as ChartFigure);
    for (const family of ['tally_count', 'tally_diff', 'tally_most'] as const) {
      for (const f of by(family, 'easy') as Tally[]) assert.ok(f.items.length === 3 && Math.max(...f.items.map(i => i.n)) <= 12, JSON.stringify(f));
      for (const f of by(family, 'medium') as Tally[]) assert.ok(f.items.length === 4 && Math.max(...f.items.map(i => i.n)) <= 18, JSON.stringify(f));
      for (const f of by(family, 'hard') as Tally[]) assert.ok(f.items.length === 5 && Math.max(...f.items.map(i => i.n)) >= 10, JSON.stringify(f));
    }
    for (const family of ['line_value', 'line_extreme', 'line_rise', 'line_diff'] as const) {
      for (const f of by(family, 'easy') as Line[]) assert.equal(f.items.length, 4, family);
      for (const f of by(family, 'medium') as Line[]) assert.equal(f.items.length, 5, family);
      for (const f of by(family, 'hard') as Line[]) assert.equal(f.items.length, 6, family);
    }
    for (const family of ['dbar_total', 'dbar_gap', 'dbar_widest', 'dbar_lead'] as const) {
      for (const f of by(family, 'easy') as Dbar[]) assert.ok(f.items.length === 3 && f.step <= 2 && Math.max(...f.items.flatMap(i => [i.a, i.b])) <= 10, JSON.stringify(f));
      for (const f of by(family, 'hard') as Dbar[]) assert.ok(f.items.length === 4 && f.step >= 5, JSON.stringify(f));
    }
  });

  it('is a function of the seed', () => {
    for (const family of MORE_FAMILIES) {
      assert.deepEqual(chartMoreDraft(seeded(7), 'medium', family, { grade: GRADES[family] }), chartMoreDraft(seeded(7), 'medium', family, { grade: GRADES[family] }));
    }
  });

  it('the series names (a legend) and the category names obey the gate: nothing the drawing needs is dropped', () => {
    for (const { family, d } of CASES) {
      if (!family.startsWith('dbar')) continue;
      const f = fig<Dbar>(d);
      assert.ok(f.series.every(s => s.length <= 10) && f.series[0] !== f.series[1]);
      assert.ok(f.items.every(i => i.name.length <= 8));
    }
  });
});

describe('the pie, box plot and histogram families (Grades 6, 8 and 9)', () => {
  const of = (...families: MoreFamily[]) => CASES.filter(c => families.includes(c.family));
  const shown = (f: Pie) => f.items.filter((_, i) => i !== f.unknown).map(i => i.value);

  it('a pie: the labelled shares plus the unknown sum to the whole, in degrees, to 5 each, and sectors are not tiny', () => {
    for (const { d } of of('pie_missing', 'pie_count')) {
      const f = fig<Pie>(d);
      assert.equal(f.unit, 'degree');
      assert.equal(sum(f.items.map(i => i.value)), 360);
      assert.ok(f.items.every(i => i.value % 5 === 0 && i.value >= 30 && i.name.length <= 10), JSON.stringify(f));
      assert.ok(f.items.length >= 3 && f.items.length <= 5);
      assert.equal(new Set(f.items.map(i => i.name)).size, f.items.length);
    }
  });

  it('pie_missing: exactly one sector is «؟», the key is its angle, and the key never equals a printed share (the leak guard)', () => {
    for (const { d } of of('pie_missing')) {
      const f = fig<Pie>(d);
      assert.ok(f.unknown !== undefined && f.unknown >= 0 && f.unknown < f.items.length);
      assert.equal(f.total, undefined);
      assert.equal(d.answer, `${f.items[f.unknown!]!.value}°`);
      assert.ok(!shown(f).includes(numOf(d.answer)), `the key ${d.answer} is a printed share: ${JSON.stringify(f)}`);
      assert.equal(figureLeaksAnswer(f, d.answer), false);
      assert.equal(figureAnswerAgrees(f, d.answer), true);
      // the stem says one sector is unmarked, and names it
      assert.match(d.ar, /«؟»/);
    }
  });

  it('pie_missing: the unknown sector is not always the last, and the sectors count follows the tier', () => {
    const at = new Set(of('pie_missing').map(c => fig<Pie>(c.d).unknown));
    assert.ok(at.size >= 3, [...at].join());
    for (const { d, diff } of of('pie_missing')) assert.equal(fig<Pie>(d).items.length, diff === 'easy' ? 3 : diff === 'medium' ? 4 : 5);
  });

  it('pie_count: the printed total makes every sector\'s count a whole number (the template\'s own survey sizes), every sector is labelled, and the key is never a printed share', () => {
    const totals = new Set<number>();
    for (const { d } of of('pie_count')) {
      const f = fig<Pie>(d);
      assert.ok(f.total !== undefined && SURVEY_TOTALS.includes(f.total) && f.total !== 360, String(f.total));
      totals.add(f.total!);
      for (const i of f.items) assert.equal((i.value * f.total!) % 360, 0, `${i.value} of ${f.total}`);
      assert.ok(!shown(f).includes(numOf(d.answer)), `the key ${d.answer} is a printed share`);
      assert.equal(figureLeaksAnswer(f, d.answer), false);
      assert.equal(figureAnswerAgrees(f, d.answer), true);
      assert.match(d.ar, /المجموع/);
    }
    assert.ok(totals.size >= 4, [...totals].join());
  });

  it('a pie key that is a printed share is a leak, and the unknown\'s own value is not (the guard the gate gives)', () => {
    const f = fig<Pie>(of('pie_missing')[0]!.d);
    assert.equal(figureLeaksAnswer(f, `${shown(f)[0]}°`), true);
    assert.equal(figureLeaksAnswer(f, `${f.items[f.unknown!]!.value}°`), false);
  });

  it('a pie key spelled with a percent sign or a fraction would fail closed: the keys here are degrees or bare counts', () => {
    for (const { d } of of('pie_missing', 'pie_count')) assert.match(d.answer, NUMERIC);
    for (const { d } of of('pie_missing')) assert.match(d.answer, /^\d+°$/);
    for (const { d } of of('pie_count')) assert.match(d.answer, /^\d+$/);
  });

  it('a box plot: the tick rule holds, the five marks are strictly increasing, and the stem states no mark', () => {
    for (const { d } of of('box_range', 'box_iqr', 'box_median')) {
      const f = fig<Box>(d);
      assert.ok([1, 2, 5, 10].includes(f.tick));
      assert.ok((f.to - f.from) / f.tick <= 12 && f.from % f.tick === 0 && f.to % f.tick === 0);
      const m = [f.min, f.q1, f.median, f.q3, f.max];
      assert.ok(m.every(v => v % f.tick === 0 && v >= f.from && v <= f.to));
      assert.ok(m.every((v, i) => i === 0 || v > m[i - 1]!), JSON.stringify(f));
      assert.deepEqual(digitRuns(d.ar), []);
      assert.deepEqual(digitRuns(d.en), []);
    }
  });

  it('a box plot asks the range, the interquartile range or the median, each in its own family, and the answer agrees with the gate', () => {
    for (const { family, d } of of('box_range', 'box_iqr', 'box_median')) {
      const f = fig<Box>(d);
      const want = family === 'box_range' ? f.max - f.min : family === 'box_iqr' ? f.q3 - f.q1 : f.median;
      assert.equal(d.answer, String(want));
      assert.equal(chartAnswerAgrees(f, d.answer), true);
      if (family === 'box_iqr') assert.match(d.ar, /المدى الربيعي/);
      if (family === 'box_range') assert.ok(/المدى/.test(d.ar) && !/المدى الربيعي/.test(d.ar));
      if (family === 'box_median') assert.match(d.ar, /الوسيط/);
    }
  });

  it('a histogram: classes are from + i × width, the scale is the step, and the counts are drawn to it', () => {
    for (const { d } of of('hist_total', 'hist_tallest', 'hist_from')) {
      const f = fig<Hist>(d);
      assert.ok(f.width === 5 || f.width === 10);
      assert.ok(f.counts.every(c => c % f.step === 0 && c >= f.step) && Math.max(...f.counts) / f.step <= 9);
      assert.equal(f.counts.filter(c => c === Math.max(...f.counts)).length, 1, 'one tallest bar');
      assert.ok(f.from % f.width === 0 && f.from + f.counts.length * f.width <= 1000);
    }
  });

  it('hist_tallest: every option is a class written exactly as the drawing labels it, and they are four different classes', () => {
    for (const { d } of of('hist_tallest')) {
      const f = fig<Hist>(d);
      const labels = f.counts.map((_, i) => `${f.from + i * f.width}–${f.from + (i + 1) * f.width - 1}`);
      const opts = [d.answer, ...d.wrongs];
      assert.equal(new Set(opts).size, 4);
      for (const o of opts) assert.ok(labels.includes(o), `${o} is not a drawn label: ${labels}`);
    }
  });

  it('hist_from: the key counts the drawn bars from (or below) the named class, and the other counts are among the options\' slips', () => {
    let up = 0, below = 0;
    for (const { d } of of('hist_from')) {
      const f = fig<Hist>(d);
      const m = digitRuns(d.ar)[0]!;
      const i = (m - f.from) / f.width;
      const isUp = /فأكثر/.test(d.ar);
      isUp ? up++ : below++;
      assert.equal(d.answer, String(isUp ? sum(f.counts.slice(i)) : sum(f.counts.slice(0, i))));
      assert.equal(chartAnswerAgrees(f, d.answer), true);
      // the English says the same thing
      assert.match(d.en, isUp ? /from \d+ up/ : /below \d+/);
    }
    assert.ok(up > 20 && below > 20, `${up} up, ${below} below`);
  });

  it('hist_tallest through the live gate: 1200 drafts, every key «lo–hi» agrees, none leaks, none drops its drawing (final review I1)', () => {
    let failed = 0;
    for (let i = 0; i < 1200; i++) {
      const d = chartMoreDraft(seeded(i * 6151 + 3), TIERS[i % 3]!, 'hist_tallest', { grade: 9 });
      const f = fig<Hist>(d);
      if (!(figureAnswerAgrees(f, d.answer) && !figureLeaksAnswer(f, d.answer))) failed++;
      // and the same key in Arabic-Indic digits, as a model might write it
      const indic = d.answer.replace(/\d/g, x => '٠١٢٣٤٥٦٧٨٩'[Number(x)]!);
      assert.equal(figureAnswerAgrees(f, indic), true, indic);
    }
    assert.equal(failed, 0);
  });

  it('hist_total: the key is the sum of the bars, which the gate determines', () => {
    for (const { d } of of('hist_total')) {
      const f = fig<Hist>(d);
      assert.equal(d.answer, String(sum(f.counts)));
      assert.equal(chartAnswerAgrees(f, d.answer), true);
    }
  });

  it('tiers: a histogram has 4, 5 or 6 classes and a coarser scale as it gets harder; a box plot a finer or wider axis', () => {
    for (const { d, diff } of of('hist_total')) assert.equal(fig<Hist>(d).counts.length, diff === 'easy' ? 4 : diff === 'medium' ? 5 : 6);
    const steps = (tier: string) => new Set(of('hist_total').filter(c => c.diff === tier).map(c => fig<Hist>(c.d).step));
    assert.deepEqual([...steps('easy')].sort(), [1]);
    assert.ok(steps('hard').has(5));
    const ticks = (tier: string) => new Set(of('box_iqr').filter(c => c.diff === tier).map(c => fig<Box>(c.d).tick));
    assert.deepEqual([...ticks('easy')], [10]);
    assert.ok(ticks('hard').size >= 2);
  });
});

describe('what the options give away', () => {
  const many = (family: MoreFamily, n = 3000) =>
    Array.from({ length: n }, (_, i) => chartMoreDraft(seeded(i * 31 + 1), TIERS[i % 3]!, family, { grade: GRADES[family] }));
  const digits = (s: string) => s.replace('.', '').length;

  it('the key is rarely the only option of its length, in no family', () => {
    for (const family of MORE_FAMILIES) {
      const ds = many(family).filter(d => MEANINGFUL.test(d.answer));
      if (ds.length === 0) continue;
      const odd = ds.filter(d => [d.answer, ...d.wrongs].filter(o => digits(o) === digits(d.answer)).length === 1).length;
      assert.ok(odd <= ds.length * 0.05, `${family}: ${odd} of ${ds.length}`);
    }
  });

  it('every wrong option of a numeric question is a whole number like the key, never negative', () => {
    for (const family of MORE_FAMILIES) {
      for (const d of many(family, 600)) {
        if (!MEANINGFUL.test(d.answer)) continue;
        for (const w of [d.answer, ...d.wrongs]) assert.match(w, NUMERIC, `${family}: ${d.wrongs}`);
      }
    }
  });

  it('the key is spread over the four positions of nothing in particular: it is not always the biggest or the smallest option', () => {
    for (const family of MORE_FAMILIES) {
      const ds = many(family, 1500).filter(d => MEANINGFUL.test(d.answer));
      if (ds.length === 0) continue;
      const top = ds.filter(d => [...d.wrongs].every(w => numOf(w) < numOf(d.answer))).length;
      const bottom = ds.filter(d => [...d.wrongs].every(w => numOf(w) > numOf(d.answer))).length;
      assert.ok(top < ds.length * 0.6 && bottom < ds.length * 0.6, `${family}: key biggest ${top}, smallest ${bottom} of ${ds.length}`);
    }
  });
});

describe('final review fixes: what the options and the alt text give away, order and wording', () => {
  const many = (family: MoreFamily, n: number) =>
    Array.from({ length: n }, (_, i) => chartMoreDraft(seeded(i * 31 + 7), TIERS[i % 3]!, family, { grade: GRADES[family] }));
  const latin = (t: string) => t.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

  it('a numeric key is never a number the figure\'s alt text states (the step, a histogram\'s span ends, a pie\'s total), so a reader of the text alone gets nothing free (M7)', () => {
    let checked = 0;
    for (const family of MORE_FAMILIES) {
      for (const d of many(family, 1200)) {
        if (!MEANINGFUL.test(d.answer)) continue;
        const f = fig(d);
        for (const lang of ['ar', 'en'] as const) {
          const stated = (latin(figureAltText(f, lang)).match(/\d+/g) ?? []).map(Number);
          assert.ok(!stated.includes(numOf(d.answer)), `${family} ${lang}: key ${d.answer} is stated by «${figureAltText(f, lang)}»`);
        }
        checked++;
      }
    }
    assert.ok(checked > 8000, String(checked));
  });

  it('pie_count: no wrong option is a printed angle (every sector is labelled, so a printed angle is no distractor), over 1200 draws (M6)', () => {
    for (const d of many('pie_count', 1200)) {
      const f = fig<Pie>(d);
      const printed = f.items.map(i => i.value);
      for (const o of [d.answer, ...d.wrongs]) assert.ok(!printed.includes(numOf(o)), `${o} is a printed angle in ${JSON.stringify(printed)}`);
      assert.equal(d.wrongs.length, 3);
      assert.equal(new Set([d.answer, ...d.wrongs]).size, 4);
    }
  });

  it('hist_from: the threshold in the stem is never a bar count, over 1200 draws, in both languages (M5)', () => {
    for (const d of many('hist_from', 1200)) {
      const f = fig<Hist>(d);
      for (const text of [d.ar, d.en]) assert.ok(!f.counts.includes(digitRuns(text)[0]!), `${text} ${JSON.stringify(f.counts)}`);
    }
  });

  it('the library-books double bar lists its months in calendar order, whichever four or three it draws', () => {
    const order = ['شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز'];
    let months = 0;
    for (const family of ['dbar_total', 'dbar_gap', 'dbar_widest', 'dbar_lead'] as const) {
      for (const d of many(family, 600)) {
        const names = fig<Dbar>(d).items.map(i => i.name);
        if (!names.every(n => order.includes(n))) continue;
        months++;
        const at = names.map(n => order.indexOf(n));
        assert.deepEqual(at, [...at].sort((a, b) => a - b), names.join());
      }
    }
    assert.ok(months > 100, String(months));
  });

  it('the line_rise stem does not say its «من … إلى …» key is «as written in the figure», and the year story reads «last year», not «in last year»', () => {
    for (const d of many('line_rise', 300)) {
      assert.ok(!/as written in the figure/.test(d.en), d.en);
      assert.match(d.en, /«من … إلى …»/);
      assert.match(d.en, /written as in the figure/);
    }
    let years = 0;
    for (const family of ['dbar_gap', 'dbar_lead'] as const) {
      for (const d of many(family, 600)) {
        if (!/last year/.test(d.en)) continue;
        years++;
        assert.ok(!/\bin (last|this) year/.test(d.en), d.en);
      }
    }
    assert.ok(years > 20, String(years));
  });

  it('a line_value key is never the step the alt text states', () => {
    for (const d of many('line_value', 1500)) {
      const f = fig<Line>(d);
      assert.notEqual(numOf(d.answer), f.step, JSON.stringify(f));
    }
  });
});

describe('the hooks', () => {
  const find = (id: string) => [...STATS_TOPICS, ...G5_TOPICS, ...GEOMETRY_TOPICS, ...G8_TOPICS, ...LESSON_FIT_TOPICS].find(x => x.id === id)!;
  const make = (id: string, grade: number, diff: (typeof TIERS)[number], seed: number, figures: boolean) =>
    find(id).make({ rng: seeded(seed * 7919 + 11), diff, grade, ...(figures ? { figures: true } : {}) });
  const familiesOf = (id: string, grade: number) => {
    const seen = new Set<string>();
    for (let s = 0; s < 600; s++) {
      const d = make(id, grade, TIERS[s % 3]!, s, true);
      if (d.visual?.kind === 'chart') seen.add(d.eq.split(' ')[1]!);
    }
    return [...seen].sort();
  };

  it('each lesson title reaches the template that is hooked for it', () => {
    assert.equal(topicFor('تفسير البيانات الممثلة بجدول الإشارات', 2)?.id, 'read_data_tally_g2');
    assert.equal(topicFor('التمثيل بالخطوط', 5)?.id, 'line_graph_g5');
    assert.equal(topicFor('التمثيل بالأعمدة المزدوجة', 5)?.id, 'double_bar_g5');
    assert.equal(topicFor('القطاعات الدائرية', 6)?.id, 'sector_fraction');
    assert.equal(topicFor('الربيعيات', 8)?.id, 'g8_quartiles');
    assert.equal(topicFor('المدرجات التكرارية', 9)?.id, 'histogram_g9');
  });

  it('with figures on, a hooked template sometimes draws a chart question and every family it serves turns up', () => {
    assert.deepEqual(familiesOf('read_data_tally_g2', 2), ['tally_count', 'tally_diff', 'tally_most']);
    assert.deepEqual(familiesOf('line_graph_g5', 5), ['line_diff', 'line_extreme', 'line_rise', 'line_value']);
    assert.deepEqual(familiesOf('double_bar_g5', 5), ['dbar_gap', 'dbar_lead', 'dbar_total', 'dbar_widest']);
    assert.deepEqual(familiesOf('sector_fraction', 6), ['pie_count', 'pie_missing']);
    assert.deepEqual(familiesOf('g8_quartiles', 8), ['box_iqr', 'box_median', 'box_range']);
    // kinds 0-2 are the equal-class histogram (slice 4b); kind 4 became the density histogram in slice 4c (`chartFigureClasses.test.ts`)
    assert.deepEqual(familiesOf('histogram_g9', 9), ['dens_densest', 'dens_freq', 'dens_total', 'hist_from', 'hist_tallest', 'hist_total']);
  });

  it('the pie hooks kind 2 (a count from an angle) and kind 4 (the missing sector) only: the angle and fraction kinds stay words', () => {
    // the draws that stay words are the template's own: «count», «angle», «third», degrees and fractions
    let words = 0;
    for (let s = 0; s < 1500; s++) {
      const d = make('sector_fraction', 6, TIERS[s % 3]!, s, true);
      if (d.visual?.kind === 'chart') continue;
      assert.equal(d.visual, undefined);
      words++;
    }
    assert.ok(words > 900, String(words));
    // kind 0, 1 and 3 never draw: of the figure-off draws that begin as those kinds, none ever has a figure with figures on
    for (let s = 0; s < 1500; s++) {
      const d = make('sector_fraction', 6, TIERS[s % 3]!, s, true);
      if (/^(\d+°|\d+\/\d+|angle )/.test(d.eq)) assert.equal(d.visual, undefined, d.eq);
    }
  });

  it('the box plot hooks kind 4 (a five-number summary) only, and with figures on the constant «50%» question is never asked', () => {
    let boxes = 0;
    for (let s = 0; s < 1500; s++) {
      const d = make('g8_quartiles', 8, TIERS[s % 3]!, s, true);
      assert.ok(!/^box share /.test(d.eq) && d.answer !== '50%', d.eq);
      if (d.visual?.kind === 'chart') { boxes++; assert.match(d.eq, /^chart box_(range|iqr|median) /); }
      else assert.equal(d.visual, undefined);
    }
    assert.ok(boxes > 40, String(boxes));
    // a figures-off draw can still be the share question (the golden pins those draws, so the pool is not changed there)
    let share = 0;
    for (let s = 0; s < 1500; s++) if (/^box share /.test(make('g8_quartiles', 8, TIERS[s % 3]!, s, false).eq)) share++;
    assert.ok(share > 0, 'the share kind is still drawn with figures off');
  });

  it('the histogram hooks kinds 0 to 2 and (slice 4c) kind 4; the class-width kind (3) stays words', () => {
    let density = 0, width = 0;
    for (let s = 0; s < 1500; s++) {
      const d = make('histogram_g9', 9, TIERS[s % 3]!, s, true);
      if (d.visual?.kind === 'chart' && /^chart dens_/.test(d.eq)) assert.equal((d.visual as ChartFigure).mode, 'density-histogram');
      if (/^(density|freq) /.test(d.eq)) { density++; assert.equal(d.visual, undefined, d.eq); }
      // the class-width question is words with figures on too (its key is a number the drawing's alt text nearly states: final review M7)
      if (/^width /.test(d.eq)) { width++; assert.equal(d.visual, undefined, d.eq); }
    }
    assert.ok(density > 200, String(density));
    assert.ok(width > 100, `the class-width question is still asked, in words: ${width}`);
  });

  it('the density families reached through the real histogram_g9 hook are answer-checked too: the key is recomputed from the figure\'s own numbers (final fix round)', () => {
    type Dens = Extract<ChartFigure, { mode: 'density-histogram' }>;
    const checked = new Set<string>();
    for (let s = 0; s < 3000; s++) {
      const d = make('histogram_g9', 9, TIERS[s % 3]!, s, true);
      if (d.visual?.kind !== 'chart' || !/^chart dens_/.test(d.eq)) continue;
      const family = d.eq.split(' ')[1]!;
      const f = d.visual as Dens;
      assert.deepEqual(resolveFigure(f), f, d.eq);
      const freq = f.densities.map((v, i) => v * (f.edges[i + 1]! - f.edges[i]!));
      const top = f.densities.indexOf(Math.max(...f.densities));
      const key = family === 'dens_total' ? String(freq.reduce((a, b) => a + b, 0))
        : family === 'dens_freq' ? String(freq[f.edges.indexOf(Number(/from (\d+) to under/.exec(d.en)![1]))])
        : `${f.edges[top]}–${f.edges[top + 1]}`;
      assert.equal(d.answer, key, `${family}: ${d.ar} ${JSON.stringify(f)}`);
      assert.equal([d.answer, ...d.wrongs].filter(o => o === d.answer).length, 1, d.eq);
      assert.equal(figureAnswerAgrees(f, d.answer), true, d.eq);
      assert.equal(figureLeaksAnswer(f, d.answer), false, d.eq);
      checked.add(family);
    }
    assert.deepEqual([...checked].sort(), ['dens_densest', 'dens_freq', 'dens_total']);
  });

  it('a hooked figure draw is the family\'s own draft (key, options and figure agree) and the share is about the constant', () => {
    // sector kinds 2 and 4 are 2 of 5; histogram kinds 0 to 2 and (slice 4c) 4 are 6 of 7 (the draw's own weights: ≈ 343); each hooked at the constant
    for (const [id, grade, lo, hi] of [['line_graph_g5', 5, 330, 470], ['double_bar_g5', 5, 330, 470], ['read_data_tally_g2', 2, 60, 150], ['sector_fraction', 6, 110, 220], ['g8_quartiles', 8, 40, 160], ['histogram_g9', 9, 270, 420]] as const) {
      let seen = 0;
      const total = 1000;
      for (let s = 0; s < total; s++) {
        const d = make(id, grade, TIERS[s % 3]!, s, true);
        if (d.visual?.kind !== 'chart') continue;
        seen++;
        const family = d.eq.split(' ')[1] as MoreFamily;
        if (family.startsWith('dens_')) continue; // slice 4c's density families: recomputed in `chartFigureClasses.test.ts`
        assert.ok(MORE_FAMILIES.includes(family), `${id}: ${d.eq}`);
        assert.equal(d.answer, recompute(family, d), `${id}: ${d.ar}`);
        assert.deepEqual(resolveFigure(d.visual), d.visual);
      }
      // line and double bar hook as the first statement (the constant itself); the tally is one kind of four, drawn from a pool
      assert.ok(seen > lo && seen < hi, `${id}: ${seen} figure draws in ${total}`);
    }
  });

  it('only the tally comparison kind (11) of the Grade 2 tally lesson is hooked: the other kinds stay words', () => {
    assert.deepEqual(readDataMoreFamilies(2, 11), ['tally_diff', 'tally_count', 'tally_most']);
    for (const k of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) assert.deepEqual(readDataMoreFamilies(2, k), [], `grade 2 kind ${k}`);
    for (const g of [1, 3, 4]) for (let k = 0; k < 12; k++) assert.deepEqual(readDataMoreFamilies(g, k), [], `grade ${g} kind ${k}`);
  });

  it('with figures off the draw has no figure (the golden test proves it is byte for byte what it was)', () => {
    for (const [id, grade] of [['read_data_tally_g2', 2], ['line_graph_g5', 5], ['double_bar_g5', 5], ['sector_fraction', 6], ['g8_quartiles', 8], ['histogram_g9', 9]] as const) {
      for (let s = 0; s < 100; s++) assert.equal(make(id, grade, TIERS[s % 3]!, s, false).visual, undefined, id);
    }
  });

  it('a template that is not hooked never draws a chart', () => {
    const hooked = new Set(['line_graph_g5', 'double_bar_g5', 'sector_fraction', 'g8_quartiles', 'histogram_g9']);
    for (const t of [...G5_TOPICS, ...GEOMETRY_TOPICS, ...G8_TOPICS, ...LESSON_FIT_TOPICS]) {
      if (hooked.has(t.id)) continue;
      for (let s = 0; s < 20; s++) {
        const d = t.make({ rng: seeded(s + 1), diff: TIERS[s % 3]!, grade: t.grades[0], figures: true });
        assert.notEqual(d.visual?.kind, 'chart', t.id);
      }
    }
  });

  it('the Grade 2 picture lesson (read_data_g12) is untouched: it never draws a tally', () => {
    for (let s = 0; s < 300; s++) {
      const d = make('read_data_g12', 2, TIERS[s % 3]!, s, true);
      if (d.visual?.kind === 'chart') assert.notEqual((d.visual as ChartFigure).mode, 'tally');
    }
  });
});
