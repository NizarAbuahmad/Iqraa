import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BAR_FRUIT, BAR_SPARSE, DOT_QUIZ, DOT_SPARSE, PICTO_PETS, PICTO_TWO, STEM_AGES, STEM_EMPTY_ROW, randomBar, randomDot, randomPicto, randomStem } from './chartGen.ts';
import {
  FIGURE_LIMITS, chartAnswerAgrees, chartLeaksAnswer, figureAnswerAgrees, figureLeaksAnswer, resolveChart, resolveFigure,
  type ChartFigure,
} from '../index.ts';

// Fixtures later tasks import.
export { BAR_FRUIT, BAR_SPARSE, DOT_QUIZ, DOT_SPARSE, PICTO_PETS, PICTO_TWO, STEM_AGES, STEM_EMPTY_ROW };

const FIXTURES = { BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO, DOT_QUIZ, DOT_SPARSE, STEM_AGES, STEM_EMPTY_ROW };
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
      for (const f of [randomBar(seed), randomPicto(seed), randomDot(seed), randomStem(seed)]) {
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
    for (const f of [p, b, d, s8, s10]) {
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

  // Modes outside the four are refused.
  for (const mode of ['pie', 'line', 'Bar', 'histogram', 'stem', 'Dot', 'stem_leaf', '', 5, null, undefined]) bad(`mode ${JSON.stringify(mode)}`, bar({ mode }));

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
    assert.equal(chartAnswerAgrees({ kind: 'chart', mode: 'pie', slices: [1, 2] } as unknown as ChartFigure, '1'), false);
    assert.equal(chartAnswerAgrees({ kind: 'chart', mode: 'histogram', rows: [] } as unknown as ChartFigure, 'ستة'), false);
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

describe('chartLeaksAnswer: a chart prints a scale and never a datum as a label, so no key is a leak', () => {
  it('is false for every fixture, every key, and 300 random figures', () => {
    const keys = ['6', '10', '4', '24', '8', '3', '2', '0', '٦', 'x = 6', 'ستة', '', '23.5', '7.5'];
    for (const f of [...Object.values(FIXTURES).map(fig), ...Array.from({ length: 150 }, (_, i) => randomBar(i + 1)), ...Array.from({ length: 150 }, (_, i) => randomPicto(i + 1)), ...Array.from({ length: 150 }, (_, i) => randomDot(i + 1)), ...Array.from({ length: 150 }, (_, i) => randomStem(i + 1))]) {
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
