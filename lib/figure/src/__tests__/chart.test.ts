import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BAR_FRUIT, BAR_SPARSE, BOX_MARKS, BOX_NARROW, DBAR_SPORTS, DBAR_TIGHT, DOT_QUIZ, DOT_SPARSE, HIST_EDGE, HIST_HEIGHTS, LINE_FLAT_EDGE, LINE_TEMP, PICTO_PETS, PICTO_TWO,
  PIE_DEGREES, PIE_SPORTS, PIE_TWO, STEM_AGES, STEM_EMPTY_ROW, TALLY_CARS, TALLY_SPARSE,
  randomBar, randomBox, randomDbar, randomDot, randomHist, randomLine, randomPicto, randomPie, randomStem, randomTally,
} from './chartGen.ts';
import {
  FIGURE_LIMITS, chartAnswerAgrees, chartLeaksAnswer, figureAnswerAgrees, figureLeaksAnswer, resolveChart, resolveFigure,
  type ChartFigure,
} from '../index.ts';

// Fixtures later tasks import.
export { BAR_FRUIT, BAR_SPARSE, BOX_MARKS, BOX_NARROW, DBAR_SPORTS, DBAR_TIGHT, DOT_QUIZ, DOT_SPARSE, HIST_EDGE, HIST_HEIGHTS, LINE_FLAT_EDGE, LINE_TEMP, PICTO_PETS, PICTO_TWO, PIE_DEGREES, PIE_SPORTS, PIE_TWO, STEM_AGES, STEM_EMPTY_ROW, TALLY_CARS, TALLY_SPARSE };

const FIXTURES = { BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO, DOT_QUIZ, DOT_SPARSE, STEM_AGES, STEM_EMPTY_ROW, TALLY_CARS, TALLY_SPARSE, LINE_TEMP, LINE_FLAT_EDGE, DBAR_SPORTS, DBAR_TIGHT, PIE_SPORTS, PIE_DEGREES, PIE_TWO, HIST_HEIGHTS, HIST_EDGE, BOX_MARKS, BOX_NARROW };
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const rs = (v: unknown) => resolveFigure(v);
const fig = (raw: unknown): ChartFigure => {
  const f = resolveChart(raw);
  assert.ok(f, JSON.stringify(raw));
  return f;
};
const bar = (patch: object = {}) => ({ ...clone(BAR_FRUIT), ...patch });
const picto = (patch: object = {}) => ({ ...clone(PICTO_PETS), ...patch });
// Distinct short Arabic names, built from letters so nothing here depends on a digit.
const NAMES = ['أ', 'ب', 'ج', 'د', 'ه', 'و', 'ز', 'ح', 'ط', 'ي', 'ك'];
const barOf = (step: number, ...values: number[]) => ({ kind: 'chart', mode: 'bar', step, items: values.map((value, i) => ({ name: NAMES[i]!, value })) });
const pictoOf = (...ns: number[]) => ({ kind: 'chart', mode: 'picto', symbol: 'star', each: 1, items: ns.map((n, i) => ({ name: NAMES[i]!, n })) });

describe('resolveChart: accepts', () => {
  for (const [name, fx] of Object.entries(FIXTURES)) {
    it(`${name} resolves to itself, through the chart gate and through resolveFigure`, () => {
      assert.deepEqual(resolveFigure(fx), fx);
      assert.deepEqual(resolveChart(fx), fx);
    });
  }
  it('takes the edges: 2 and 6 columns, 2 and 8 rows, every step, every symbol, every `each`, 10 symbols in a row', () => {
    assert.ok(rs(barOf(10, 10, 20)));
    assert.ok(rs(barOf(1, 1, 2, 3, 4, 5, 9)));
    assert.ok(rs(barOf(10, 0, 90)), 'nine intervals of ten: the boundary, the axis adds a tenth');
    assert.ok(rs(barOf(1, 0, 9)), 'nine intervals of one');
    assert.ok(rs(barOf(2, 0, 18)));
    for (const step of FIGURE_LIMITS.chartSteps) assert.ok(rs(barOf(step, 0, step)), String(step));
    assert.ok(rs(barOf(50, 0, 100)));
    assert.ok(rs(pictoOf(1, 0)));
    assert.ok(rs(pictoOf(1, 1, 1, 1, 1, 1, 1, 1)));
    assert.ok(rs(pictoOf(10, 10, 10, 10, 0)), 'total exactly 40');
    for (const symbol of ['star', 'circle', 'square']) assert.ok(rs({ ...pictoOf(2, 3), symbol }), symbol);
    for (const each of [1, 2, 5, 10]) assert.ok(rs({ ...pictoOf(2, 3), each }), String(each));
  });
  it('takes names of 1 to 14 letters with single inner spaces, Arabic or Latin, and 8 characters in a bar', () => {
    assert.ok(rs({ ...pictoOf(1, 2), items: [{ name: 'أ', n: 1 }, { name: 'abcd efgh ijkl', n: 2 }] }));
    assert.ok(rs(bar({ items: [{ name: 'أ', value: 2 }, { name: 'abcdefgh', value: 4 }] })));
    assert.ok(rs(bar({ items: [{ name: 'قطط صغي', value: 2 }, { name: 'a b c d', value: 4 }] })));
  });
  it('a re-resolved figure is deeply equal to itself, and survives a JSON round trip under strict equality', () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const f of [randomBar(seed), randomPicto(seed), randomDot(seed), randomStem(seed), randomTally(seed), randomLine(seed), randomDbar(seed), randomPie(seed), randomHist(seed), randomBox(seed)]) {
        assert.deepEqual(rs(f), f, JSON.stringify(f));
        assert.deepStrictEqual(rs(JSON.parse(JSON.stringify(rs(f)))), rs(f));
      }
    }
  });
  it('the output is a fresh object: changing the input afterwards does not change it', () => {
    for (const fx of [BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO]) {
      const input = clone(fx) as { items: { name: string }[] } & Record<string, unknown>;
      const out = fig(input);
      const before = JSON.stringify(out);
      input.items[0]!.name = 'changed';
      input.items.push({ name: 'extra' });
      input['kind'] = 'other';
      assert.equal(JSON.stringify(out), before);
      assert.notEqual((out as { items: unknown }).items, input.items);
    }
  });
  it('the largest legal figure of each mode stays under maxBytes', () => {
    const six = ['سيارات حمراء', 'دراجات هوائية', 'قطط صغيرة', 'كلاب كبيرة', 'طيور ملونة', 'أسماك الزينة', 'أشجار عالية', 'ورود جميلة'];
    const p = { kind: 'chart', mode: 'picto', symbol: 'square', each: 10, items: six.map((name, i) => ({ name, n: i < 4 ? 10 : 0 })) };
    const b = { kind: 'chart', mode: 'bar', step: 10, items: ['تفاح', 'موز', 'برتقال', 'فراولة', 'مشمش', 'كرز'].map((name, i) => ({ name, value: 90 - i * 10 })) };
    // The most a dot plot can hold: 13 axis values, 8 dots on each of five of them (40 in all); the most a stem plot: 8 stems, 5 leaves each (40 in all), or 10 leaves in a row.
    const d = { kind: 'chart', mode: 'dot', from: 88, to: 100, counts: [8, 0, 8, 0, 8, 0, 8, 0, 8, 0, 0, 0, 0] };
    const s8 = { kind: 'chart', mode: 'stem-leaf', rows: Array.from({ length: 8 }, (_, i) => ({ stem: 92 + i, leaves: [5, 6, 7, 8, 9] })) };
    const s10 = { kind: 'chart', mode: 'stem-leaf', rows: [{ stem: 97, leaves: [] }, { stem: 98, leaves: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }, { stem: 99, leaves: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }] };
    // The new modes: six tally rows of eight letters at 80 in all; six line points of eight letters on the highest legal scale; four categories of eight letters with series names of ten.
    const t = { kind: 'chart', mode: 'tally', items: ['سيارات ح', 'دراجات ه', 'قطط صغي', 'كلاب كبي', 'طيور مل', 'أسماك ا'].map((name, i) => ({ name, n: i < 3 ? 25 : i === 3 ? 5 : 0 })) };
    const l = { kind: 'chart', mode: 'line', step: 10, items: ['سيارات ح', 'دراجات ه', 'قطط صغي', 'كلاب كبي', 'طيور مل', 'أسماك ا'].map((name, i) => ({ name, value: 90 - i * 10 })) };
    const db = { kind: 'chart', mode: 'double-bar', step: 10, series: ['سيارات حمر', 'دراجات هو'], items: ['سيارات ح', 'دراجات ه', 'قطط صغي', 'كلاب كبي'].map((name, i) => ({ name, a: 90 - i * 10, b: i * 10 })) };
    for (const f of [p, b, d, s8, s10, t, l, db]) {
      assert.ok(rs(f), JSON.stringify(f));
      assert.ok(JSON.stringify(f).length < FIGURE_LIMITS.maxBytes, String(JSON.stringify(f).length));
    }
  });
});

describe('resolveChart: refuses', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => {
    assert.equal(rs(f), null, JSON.stringify(f));
    assert.equal(resolveChart(f), null, JSON.stringify(f));
  });
  const without = (f: object, key: string) => { const o = clone(f) as Record<string, unknown>; delete o[key]; return o; };

  // Limits, each at the first value over (or under) the edge.
  bad('1 column', barOf(2, 4));
  bad('7 columns', barOf(1, 1, 2, 3, 4, 5, 6, 7));
  bad('no columns', bar({ items: [] }));
  bad('1 row', pictoOf(3));
  bad('9 rows', pictoOf(1, 1, 1, 1, 1, 1, 1, 1, 1));
  bad('no rows', picto({ items: [] }));
  for (const step of [0, 3, 4, 7, 15, 30, 100, -1, 2.5, NaN, Infinity, '2', null, undefined, true, -0]) bad(`step ${String(step)}`, bar({ step }));
  bad('a value that is not a multiple of the step', barOf(5, 5, 12));
  bad('10 intervals (the axis would need an eleventh gridline for headroom)', barOf(1, 0, 10));
  bad('10 intervals of ten', barOf(10, 0, 100));
  bad('10 intervals of two', barOf(2, 4, 20));
  bad('11 intervals', barOf(1, 0, 11));
  bad('11 intervals of two', barOf(2, 4, 22));
  bad('a value of 101', barOf(1, 0, 101));
  bad('a negative value', barOf(1, -1, 5));
  bad('all-zero columns', barOf(5, 0, 0, 0));
  for (const v of [-1, 101, 1.5, NaN, Infinity, '4', null, undefined, true, -0, [], {}]) bad(`value ${String(v)}`, bar({ items: [{ name: 'أ', value: 2 }, { name: 'ب', value: v }] }));
  for (const each of [0, 3, 4, 6, 20, -1, 1.5, NaN, '2', null, undefined, true]) bad(`each ${String(each)}`, picto({ each }));
  for (const n of [-1, 11, 1.5, NaN, Infinity, '3', null, undefined, true, -0]) bad(`n ${String(n)}`, picto({ items: [{ name: 'أ', n: 3 }, { name: 'ب', n }] }));
  bad('41 symbols in all', pictoOf(10, 10, 10, 10, 1));
  bad('no symbol at all', pictoOf(0, 0));
  for (const symbol of ['triangle', 'Star', '', 5, null, undefined]) bad(`symbol ${JSON.stringify(symbol)}`, picto({ symbol }));

  // Modes outside the ten are refused.
  for (const mode of ['Pie', 'Line', 'Bar', 'Histogram', 'Box', 'boxplot', 'box-plot', 'pie ', 'scatter', 'cumulative', 'stem', 'Dot', 'stem_leaf', 'tally ', 'double_bar', 'doublebar', '', 5, null, undefined]) bad(`mode ${JSON.stringify(mode)}`, bar({ mode }));

  // Names: the only free text in a figure.
  const named = (name: unknown, mode: 'bar' | 'picto' = 'bar') => mode === 'bar'
    ? bar({ items: [{ name: 'أ', value: 2 }, { name, value: 4 }] })
    : picto({ items: [{ name: 'أ', n: 2 }, { name, n: 4 }] });
  for (const name of ['س٣', 'a1', '3', '٣', '٣٤', 'ab٣', 'a+b', 'a-b', 'a=b', 'a*b', 'a/b', 'a.b', 'a,b', 'a!', 'a؟', 'a:b', 'a_b', 'a(b)', 'a%', "a'", 'a​b', 'a\tb', 'a\nb', '²', '½']) bad(`the name ${JSON.stringify(name)}`, named(name));
  bad('a name with a leading space', named(' ab'));
  bad('a name with a trailing space', named('ab '));
  bad('a name with a double space', named('a  b'));
  bad('a name that is only a space', named(' '));
  bad('an empty name', named(''));
  bad('a 15-character name in a picto', named('abcdefghijklmno', 'picto'));
  bad('a 15-character name with spaces in a picto', named('abcde fghij klm', 'picto'));
  bad('a 9-character name in a bar', named('abcdefghi'));
  bad('a 9-character Arabic name in a bar', named('تفاحتفاحة'));
  for (const name of [3, null, undefined, true, ['a'], { s: 'a' }]) bad(`a name that is ${JSON.stringify(name)}`, named(name));
  bad('a duplicate name in a bar', bar({ items: [{ name: 'أ', value: 2 }, { name: 'أ', value: 4 }] }));
  bad('a duplicate name in a picto', picto({ items: [{ name: 'قطط', n: 2 }, { name: 'قطط', n: 4 }] }));
  bad('a standalone Latin «x» (mathText would draw it as «س»)', named('x'));
  bad('a standalone «x» inside a name', named('box x'));

  // Shape of the payload at every level.
  bad('no items', without(BAR_FRUIT, 'items'));
  bad('no step', without(BAR_FRUIT, 'step'));
  bad('no symbol', without(PICTO_PETS, 'symbol'));
  bad('no each', without(PICTO_PETS, 'each'));
  bad('items that are not an array', bar({ items: { 0: { name: 'أ', value: 2 }, 1: { name: 'ب', value: 4 }, length: 2 } }));
  bad('items as a string', bar({ items: 'ab' }));
  bad('an item that is not an object', bar({ items: [{ name: 'أ', value: 2 }, 4] }));
  bad('a null item', bar({ items: [{ name: 'أ', value: 2 }, null] }));
  bad('an array as an item', bar({ items: [{ name: 'أ', value: 2 }, ['ب', 4]] }));
  bad('a sparse items array', bar({ items: [{ name: 'أ', value: 2 }, , { name: 'ب', value: 4 }] }));
  bad('an item with no name', bar({ items: [{ name: 'أ', value: 2 }, { value: 4 }] }));
  bad('an item with no value', bar({ items: [{ name: 'أ', value: 2 }, { name: 'ب' }] }));
  bad('a bar item with `n`', bar({ items: [{ name: 'أ', value: 2 }, { name: 'ب', value: 4, n: 2 }] }));
  bad('a picto item with `value`', picto({ items: [{ name: 'أ', n: 2 }, { name: 'ب', n: 2, value: 4 }] }));
  bad('a bar item with a label', bar({ items: [{ name: 'أ', value: 2 }, { name: 'ب', value: 4, label: '4' }] }));
  bad('a bar with `each`', bar({ each: 2 }));
  bad('a bar with `symbol`', bar({ symbol: 'star' }));
  bad('a bar with `values`', bar({ values: true }));
  bad('a picto with `step`', picto({ step: 2 }));
  bad('an extra top-level key', bar({ colour: 'red' }));
  bad('an extra top-level key on a picto', picto({ colour: 'red' }));
  bad('a top-level `title` (free text)', bar({ title: 'fruit' }));
  bad('a top-level `labels` that would print the values', bar({ labels: 'values' }));
  bad('an own __proto__ key at the top', JSON.parse('{"kind":"chart","mode":"bar","step":2,"items":[{"name":"أ","value":2},{"name":"ب","value":4}],"__proto__":{"x":1}}'));
  bad('an own __proto__ key in an item', JSON.parse('{"kind":"chart","mode":"bar","step":2,"items":[{"name":"أ","value":2,"__proto__":{"x":1}},{"name":"ب","value":4}]}'));
  bad('an own __proto__ key in a picto item', JSON.parse('{"kind":"chart","mode":"picto","symbol":"star","each":1,"items":[{"name":"أ","n":2,"__proto__":{"x":1}},{"name":"ب","n":4}]}'));
  bad('a body over maxBytes', bar({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  for (const junk of [null, 5, 'chart', [], [BAR_FRUIT], true]) bad(`junk ${JSON.stringify(junk)}`, junk);
  it('resolveChart never throws on junk and refuses it', () => {
    for (const junk of [{}, { kind: 'chart' }, { kind: 'chart', mode: 'bar' }, { kind: 'chart', mode: 'picto' }, { kind: 'chart', mode: 'bar', items: 5, step: 1 }]) assert.equal(resolveChart(junk), null);
  });
});

/**
 * What a chart determines, computed here independently of `chart.ts`: every list includes the number of rows and
 * the pairwise differences and sums of the values.
 */
function determinedBar(f: { step: number; items: { value: number }[] }): number[] {
  const v = f.items.map(i => i.value);
  const sum = v.reduce((a, b) => a + b, 0);
  const out = [...v, sum, Math.max(...v), Math.min(...v), Math.max(...v) - Math.min(...v), v.length, f.step];
  if (sum % v.length === 0) out.push(sum / v.length);
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) out.push(Math.abs(v[i]! - v[j]!), v[i]! + v[j]!);
  return out;
}
function determinedPicto(f: { each: number; items: { n: number }[] }): number[] {
  const v = f.items.map(i => i.n * f.each);
  const sum = v.reduce((a, b) => a + b, 0);
  const out = [...v, ...f.items.map(i => i.n), f.each, sum, f.items.reduce((a, i) => a + i.n, 0), Math.max(...v), Math.min(...v), Math.max(...v) - Math.min(...v), v.length];
  out.push(Math.max(...f.items.map(i => i.n)), Math.min(...f.items.map(i => i.n)), Math.max(...f.items.map(i => i.n)) - Math.min(...f.items.map(i => i.n)));
  for (let i = 0; i < v.length; i++) {
    for (let j = i + 1; j < v.length; j++) out.push(Math.abs(v[i]! - v[j]!), v[i]! + v[j]!, Math.abs(f.items[i]!.n - f.items[j]!.n), f.items[i]!.n + f.items[j]!.n);
  }
  return out;
}
/** The values a dot plot holds, in order. */
const dotData = (f: { from: number; counts: number[] }): number[] => f.counts.flatMap((c, i) => Array.from({ length: c }, () => f.from + i));
const stemData = (f: { rows: { stem: number; leaves: number[] }[] }): number[] => f.rows.flatMap(r => r.leaves.map(l => 10 * r.stem + l));
const medianOf = (v: number[]): number => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const modesOf = (v: number[]): number[] => { const c = new Map<number, number>(); for (const x of v) c.set(x, (c.get(x) ?? 0) + 1); const top = Math.max(...c.values()); return [...c].filter(([, k]) => k === top).map(([x]) => x); };
/** Statistics of a list of data, as the chart determines them (the mean only when it ends within one decimal). */
function dataStats(v: number[]): number[] {
  const sum = v.reduce((a, b) => a + b, 0);
  const out = [Math.min(...v), Math.max(...v), Math.max(...v) - Math.min(...v), medianOf(v), ...modesOf(v), new Set(v).size, v.length];
  if ((sum * 10) % v.length === 0) out.push(Math.round((sum * 10) / v.length) / 10);
  return out;
}
const pairsOf = (v: number[]): number[] => v.flatMap((a, i) => v.slice(i + 1).flatMap(b => [Math.abs(a - b), a + b]));
function determinedDot(f: { from: number; counts: number[] }): number[] {
  const data = dotData(f);
  return [...f.counts, ...f.counts.flatMap((c, i) => (c > 0 ? [f.from + i] : [])), ...dataStats(data), ...pairsOf(f.counts)];
}
function determinedStem(f: { rows: { stem: number; leaves: number[] }[] }): number[] {
  const data = stemData(f);
  const leafCounts = f.rows.map(r => r.leaves.length);
  return [...leafCounts, ...data, ...dataStats(data), f.rows.length, ...pairsOf(leafCounts)];
}
const latinToArabic = (s: string) => s.replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!);

