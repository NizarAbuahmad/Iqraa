import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText, figureAnswerAgrees, figureLeaksAnswer, resolveFigure, type ChartFigure } from '@workspace/figure';
import { CLASS_FAMILIES, DENSITY_FAMILIES, OGIVE_FAMILIES, classChartDraft, groupedClassFamilies, type ClassFamily } from '../chartFigureClasses.ts';
import { STATS_TOPICS } from '../stats.ts';
import { LESSON_FIT_TOPICS } from '../lessonFits.ts';
import { topicFor } from '../topics.ts';
import { TIERS, seeded } from './chartMoreGolden.ts';
import type { Draft } from '../topicKit.ts';

type Hist = Extract<ChartFigure, { mode: 'histogram' }>;
type Ogive = Extract<ChartFigure, { mode: 'ogive' }>;
type Dens = Extract<ChartFigure, { mode: 'density-histogram' }>;
const MODE: Record<ClassFamily, string> = {
  g6hist_total: 'histogram', g6hist_tallest: 'histogram', g6hist_from: 'histogram',
  ogive_total: 'ogive', ogive_at: 'ogive', ogive_class: 'ogive',
  dens_freq: 'density-histogram', dens_total: 'density-histogram', dens_densest: 'density-histogram',
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const digitRuns = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
const CASES = CLASS_FAMILIES.flatMap(family => Array.from({ length: 200 }, (_, i) => ({ family, d: classChartDraft(seeded(i * 104729 + 7), TIERS[i % 3]!, family) })));

/** The answer worked out from the FIGURE by plain arithmetic, never through the library's agreement helpers. */
function recompute(family: ClassFamily, d: Draft): string {
  const nums = digitRuns(d.en);
  if (family.startsWith('g6hist')) {
    const f = d.visual as Hist;
    if (family === 'g6hist_total') return String(sum(f.counts));
    if (family === 'g6hist_tallest') { const i = f.counts.indexOf(Math.max(...f.counts)); const a = f.from + i * f.width; return `${a}–${a + f.width - 1}`; }
    const mark = nums[0]!, i = (mark - f.from) / f.width;
    return String(/from \d+ up/.test(d.en) ? sum(f.counts.slice(i)) : sum(f.counts.slice(0, i)));
  }
  if (family.startsWith('ogive')) {
    const f = d.visual as Ogive;
    const edges = Array.from({ length: f.cum.length + 1 }, (_, i) => f.from + i * f.width);
    if (family === 'ogive_total') return String(f.cum[f.cum.length - 1]);
    if (family === 'ogive_at') return String(f.cum[edges.indexOf(nums[0]!) - 1]);
    const j = edges.indexOf(nums[0]!);
    return String(f.cum[j]! - (j ? f.cum[j - 1]! : 0));
  }
  const f = d.visual as Dens;
  const freq = f.densities.map((v, i) => v * (f.edges[i + 1]! - f.edges[i]!));
  if (family === 'dens_total') return String(sum(freq));
  if (family === 'dens_freq') return String(freq[f.edges.indexOf(nums[0]!)]);
  const i = f.densities.indexOf(Math.max(...f.densities));
  return `${f.edges[i]}–${f.edges[i + 1]}`;
}

describe('the slice-4c families', () => {
  it('each figure is legal, of its family\'s mode, and survives the gate unchanged', () => {
    for (const { family, d } of CASES) {
      assert.deepEqual(resolveFigure(d.visual), d.visual, family);
      assert.equal((d.visual as ChartFigure).mode, MODE[family], family);
      assert.ok(d.eq.startsWith(`chart ${family} `), d.eq);
    }
  });
  it('the answer is recomputed from the figure, and exactly one option equals it', () => {
    for (const { family, d } of CASES) {
      assert.equal(d.answer, recompute(family, d), `${family}: ${d.en} ${JSON.stringify(d.visual)}`);
      assert.equal([d.answer, ...d.wrongs].filter(o => o === d.answer).length, 1);
      assert.equal(new Set(d.wrongs).size, d.wrongs.length);
      assert.ok(d.wrongs.length >= 3);
    }
  });
  it('the live guard vouches for every key (so the live path would keep the drawing), and no key leaks', () => {
    for (const { family, d } of CASES) {
      assert.equal(figureAnswerAgrees(d.visual!, d.answer), true, `${family} ${d.answer}`);
      assert.equal(figureLeaksAnswer(d.visual!, d.answer), false);
    }
  });
  it('no stem states a datum: the only numbers in it are printed class boundaries (both languages)', () => {
    for (const { family, d } of CASES) {
      const f = d.visual as ChartFigure;
      const bounds = f.mode === 'histogram' ? f.counts.map((_, i) => f.from + i * f.width)
        : f.mode === 'ogive' ? Array.from({ length: f.cum.length + 1 }, (_, i) => f.from + i * f.width)
        : (f as Dens).edges;
      for (const n of [...digitRuns(d.ar.replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))), ...digitRuns(d.en)]) assert.ok(bounds.includes(n), `${family}: ${n} in «${d.ar}»`);
    }
  });
  it('a numeric key is never a printed boundary, the step, or a number the alt text states', () => {
    for (const { family, d } of CASES) {
      if (!/^\d+$/.test(d.answer)) continue;
      const alt = [...digitRuns(figureAltText(d.visual!, 'en'))];
      assert.ok(!alt.includes(Number(d.answer)), `${family}: ${d.answer} is in the alt «${figureAltText(d.visual!, 'en')}»`);
      assert.ok(!digitRuns(d.en).includes(Number(d.answer)), `${family}: the key is named in the stem`);
    }
  });
  it('never verified, never a check, and a stable draw per seed', () => {
    for (const { d } of CASES) { assert.equal((d as unknown as Record<string, unknown>)['verified'], undefined); assert.equal((d as unknown as Record<string, unknown>)['check'], undefined); }
    for (const family of CLASS_FAMILIES) assert.deepEqual(classChartDraft(seeded(7), 'medium', family), classChartDraft(seeded(7), 'medium', family));
  });
  it('dens_densest: the tallest bar is never the class with the most (the lesson\'s point), and that class is the first distractor', () => {
    for (const { family, d } of CASES) {
      if (family !== 'dens_densest') continue;
      const f = d.visual as Dens;
      const freq = f.densities.map((v, i) => v * (f.edges[i + 1]! - f.edges[i]!));
      const most = freq.indexOf(Math.max(...freq));
      assert.equal(d.wrongs[0], `${f.edges[most]}–${f.edges[most + 1]}`);
    }
  });
  it('ogive_class asks for a class that is not the first (the student must subtract two points)', () => {
    for (const { family, d } of CASES) if (family === 'ogive_class') assert.notEqual(digitRuns(d.en)[0], (d.visual as Ogive).from);
  });
});

