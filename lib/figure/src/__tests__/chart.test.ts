import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO, randomBar, randomPicto } from './chartGen.ts';
import {
  FIGURE_LIMITS, chartAnswerAgrees, chartLeaksAnswer, figureAnswerAgrees, figureLeaksAnswer, resolveChart, resolveFigure,
  type ChartFigure,
} from '../index.ts';

// Fixtures later tasks import.
export { BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO };

const FIXTURES = { BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO };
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
      for (const f of [randomBar(seed), randomPicto(seed)]) {
        assert.deepEqual(rs(f), f, JSON.stringify(f));
        assert.deepStrictEqual(rs(JSON.parse(JSON.stringify(rs(f)))), rs(f));
      }
    }
  });
  it('the output is a fresh object: changing the input afterwards does not change it', () => {
    for (const fx of Object.values(FIXTURES)) {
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
    for (const f of [p, b]) {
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

  // The modes this task does not draw yet are refused rather than half-handled.
  bad('mode dot', { kind: 'chart', mode: 'dot', from: 0, to: 3, counts: [1, 2, 0, 1] });
  bad('mode stem-leaf', { kind: 'chart', mode: 'stem-leaf', rows: [{ stem: 1, leaves: [2] }, { stem: 2, leaves: [3] }] });
  for (const mode of ['pie', 'line', 'Bar', '', 5, null, undefined]) bad(`mode ${JSON.stringify(mode)}`, bar({ mode }));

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
    assert.equal(chartAnswerAgrees({ kind: 'chart', mode: 'dot', from: 0, to: 2, counts: [1, 0, 1] } as unknown as ChartFigure, '1'), false);
    assert.equal(chartAnswerAgrees({ kind: 'chart', mode: 'stem-leaf', rows: [] } as unknown as ChartFigure, 'ستة'), false);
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
    }
  });
});

describe('chartLeaksAnswer: a chart prints a scale and never a datum as a label, so no key is a leak', () => {
  it('is false for every fixture, every key, and 300 random figures', () => {
    const keys = ['6', '10', '4', '24', '8', '3', '2', '0', '٦', 'x = 6', 'ستة', ''];
    for (const f of [...Object.values(FIXTURES).map(fig), ...Array.from({ length: 150 }, (_, i) => randomBar(i + 1)), ...Array.from({ length: 150 }, (_, i) => randomPicto(i + 1))]) {
      for (const k of keys) {
        assert.equal(chartLeaksAnswer(f, k), false, `${JSON.stringify(f)} ${k}`);
        assert.equal(figureLeaksAnswer(f, k), false, `${JSON.stringify(f)} ${k}`);
      }
    }
  });
});
