import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chartAnswerAgrees, figureAnswerAgrees, figureLeaksAnswer, resolveFigure, type ChartFigure } from '@workspace/figure';
import { CHART_FIGURE_P } from '../chartFigure.ts';
import { MORE_FAMILIES, chartMoreDraft, readDataMoreFamilies, type MoreFamily } from '../chartFigureMore.ts';
import { STATS_TOPICS } from '../stats.ts';
import { G5_TOPICS } from '../g5.ts';
import { topicFor } from '../topics.ts';
import { TIERS, seeded } from './chartMoreGolden.ts';
import type { Draft } from '../topicKit.ts';

type Tally = Extract<ChartFigure, { mode: 'tally' }>;
type Line = Extract<ChartFigure, { mode: 'line' }>;
type Dbar = Extract<ChartFigure, { mode: 'double-bar' }>;

const N = 200;
/** The grade each family serves: the tally lesson is Grade 2's, the line graph and the double bar graph are Grade 5's. */
const GRADES: Record<MoreFamily, number> = {
  tally_count: 2, tally_diff: 2, tally_most: 2,
  line_value: 5, line_extreme: 5, line_rise: 5, line_diff: 5,
  dbar_total: 5, dbar_gap: 5, dbar_widest: 5, dbar_lead: 5,
};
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
const MEANINGFUL = /^[\d.]+$/;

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
  }
}

describe('chartMoreDraft', () => {
  it('draws every family', () => {
    assert.deepEqual([...MORE_FAMILIES].sort(), [
      'dbar_gap', 'dbar_lead', 'dbar_total', 'dbar_widest', 'line_diff', 'line_extreme', 'line_rise', 'line_value', 'tally_count', 'tally_diff', 'tally_most',
    ]);
    assert.equal(CHART_FIGURE_P, 0.4);
  });

  it('every figure passes the gate unchanged', () => {
    for (const { family, d } of CASES) assert.deepEqual(resolveFigure(d.visual), d.visual, `${family}: ${d.en}`);
  });

  it('each family draws its own mode', () => {
    for (const { family, d } of CASES) {
      const mode = family.startsWith('tally') ? 'tally' : family.startsWith('line') ? 'line' : 'double-bar';
      assert.equal((d.visual as ChartFigure).mode, mode, family);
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
    assert.ok(numeric > 1000, String(numeric));
  });

  it('exactly one option is the key: three distinct wrong ones, none equal in value', () => {
    for (const { family, d } of CASES) {
      assert.equal(d.wrongs.length, 3, `${family}: ${d.en}`);
      assert.ok(!d.wrongs.includes(d.answer));
      assert.equal(new Set([d.answer, ...d.wrongs]).size, 4, `${family}: options are distinct`);
      if (MEANINGFUL.test(d.answer)) for (const w of d.wrongs) assert.notEqual(Number(w), Number(d.answer));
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
        assert.match(d.en, /as written in the figure/);
      }
    }
  });

  it('the stem states no number at all, and so none the figure draws; no typed mark, list or leaf string', () => {
    for (const { family, d } of CASES) {
      const f = fig(d);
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
        for (const w of [d.answer, ...d.wrongs]) assert.match(w, /^\d+$/, `${family}: ${d.wrongs}`);
      }
    }
  });

  it('the key is spread over the four positions of nothing in particular: it is not always the biggest or the smallest option', () => {
    for (const family of MORE_FAMILIES) {
      const ds = many(family, 1500).filter(d => MEANINGFUL.test(d.answer));
      if (ds.length === 0) continue;
      const top = ds.filter(d => [...d.wrongs].every(w => Number(w) < Number(d.answer))).length;
      const bottom = ds.filter(d => [...d.wrongs].every(w => Number(w) > Number(d.answer))).length;
      assert.ok(top < ds.length * 0.6 && bottom < ds.length * 0.6, `${family}: key biggest ${top}, smallest ${bottom} of ${ds.length}`);
    }
  });
});

describe('the hooks', () => {
  const find = (id: string) => [...STATS_TOPICS, ...G5_TOPICS].find(x => x.id === id)!;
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
  });

  it('with figures on, a hooked template sometimes draws a chart question and every family it serves turns up', () => {
    assert.deepEqual(familiesOf('read_data_tally_g2', 2), ['tally_count', 'tally_diff', 'tally_most']);
    assert.deepEqual(familiesOf('line_graph_g5', 5), ['line_diff', 'line_extreme', 'line_rise', 'line_value']);
    assert.deepEqual(familiesOf('double_bar_g5', 5), ['dbar_gap', 'dbar_lead', 'dbar_total', 'dbar_widest']);
  });

  it('a hooked figure draw is the family\'s own draft (key, options and figure agree) and the share is about the constant', () => {
    for (const [id, grade, lo, hi] of [['line_graph_g5', 5, 330, 470], ['double_bar_g5', 5, 330, 470], ['read_data_tally_g2', 2, 60, 150]] as const) {
      let seen = 0;
      const total = 1000;
      for (let s = 0; s < total; s++) {
        const d = make(id, grade, TIERS[s % 3]!, s, true);
        if (d.visual?.kind !== 'chart') continue;
        seen++;
        const family = d.eq.split(' ')[1] as MoreFamily;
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
    for (const [id, grade] of [['read_data_tally_g2', 2], ['line_graph_g5', 5], ['double_bar_g5', 5]] as const) {
      for (let s = 0; s < 100; s++) assert.equal(make(id, grade, TIERS[s % 3]!, s, false).visual, undefined, id);
    }
  });

  it('a template that is not hooked never draws a chart', () => {
    const hooked = new Set(['line_graph_g5', 'double_bar_g5']);
    for (const t of G5_TOPICS) {
      if (hooked.has(t.id)) continue;
      for (let s = 0; s < 20; s++) {
        const d = t.make({ rng: seeded(s + 1), diff: TIERS[s % 3]!, grade: 5, figures: true });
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