// Final fix round, I2 and I3: the drawn world must be one a teacher would believe, and no option is a bare «0».
const SEEDS_PER_FAMILY = 2000;
const draftsOf = (family: ClassFamily) => Array.from({ length: SEEDS_PER_FAMILY }, (_, i) => ({ diff: TIERS[i % 3]!, d: classChartDraft(seeded(i * 6151 + 29), TIERS[i % 3]!, family) }));
/** The largest number the figure prints on its class axis (a histogram's last class label ends at `from + n × width − 1`). */
const topBoundary = (f: ChartFigure): number => (f.mode === 'histogram' ? f.from + f.counts.length * f.width - 1
  : f.mode === 'ogive' ? f.from + f.cum.length * f.width
  : f.mode === 'density-histogram' ? f.edges[f.edges.length - 1]! : NaN);
const widestClass = (f: ChartFigure): number => (f.mode === 'density-histogram' ? Math.max(...f.edges.slice(1).map((e, i) => e - f.edges[i]!)) : f.mode === 'histogram' || f.mode === 'ogive' ? f.width : NaN);
/** What each stem's subject may print: the largest boundary and the widest class a believable world of that kind has. */
const WORLDS: Array<{ key: string; max: number; maxWidth?: number }> = [
  { key: 'علامات', max: 100 },
  { key: 'أعمار', max: 100, maxWidth: 20 },
  { key: 'أطوال نباتات', max: 100 },
  { key: 'أزمنة انتظار', max: 120 },
  { key: 'أزمنة مشاهدة', max: 240 },
  { key: 'كتل', max: 60 },
  { key: 'مسافات', max: 200 },
];

describe('plausible worlds (I2)', () => {
  for (const family of CLASS_FAMILIES) {
    it(`${family}: no world prints a boundary a mark, an age, a mass or a waiting time cannot have, and every family and tier turns up`, () => {
      const seen = new Set<string>();
      const worlds = new Set<string>();
      for (const { diff, d } of draftsOf(family)) {
        const f = d.visual as ChartFigure;
        const world = WORLDS.filter(w => d.ar.includes(w.key));
        assert.equal(world.length, 1, `${family}: «${d.ar}» names ${world.length} worlds`);
        assert.ok(topBoundary(f) <= world[0]!.max, `${family}: «${d.ar}» prints ${topBoundary(f)}, over ${world[0]!.max}`);
        if (world[0]!.maxWidth !== undefined) assert.ok(widestClass(f) <= world[0]!.maxWidth, `${family}: «${d.ar}» has a class ${widestClass(f)} wide`);
        seen.add(diff);
        worlds.add(world[0]!.key);
      }
      assert.deepEqual([...seen].sort(), ['easy', 'hard', 'medium']);
      assert.ok(worlds.size >= 2, `${family}: only ${[...worlds]}`);
    });
  }
  it('a mark or an age never prints a boundary past 100: the span decides the world, not the other way round', () => {
    for (const family of [...OGIVE_FAMILIES, ...DENSITY_FAMILIES, 'g6hist_total', 'g6hist_tallest', 'g6hist_from'] as const) {
      for (const { d } of draftsOf(family)) if (/علامات|أعمار/.test(d.ar)) assert.ok(topBoundary(d.visual as ChartFigure) <= 100, `${family}: «${d.ar}»`);
    }
  });
});