describe('chartAnswerAgrees: a bare number must be one the chart determines', () => {
  const yes = (f: unknown, a: string) => it(`${JSON.stringify(f).slice(0, 50)} agrees with ${JSON.stringify(a)}`, () => assert.equal(figureAnswerAgrees(fig(f), a), true));
  const no = (f: unknown, a: string) => it(`${JSON.stringify(f).slice(0, 50)} disagrees with ${JSON.stringify(a)}`, () => assert.equal(figureAnswerAgrees(fig(f), a), false));

  it('a bar chart: every quantity of the determined list agrees, in Latin and Arabic digits and after «x =»', () => {
    for (const fx of [BAR_FRUIT, BAR_SPARSE]) {
      for (const n of determinedBar(fx as never)) {
        for (const a of [String(n), latinToArabic(String(n)), `x = ${n}`, ` ${n} `]) assert.equal(figureAnswerAgrees(fig(fx), a), true, `${JSON.stringify(fx).slice(0, 40)} ${a}`);
      }
    }
  });
  it('a picture graph: every quantity of the determined list agrees', () => {
    for (const fx of [PICTO_PETS, PICTO_TWO]) {
      for (const n of determinedPicto(fx as never)) {
        for (const a of [String(n), latinToArabic(String(n)), `x = ${n}`]) assert.equal(figureAnswerAgrees(fig(fx), a), true, `${JSON.stringify(fx).slice(0, 40)} ${a}`);
      }
    }
  });
  it('the mean agrees only when it is a whole number', () => {
    assert.equal(chartAnswerAgrees(fig(barOf(2, 4, 6, 8, 10)), '7'), true, '28 / 4');
    assert.equal(chartAnswerAgrees(fig(BAR_FRUIT), '6.5'), false);
  });
  // The near misses are chosen here by hand: a chart's determined list is so rich that a generic «value + 1» can collide.
  for (const a of ['7', '11', '5', '1', '3', '9', '27', '25', '12.5']) no(BAR_FRUIT, a);
  for (const a of ['1', '11', '21', '51', '12', '100']) no(BAR_SPARSE, a);
  for (const a of ['11', '13', '15', '17', '19', '100']) no(PICTO_PETS, a);
  for (const a of ['7', '5', '3', '0', '9', '11']) no(PICTO_TWO, a);
  yes(BAR_FRUIT, 'x = 10');
  yes(PICTO_PETS, '24');

  it('a picto key counts both animals and symbols: 4 symbols are 8 animals, and «how many more stars?» (5 - 3 = 2, 4 - 3 = 1) agrees when each > 1', () => {
    assert.equal(chartAnswerAgrees(fig(PICTO_PETS), '4'), true);
    assert.equal(chartAnswerAgrees(fig(PICTO_PETS), '8'), true);
    assert.equal(chartAnswerAgrees(fig(PICTO_PETS), '11'), false);
    const f = fig({ kind: 'chart', mode: 'picto', symbol: 'star', each: 10, items: [{ name: 'أ', n: 7 }, { name: 'ب', n: 2 }, { name: 'ج', n: 4 }] });
    // symbol counts: differences 5, 3, 2; sums 9, 11, 6; max 7, min 2, range 5; total 13. Animals are ten times each.
    for (const a of ['5', '3', '2', '9', '11', '6', '7', '13', '70', '50']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['8', '10', '12', '14', '15', '1']) assert.equal(chartAnswerAgrees(f, a), a === '10', a);
  });
  it('words, two «=», and an empty key are not judged and keep the drawing', () => {
    for (const fx of Object.values(FIXTURES)) {
      for (const a of ['أربعة', 'six', 'ستة', '', 'a = 99 = 5', 'x = y = 999', '= = 4', '٣ و٤', 'one hundred', '12 apples', '≈ 4', '4 or 5']) assert.equal(figureAnswerAgrees(fig(fx), a), true, `${a}`);
    }
  });
  it('-0 and non-finite numbers never agree, whatever the chart', () => {
    for (const fx of Object.values(FIXTURES)) {
      for (const a of ['-0', '−0', 'x = -0', '-0.0', ' - 0 ', 'NaN', 'Infinity', '-Infinity', '∞', 'x = Infinity', '9'.repeat(400)]) assert.equal(figureAnswerAgrees(fig(fx), a), false, `${a.slice(0, 20)}`);
    }
  });
  it('a plain 0 agrees only where the chart determines it', () => {
    assert.equal(chartAnswerAgrees(fig(BAR_SPARSE), '0'), true, 'two columns are empty');
    assert.equal(chartAnswerAgrees(fig(BAR_FRUIT), '0'), true, 'two columns are equal, so a difference is 0');
    assert.equal(chartAnswerAgrees(fig(PICTO_TWO), '0'), false);
  });
  it('chartAnswerAgrees is the same check, called directly, and fails closed on a mode it cannot read', () => {
    assert.equal(chartAnswerAgrees(fig(BAR_FRUIT), '10'), true);
    assert.equal(chartAnswerAgrees(fig(BAR_FRUIT), '3'), false);
    assert.equal(chartAnswerAgrees({ kind: 'chart', mode: 'scatter', slices: [1, 2] } as unknown as ChartFigure, '1'), false);
    assert.equal(chartAnswerAgrees({ kind: 'chart', mode: 'cumulative', rows: [] } as unknown as ChartFigure, 'ستة'), false);
  });
  it('the other kinds are untouched: an angles key still agrees with its own measure', () => {
    const a = resolveFigure({ kind: 'angles', rays: [{ deg: 0 }, { deg: 130 }], arcs: [{ from: 0, to: 1, unknown: '?' }] })!;
    assert.equal(figureAnswerAgrees(a, '130'), true);
    assert.equal(figureAnswerAgrees(a, '120'), false);
  });
  it('200 random figures: every determined quantity agrees and a number beyond all of them does not', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const b = randomBar(seed);
      const bd = new Set(determinedBar(b));
      for (const n of bd) assert.equal(figureAnswerAgrees(b, String(n)), true, `${JSON.stringify(b)} ${n}`);
      assert.equal(figureAnswerAgrees(b, String(Math.max(...bd) + 1)), false, JSON.stringify(b));
      const p = randomPicto(seed);
      const pd = new Set(determinedPicto(p));
      for (const n of pd) assert.equal(figureAnswerAgrees(p, String(n)), true, `${JSON.stringify(p)} ${n}`);
      assert.equal(figureAnswerAgrees(p, String(Math.max(...pd) + 1)), false, JSON.stringify(p));
      for (const g of [randomDot(seed), randomStem(seed)]) {
        const gd = new Set(g.mode === 'dot' ? determinedDot(g) : determinedStem(g));
        for (const n of gd) assert.equal(figureAnswerAgrees(g, String(n)), true, `${JSON.stringify(g)} ${n}`);
        assert.equal(figureAnswerAgrees(g, String(Math.max(...gd) + 1)), false, JSON.stringify(g));
      }
    }
  });
});

describe('chartLeaksAnswer: a chart prints a scale and never a datum as a label, so no key is a leak (the pie is the one exception, below)', () => {
  it('is false for every fixture, every key, and 300 random figures', () => {
    const keys = ['6', '10', '4', '24', '8', '3', '2', '0', '٦', 'x = 6', 'ستة', '', '23.5', '7.5'];
    for (const f of [...Object.values(FIXTURES).map(fig).filter(g => g.mode !== 'pie'), ...Array.from({ length: 100 }, (_, i) => randomBar(i + 1)), ...Array.from({ length: 100 }, (_, i) => randomPicto(i + 1)), ...Array.from({ length: 100 }, (_, i) => randomDot(i + 1)), ...Array.from({ length: 100 }, (_, i) => randomStem(i + 1)), ...Array.from({ length: 100 }, (_, i) => randomTally(i + 1)), ...Array.from({ length: 100 }, (_, i) => randomLine(i + 1)), ...Array.from({ length: 100 }, (_, i) => randomDbar(i + 1))]) {
      for (const k of keys) {
        assert.equal(chartLeaksAnswer(f, k), false, `${JSON.stringify(f)} ${k}`);
        assert.equal(figureLeaksAnswer(f, k), false, `${JSON.stringify(f)} ${k}`);
      }
    }
  });
});