describe('no option is zero (I3)', () => {
  for (const family of CLASS_FAMILIES) {
    it(`${family}: four distinct options and none is 0 or less`, () => {
      for (const { d } of draftsOf(family)) {
        const options = [d.answer, ...d.wrongs];
        assert.equal(options.length, 4, `${family}: ${options}`);
        assert.equal(new Set(options).size, 4, `${family}: ${options}`);
        for (const o of options) if (/^[-−]?\d+$/.test(o)) assert.ok(Number(o.replace('−', '-')) > 0, `${family}: option ${o} in «${d.en}» ${JSON.stringify(d.visual)}`);
      }
    });
  }
});

describe('the hooks', () => {
  const find = (id: string) => [...STATS_TOPICS, ...LESSON_FIT_TOPICS].find(t => t.id === id)!;
  const make = (id: string, grade: number, s: number, figures: boolean) => find(id).make({ rng: seeded(s * 7919 + 11), diff: TIERS[s % 3]!, grade, ...(figures ? { figures: true } : {}) });
  const families = (id: string, grade: number) => { const seen = new Set<string>(); for (let s = 0; s < 1500; s++) { const d = make(id, grade, s, true); if (d.visual?.kind === 'chart') seen.add(d.eq.split(' ')[1]!); } return [...seen].sort(); };

  it('the real titles reach the hooked templates', () => {
    assert.equal(topicFor('الجَداوِلُ وَالمُخَطَّطاتُ التَّكْرارِيَّةُ ذاتُ الفِئاتِ', 6)?.id, 'grouped_g6');
    assert.equal(topicFor('الجداول والمخططات التكرارية ذات الفئات', 6)?.id, 'grouped_g6');
    assert.equal(topicFor('المنحنى التكراري التراكمي', 10)?.id, 'cumulative');
    assert.equal(topicFor('المدرجات التكرارية', 9)?.id, 'histogram_g9');
  });
  it('with figures on, every family of each lesson turns up', () => {
    assert.deepEqual(families('grouped_g6', 6), ['g6hist_from', 'g6hist_tallest', 'g6hist_total']);
    assert.deepEqual(families('cumulative', 10), ['ogive_at', 'ogive_class', 'ogive_total']);
    assert.deepEqual(families('histogram_g9', 9).filter(f => f.startsWith('dens_')), ['dens_densest', 'dens_freq', 'dens_total']);
  });
  it('Grade 9\'s grouped tables never draw (the grade guard), and the words kinds stay words', () => {
    for (let s = 0; s < 600; s++) assert.equal(make('grouped_g9', 9, s, true).visual, undefined);
    assert.deepEqual(groupedClassFamilies(0), []);
    assert.deepEqual(groupedClassFamilies(3), []);
    for (let s = 0; s < 1500; s++) {
      const d = make('cumulative', 10, s, true);
      // the median class, the quartile positions, the IQR and the percentile rank stay words (R-O)
      if (/^(?!chart )/.test(d.eq)) assert.equal(d.visual, undefined, d.eq);
      const h = make('histogram_g9', 9, s, true);
      if (/^width /.test(h.eq)) assert.equal(h.visual, undefined);
    }
  });
  it('grouped_g6: a figures-on draw that is not a chart family (kinds 0 and 3) stays words, and such draws still turn up', () => {
    let words = 0;
    for (let s = 0; s < 1500; s++) {
      const d = make('grouped_g6', 6, s, true);
      if (/^chart /.test(d.eq)) continue;
      words++;
      assert.equal(d.visual, undefined, d.eq);
    }
    assert.ok(words > 500, `the words kinds are still drawn: ${words}`);
  });
  it('the share of drawn questions is about the constant times the hooked kinds\' weight', () => {
    const share = (id: string, grade: number) => { let n = 0; for (let s = 0; s < 1000; s++) if (make(id, grade, s, true).visual?.kind === 'chart') n++; return n; };
    // grouped_g6: kinds 1 and 2 are 2 of 4 → ~200; cumulative: kind 0 is 1 of 5 → ~80
    const g6 = share('grouped_g6', 6); assert.ok(g6 > 140 && g6 < 260, String(g6));
    const g10 = share('cumulative', 10); assert.ok(g10 > 40 && g10 < 130, String(g10));
  });
  it('with figures off nothing is drawn (the goldens prove the stream is byte for byte)', () => {
    for (const [id, g] of [['grouped_g6', 6], ['grouped_g9', 9], ['cumulative', 10], ['histogram_g9', 9]] as const) for (let s = 0; s < 100; s++) assert.equal(make(id, g, s, false).visual, undefined);
  });
});