describe('resolveChart: dot plots', () => {
  const dot = (patch: object = {}) => ({ ...clone(DOT_QUIZ), ...patch });
  const dotOf = (from: number, ...counts: number[]) => ({ kind: 'chart', mode: 'dot', from, to: from + counts.length - 1, counts });
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => {
    assert.equal(rs(f), null, JSON.stringify(f));
    assert.equal(resolveChart(f), null, JSON.stringify(f));
  });

  it('takes the edges: spans 1 and 12, counts 0 and 8, one dot, 40 dots, an axis at 0 and ending at 100, zeros at both ends', () => {
    assert.ok(rs(dotOf(0, 1, 0)));
    assert.ok(rs(dotOf(0, 8, 8, 8, 8, 8, 0, 0, 0, 0, 0, 0, 0)), '13 axis values, 40 dots, span 12');
    assert.ok(rs(dotOf(88, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)));
    assert.ok(rs(dotOf(99, 1, 0)), 'to 100 on its edge');
    assert.ok(rs(dotOf(99, 0, 3)));
    assert.ok(rs(dotOf(5, 0, 0, 1, 0, 0)));
  });
  it('an axis of 13 values and 8 dots a value stays under maxBytes', () => {
    const f = dotOf(88, 8, 8, 8, 8, 8, 0, 0, 0, 0, 0, 0, 0, 0);
    assert.ok(JSON.stringify(rs(f)).length < FIGURE_LIMITS.maxBytes);
  });
  bad('a span of 13', dotOf(0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1));
  bad('a span of 0 (one axis value)', dotOf(3, 4));
  bad('from > to', dot({ from: 10, to: 4 }));
  bad('from = to', dot({ from: 4, to: 4, counts: [2] }));
  bad('counts one short', dot({ counts: [1, 0, 3, 3, 4, 2] }));
  bad('counts one long', dot({ counts: [1, 0, 3, 3, 4, 2, 1, 1] }));
  bad('no counts', dot({ counts: [] }));
  bad('a count of 9', dot({ counts: [9, 0, 3, 3, 4, 2, 1] }));
  bad('a count of -1', dot({ counts: [-1, 0, 3, 3, 4, 2, 1] }));
  bad('total 0', dotOf(2, 0, 0, 0));
  bad('total 41', dotOf(0, 8, 8, 8, 8, 8, 1));
  bad('from 101', dotOf(101, 1, 1));
  bad('to 101', dotOf(100, 1, 1));
  bad('from -1', dotOf(-1, 1, 1));
  for (const v of [1.5, NaN, Infinity, -Infinity, '4', null, undefined, true, -0, [], {}, 1e9]) {
    bad(`from ${String(v)}`, dot({ from: v }));
    bad(`to ${String(v)}`, dot({ to: v }));
    bad(`a count ${String(v)}`, dot({ counts: [1, 0, 3, 3, 4, 2, v] }));
  }
  bad('a non-integer axis whose span would be right', dot({ from: 4.5, to: 10.5 }));
  bad('counts that are not an array', dot({ counts: { 0: 1, 1: 1, length: 2 } }));
  bad('counts as a string', dot({ counts: '1033421' }));
  bad('a sparse counts array', dot({ counts: [1, , 3, 3, 4, 2, 1] }));
  bad('counts of arrays', dot({ counts: [[1], 0, 3, 3, 4, 2, 1] }));
  bad('no from', (() => { const o = clone(DOT_QUIZ) as Record<string, unknown>; delete o['from']; return o; })());
  bad('no to', (() => { const o = clone(DOT_QUIZ) as Record<string, unknown>; delete o['to']; return o; })());
  bad('no counts key', (() => { const o = clone(DOT_QUIZ) as Record<string, unknown>; delete o['counts']; return o; })());
  bad('an extra key', dot({ labels: 'values' }));
  bad('a title', dot({ title: 'quiz' }));
  bad('items (a bar field)', dot({ items: [] }));
  bad('step (a bar field)', dot({ step: 1 }));
  bad('an own __proto__ key', JSON.parse('{"kind":"chart","mode":"dot","from":1,"to":3,"counts":[1,1,1],"__proto__":{"x":1}}'));
  bad('a body over maxBytes', dot({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  it('the output is rebuilt: counts is a fresh array and nothing else survives', () => {
    const input = clone(DOT_QUIZ);
    const out = fig(input) as Extract<ChartFigure, { mode: 'dot' }>;
    const before = JSON.stringify(out);
    input.counts[0] = 8;
    input.counts.push(9);
    assert.equal(JSON.stringify(out), before);
    assert.notEqual(out.counts, input.counts);
    assert.deepEqual(Object.keys(out).sort(), ['counts', 'from', 'kind', 'mode', 'to']);
  });
});

describe('resolveChart: stem-and-leaf plots', () => {
  const stem = (patch: object = {}) => ({ ...clone(STEM_AGES), ...patch });
  const rowsOf = (...rows: [number, number[]][]) => ({ kind: 'chart', mode: 'stem-leaf', rows: rows.map(([s, leaves]) => ({ stem: s, leaves })) });
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => {
    assert.equal(rs(f), null, JSON.stringify(f));
    assert.equal(resolveChart(f), null, JSON.stringify(f));
  });

  it('takes the edges: 2 and 8 stems, stems 0 and 99, leaves 0 and 9, 10 leaves in a row, 40 in all, an empty row in the middle, repeated leaves', () => {
    assert.ok(rs(rowsOf([0, [0]], [1, []])));
    assert.ok(rs(rowsOf([98, [9]], [99, [0, 9]])));
    assert.ok(rs(rowsOf([1, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], [2, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], [3, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], [4, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]])), '40 in all, ten a row');
    assert.ok(rs(rowsOf([1, [3]], [2, []], [3, []], [4, []], [5, []], [6, []], [7, []], [8, [4]])), '8 stems, six of them empty');
    assert.ok(rs(rowsOf([5, [1, 1, 1, 1]], [6, [2, 2]])), 'a leaf may repeat');
    assert.ok(rs(STEM_EMPTY_ROW));
  });
  it('an empty first or last row is legal too (only a plot with no leaf at all is refused)', () => {
    assert.ok(rs(rowsOf([1, []], [2, [3]])));
    assert.ok(rs(rowsOf([1, [3]], [2, []])));
  });
  bad('one stem', rowsOf([1, [2, 3]]));
  bad('nine stems', rowsOf([1, [1]], [2, [1]], [3, [1]], [4, [1]], [5, [1]], [6, [1]], [7, [1]], [8, [1]], [9, [1]]));
  bad('no rows', stem({ rows: [] }));
  bad('non-consecutive stems (a gap)', rowsOf([1, [2]], [3, [4]]));
  bad('a repeated stem', rowsOf([1, [2]], [1, [4]]));
  bad('stems out of order', rowsOf([2, [2]], [1, [4]]));
  bad('stems descending', rowsOf([3, [2]], [2, [4]], [1, [1]]));
  bad('a stem of 100', rowsOf([99, [2]], [100, [3]]));
  bad('a stem of -1', rowsOf([-1, [2]], [0, [3]]));
  bad('a stem of 1.5', rowsOf([1.5, [2]], [2.5, [3]]));
  bad('a leaf of 10', rowsOf([1, [2]], [2, [10]]));
  bad('a leaf of -1', rowsOf([1, [2]], [2, [-1]]));
  bad('a leaf of 1.5', rowsOf([1, [2]], [2, [1.5]]));
  bad('unsorted leaves', rowsOf([1, [2]], [2, [5, 3]]));
  bad('unsorted leaves in the first row', rowsOf([1, [9, 0]], [2, [3]]));
  bad('11 leaves in a row', rowsOf([1, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5]], [2, [3]]));
  bad('41 leaves in all', rowsOf([1, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], [2, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], [3, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], [4, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], [5, [0]]));
  bad('an empty set of leaves in every row', rowsOf([1, []], [2, []]));
  bad('an empty set of leaves in every row of eight', rowsOf([1, []], [2, []], [3, []], [4, []], [5, []], [6, []], [7, []], [8, []]));
  for (const v of [NaN, Infinity, '3', null, undefined, true, -0, [], {}, 1e9]) {
    bad(`a stem ${String(v)}`, rowsOf([1, [2]], [v as number, [3]]));
    bad(`a first stem ${String(v)}`, rowsOf([v as number, [2]], [2, [3]]));
    bad(`a leaf ${String(v)}`, rowsOf([1, [2]], [2, [v as number]]));
  }
  bad('a leaf of -0', rowsOf([1, [2]], [2, [-0]]));
  bad('a stem of -0', rowsOf([-0, [2]], [1, [3]]));
  bad('leaves that are not an array', stem({ rows: [{ stem: 1, leaves: 5 }, { stem: 2, leaves: [3] }] }));
  bad('leaves as a string', stem({ rows: [{ stem: 1, leaves: '25' }, { stem: 2, leaves: [3] }] }));
  bad('sparse leaves', stem({ rows: [{ stem: 1, leaves: [2, , 4] }, { stem: 2, leaves: [3] }] }));
  bad('rows that are not an array', stem({ rows: { 0: { stem: 1, leaves: [2] }, 1: { stem: 2, leaves: [3] }, length: 2 } }));
  bad('rows as a string', stem({ rows: 'ab' }));
  bad('a row that is not an object', stem({ rows: [{ stem: 1, leaves: [2] }, 7] }));
  bad('a null row', stem({ rows: [{ stem: 1, leaves: [2] }, null] }));
  bad('an array as a row', stem({ rows: [{ stem: 1, leaves: [2] }, [2, [3]]] }));
  bad('a row with no stem', stem({ rows: [{ stem: 1, leaves: [2] }, { leaves: [3] }] }));
  bad('a row with no leaves', stem({ rows: [{ stem: 1, leaves: [2] }, { stem: 2 }] }));
  bad('a row with an extra key', stem({ rows: [{ stem: 1, leaves: [2] }, { stem: 2, leaves: [3], label: '23' }] }));
  bad('a row with `name`', stem({ rows: [{ stem: 1, leaves: [2], name: 'ab' }, { stem: 2, leaves: [3] }] }));
  bad('no rows key', (() => { const o = clone(STEM_AGES) as Record<string, unknown>; delete o['rows']; return o; })());
  bad('an extra key', stem({ key: '2|3 = 23' }));
  bad('a worked key line', stem({ keyline: true }));
  bad('items (a bar field)', stem({ items: [] }));
  bad('an own __proto__ key at the top', JSON.parse('{"kind":"chart","mode":"stem-leaf","rows":[{"stem":1,"leaves":[2]},{"stem":2,"leaves":[3]}],"__proto__":{"x":1}}'));
  bad('an own __proto__ key in a row', JSON.parse('{"kind":"chart","mode":"stem-leaf","rows":[{"stem":1,"leaves":[2],"__proto__":{"x":1}},{"stem":2,"leaves":[3]}]}'));
  bad('a body over maxBytes', stem({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  it('the output is rebuilt: rows and leaves are fresh arrays and nothing else survives', () => {
    const input = clone(STEM_AGES);
    const out = fig(input) as Extract<ChartFigure, { mode: 'stem-leaf' }>;
    const before = JSON.stringify(out);
    input.rows[0]!.leaves.push(9);
    input.rows.push({ stem: 5, leaves: [1] });
    assert.equal(JSON.stringify(out), before);
    assert.notEqual(out.rows, input.rows);
    assert.notEqual(out.rows[0]!.leaves, input.rows[0]!.leaves);
    assert.deepEqual(Object.keys(out).sort(), ['kind', 'mode', 'rows']);
    assert.deepEqual(Object.keys(out.rows[0]!).sort(), ['leaves', 'stem']);
  });
});

const rowsPlot = (...rows: [number, number[]][]) => ({ kind: 'chart', mode: 'stem-leaf', rows: rows.map(([stem, leaves]) => ({ stem, leaves })) });
describe('chartAnswerAgrees: dot plots and stem-and-leaf plots', () => {
  const closed = (f: unknown, list: number[], label: string, nearMisses: number[]) => {
    const g = fig(f);
    for (const n of new Set(list)) {
      for (const a of [String(n), latinToArabic(String(n)), `x = ${n}`, ` ${n} `]) assert.equal(figureAnswerAgrees(g, a), true, `${label} ${a}`);
    }
    for (const n of nearMisses) assert.equal(figureAnswerAgrees(g, String(n)), false, `${label} should not agree with ${n}`);
  };

  it('DOT_QUIZ: every determined quantity agrees (counts, values with a dot, total, mode, median 7.5, extremes, range, distinct, count differences and sums); chosen near-misses do not', () => {
    // counts 1 0 3 3 4 2 1 on 4..10: total 14, mode 8, median 7.5, min 4, max 10, range 6, 6 distinct values.
    closed(DOT_QUIZ, determinedDot(DOT_QUIZ as never), 'DOT_QUIZ', [15, 16, 13 + 0.1, 11.5, 7.4, 7.6, 17, 20, 100]);
    for (const a of ['14', '8', '7.5', '4', '10', '6', '3', '7']) assert.equal(chartAnswerAgrees(fig(DOT_QUIZ), a), true, a);
    for (const a of ['11', '12', '13']) assert.equal(chartAnswerAgrees(fig(DOT_QUIZ), a), false, a);
  });
  it('DOT_QUIZ: an axis value with no dot is not an answer on its own (the count there is 0)', () => {
    const f = fig({ ...DOT_QUIZ, counts: [1, 0, 3, 3, 4, 2, 1], from: 40, to: 46 });
    assert.equal(chartAnswerAgrees(f, '41'), false, 'no dot at 41');
    assert.equal(chartAnswerAgrees(f, '0'), true, 'the count at 41 is 0');
  });
  it('DOT_SPARSE: a tie for the mode: both modal values agree, the median and the mean agree, the empty ends do not', () => {
    // 2 2 2 3 4 4 4: modes 2 and 4, median 3, mean 3, min 2, max 4, range 2, total 7, 3 distinct values.
    closed(DOT_SPARSE, determinedDot(DOT_SPARSE as never), 'DOT_SPARSE', [1.5, 5, 8, 9, 10, 100]);
    for (const a of ['2', '4', '3', '7', '1']) assert.equal(chartAnswerAgrees(fig(DOT_SPARSE), a), true, a);
    assert.equal(chartAnswerAgrees(fig(DOT_SPARSE), '5'), false, 'the axis value 5 has no dot');
  });
  it('a dot plot mean agrees only to at most one decimal', () => {
    const f = fig({ kind: 'chart', mode: 'dot', from: 1, to: 3, counts: [1, 0, 1] }); // 1 and 3 -> 2
    assert.equal(chartAnswerAgrees(f, '2'), true);
    const g = fig({ kind: 'chart', mode: 'dot', from: 1, to: 4, counts: [1, 1, 0, 2] }); // 1 2 4 4 -> 2.75
    assert.equal(chartAnswerAgrees(g, '2.75'), false);
    assert.equal(chartAnswerAgrees(g, '2.8'), false);
    const h = fig({ kind: 'chart', mode: 'dot', from: 1, to: 4, counts: [1, 1, 1, 2] }); // 1 2 3 4 4 -> 2.8
    assert.equal(chartAnswerAgrees(h, '2.8'), true);
    assert.equal(chartAnswerAgrees(h, '2.75'), false);
  });
  it('STEM_AGES: every determined quantity agrees (leaf counts, total 12, each datum, min 12, max 49, range 37, mode 23, median 23.5, mean 26.5, 4 stems); near-misses do not', () => {
    closed(STEM_AGES, determinedStem(STEM_AGES as never), 'STEM_AGES', [9, 10, 13, 14, 16, 22, 25.5, 26, 28, 50, 100]);
    for (const a of ['12', '23', '49', '37', '26.5', '4', '23.5']) assert.equal(chartAnswerAgrees(fig(STEM_AGES), a), true, a);
  });
  it('STEM_EMPTY_ROW: the empty stem counts as a stem and as a leaf count of 0; median 11 and mode 12 agree', () => {
    // 4 7 10 12 12 35: total 6, median 11, mode 12, min 4, max 35, range 31, 4 stems, leaf counts 2 3 0 1.
    const f = fig(STEM_EMPTY_ROW);
    for (const a of ['6', '11', '12', '4', '35', '31', '4', '0', '3', '5', '1', '2']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['8', '9', '13', '20', '21', '36', '30']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('a stem-and-leaf median of an even count ending in .5: which spellings are read', () => {
    const f = fig(STEM_AGES); // median 23.5
    // Read: «23.5», «٢٣.٥» (Latin point), «23.50», «x = 23.5», and the decimal comma and Arabic decimal separator.
    for (const a of ['23.5', '٢٣.٥', '23.50', 'x = 23.5', 'س = ٢٣.٥', '23,5', '٢٣٫٥', '٢٣,٥', '23٫5', '٢٣٫٥٠', ' ٢٣٫٥ ', 'x = ٢٣٫٥']) assert.equal(chartAnswerAgrees(f, a), true, a);
    // The same spellings of a wrong half are judged, not waved through as words.
    for (const a of ['24.5', '٢٤.٥', '23,6', '٢٤٫٥', '24,5', '22٫5', 'x = 22,5', '23.4', '٢٣٫٤']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('a decimal spelled with a comma or «٫» is a number, never a word that passes: it is judged for every chart', () => {
    for (const f of [BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO, DOT_QUIZ, DOT_SPARSE, STEM_AGES, STEM_EMPTY_ROW]) {
      for (const a of ['999,5', '٩٩٩٫٥', '0,25', '٠٫٢٥', '.5', '٫٥']) assert.equal(chartAnswerAgrees(fig(f), a), false, `${JSON.stringify(f).slice(0, 40)} ${a}`);
    }
    assert.equal(chartAnswerAgrees(fig(DOT_QUIZ), '7,5'), true);
    assert.equal(chartAnswerAgrees(fig(DOT_QUIZ), '٧٫٥'), true);
    assert.equal(chartAnswerAgrees(fig(DOT_QUIZ), '٧٫٦'), false);
  });
  it('a key spelled ambiguously never agrees, whatever the chart: a tie list «4, 5», the Arabic comma, a thousands comma, two separators, a sign, two numbers', () => {
    // Each figure holds the pieces of the ambiguous keys: 4 and 5 and 1 as values or counts, 4.5 as a median.
    const figs = [
      fig({ kind: 'chart', mode: 'bar', step: 1, items: [{ name: 'أ', value: 4 }, { name: 'ب', value: 5 }, { name: 'ج', value: 1 }, { name: 'د', value: 9 }, { name: 'ه', value: 3 }] }),
      fig({ kind: 'chart', mode: 'picto', symbol: 'star', each: 1, items: [{ name: 'أ', n: 4 }, { name: 'ب', n: 5 }, { name: 'ج', n: 1 }] }),
      fig({ kind: 'chart', mode: 'dot', from: 3, to: 6, counts: [0, 1, 1, 0] }),
      fig({ kind: 'chart', mode: 'dot', from: 1, to: 6, counts: [1, 1, 0, 1, 1, 0] }),
      fig({ kind: 'chart', mode: 'stem-leaf', rows: [{ stem: 0, leaves: [4, 5] }, { stem: 1, leaves: [0, 5] }] }),
      fig(STEM_AGES), fig(DOT_QUIZ),
    ];
    const keys = ['4, 5', '4 ,5', '4 , 5', '4،5', '4، 5', '٤، ٥', '٤،٥', '1,000', '1,500', '12,345', '١,٠٠٠', '1٬500', '12,5,3', '1.2.3', '1..5', '-5', '−5', '+-3', '4 5', '٤ ٥', '4  5', '23, 5', '23 .5', '23. 5', '4.5.', '--4', '5-', '1 000', '4,5,', '1,,5'];
    for (const f of figs) for (const k of keys) {
      assert.equal(chartAnswerAgrees(f, k), false, `${JSON.stringify(f).slice(0, 60)} ${JSON.stringify(k)}`);
      assert.equal(chartAnswerAgrees(f, `x = ${k}`), false, `x = ${k}`);
    }
    // The clean spellings of the same numbers still agree where the chart determines them.
    assert.equal(chartAnswerAgrees(figs[2]!, '4,5'), true);
    assert.equal(chartAnswerAgrees(figs[2]!, '٤٫٥'), true);
    assert.equal(chartAnswerAgrees(figs[2]!, '4.5'), true);
    assert.equal(chartAnswerAgrees(figs[0]!, '4'), true);
    assert.equal(chartAnswerAgrees(figs[0]!, ' 9 '), true);
    assert.equal(chartAnswerAgrees(figs[0]!, '+4'), true);
  });
  it('a fraction, a percent, a hex or an exponent spelling is a number the reader cannot read, so it never agrees (fail closed), whatever the chart', () => {
    // 6 / 10 / 4 on a bar: «13/2», «7/2» «3 1/2» are 6.5 / 3.5, «0x6» is 6, «1e1» is 10, «7%» is 7 - none is read, none keeps the drawing.
    const f = fig({ kind: 'chart', mode: 'bar', step: 2, items: [{ name: 'أ', value: 6 }, { name: 'ب', value: 10 }, { name: 'ج', value: 4 }] });
    const g = fig({ kind: 'chart', mode: 'stem-leaf', rows: [{ stem: 1, leaves: [0, 5] }, { stem: 2, leaves: [3, 7] }] }); // 10 15 23 27: the median is 19
    for (const a of ['13/2', '7/2', '3 1/2', '7%', '0x6', '1e1', '37/2', '35/2', '٣٧/٢', '٧٪', '7 %', '0X6', '1E1', '1e+1', '-1e1', '6/1', '+6/1']) {
      for (const c of [f, g]) {
        assert.equal(chartAnswerAgrees(c, a), false, a);
        assert.equal(chartAnswerAgrees(c, `x = ${a}`), false, `x = ${a}`);
      }
    }
    // a plain decimal, in either script, is read as before
    assert.equal(chartAnswerAgrees(f, '6'), true);
    assert.equal(chartAnswerAgrees(f, '٦'), true);
    assert.equal(chartAnswerAgrees(fig(STEM_AGES), '٢٣٫٥'), true);
    assert.equal(chartAnswerAgrees(fig(STEM_AGES), '23.5'), true);
    // and a word is still not judged
    assert.equal(chartAnswerAgrees(f, 'six'), true);
    assert.equal(chartAnswerAgrees(f, 'a/b'), true);
  });
  it('a key with letters or words stays unjudged exactly as before, even when it contains digits and separators', () => {
    for (const f of [BAR_FRUIT, PICTO_PETS, DOT_QUIZ, STEM_AGES]) {
      for (const a of ['x = 4 or 5', '12 apples', 'الإجابة سبعة', '4, 5 apples', 'a = 99 = 5', '٣ و٤', '4 و 5', '≈ 4', '4 cm', '23.5 cm', 'x = y = 999', '= = 4', '', '   ', '.', ',', '٫', '+', '-']) {
        assert.equal(chartAnswerAgrees(fig(f), a), true, JSON.stringify(a));
      }
    }
  });
  it('the mean is determined only when it is EXACTLY one decimal: a rounded key for a non-terminating mean is judged false', () => {
    // 8 sevens and 3 eights: 80 / 11 = 7.2727…
    const f = fig({ kind: 'chart', mode: 'dot', from: 7, to: 8, counts: [8, 3] });
    for (const a of ['7.3', '7.27', '7.2', '7,3', '٧٫٣', '7.273']) assert.equal(chartAnswerAgrees(f, a), false, a);
    assert.equal(chartAnswerAgrees(f, '7'), true, 'the mode');
    const g = fig({ kind: 'chart', mode: 'stem-leaf', rows: [{ stem: 1, leaves: [0, 1] }, { stem: 2, leaves: [1] }] }); // 10 11 21: 14
    assert.equal(chartAnswerAgrees(g, '14'), true);
    const h = fig({ kind: 'chart', mode: 'stem-leaf', rows: [{ stem: 1, leaves: [0, 1, 1] }, { stem: 2, leaves: [1] }] }); // 10 11 11 21: 13.25
    for (const a of ['13.3', '13.2', '13.25']) assert.equal(chartAnswerAgrees(h, a), false, a);
  });
  it('words, two «=», and an empty key are not judged for dot and stem-leaf either; -0 and non-finite numbers never agree', () => {
    for (const f of [DOT_QUIZ, DOT_SPARSE, STEM_AGES, STEM_EMPTY_ROW]) {
      for (const a of ['أربعة', 'six', 'ثلاثة وعشرون ونصف', '', 'a = 99 = 5', 'x = y = 999', '٣ و٤', 'twenty-three and a half', '12 apples', '≈ 4', '4 or 5']) assert.equal(figureAnswerAgrees(fig(f), a), true, a);
      for (const a of ['-0', '−0', 'x = -0', '-0.0', '-٠٫٠', ' - 0 ', 'NaN', 'Infinity', '-Infinity', '∞', '9'.repeat(400)]) assert.equal(figureAnswerAgrees(fig(f), a), false, a.slice(0, 20));
    }
  });
  it('a plain 0 agrees only where the data determines it', () => {
    assert.equal(chartAnswerAgrees(fig(DOT_QUIZ), '0'), true, 'a count of 0 at 5');
    assert.equal(chartAnswerAgrees(fig(DOT_SPARSE), '0'), true, 'a count of 0 at the ends');
    assert.equal(chartAnswerAgrees(fig(STEM_AGES), '0'), true, 'two stems hold the same number of leaves');
    assert.equal(chartAnswerAgrees(fig(DOT_QUIZ), '11'), false);
    assert.equal(chartAnswerAgrees(fig(rowsPlot([1, [3]], [2, [4, 5]], [3, [6, 7, 8]])), '0'), false, 'no difference of leaf counts is 0 here');
    assert.equal(chartAnswerAgrees(fig(STEM_EMPTY_ROW), '0'), true, 'the empty stem has no leaf');
  });
  it('the number of stems and of distinct values agree, and they are different questions', () => {
    assert.equal(chartAnswerAgrees(fig(STEM_AGES), '4'), true);
    assert.equal(chartAnswerAgrees(fig(DOT_QUIZ), '6'), true);
  });
  it('a dot plot never agrees with a number only its AXIS carries unless a dot is there (an unmarked axis value is not data)', () => {
    const f = fig({ kind: 'chart', mode: 'dot', from: 50, to: 55, counts: [0, 0, 2, 1, 0, 0] });
    for (const a of ['50', '51', '54', '55']) assert.equal(chartAnswerAgrees(f, a), false, a);
    for (const a of ['52', '53', '3', '2', '1', '0']) assert.equal(chartAnswerAgrees(f, a), true, a);
  });
});

/* ---------- slice 4b: tally, line, double-bar ---------- */

const tallyOf = (...ns: number[]) => ({ kind: 'chart', mode: 'tally', items: ns.map((n, i) => ({ name: NAMES[i]!, n })) });
const lineOf = (step: number, ...values: number[]) => ({ kind: 'chart', mode: 'line', step, items: values.map((value, i) => ({ name: NAMES[i]!, value })) });
const dbarOf = (step: number, ...pairs: [number, number][]) => ({
  kind: 'chart', mode: 'double-bar', step, series: ['ولد', 'بنت'], items: pairs.map(([a, b], i) => ({ name: NAMES[i]!, a, b })),
});
const tally = (patch: object = {}) => ({ ...clone(TALLY_CARS), ...patch });
const line = (patch: object = {}) => ({ ...clone(LINE_TEMP), ...patch });
const dbar = (patch: object = {}) => ({ ...clone(DBAR_SPORTS), ...patch });
const JUNK = [-1, 1.5, NaN, Infinity, -Infinity, '4', null, undefined, true, -0, [], {}, 1e9];

describe('resolveChart: tally charts', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => {
    assert.equal(rs(f), null, JSON.stringify(f));
    assert.equal(resolveChart(f), null, JSON.stringify(f));
  });
  it('takes the edges: 2 and 6 rows, n of 0 and 25, 1 and 80 in all, an empty row, 8-letter names', () => {
    assert.ok(rs(tallyOf(1, 0)));
    assert.ok(rs(tallyOf(0, 1)));
    assert.ok(rs(tallyOf(25, 0)));
    assert.ok(rs(tallyOf(25, 25, 25, 5, 0, 0)), '6 rows, 80 in all');
    assert.ok(rs(tallyOf(25, 25, 25, 5)), '80 in all');
    assert.ok(rs(tallyOf(1, 1, 1, 1, 1, 1)));
    assert.ok(rs(tally({ items: [{ name: 'abcdefgh', n: 3 }, { name: 'أ', n: 4 }] })));
    assert.ok(rs(tally({ items: [{ name: 'قطط صغي', n: 3 }, { name: 'a b c d', n: 4 }] })));
  });
  it('the largest legal tally chart stays under maxBytes', () => {
    const f = { kind: 'chart', mode: 'tally', items: ['سيارات ح', 'دراجات ه', 'كلاب كبي', 'قطط صغي', 'طيور مل', 'أسماك ا'].map((name, i) => ({ name, n: i < 3 ? 25 : i === 3 ? 5 : 0 })) };
    assert.ok(rs(f));
    assert.ok(JSON.stringify(f).length < FIGURE_LIMITS.maxBytes);
  });
  bad('1 row', tallyOf(3));
  bad('7 rows', tallyOf(1, 1, 1, 1, 1, 1, 1));
  bad('no rows', tally({ items: [] }));
  bad('n of 26', tallyOf(26, 1));
  bad('n of 26 in the second row', tallyOf(1, 26));
  bad('81 in all', tallyOf(25, 25, 25, 6, 0, 0));
  bad('81 in all, spread', tallyOf(20, 20, 20, 20, 1));
  bad('no tally at all (total 0)', tallyOf(0, 0));
  bad('no tally at all in six rows', tallyOf(0, 0, 0, 0, 0, 0));
  for (const n of JUNK) bad(`n ${String(n)}`, tally({ items: [{ name: 'أ', n: 3 }, { name: 'ب', n }] }));
  bad('a 9-character name', tally({ items: [{ name: 'abcdefghi', n: 3 }, { name: 'أ', n: 4 }] }));
  bad('a 9-character Arabic name', tally({ items: [{ name: 'تفاحتفاحة', n: 3 }, { name: 'أ', n: 4 }] }));
  for (const name of ['س٣', 'a1', '3', '٣', 'a+b', 'a-b', 'a=b', 'a.b', 'a,b', 'a!', 'a؟', 'a%', 'a​b', 'a\tb', 'a\nb', '²', '½', ' ab', 'ab ', 'a  b', '', ' ', 'x', 'box x', 'سَ', 'قِطط', 'ـا']) {
    bad(`the name ${JSON.stringify(name)}`, tally({ items: [{ name: 'أ', n: 3 }, { name, n: 4 }] }));
  }
  for (const name of [3, null, undefined, true, ['a'], { s: 'a' }]) bad(`a name that is ${JSON.stringify(name)}`, tally({ items: [{ name: 'أ', n: 3 }, { name, n: 4 }] }));
  bad('a duplicate name', tally({ items: [{ name: 'قطط', n: 2 }, { name: 'قطط', n: 4 }] }));
  bad('no items', (() => { const o = clone(TALLY_CARS) as Record<string, unknown>; delete o['items']; return o; })());
  bad('items that are not an array', tally({ items: { 0: { name: 'أ', n: 2 }, 1: { name: 'ب', n: 4 }, length: 2 } }));
  bad('items as a string', tally({ items: 'ab' }));
  bad('a non-object item', tally({ items: [{ name: 'أ', n: 2 }, 4] }));
  bad('a null item', tally({ items: [{ name: 'أ', n: 2 }, null] }));
  bad('an array as an item', tally({ items: [{ name: 'أ', n: 2 }, ['ب', 4]] }));
  bad('a sparse items array', tally({ items: [{ name: 'أ', n: 2 }, , { name: 'ب', n: 4 }] }));
  bad('an item with no name', tally({ items: [{ name: 'أ', n: 2 }, { n: 4 }] }));
  bad('an item with no n', tally({ items: [{ name: 'أ', n: 2 }, { name: 'ب' }] }));
  bad('an item with `value` (a bar field)', tally({ items: [{ name: 'أ', n: 2 }, { name: 'ب', n: 4, value: 4 }] }));
  bad('an item with a label that would print the count', tally({ items: [{ name: 'أ', n: 2 }, { name: 'ب', n: 4, label: '4' }] }));
  bad('a `step`', tally({ step: 1 }));
  bad('an `each`', tally({ each: 5 }));
  bad('a `symbol`', tally({ symbol: 'star' }));
  bad('an extra top-level key', tally({ colour: 'red' }));
  bad('a title', tally({ title: 'cars' }));
  bad('labels that would print the counts', tally({ labels: 'counts' }));
  bad('an own __proto__ key at the top', JSON.parse('{"kind":"chart","mode":"tally","items":[{"name":"أ","n":2},{"name":"ب","n":4}],"__proto__":{"x":1}}'));
  bad('an own __proto__ key in an item', JSON.parse('{"kind":"chart","mode":"tally","items":[{"name":"أ","n":2,"__proto__":{"x":1}},{"name":"ب","n":4}]}'));
  bad('a body over maxBytes', tally({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  it('the output is rebuilt: items are fresh objects and nothing else survives', () => {
    const input = clone(TALLY_CARS);
    const out = fig(input) as Extract<ChartFigure, { mode: 'tally' }>;
    const before = JSON.stringify(out);
    input.items[0]!.name = 'changed';
    input.items.push({ name: 'extra', n: 1 });
    input['kind'] = 'other';
    assert.equal(JSON.stringify(out), before);
    assert.notEqual(out.items, input.items);
    assert.deepEqual(Object.keys(out).sort(), ['items', 'kind', 'mode']);
    assert.deepEqual(Object.keys(out.items[0]!).sort(), ['n', 'name']);
  });
});

describe('resolveChart: line graphs', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => {
    assert.equal(rs(f), null, JSON.stringify(f));
    assert.equal(resolveChart(f), null, JSON.stringify(f));
  });
  it('takes the edges: 3 and 6 points, every step, a value of 0 and of 100, nine intervals, a flat run, a point at the top', () => {
    assert.ok(rs(lineOf(10, 10, 20, 30)));
    assert.ok(rs(lineOf(1, 1, 2, 3, 4, 5, 9)));
    assert.ok(rs(lineOf(10, 0, 90, 30)), 'nine intervals of ten: the boundary, the axis adds a tenth');
    assert.ok(rs(lineOf(1, 0, 9, 4)), 'nine intervals of one');
    assert.ok(rs(lineOf(2, 0, 18, 6)));
    for (const step of FIGURE_LIMITS.chartSteps) assert.ok(rs(lineOf(step, 0, step, 0)), String(step));
    assert.ok(rs(lineOf(50, 0, 100, 50)));
    assert.ok(rs(lineOf(25, 100, 0, 100)));
    assert.ok(rs(lineOf(5, 10, 10, 15)), 'a flat run is fine; only all equal is refused');
    assert.ok(rs(lineOf(5, 0, 0, 5)));
    assert.ok(rs(line({ items: [{ name: 'abcdefgh', value: 10 }, { name: 'أ', value: 20 }, { name: 'ب', value: 5 }] })));
  });
  bad('2 points', lineOf(5, 10, 20));
  bad('1 point', lineOf(5, 10));
  bad('7 points', lineOf(1, 1, 2, 3, 4, 5, 6, 7));
  bad('no points', line({ items: [] }));
  for (const step of [0, 3, 4, 7, 15, 30, 100, -1, 2.5, NaN, Infinity, '2', null, undefined, true, -0]) bad(`step ${String(step)}`, line({ step }));
  bad('a value that is not a multiple of the step', lineOf(5, 5, 12, 10));
  bad('a value 1 off the step', lineOf(10, 10, 21, 30));
  bad('all points equal', lineOf(5, 10, 10, 10));
  bad('all points equal, at zero', lineOf(5, 0, 0, 0));
  bad('all six points equal', lineOf(5, 15, 15, 15, 15, 15, 15));
  bad('10 intervals (the axis would need an eleventh gridline for headroom)', lineOf(1, 0, 10, 4));
  bad('10 intervals of ten', lineOf(10, 0, 100, 50));
  bad('10 intervals of two', lineOf(2, 4, 20, 6));
  bad('11 intervals', lineOf(1, 0, 11, 3));
  bad('a value of 101', lineOf(1, 0, 101, 3));
  bad('a negative value', lineOf(1, -1, 5, 3));
  for (const v of JUNK) bad(`value ${String(v)}`, line({ items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 20 }, { name: 'ج', value: v }] }));
  bad('a 9-character name', line({ items: [{ name: 'abcdefghi', value: 10 }, { name: 'أ', value: 20 }, { name: 'ب', value: 5 }] }));
  for (const name of ['س٣', 'a1', '٣', 'a+b', 'a-b', 'a=b', 'a.b', 'a!', 'a%', ' ab', 'ab ', 'a  b', '', 'x', 'box x', 'سَ']) {
    bad(`the name ${JSON.stringify(name)}`, line({ items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 20 }, { name, value: 5 }] }));
  }
  bad('a duplicate name', line({ items: [{ name: 'أ', value: 10 }, { name: 'أ', value: 20 }, { name: 'ب', value: 5 }] }));
  bad('no step', (() => { const o = clone(LINE_TEMP) as Record<string, unknown>; delete o['step']; return o; })());
  bad('no items', (() => { const o = clone(LINE_TEMP) as Record<string, unknown>; delete o['items']; return o; })());
  bad('items that are not an array', line({ items: { 0: { name: 'أ', value: 10 }, 1: { name: 'ب', value: 20 }, 2: { name: 'ج', value: 5 }, length: 3 } }));
  bad('a sparse items array', line({ items: [{ name: 'أ', value: 10 }, , { name: 'ب', value: 20 }, { name: 'ج', value: 5 }] }));
  bad('a null item', line({ items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 20 }, null] }));
  bad('an item with no value', line({ items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 20 }, { name: 'ج' }] }));
  bad('an item with `n` (a tally field)', line({ items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 20 }, { name: 'ج', value: 5, n: 3 }] }));
  bad('an item with `a` (a double-bar field)', line({ items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 20 }, { name: 'ج', value: 5, a: 3 }] }));
  bad('an item with a label that would print the value', line({ items: [{ name: 'أ', value: 10 }, { name: 'ب', value: 20 }, { name: 'ج', value: 5, label: '5' }] }));
  bad('`series` on a line graph', line({ series: ['ولد', 'بنت'] }));
  bad('`each`', line({ each: 2 }));
  bad('an extra top-level key', line({ colour: 'red' }));
  bad('a title', line({ title: 'temperature' }));
  bad('labels that would print the values', line({ labels: 'values' }));
  bad('an own __proto__ key at the top', JSON.parse('{"kind":"chart","mode":"line","step":5,"items":[{"name":"أ","value":5},{"name":"ب","value":10},{"name":"ج","value":15}],"__proto__":{"x":1}}'));
  bad('an own __proto__ key in an item', JSON.parse('{"kind":"chart","mode":"line","step":5,"items":[{"name":"أ","value":5,"__proto__":{"x":1}},{"name":"ب","value":10},{"name":"ج","value":15}]}'));
  bad('a body over maxBytes', line({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  it('the output is rebuilt: items are fresh objects and nothing else survives', () => {
    const input = clone(LINE_TEMP);
    const out = fig(input) as Extract<ChartFigure, { mode: 'line' }>;
    const before = JSON.stringify(out);
    input.items[0]!.name = 'changed';
    input.items.push({ name: 'extra', value: 5 });
    assert.equal(JSON.stringify(out), before);
    assert.notEqual(out.items, input.items);
    assert.deepEqual(Object.keys(out).sort(), ['items', 'kind', 'mode', 'step']);
    assert.deepEqual(Object.keys(out.items[0]!).sort(), ['name', 'value']);
  });
});

describe('resolveChart: double bar graphs', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => {
    assert.equal(rs(f), null, JSON.stringify(f));
    assert.equal(resolveChart(f), null, JSON.stringify(f));
  });
  it('takes the edges: 2 and 4 categories, series names of 1 and 10 letters, every step, nine intervals, a zero in either series, a tie in ONE category', () => {
    assert.ok(rs(dbarOf(5, [10, 5], [5, 10])));
    assert.ok(rs(dbarOf(5, [10, 5], [5, 10], [20, 0], [0, 15])));
    assert.ok(rs(dbar({ series: ['أ', 'ب'] })));
    assert.ok(rs(dbar({ series: ['abcdefghij', 'klmnopqrst'] })));
    assert.ok(rs(dbar({ series: ['قطط صغيرة', 'كلاب كبير'] })));
    for (const step of FIGURE_LIMITS.chartSteps) assert.ok(rs(dbarOf(step, [0, step], [step, 0])), String(step));
    assert.ok(rs(dbarOf(10, [90, 0], [0, 30])), 'nine intervals of ten');
    assert.ok(rs(dbarOf(1, [9, 0], [3, 3])), 'one category ties (a = b), the other does not');
    assert.ok(rs(dbarOf(5, [10, 0], [0, 0])), 'a category of two zeros');
    assert.ok(rs(dbarOf(50, [100, 0], [0, 50])));
    assert.ok(rs(dbar({ items: [{ name: 'abcdefgh', a: 10, b: 5 }, { name: 'أ', a: 5, b: 15 }] })));
  });
  it('the widest legal figure (4 categories of 8 letters, series of 10) stays under maxBytes', () => {
    assert.ok(rs(DBAR_TIGHT));
    const f = { kind: 'chart', mode: 'double-bar', step: 10, series: ['سيارات حمر', 'دراجات هو'], items: ['سيارات ح', 'دراجات ه', 'قطط صغي', 'كلاب كبي'].map((name, i) => ({ name, a: 90 - i * 10, b: i * 10 })) };
    assert.ok(rs(f));
    assert.ok(JSON.stringify(f).length < FIGURE_LIMITS.maxBytes);
  });
  bad('1 category', dbarOf(5, [10, 5]));
  bad('5 categories', dbarOf(5, [10, 5], [5, 10], [20, 0], [0, 15], [15, 20]));
  bad('no categories', dbar({ items: [] }));
  // Series: the legend, two distinct names.
  bad('a series name of 11 letters', dbar({ series: ['abcdefghijk', 'بنات'] }));
  bad('a second series name of 11 letters', dbar({ series: ['ولد', 'abcdefghijk'] }));
  bad('an 11-character Arabic series name', dbar({ series: ['أولاد وبنات', 'بنات'] }));
  bad('equal series names', dbar({ series: ['ولد', 'ولد'] }));
  bad('equal Latin series names', dbar({ series: ['Boys', 'Boys'] }));
  bad('one series name', dbar({ series: ['ولد'] }));
  bad('three series names', dbar({ series: ['ولد', 'بنت', 'طفل'] }));
  bad('no series', (() => { const o = clone(DBAR_SPORTS) as Record<string, unknown>; delete o['series']; return o; })());
  bad('series as a string', dbar({ series: 'ولد بنت' }));
  bad('series as an object of two', dbar({ series: { 0: 'ولد', 1: 'بنت', length: 2 } }));
  bad('series as an object with names', dbar({ series: { a: 'ولد', b: 'بنت' } }));
  bad('series with an extra key inside it', dbar({ series: [{ name: 'ولد', colour: 'red' }, { name: 'بنت' }] }));
  bad('series of objects', dbar({ series: [{ name: 'ولد' }, { name: 'بنت' }] }));
  bad('a sparse series', dbar({ series: ['ولد', ,] }));
  bad('a series holding a hole', dbar({ series: [, 'بنت'] }));
  for (const name of [3, null, undefined, true, ['a'], { s: 'a' }, '', ' ', 'x', 'س٣', 'a1', '٣', 'a+b', 'a=b', 'a!', ' ab', 'ab ', 'a  b', 'سَ']) {
    bad(`the series name ${JSON.stringify(name)}`, dbar({ series: ['ولد', name] }));
    bad(`the first series name ${JSON.stringify(name)}`, dbar({ series: [name, 'بنت'] }));
  }
  // Values.
  bad('a value that is not a multiple of the step (a)', dbarOf(5, [10, 5], [12, 5]));
  bad('a value that is not a multiple of the step (b)', dbarOf(5, [10, 5], [10, 7]));
  bad('all zero', dbarOf(5, [0, 0], [0, 0]));
  bad('all zero in four categories', dbarOf(1, [0, 0], [0, 0], [0, 0], [0, 0]));
  bad('10 intervals in a', dbarOf(10, [100, 0], [0, 30]));
  bad('10 intervals in b', dbarOf(10, [0, 100], [30, 0]));
  bad('10 intervals of one', dbarOf(1, [10, 0], [3, 4]));
  bad('11 intervals', dbarOf(1, [11, 0], [3, 4]));
  bad('a value of 101', dbarOf(1, [101, 0], [3, 4]));
  bad('both series equal in every category', dbarOf(5, [10, 10], [15, 15], [5, 5]));
  bad('both series equal in every category (two categories)', dbarOf(5, [10, 10], [20, 20]));
  for (const v of JUNK) {
    bad(`a ${String(v)}`, dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { name: 'ب', a: v, b: 15 }] }));
    bad(`b ${String(v)}`, dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { name: 'ب', a: 5, b: v }] }));
  }
  bad('a 9-character category name', dbar({ items: [{ name: 'abcdefghi', a: 10, b: 5 }, { name: 'أ', a: 5, b: 15 }] }));
  for (const name of ['س٣', 'a1', '٣', 'a+b', 'a=b', 'a!', ' ab', 'ab ', 'a  b', '', 'x', 'box x', 'سَ']) {
    bad(`the category name ${JSON.stringify(name)}`, dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { name, a: 5, b: 15 }] }));
  }
  bad('a duplicate category name', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { name: 'أ', a: 5, b: 15 }] }));
  // Payload shape at every level.
  bad('no step', (() => { const o = clone(DBAR_SPORTS) as Record<string, unknown>; delete o['step']; return o; })());
  bad('no items', (() => { const o = clone(DBAR_SPORTS) as Record<string, unknown>; delete o['items']; return o; })());
  bad('items that are not an array', dbar({ items: { 0: { name: 'أ', a: 10, b: 5 }, 1: { name: 'ب', a: 5, b: 15 }, length: 2 } }));
  bad('items as a string', dbar({ items: 'ab' }));
  bad('a null item', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, null] }));
  bad('an array as an item', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, ['ب', 5, 15]] }));
  bad('a sparse items array', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, , { name: 'ب', a: 5, b: 15 }] }));
  bad('an item with no a', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { name: 'ب', b: 15 }] }));
  bad('an item with no b', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { name: 'ب', a: 15 }] }));
  bad('an item with no name', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { a: 5, b: 15 }] }));
  bad('an item with `value`', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { name: 'ب', a: 5, b: 15, value: 5 }] }));
  bad('an item with a third series `c`', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { name: 'ب', a: 5, b: 15, c: 5 }] }));
  bad('an item with a label that would print a value', dbar({ items: [{ name: 'أ', a: 10, b: 5 }, { name: 'ب', a: 5, b: 15, label: '5' }] }));
  bad('an extra top-level key', dbar({ colour: 'red' }));
  bad('a title', dbar({ title: 'sports' }));
  bad('labels that would print the values', dbar({ labels: 'values' }));
  bad('`each`', dbar({ each: 2 }));
  bad('an own __proto__ key at the top', JSON.parse('{"kind":"chart","mode":"double-bar","step":5,"series":["ولد","بنت"],"items":[{"name":"أ","a":5,"b":10},{"name":"ب","a":10,"b":5}],"__proto__":{"x":1}}'));
  bad('an own __proto__ key in an item', JSON.parse('{"kind":"chart","mode":"double-bar","step":5,"series":["ولد","بنت"],"items":[{"name":"أ","a":5,"b":10,"__proto__":{"x":1}},{"name":"ب","a":10,"b":5}]}'));
  bad('an own __proto__ key in series (an object, not an array)', JSON.parse('{"kind":"chart","mode":"double-bar","step":5,"series":{"0":"ولد","1":"بنت","__proto__":{"x":1}},"items":[{"name":"أ","a":5,"b":10},{"name":"ب","a":10,"b":5}]}'));
  bad('a body over maxBytes', dbar({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  it('the output is rebuilt: series and items are fresh and nothing else survives', () => {
    const input = clone(DBAR_SPORTS);
    const out = fig(input) as Extract<ChartFigure, { mode: 'double-bar' }>;
    const before = JSON.stringify(out);
    input.series[0] = 'changed';
    input.items[0]!.name = 'changed';
    input.items.push({ name: 'extra', a: 5, b: 5 });
    assert.equal(JSON.stringify(out), before);
    assert.notEqual(out.items, input.items);
    assert.notEqual(out.series, input.series);
    assert.deepEqual(Object.keys(out).sort(), ['items', 'kind', 'mode', 'series', 'step']);
    assert.deepEqual(Object.keys(out.items[0]!).sort(), ['a', 'b', 'name']);
  });
});

/** What each new mode determines, computed here independently of `chart.ts` (the design's lists, plus the pairwise differences and sums of the values the figure shows). */
const tallyNs = (f: { items: { n: number }[] }): number[] => f.items.map(i => i.n);
function determinedTally(f: { items: { n: number }[] }): number[] {
  const n = tallyNs(f);
  const sum = n.reduce((a, b) => a + b, 0);
  return [...n, sum, Math.max(...n), Math.min(...n), Math.max(...n) - Math.min(...n), n.length, ...n.map(k => Math.floor(k / 5)), ...n.map(k => k % 5), ...pairsOf(n)];
}
function determinedLine(f: { step: number; items: { value: number }[] }): number[] {
  const v = f.items.map(i => i.value);
  const rises = v.slice(1).map((x, i) => x - v[i]!).filter(d => d > 0);
  return [...v, Math.max(...v), Math.min(...v), Math.max(...v) - Math.min(...v), v.length, f.step, ...rises, ...pairsOf(v)];
}
function determinedDbar(f: { step: number; items: { a: number; b: number }[] }): number[] {
  const a = f.items.map(i => i.a);
  const b = f.items.map(i => i.b);
  const all = [...a, ...b];
  const gaps = f.items.map(i => Math.abs(i.a - i.b));
  const sum = (v: number[]) => v.reduce((x, y) => x + y, 0);
  return [...all, ...f.items.map(i => i.a + i.b), ...gaps, sum(a), sum(b), Math.max(...gaps), Math.max(...all), Math.min(...all), f.items.length, f.step, ...pairsOf(all)];
}
const NEW_FIXTURES = { TALLY_CARS, TALLY_SPARSE, LINE_TEMP, LINE_FLAT_EDGE, DBAR_SPORTS, DBAR_TIGHT };
const determinedOf = (f: ChartFigure): number[] => (f.mode === 'tally' ? determinedTally(f) : f.mode === 'line' ? determinedLine(f) : f.mode === 'double-bar' ? determinedDbar(f) : []);

describe('chartAnswerAgrees: tally, line and double-bar', () => {
  it('every determined quantity of every fixture agrees, in Latin and Arabic digits, after «x =», padded', () => {
    for (const fx of Object.values(NEW_FIXTURES)) {
      const f = fig(fx);
      for (const n of new Set(determinedOf(f))) {
        for (const a of [String(n), latinToArabic(String(n)), `x = ${n}`, ` ${n} `, `${n}.0`]) assert.equal(figureAnswerAgrees(f, a), true, `${f.mode} ${a}`);
      }
    }
  });
  it('a near-miss fails: for every determined quantity v, v + 1 (and v + 0.5) is judged false unless the figure determines it too', () => {
    for (const fx of Object.values(NEW_FIXTURES)) {
      const f = fig(fx);
      const set = new Set(determinedOf(f));
      let tried = 0;
      for (const v of set) {
        for (const near of [v + 1, v + 0.5, v - 0.5]) {
          if (set.has(near) || near < 0) continue;
          assert.equal(figureAnswerAgrees(f, String(near)), false, `${f.mode} ${JSON.stringify(fx).slice(0, 40)} ${near}`);
          tried++;
        }
      }
      assert.ok(tried > 5);
    }
  });
  it('tally: the facts of TALLY_CARS (7, 12, 5, 3) — each n, the total 27, ⌊n/5⌋ and the left-over strokes, the range 9, the 4 rows — agree; chosen wrong answers do not', () => {
    const f = fig(TALLY_CARS);
    for (const a of ['7', '12', '5', '3', '27', '9', '4', '1', '2', '0', '15', '8', '10', '17', '19']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['6', '11', '13', '26', '28', '14', '16', '18', '20', '21', '23', '25', '29', '30', '100', '12.5']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('tally: a count over a row of 25 and the empty row are both determined', () => {
    const f = fig(TALLY_SPARSE); // 0 25 1 10
    for (const a of ['0', '25', '1', '10', '36', '5', '2', '4', '26', '24', '35', '9', '15', '11']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['3', '6', '7', '37', '40', '50', '100']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('line: the facts of LINE_TEMP (10 15 25 20 30, step 5) — each value, 30, 10, range 20, 5 points, the step, the largest rise 10, differences — agree; wrong answers do not', () => {
    const f = fig(LINE_TEMP);
    for (const a of ['10', '15', '25', '20', '30', '5', '35', '45', '40', '50', '55']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['1', '2', '3', '4', '6', '7', '8', '9', '11', '12', '13', '14', '16', '17', '18', '19', '21', '22', '23', '24', '26', '27', '28', '29', '31', '32', '33', '34', '36', '37', '38', '39', '41', '42', '43', '44', '46', '47', '48', '49', '51', '56', '60', '100']) {
      assert.equal(chartAnswerAgrees(f, a), false, a);
    }
  });
  it('line: the step, the number of points and the largest rise (an upward change between neighbours) agree', () => {
    const f = fig({ kind: 'chart', mode: 'line', step: 2, items: [{ name: 'أ', value: 2 }, { name: 'ب', value: 12 }, { name: 'ج', value: 10 }, { name: 'د', value: 18 }] });
    // values 2 12 10 18, the step 2, 4 points, the rises 10 and 8, the range 16, pairwise differences and sums
    for (const a of ['2', '4', '12', '10', '18', '8', '16', '6', '14', '20', '22', '28', '30']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['1', '3', '5', '7', '9', '11', '13', '15', '17', '19', '21', '23', '24', '25', '26', '27', '29', '32']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('double-bar: the facts of DBAR_SPORTS (20/10, 15/25, 30/5) — each a and b, a + b, |a − b|, the series totals 65 and 40, the largest gap 25, 3 categories — agree; wrong answers do not', () => {
    const f = fig(DBAR_SPORTS);
    for (const a of ['20', '10', '15', '25', '30', '5', '30', '40', '35', '65', '40', '25', '3', '45']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['1', '2', '4', '6', '7', '8', '9', '11', '12', '13', '14', '16', '17', '18', '19', '21', '22', '23', '24', '26', '27', '28', '29', '31', '60', '66', '41', '64', '100']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('words, two «=», and an empty key are not judged and keep the drawing', () => {
    for (const fx of Object.values(NEW_FIXTURES)) {
      for (const a of ['أربعة', 'six', 'ستة', '', 'a = 99 = 5', 'x = y = 999', '= = 4', '٣ و٤', 'one hundred', '12 apples', '≈ 4', '4 or 5']) assert.equal(figureAnswerAgrees(fig(fx), a), true, `${a}`);
    }
  });
  it('-0 and non-finite numbers never agree', () => {
    for (const fx of Object.values(NEW_FIXTURES)) {
      for (const a of ['-0', '−0', 'x = -0', '-0.0', '-٠٫٠', ' - 0 ', 'NaN', 'Infinity', '-Infinity', '∞', 'x = Infinity', '9'.repeat(400)]) assert.equal(figureAnswerAgrees(fig(fx), a), false, `${a.slice(0, 20)}`);
    }
  });
  it('a fraction, a percent, a hex or an exponent spelling is a number the reader cannot read, so it never agrees, whatever the mode', () => {
    for (const fx of Object.values(NEW_FIXTURES)) {
      for (const a of ['13/2', '7/2', '3 1/2', '7%', '0x6', '1e1', '37/2', '٣٧/٢', '٧٪', '7 %', '0X6', '1E1', '1e+1', '-1e1', '10/1', '+10/1', '0x0A']) {
        assert.equal(chartAnswerAgrees(fig(fx), a), false, a);
        assert.equal(chartAnswerAgrees(fig(fx), `x = ${a}`), false, `x = ${a}`);
      }
    }
  });
  it('a key spelled ambiguously never agrees: a list «5, 10», the Arabic comma, a thousands comma, two separators, a sign, two numbers', () => {
    for (const fx of Object.values(NEW_FIXTURES)) {
      for (const a of ['5, 10', '5 ,10', '5،10', '٥، ١٠', '1,000', '1,500', '12,345', '12,5,3', '1.2.3', '-5', '−5', '+-3', '5 10', '٥ ١٠', '10 .5', '10. 5', '--4', '5-', '1 000']) {
        assert.equal(chartAnswerAgrees(fig(fx), a), false, `${a}`);
        assert.equal(chartAnswerAgrees(fig(fx), `x = ${a}`), false, `x = ${a}`);
      }
    }
  });
  it('a decimal spelled with a comma or «٫» is judged for every new mode: a wrong one never keeps the drawing', () => {
    for (const fx of Object.values(NEW_FIXTURES)) {
      for (const a of ['999,5', '٩٩٩٫٥', '0,25', '٠٫٢٥', '.5', '٫٥']) assert.equal(chartAnswerAgrees(fig(fx), a), false, `${a}`);
    }
    assert.equal(chartAnswerAgrees(fig(LINE_TEMP), '10,0'), true);
    assert.equal(chartAnswerAgrees(fig(LINE_TEMP), '١٠٫٠'), true);
  });
  it('a plain 0 agrees only where the data determines it', () => {
    assert.equal(chartAnswerAgrees(fig(TALLY_SPARSE), '0'), true, 'an empty row');
    assert.equal(chartAnswerAgrees(fig(TALLY_CARS), '0'), true, '5 is a full group with nothing left over');
    assert.equal(chartAnswerAgrees(fig(tallyOf(7, 12, 8)), '0'), false);
    assert.equal(chartAnswerAgrees(fig(LINE_FLAT_EDGE), '0'), true, 'a value is 0');
    assert.equal(chartAnswerAgrees(fig(LINE_TEMP), '0'), false);
    assert.equal(chartAnswerAgrees(fig(DBAR_TIGHT), '0'), true, 'a zero column');
    assert.equal(chartAnswerAgrees(fig(DBAR_SPORTS), '0'), false);
  });
  it('the modes are not interchangeable: a tally figure is not judged by a line figure’s list', () => {
    // 12 is a tally row but 12 is not determined by LINE_TEMP; 20 is a line value but not determined by TALLY_CARS.
    assert.equal(chartAnswerAgrees(fig(TALLY_CARS), '12'), true);
    assert.equal(chartAnswerAgrees(fig(LINE_TEMP), '12'), false);
    assert.equal(chartAnswerAgrees(fig(LINE_TEMP), '20'), true);
    assert.equal(chartAnswerAgrees(fig(TALLY_CARS), '20'), false);
  });
  it('chartLeaksAnswer is false for the new modes (a scale is printed, never a datum)', () => {
    for (const fx of Object.values(NEW_FIXTURES)) {
      for (const k of ['10', '5', '20', '27', '0', 'x = 10', 'ستة', '']) {
        assert.equal(chartLeaksAnswer(fig(fx), k), false);
        assert.equal(figureLeaksAnswer(fig(fx), k), false);
      }
    }
  });
  it('200 random figures per mode: every determined quantity agrees and a number beyond all of them does not', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const g of [randomTally(seed), randomLine(seed), randomDbar(seed)]) {
        const gd = new Set(determinedOf(g));
        for (const n of gd) assert.equal(figureAnswerAgrees(g, String(n)), true, `${JSON.stringify(g)} ${n}`);
        assert.equal(figureAnswerAgrees(g, String(Math.max(...gd) + 1)), false, JSON.stringify(g));
        assert.equal(figureAnswerAgrees(g, String(Math.max(...gd) + 0.5)), false, JSON.stringify(g));
      }
    }
  });
});

/* ---------- slice 4b: pie, histogram, box ---------- */

const pieOf = (unit: 'percent' | 'degree', ...values: number[]) => ({ kind: 'chart', mode: 'pie', unit, items: values.map((value, i) => ({ name: NAMES[i]!, value })) });
const histOf = (step: number, from: number, width: number, ...counts: number[]) => ({ kind: 'chart', mode: 'histogram', step, from, width, counts });
const boxOf = (axis: [number, number, number], marks: [number, number, number, number, number]) => ({
  kind: 'chart', mode: 'box', from: axis[0], to: axis[1], tick: axis[2], min: marks[0], q1: marks[1], median: marks[2], q3: marks[3], max: marks[4],
});
const pie = (patch: object = {}) => ({ ...clone(PIE_SPORTS), ...patch });
const hist = (patch: object = {}) => ({ ...clone(HIST_HEIGHTS), ...patch });
const box = (patch: object = {}) => ({ ...clone(BOX_MARKS), ...patch });
const without = (f: object, key: string) => { const o = clone(f) as Record<string, unknown>; delete o[key]; return o; };

describe('resolveChart: pie charts', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => {
    assert.equal(rs(f), null, JSON.stringify(f));
    assert.equal(resolveChart(f), null, JSON.stringify(f));
  });
  it('takes the edges: 2 and 6 sectors, 1 and 99 percent, 5 and 355 degrees, either end as the unknown, a total of 1 and of 1000, no unknown', () => {
    assert.ok(rs(pieOf('percent', 99, 1)));
    assert.ok(rs(pieOf('percent', 1, 99)));
    assert.ok(rs(pieOf('percent', 50, 50)));
    assert.ok(rs(pieOf('percent', 1, 1, 1, 1, 1, 95)));
    assert.ok(rs(pieOf('percent', 17, 17, 17, 17, 16, 16)));
    assert.ok(rs(pieOf('degree', 5, 355)));
    assert.ok(rs(pieOf('degree', 355, 5)));
    assert.ok(rs(pieOf('degree', 5, 5, 5, 5, 5, 335)));
    assert.ok(rs(pieOf('degree', 60, 60, 60, 60, 60, 60)));
    assert.ok(rs({ ...pieOf('percent', 40, 60), unknown: 0 }));
    assert.ok(rs({ ...pieOf('percent', 40, 60), unknown: 1 }));
    assert.ok(rs({ ...pieOf('percent', 10, 10, 10, 10, 10, 50), unknown: 5 }));
    assert.ok(rs({ ...pieOf('percent', 40, 60), total: 1 }));
    assert.ok(rs({ ...pieOf('percent', 40, 60), total: 1000, unknown: 0 }));
    assert.ok(rs({ ...pieOf('percent', 40, 60), items: [{ name: 'abcdefghij', value: 40 }, { name: 'قطط صغيرة', value: 60 }] }));
    for (const f of [PIE_SPORTS, PIE_DEGREES, PIE_TWO]) assert.deepEqual(rs(f), f);
  });
  it('the largest legal pie (six sectors of ten letters, degrees, an unknown, a total of 1000) stays under maxBytes', () => {
    const names = ['سيارات حمر', 'دراجات هو', 'قطط صغيرة', 'كلاب كبير', 'طيور ملون', 'أسماك الز'];
    const f = { kind: 'chart', mode: 'pie', unit: 'degree', items: names.map((name, i) => ({ name, value: i < 5 ? 5 : 335 })), unknown: 5, total: 1000 };
    assert.ok(rs(f));
    assert.ok(JSON.stringify(f).length < FIGURE_LIMITS.maxBytes, String(JSON.stringify(f).length));
  });
  bad('1 sector', pieOf('percent', 100));
  bad('1 sector of 360 degrees', pieOf('degree', 360));
  bad('7 sectors', pieOf('percent', 20, 20, 20, 10, 10, 10, 10));
  bad('no sectors', pie({ items: [] }));
  bad('percent summing to 99', pieOf('percent', 49, 50));
  bad('percent summing to 101', pieOf('percent', 51, 50));
  bad('percent summing to 100 with a zero sector', pieOf('percent', 100, 0));
  bad('percent summing to 100 with a 100 sector', pieOf('percent', 100, 0, 0));
  bad('percent with a negative sector', pieOf('percent', 110, -10));
  bad('percent that sums to 360', pieOf('percent', 180, 180));
  bad('degrees not a multiple of 5', pieOf('degree', 101, 259));
  bad('degrees with one sector off the multiple', pieOf('degree', 120, 121, 119));
  bad('degrees summing to 355', pieOf('degree', 175, 180));
  bad('degrees summing to 365', pieOf('degree', 185, 180));
  bad('degrees that sum to 100', pieOf('degree', 50, 50));
  bad('degrees of 0', pieOf('degree', 0, 360));
  bad('degrees of 360', pieOf('degree', 360, 0));
  bad('a sector of 100 percent (and one of 0)', pieOf('percent', 0, 100));
  for (const unit of ['Percent', 'degrees', 'deg', 'radian', '%', '', 100, null, undefined, true, ['percent'], {}]) bad(`unit ${JSON.stringify(unit)}`, pie({ unit }));
  for (const v of JUNK) bad(`value ${String(v)}`, pie({ items: [{ name: 'أ', value: 40 }, { name: 'ب', value: v }] }));
  // The unknown: one index.
  for (const u of [-1, 4, 5, 100, 1.5, NaN, Infinity, -0, '1', '', null, true, false, [1], [0, 1], {}, { 0: 1 }]) bad(`unknown ${JSON.stringify(u)}`, pie({ unknown: u }));
  bad('two unknowns (an array of indices)', pie({ unknown: [0, 1] }));
  bad('two unknowns (a second key)', pie({ unknown: 1, unknown2: 2 }));
  bad('an unknown named by its sector name', pie({ unknown: 'سباحة' }));
  // The total: an integer.
  for (const t of [0, -1, 1001, 1e9, 1.5, NaN, Infinity, -0, '72', '', null, true, [72], {}]) bad(`total ${JSON.stringify(t)}`, pie({ total: t }));
  // Names.
  bad('an 11-letter name', pie({ items: [{ name: 'abcdefghijk', value: 40 }, { name: 'ب', value: 60 }] }));
  bad('an 11-letter Arabic name', pie({ items: [{ name: 'سيارات حمرا', value: 40 }, { name: 'ب', value: 60 }] }));
  for (const name of ['س٣', 'a1', '3', '٣', 'a+b', 'a-b', 'a=b', 'a.b', 'a,b', 'a!', 'a؟', 'a%', 'a​b', 'a\tb', '²', '½', ' ab', 'ab ', 'a  b', '', ' ', 'x', 'box x', 'سَ', 'ـا']) {
    bad(`the name ${JSON.stringify(name)}`, pie({ items: [{ name: 'أ', value: 40 }, { name, value: 60 }] }));
  }
  for (const name of [3, null, undefined, true, ['a'], { s: 'a' }]) bad(`a name that is ${JSON.stringify(name)}`, pie({ items: [{ name: 'أ', value: 40 }, { name, value: 60 }] }));
  bad('a duplicate name', pie({ items: [{ name: 'قطط', value: 40 }, { name: 'قطط', value: 60 }] }));
  // Payload shape.
  bad('no unit', without(PIE_SPORTS, 'unit'));
  bad('no items', without(PIE_SPORTS, 'items'));
  bad('items as an object of two', pie({ items: { 0: { name: 'أ', value: 40 }, 1: { name: 'ب', value: 60 }, length: 2 } }));
  bad('items as a string', pie({ items: 'ab' }));
  bad('a null item', pie({ items: [{ name: 'أ', value: 40 }, null] }));
  bad('an array as an item', pie({ items: [{ name: 'أ', value: 40 }, ['ب', 60]] }));
  bad('a sparse items array', pie({ items: [{ name: 'أ', value: 40 }, , { name: 'ب', value: 60 }] }));
  bad('an item with no value', pie({ items: [{ name: 'أ', value: 40 }, { name: 'ب' }] }));
  bad('an item with no name', pie({ items: [{ name: 'أ', value: 40 }, { value: 60 }] }));
  bad('an item with `n`', pie({ items: [{ name: 'أ', value: 40 }, { name: 'ب', value: 60, n: 3 }] }));
  bad('an item with a label that would print a value', pie({ items: [{ name: 'أ', value: 40 }, { name: 'ب', value: 60, label: '60' }] }));
  bad('an item with its own `unknown`', pie({ items: [{ name: 'أ', value: 40 }, { name: 'ب', value: 60, unknown: true }] }));
  bad('an extra top-level key', pie({ colour: 'red' }));
  bad('a `step`', pie({ step: 5 }));
  bad('`labels`', pie({ labels: 'none' }));
  bad('a `title`', pie({ title: 'sports' }));
  bad('an own __proto__ key at the top', JSON.parse('{"kind":"chart","mode":"pie","unit":"percent","items":[{"name":"أ","value":40},{"name":"ب","value":60}],"__proto__":{"x":1}}'));
  bad('an own __proto__ key in an item', JSON.parse('{"kind":"chart","mode":"pie","unit":"percent","items":[{"name":"أ","value":40,"__proto__":{"x":1}},{"name":"ب","value":60}]}'));
  bad('a body over maxBytes', pie({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  it('the output is rebuilt: items are fresh and nothing else survives', () => {
    const input = clone(PIE_DEGREES);
    const out = fig(input) as Extract<ChartFigure, { mode: 'pie' }>;
    const before = JSON.stringify(out);
    input.items[0]!.name = 'changed';
    input.items.push({ name: 'extra', value: 5 });
    input['unknown'] = 0;
    assert.equal(JSON.stringify(out), before);
    assert.notEqual(out.items, input.items);
    assert.deepEqual(Object.keys(out).sort(), ['items', 'kind', 'mode', 'total', 'unit', 'unknown']);
    assert.deepEqual(Object.keys(out.items[0]!).sort(), ['name', 'value']);
    assert.deepEqual(Object.keys(fig(PIE_TWO)).sort(), ['items', 'kind', 'mode', 'unit']);
  });
});

describe('resolveChart: histograms', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => {
    assert.equal(rs(f), null, JSON.stringify(f));
    assert.equal(resolveChart(f), null, JSON.stringify(f));
  });
  it('takes the edges: 2 and 8 classes, a width of 1 and of 100, from 0 and 900, the last class ending at 999, every step, nine steps', () => {
    assert.ok(rs(histOf(1, 0, 1, 1, 0)));
    assert.ok(rs(histOf(5, 0, 100, 5, 10, 0, 0, 0, 0, 0, 5)), '8 classes of 100 from 0: 800');
    assert.ok(rs(histOf(10, 900, 50, 90, 10)), 'from 900, 2 classes of 50: ends at 999');
    assert.ok(rs(histOf(5, 900, 20, 5, 10, 5, 10, 5)), 'from + classes × width = 1000 exactly');
    assert.ok(rs(histOf(10, 800, 25, 10, 20, 30, 40, 50, 60, 70, 90)), '8 classes of 25 from 800: ends at 999');
    assert.ok(rs(histOf(2, 0, 1, 18, 0)), 'nine steps of two');
    assert.ok(rs(histOf(10, 0, 10, 0, 90)), 'nine steps of ten');
    for (const step of FIGURE_LIMITS.chartSteps) assert.ok(rs(histOf(step, 0, 10, 0, step)), String(step));
    for (const f of [HIST_HEIGHTS, HIST_EDGE]) assert.deepEqual(rs(f), f);
  });
  it('the largest legal histogram stays under maxBytes', () => {
    const f = histOf(10, 900, 12, 90, 80, 70, 60, 50, 40, 30, 20);
    assert.ok(rs(f));
    assert.ok(JSON.stringify(f).length < FIGURE_LIMITS.maxBytes);
  });
  bad('1 class', histOf(5, 0, 10, 5));
  bad('9 classes', histOf(5, 0, 10, 5, 10, 5, 10, 5, 10, 5, 10, 5));
  bad('no classes', hist({ counts: [] }));
  for (const w of [0, 101, 1.5, -1, NaN, Infinity, -0, '10', null, undefined, true, [], {}]) bad(`width ${String(w)}`, hist({ width: w }));
  for (const from of [-1, 901, 1000, 1.5, NaN, Infinity, -0, '140', null, undefined, true, [], {}]) bad(`from ${String(from)}`, hist({ from }));
  bad('from + classes × width = 1005 (from 900, 5 classes of 21)', histOf(5, 900, 21, 5, 10, 5, 10, 5));
  bad('from + classes × width = 1001', histOf(5, 801, 25, 5, 10, 5, 10, 5, 10, 5, 10));
  bad('from + classes × width = 1004', histOf(5, 900, 13, 5, 10, 5, 10, 5, 10, 5, 10));
  bad('from + classes × width far over', histOf(5, 900, 100, 5, 10));
  for (const step of [0, 3, 4, 7, 15, 30, 100, -1, 2.5, NaN, Infinity, '5', null, undefined, true, -0]) bad(`step ${String(step)}`, hist({ step }));
  bad('a count off the step', histOf(5, 140, 10, 5, 12, 30));
  bad('a count off the step of 2', histOf(2, 0, 10, 2, 3, 4));
  bad('all zero', histOf(5, 140, 10, 0, 0, 0));
  bad('10 steps (the axis would need an eleventh gridline)', histOf(5, 0, 10, 0, 50));
  bad('10 steps of one', histOf(1, 0, 10, 0, 10));
  bad('11 steps', histOf(1, 0, 10, 11, 0));
  bad('a count of 101', histOf(1, 0, 10, 101, 0));
  bad('a negative count', histOf(1, 0, 10, -1, 5));
  for (const v of JUNK) bad(`count ${String(v)}`, hist({ counts: [5, v, 10] }));
  bad('counts as an object of two', hist({ counts: { 0: 5, 1: 10, length: 2 } }));
  bad('counts as a string', hist({ counts: '5,10' }));
  bad('counts as a sparse array', hist({ counts: [5, , 10] }));
  bad('counts holding a nested array', hist({ counts: [5, [10], 10] }));
  bad('no counts', without(HIST_HEIGHTS, 'counts'));
  bad('no width', without(HIST_HEIGHTS, 'width'));
  bad('no from', without(HIST_HEIGHTS, 'from'));
  bad('no step', without(HIST_HEIGHTS, 'step'));
  bad('an extra top-level key', hist({ colour: 'red' }));
  bad('`items`', hist({ items: [{ name: 'a', value: 5 }] }));
  bad('`labels` that would print the counts', hist({ labels: 'counts' }));
  bad('a `to`', hist({ to: 190 }));
  bad('an own __proto__ key', JSON.parse('{"kind":"chart","mode":"histogram","step":5,"from":140,"width":10,"counts":[5,15,30],"__proto__":{"x":1}}'));
  bad('a body over maxBytes', hist({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  it('the output is rebuilt: counts are a fresh array and nothing else survives', () => {
    const input = clone(HIST_HEIGHTS);
    const out = fig(input) as Extract<ChartFigure, { mode: 'histogram' }>;
    const before = JSON.stringify(out);
    input.counts[0] = 99;
    input.counts.push(5);
    assert.equal(JSON.stringify(out), before);
    assert.notEqual(out.counts, input.counts);
    assert.deepEqual(Object.keys(out).sort(), ['counts', 'from', 'kind', 'mode', 'step', 'width']);
  });
});

describe('resolveChart: box plots', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => {
    assert.equal(rs(f), null, JSON.stringify(f));
    assert.equal(resolveChart(f), null, JSON.stringify(f));
  });
  it('takes the edges: every tick, 12 intervals, an axis 0..200, marks that coincide, marks at both ends of the axis', () => {
    for (const tick of FIGURE_LIMITS.chartBoxTicks) assert.ok(rs(boxOf([0, tick * 4, tick], [0, tick, 2 * tick, 3 * tick, 4 * tick])), String(tick));
    assert.ok(rs(boxOf([0, 12, 1], [0, 3, 6, 9, 12])), '12 intervals of 1');
    assert.ok(rs(boxOf([0, 120, 10], [10, 30, 50, 90, 110])), '12 intervals of 10');
    assert.ok(rs(boxOf([100, 160, 5], [100, 110, 125, 150, 160])), '12 intervals of 5 at 100..160');
    assert.ok(rs(boxOf([80, 200, 10], [80, 90, 100, 110, 200])), 'the axis ends at 200');
    assert.ok(rs(boxOf([0, 10, 10], [0, 0, 0, 0, 10])), 'min = q1 = median = q3');
    assert.ok(rs(boxOf([0, 10, 10], [0, 10, 10, 10, 10])), 'q1 = median = q3 = max');
    assert.ok(rs(boxOf([0, 10, 1], [4, 4, 4, 5, 5])), 'a box of nothing: q1 = median');
    for (const f of [BOX_MARKS, BOX_NARROW]) assert.deepEqual(rs(f), f);
  });
  it('the box plot stays under maxBytes', () => {
    assert.ok(JSON.stringify(boxOf([100, 200, 10], [100, 110, 150, 190, 200])).length < FIGURE_LIMITS.maxBytes);
  });
  bad('min above q1', boxOf([0, 50, 5], [20, 15, 25, 35, 45]));
  bad('q1 above the median', boxOf([0, 50, 5], [5, 30, 25, 35, 45]));
  bad('the median above q3', boxOf([0, 50, 5], [5, 15, 40, 35, 45]));
  bad('q3 above max', boxOf([0, 50, 5], [5, 15, 25, 50, 45]));
  bad('min above max', boxOf([0, 50, 5], [45, 45, 45, 45, 5]));
  bad('min equal to max', boxOf([0, 50, 5], [25, 25, 25, 25, 25]));
  bad('min equal to max at the axis edge', boxOf([0, 10, 5], [0, 0, 0, 0, 0]));
  bad('a mark below the axis', boxOf([10, 50, 5], [5, 15, 25, 35, 45]));
  bad('a mark above the axis', boxOf([0, 40, 5], [5, 15, 25, 35, 45]));
  bad('max one tick above the axis', boxOf([0, 50, 5], [5, 15, 25, 35, 55]));
  bad('a mark off the tick', boxOf([0, 50, 5], [5, 15, 27, 35, 45]));
  bad('min off the tick', boxOf([0, 50, 5], [6, 15, 25, 35, 45]));
  bad('max off the tick', boxOf([0, 50, 5], [5, 15, 25, 35, 46]));
  bad('a half mark', boxOf([0, 50, 1], [5, 15, 25.5, 35, 45]));
  for (const tick of [0, 3, 4, 6, 7, 8, 9, 11, 15, 20, 25, 50, -1, 2.5, NaN, Infinity, -0, '5', null, undefined, true, [], {}]) bad(`tick ${String(tick)}`, box({ tick }));
  bad('13 intervals of 1', boxOf([0, 13, 1], [0, 3, 6, 9, 13]));
  bad('13 intervals of 10', boxOf([0, 130, 10], [0, 30, 60, 90, 130]));
  bad('20 intervals of 5', boxOf([0, 100, 5], [0, 25, 50, 75, 100]));
  bad('an axis from 3 with a tick of 5 (the ticks would miss the marks)', boxOf([3, 53, 5], [5, 15, 25, 35, 45]));
  bad('an axis whose end is not on the tick', boxOf([0, 52, 5], [5, 15, 25, 35, 45]));
  bad('from equal to to', boxOf([10, 10, 5], [10, 10, 10, 10, 10]));
  bad('from above to', boxOf([50, 0, 5], [5, 15, 25, 35, 45]));
  bad('an axis ending past 200', boxOf([150, 210, 10], [150, 160, 170, 180, 210]));
  bad('a negative axis start', boxOf([-10, 40, 5], [0, 10, 20, 30, 40]));
  for (const k of ['from', 'to', 'min', 'q1', 'median', 'q3', 'max']) {
    for (const v of [-1, 201, 1.5, NaN, Infinity, -0, '5', null, undefined, true, [], {}]) bad(`${k} ${String(v)}`, box({ [k]: v }));
    bad(`no ${k}`, without(BOX_MARKS, k));
  }
  bad('no tick', without(BOX_MARKS, 'tick'));
  bad('an extra top-level key', box({ colour: 'red' }));
  bad('`outliers`', box({ outliers: [60] }));
  bad('`mean`', box({ mean: 25 }));
  bad('`labels` that would print the marks', box({ labels: 'marks' }));
  bad('`step`', box({ step: 5 }));
  bad('`items`', box({ items: [] }));
  bad('an own __proto__ key', JSON.parse('{"kind":"chart","mode":"box","from":0,"to":50,"tick":5,"min":5,"q1":15,"median":25,"q3":35,"max":45,"__proto__":{"x":1}}'));
  bad('a body over maxBytes', box({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  it('the output is rebuilt: a fresh object with exactly the ten keys', () => {
    const input = clone(BOX_MARKS);
    const out = fig(input) as Extract<ChartFigure, { mode: 'box' }>;
    const before = JSON.stringify(out);
    input['min'] = 10;
    input['kind'] = 'other';
    assert.equal(JSON.stringify(out), before);
    assert.deepEqual(Object.keys(out).sort(), ['from', 'kind', 'max', 'median', 'min', 'mode', 'q1', 'q3', 'tick', 'to']);
  });
});

/** What each new mode determines, computed here independently of `chart.ts`. */
const pieShown = (f: { items: { value: number }[]; unknown?: number }): number[] => f.items.filter((_, i) => i !== f.unknown).map(i => i.value);
function determinedPie(f: { unit: 'percent' | 'degree'; items: { value: number }[]; unknown?: number; total?: number }): number[] {
  const whole = f.unit === 'percent' ? 100 : 360;
  const shown = pieShown(f);
  const out = [...shown, f.items.length, ...pairsOf(shown)];
  if (f.unknown !== undefined) out.push(whole - shown.reduce((a, b) => a + b, 0));
  if (f.total !== undefined) for (const i of f.items) if ((i.value * f.total) % whole === 0) out.push((i.value * f.total) / whole);
  return out;
}
function determinedHist(f: { from: number; width: number; counts: number[] }): number[] {
  const c = f.counts;
  const run: number[] = [];
  for (let i = 0; i < c.length; i++) run.push(c.slice(0, i + 1).reduce((a, b) => a + b, 0), c.slice(i).reduce((a, b) => a + b, 0));
  return [...c, c.reduce((a, b) => a + b, 0), Math.max(...c), Math.min(...c), Math.max(...c) - Math.min(...c), c.length, f.width, ...run, ...pairsOf(c)];
}
function determinedBox(f: { from: number; to: number; tick: number; min: number; q1: number; median: number; q3: number; max: number }): number[] {
  const m = [f.min, f.q1, f.median, f.q3, f.max];
  return [...m, f.max - f.min, f.q3 - f.q1, f.median - f.min, f.max - f.median, f.q1 - f.min, f.max - f.q3, (f.to - f.from) / f.tick + 1, ...pairsOf(m)];
}
const MORE_FIXTURES = { PIE_SPORTS, PIE_DEGREES, PIE_TWO, HIST_HEIGHTS, HIST_EDGE, BOX_MARKS, BOX_NARROW };
const determinedMore = (f: ChartFigure): number[] => (f.mode === 'pie' ? determinedPie(f) : f.mode === 'histogram' ? determinedHist(f) : f.mode === 'box' ? determinedBox(f) : []);

describe('chartAnswerAgrees: pie, histogram and box', () => {
  it('every determined quantity of every fixture agrees, in Latin and Arabic digits, after «x =», padded', () => {
    for (const fx of Object.values(MORE_FIXTURES)) {
      const f = fig(fx);
      for (const n of new Set(determinedMore(f))) {
        for (const a of [String(n), latinToArabic(String(n)), `x = ${n}`, ` ${n} `, `${n}.0`]) assert.equal(figureAnswerAgrees(f, a), true, `${f.mode} ${a}`);
      }
    }
  });
  it('a near-miss fails: for every determined quantity v, v + 1 (and v ± 0.5) is judged false unless the figure determines it too', () => {
    for (const fx of Object.values(MORE_FIXTURES)) {
      const f = fig(fx);
      const set = new Set(determinedMore(f));
      let tried = 0;
      for (const v of set) {
        for (const near of [v + 1, v + 0.5, v - 0.5]) {
          if (set.has(near) || near < 0) continue;
          assert.equal(figureAnswerAgrees(f, String(near)), false, `${f.mode} ${near}`);
          tried++;
        }
      }
      assert.ok(tried > 5, f.mode);
    }
  });
  it('pie: PIE_SPORTS (40, 25, ?, 15 percent) agrees with the missing 20, the 4 sectors and the printed shares and their pairwise differences and sums; chosen wrong answers do not', () => {
    const f = fig(PIE_SPORTS);
    for (const a of ['20', '4', '40', '25', '15', '10', '15', '65', '55']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['5', '30', '35', '45', '60', '80', '100', '19', '21', '16', '24', '0', '2', '3', '6', '12.5', '2.5']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('pie: the unknown is whole minus the shown shares — in degrees the missing 60 (PIE_DEGREES), not 40 percent', () => {
    const f = fig(PIE_DEGREES);
    assert.equal(chartAnswerAgrees(f, '60'), true);
    assert.equal(chartAnswerAgrees(f, '5'), true, 'the number of sectors');
    for (const a of ['61', '59', '50', '55', '65', '70', '100', '360']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('pie with a total agrees with a count only when it is a whole number', () => {
    // 40 / 25 / 20 / 15 percent of 70 are 28, 17.5, 14 and 10.5.
    const f = fig({ ...clone(PIE_SPORTS), total: 70 });
    for (const a of ['28', '14']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['17.5', '10.5', '17', '18', '11']) assert.equal(chartAnswerAgrees(f, a), false, a);
    assert.equal(chartAnswerAgrees(f, '10.0'), true, '10 is a difference of two shares (25 - 15), not a count');
    // The same pie of 100 pupils: 40, 25, 20, 15 — the counts are the shares.
    const g = fig({ ...clone(PIE_SPORTS), total: 100 });
    assert.equal(chartAnswerAgrees(g, '20'), true);
    // PIE_DEGREES has a total of 72: counts 24, 18, 12, 9, 9.
    const d = fig(PIE_DEGREES);
    for (const a of ['24', '18', '12', '9']) assert.equal(chartAnswerAgrees(d, a), true, a);
    for (const a of ['23', '25', '17', '19', '13', '8', '10', '36']) assert.equal(chartAnswerAgrees(d, a), false, a);
    assert.equal(chartAnswerAgrees(fig(PIE_SPORTS), '28'), false, 'without a total there is no count');
  });
  it('pie with no unknown: every sector is printed, the count of sectors agrees, and nothing is missing', () => {
    const f = fig(PIE_TWO); // 65 and 35
    for (const a of ['65', '35', '2', '30', '100']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['1', '3', '40', '60', '64', '36']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('histogram: HIST_HEIGHTS (5 15 30 20 10, width 10) agrees with each count, the total 80, extremes, the 5 classes, the width, the running sums and differences', () => {
    const f = fig(HIST_HEIGHTS);
    for (const a of ['5', '15', '30', '20', '10', '80', '25', '50', '70', '75', '60', '45', '35', '40']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['1', '2', '3', '4', '6', '7', '8', '9', '11', '12', '13', '14', '16', '17', '18', '19', '21', '22', '55', '65', '81', '79', '85', '90', '100']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('histogram: the step is a scale, not a quantity the figure determines, and a class bound is not either', () => {
    const f = fig(histOf(5, 140, 10, 10, 30, 20)); // counts 10 30 20 — 5 is no count, no difference, no sum
    assert.equal(chartAnswerAgrees(f, '5'), false);
    assert.equal(chartAnswerAgrees(f, '140'), false);
    assert.equal(chartAnswerAgrees(f, '149'), false);
    assert.equal(chartAnswerAgrees(f, '3'), true, 'the number of classes');
    assert.equal(chartAnswerAgrees(f, '10'), true, 'the class width, and a count');
  });
  it('histogram: a running sum from the first class up to i and from class i up agree', () => {
    const f = fig(histOf(10, 0, 5, 10, 20, 30, 40, 0)); // 10 20 30 40 0 — from the first: 10 30 60 100 100; from the last: 100 90 70 40 0
    for (const a of ['10', '30', '60', '100', '90', '70', '40', '0', '5']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['80', '110', '120', '15', '35']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('histogram: a key that is exactly one class label «lo–hi» agrees, whatever the dash, digits and spaces; any other range fails closed (final review I1)', () => {
    const f = fig(HIST_HEIGHTS); // from 140, width 10, five classes: 140–149 … 180–189
    for (let i = 0; i < 5; i++) {
      const lo = 140 + 10 * i, hi = lo + 9;
      for (const a of [`${lo}–${hi}`, `${lo}-${hi}`, `${lo} – ${hi}`, ` ${lo}-${hi} `, latinToArabic(`${lo}–${hi}`), latinToArabic(`${lo}-${hi}`), `x = ${lo}–${hi}`]) {
        assert.equal(chartAnswerAgrees(f, a), true, a);
        assert.equal(chartLeaksAnswer(f, a), false, `a class label is the reading, not a leak: ${a}`);
        assert.equal(figureAnswerAgrees(f, a), true, a);
      }
    }
    for (const a of ['141–150', '140–150', '140–148', '139–148', '150–149', '140–140', '135–144', '190–199', '130–139', '140–189', '140—149', '140−149', '140–149–159', '140–', '–149', '140–٢٠٠']) {
      assert.equal(chartAnswerAgrees(f, a), false, a);
    }
    assert.equal(chartAnswerAgrees(f, 'من 140 إلى 149'), true, 'a range in words is not judged and keeps the drawing, as before');
    // the same rule with a width that is not 10, and a class that starts at 0
    const g = fig(histOf(2, 0, 5, 4, 8, 6)); // 0–4, 5–9, 10–14
    for (const a of ['0–4', '5-9', '10–14']) assert.equal(chartAnswerAgrees(g, a), true, a);
    for (const a of ['0–5', '5–10', '15–19', '0–14', '1–4']) assert.equal(chartAnswerAgrees(g, a), false, a);
    // a width-1 class is one number: «7–7» is no label (the drawing prints «7»), and the bare number is judged as before
    const h = fig(histOf(1, 7, 1, 3, 5));
    assert.equal(chartAnswerAgrees(h, '7–7'), false);
  });
  it('other modes are unchanged by the class-label rule: a range-looking key still fails closed there', () => {
    for (const fx of [BOX_MARKS, PIE_SPORTS, LINE_TEMP, TALLY_CARS, DBAR_SPORTS]) assert.equal(chartAnswerAgrees(fig(fx), '5–9'), false, JSON.stringify(fx).slice(0, 30));
  });
  it('box: BOX_MARKS (5 15 25 35 45 on 0..50 by 5) agrees with the five marks, the range 40, the IQR 20, the half-spreads, the 11 ticks, the differences and sums', () => {
    const f = fig(BOX_MARKS);
    for (const a of ['5', '15', '25', '35', '45', '40', '20', '10', '30', '11', '50', '60', '70', '80']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['0', '1', '2', '3', '4', '6', '12', '13', '14', '16', '21', '22', '24', '26', '36', '46', '55', '90', '100']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('box: BOX_NARROW (21 25 25 26 31 on 20..32 by 1): the median-on-quartile gives a spread of 0, the axis has 13 ticks', () => {
    const f = fig(BOX_NARROW);
    for (const a of ['21', '25', '26', '31', '10', '1', '4', '0', '5', '6', '13']) assert.equal(chartAnswerAgrees(f, a), true, a);
    for (const a of ['2', '3', '7', '8', '9', '11', '12', '14', '15', '20', '22', '23', '24', '27', '28', '29', '30', '32', '100']) assert.equal(chartAnswerAgrees(f, a), false, a);
  });
  it('box: the number of axis ticks counts the labelled ticks, so a 12-interval axis has 13', () => {
    const f = fig(boxOf([0, 12, 1], [0, 3, 6, 9, 12]));
    assert.equal(chartAnswerAgrees(f, '13'), true);
    assert.equal(chartAnswerAgrees(f, '12'), true, 'the range, and the last mark');
    const g = fig(boxOf([0, 100, 10], [10, 30, 50, 70, 90]));
    assert.equal(chartAnswerAgrees(g, '11'), true);
    assert.equal(chartAnswerAgrees(g, '10'), true, 'a gap of two marks');
    assert.equal(chartAnswerAgrees(g, '110'), false);
  });
  it('words, two «=», and an empty key are not judged and keep the drawing', () => {
    for (const fx of Object.values(MORE_FIXTURES)) {
      for (const a of ['أربعة', 'six', 'ستة', '', 'a = 99 = 5', 'x = y = 999', '= = 4', '٣ و٤', 'one hundred', '12 apples', '≈ 4', '4 or 5']) assert.equal(figureAnswerAgrees(fig(fx), a), true, `${a}`);
    }
  });
  it('-0 and non-finite numbers never agree', () => {
    for (const fx of Object.values(MORE_FIXTURES)) {
      for (const a of ['-0', '−0', 'x = -0', '-0.0', '-٠٫٠', ' - 0 ', 'NaN', 'Infinity', '-Infinity', '∞', 'x = Infinity', '9'.repeat(400)]) assert.equal(figureAnswerAgrees(fig(fx), a), false, `${a.slice(0, 20)}`);
    }
  });
  it('a fraction, a percent, a hex or an exponent spelling, an ambiguous list or a signed number never agrees, whatever the mode', () => {
    for (const fx of Object.values(MORE_FIXTURES)) {
      for (const a of ['13/2', '7/2', '3 1/2', '7%', '40%', '٤٠٪', '0x6', '1e1', '37/2', '7 %', '0X6', '1E1', '5, 10', '5 ,10', '5،10', '٥، ١٠', '1,000', '12,5,3', '1.2.3', '-5', '−5', '+-3', '5 10', '10 .5', '--4', '5-', '1 000']) {
        assert.equal(chartAnswerAgrees(fig(fx), a), false, a);
        assert.equal(chartAnswerAgrees(fig(fx), `x = ${a}`), false, `x = ${a}`);
      }
    }
  });
  it('a decimal spelled with a comma or «٫» is judged: a wrong one never keeps the drawing', () => {
    for (const fx of Object.values(MORE_FIXTURES)) {
      for (const a of ['999,5', '٩٩٩٫٥', '0,25', '٠٫٢٥', '.5', '٫٥']) assert.equal(chartAnswerAgrees(fig(fx), a), false, a);
    }
    assert.equal(chartAnswerAgrees(fig(BOX_MARKS), '25,0'), true);
    assert.equal(chartAnswerAgrees(fig(BOX_MARKS), '٢٥٫٠'), true);
  });
  it('a plain 0 agrees only where the data determines it', () => {
    assert.equal(chartAnswerAgrees(fig(HIST_EDGE), '0'), true, 'an empty class');
    assert.equal(chartAnswerAgrees(fig(HIST_HEIGHTS), '0'), false);
    assert.equal(chartAnswerAgrees(fig(BOX_NARROW), '0'), true, 'q1 = median, so a difference is 0');
    assert.equal(chartAnswerAgrees(fig(BOX_MARKS), '0'), false);
    assert.equal(chartAnswerAgrees(fig(PIE_SPORTS), '0'), false);
  });
  it('the modes are not interchangeable: a box figure is not judged by a histogram’s list', () => {
    assert.equal(chartAnswerAgrees(fig(HIST_HEIGHTS), '30'), true);
    assert.equal(chartAnswerAgrees(fig(BOX_MARKS), '30'), true, 'a difference');
    assert.equal(chartAnswerAgrees(fig(HIST_HEIGHTS), '45'), true, 'a sum');
    assert.equal(chartAnswerAgrees(fig(PIE_SPORTS), '30'), false);
    assert.equal(chartAnswerAgrees(fig(HIST_HEIGHTS), '11'), false);
    assert.equal(chartAnswerAgrees(fig(BOX_MARKS), '11'), true);
  });
  it('200 random figures per mode: every determined quantity agrees and a number beyond all of them does not', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const g of [randomPie(seed), randomHist(seed), randomBox(seed)]) {
        const gd = new Set(determinedMore(g));
        for (const n of gd) assert.equal(figureAnswerAgrees(g, String(n)), true, `${JSON.stringify(g)} ${n}`);
        assert.equal(figureAnswerAgrees(g, String(Math.max(...gd) + 1)), false, JSON.stringify(g));
        assert.equal(figureAnswerAgrees(g, String(Math.max(...gd) + 0.5)), false, JSON.stringify(g));
      }
    }
  });
});

describe('chartLeaksAnswer: only a pie prints a datum, and a key equal to one of its printed shares is a leak', () => {
  it('PIE_SPORTS (40, 25, ?, 15): the printed shares leak, in any spelling the reader accepts', () => {
    const f = fig(PIE_SPORTS);
    for (const k of ['40', '25', '15', 'x = 40', '٤٠', ' 25 ', '15.0', '40,0', '٤٠٫٠', 'x = ٢٥']) {
      assert.equal(chartLeaksAnswer(f, k), true, k);
      assert.equal(figureLeaksAnswer(f, k), true, k);
    }
  });
  it('the unknown’s own value is not a leak and still agrees — the answer guard accepts it', () => {
    const f = fig(PIE_SPORTS);
    assert.equal(chartLeaksAnswer(f, '20'), false);
    assert.equal(figureLeaksAnswer(f, 'x = 20'), false);
    assert.equal(figureAnswerAgrees(f, '20'), true);
    const d = fig(PIE_DEGREES);
    assert.equal(chartLeaksAnswer(d, '60'), false);
    assert.equal(figureAnswerAgrees(d, '60'), true);
    for (const k of ['120', '90', '45']) assert.equal(chartLeaksAnswer(d, k), true, k);
  });
  it('anything else is not a leak: a count, a difference, the number of sectors, words, a percent-spelled key, -0, a fraction', () => {
    const f = fig(PIE_SPORTS);
    for (const k of ['4', '10', '55', '65', 'ستة', 'six', '', '40%', '٤٠٪', '40/1', '-0', '-40', '−40', 'NaN', 'Infinity', 'x = 4 or 40', '25 15', '1e1', '0x28', '4.0e1', '99', '0']) {
      assert.equal(chartLeaksAnswer(f, k), false, k);
    }
    const d = fig(PIE_DEGREES);
    for (const k of ['24', '18', '12', '9', '5', '72']) assert.equal(chartLeaksAnswer(d, k), false, k);
  });
  it('a pie whose unknown equals a printed share: the key is a leak and still agrees (so the drawing goes)', () => {
    const f = fig({ kind: 'chart', mode: 'pie', unit: 'percent', items: [{ name: 'أ', value: 40 }, { name: 'ب', value: 20 }, { name: 'ج', value: 20 }, { name: 'د', value: 20 }], unknown: 1 });
    assert.equal(chartAnswerAgrees(f, '20'), true);
    assert.equal(chartLeaksAnswer(f, '20'), true);
  });
  it('a pie with no unknown prints every share, so each is a leak', () => {
    const f = fig(PIE_TWO);
    for (const k of ['65', '35']) assert.equal(chartLeaksAnswer(f, k), true, k);
    for (const k of ['2', '30', '100', '0']) assert.equal(chartLeaksAnswer(f, k), false, k);
  });
  it('the other nine modes never leak (the comment holds: they print a scale, not a datum)', () => {
    for (const fx of Object.values(FIXTURES)) {
      const f = fig(fx);
      if (f.mode === 'pie') continue;
      for (const k of ['5', '10', '15', '25', '30', '35', '40', '45', '0', '20', 'x = 10', 'ستة', '']) {
        assert.equal(chartLeaksAnswer(f, k), false, `${f.mode} ${k}`);
        assert.equal(figureLeaksAnswer(f, k), false, `${f.mode} ${k}`);
      }
    }
    for (let seed = 1; seed <= 100; seed++) for (const g of [randomHist(seed), randomBox(seed)]) for (const k of ['5', '10', '50', '0']) assert.equal(chartLeaksAnswer(g, k), false, JSON.stringify(g));
  });
  it('200 random pies: a key leaks exactly when it equals a printed share', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = randomPie(seed);
      const shown = new Set(pieShown(g));
      for (const v of new Set([...shown, ...g.items.map(i => i.value), 1, 2, 3, 7, 33, 100, 355, 0])) {
        assert.equal(chartLeaksAnswer(g, String(v)), shown.has(v), `${JSON.stringify(g)} ${v}`);
      }
    }
  });
});
