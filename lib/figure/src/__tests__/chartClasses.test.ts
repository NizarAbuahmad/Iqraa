import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chartAnswerAgrees, chartLeaksAnswer, resolveChart } from '../chart.ts';
import { resolveFigure } from '../gate.ts';
import { figureAltText } from '../alt.ts';
import { FIGURE_LIMITS as L } from '../limits.ts';
import type { ChartFigure } from '../types.ts';
import { BAR_FRUIT, BOX_MARKS, HIST_HEIGHTS, OGIVE_FLAT, OGIVE_LIVE, OGIVE_MARKS, PIE_SPORTS, randomOgive } from './chartGen.ts';

type Ogive = Extract<ChartFigure, { mode: 'ogive' }>;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const og = (over: Record<string, unknown> = {}) => ({ ...clone(OGIVE_MARKS), ...over });
const bad = (label: string, raw: unknown) => it(`refuses ${label}`, () => assert.equal(resolveChart(raw), null));

describe('ogive: the gate', () => {
  it('every fixture and 300 random figures resolve unchanged, as a fresh object, under maxBytes', () => {
    for (const raw of [OGIVE_MARKS, OGIVE_FLAT, ...Array.from({ length: 300 }, (_, s) => randomOgive(s))]) {
      const out = resolveFigure(clone(raw));
      assert.deepEqual(out, raw);
      assert.notEqual(out, raw);
      assert.ok(JSON.stringify(out).length <= L.maxBytes);
    }
  });
  it('the largest legal ogive is under maxBytes', () => {
    const big = { kind: 'chart', mode: 'ogive', step: 20, from: 900, width: 12, cum: [20, 40, 60, 80, 100, 120, 140, 180] };
    assert.deepEqual(resolveChart(big), big);
    assert.ok(JSON.stringify(big).length <= L.maxBytes);
  });
  bad('2 classes', og({ cum: [10, 40] }));
  bad('9 classes', og({ cum: [5, 5, 5, 5, 5, 5, 5, 5, 5] }));
  bad('a value that falls', og({ cum: [5, 15, 10, 30, 40] }));
  bad('a value off the step', og({ cum: [5, 10, 21, 30, 40] }));
  bad('all zero', og({ cum: [0, 0, 0] }));
  bad('a total of 10 steps', og({ cum: [5, 10, 20, 30, 50] }));
  bad('a value over 200', { kind: 'chart', mode: 'ogive', step: 50, from: 0, width: 10, cum: [50, 100, 250] });
  bad('width 0', og({ width: 0 }));
  bad('width 101', og({ width: 101 }));
  bad('from 901', og({ from: 901 }));
  bad('from + classes × width over 1000', og({ from: 900, width: 30 }));
  bad('-0 in cum', og({ cum: [-0, 10, 20, 30, 40] }));
  bad('-0 as from', og({ from: -0 }));
  bad('1.5 in cum', og({ cum: [5, 10, 20, 30, 40.5] }));
  bad('NaN', og({ cum: [5, 10, NaN, 30, 40] }));
  bad('a string number', og({ cum: [5, 10, '20', 30, 40] }));
  bad('a hole', og({ cum: [5, , 20, 30, 40] })); // eslint-disable-line no-sparse-arrays
  bad('cum as an object', og({ cum: { 0: 5, 1: 10, 2: 20, length: 3 } }));
  bad('an extra key', og({ labels: ['a'] }));
  bad('step 3', og({ step: 3 }));
  bad('an own __proto__', JSON.parse('{"kind":"chart","mode":"ogive","step":5,"from":20,"width":10,"cum":[5,10,20,30,40],"__proto__":{"x":1}}'));
});

describe('ogive: the answer guard (R-O: the total, a point at a printed boundary, one class)', () => {
  const f = resolveChart(OGIVE_MARKS) as Ogive; // cum 5, 10, 20, 30, 40; frequencies 5, 5, 10, 10, 10
  it('agrees with every point, the total and every class frequency', () => {
    for (const k of ['5', '10', '20', '30', '40', '٤٠', 'x = 30', '40.0']) assert.equal(chartAnswerAgrees(f, k), true, k);
  });
  it('refuses what the curve does not determine: an interpolated reading, a sum of non-neighbours, the width, the step, near misses', () => {
    // 25 (a median read between 20 and 30), 35 (30 + 5), 15 (5 + 10, two classes), 45 (the axis top), 41, 0 (no class is empty), the width 10 is also a point so is not tested here
    for (const k of ['25', '35', '15', '45', '41', '0', '22.5', '-0', '−0', 'Infinity', '20%', '13/2', '1e1', '0x14', '20–30']) assert.equal(chartAnswerAgrees(f, k), false, k);
  });
  it('a class frequency of 0 agrees only when a class is empty', () => {
    assert.equal(chartAnswerAgrees(resolveChart(OGIVE_FLAT) as Ogive, '0'), true);
  });
  it('words are not judged', () => assert.equal(chartAnswerAgrees(f, 'الوسيط تقريبًا خمسة وعشرون'), true));
  it('nothing printed is a datum: chartLeaksAnswer is false for every key', () => {
    for (const k of ['5', '20', '40', '50', '70']) assert.equal(chartLeaksAnswer(f, k), false, k);
  });
});

describe('ogive: alt text', () => {
  it('states the axis span and the scale, never a cumulative value, a frequency or the number of classes', () => {
    for (let s = 0; s < 200; s++) {
      const f = randomOgive(s);
      const end = f.from + f.cum.length * f.width;
      for (const lang of ['ar', 'en'] as const) {
        const alt = figureAltText(f, lang);
        const nums = (alt.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? []).map(Number).sort((a, b) => a - b);
        assert.deepEqual(nums, [f.from, end, f.step].sort((a, b) => a - b), `${lang} ${alt}`);
      }
      assert.match(figureAltText(f, 'ar'), /^منحنى تكراري تراكمي/);
      assert.match(figureAltText(f, 'en'), /^Cumulative frequency curve/);
    }
  });
});

import { DENSITY_TV, DENSITY_WIDE, randomDensity } from './chartGen.ts';
type Density = Extract<ChartFigure, { mode: 'density-histogram' }>;
const dh = (over: Record<string, unknown> = {}) => ({ ...clone(DENSITY_TV), ...over });

describe('density-histogram: the gate', () => {
  it('every fixture and 300 random figures resolve unchanged, under maxBytes', () => {
    for (const raw of [DENSITY_TV, DENSITY_WIDE, ...Array.from({ length: 300 }, (_, s) => randomDensity(s))]) {
      assert.deepEqual(resolveFigure(clone(raw)), raw);
      assert.ok(JSON.stringify(raw).length <= L.maxBytes);
    }
  });
  bad('equal widths (that is the histogram mode)', dh({ edges: [0, 10, 20, 30, 40] }));
  bad('a class 5 times another', dh({ edges: [0, 10, 20, 70, 80] }));
  bad('2 classes', dh({ edges: [0, 10, 30], densities: [2, 5] }));
  bad('7 classes', dh({ edges: [0, 1, 2, 4, 6, 8, 9, 10], densities: [1, 1, 1, 1, 1, 1, 1] }));
  bad('edges one short', dh({ edges: [0, 10, 20, 40] }));
  bad('edges not increasing', dh({ edges: [0, 20, 10, 40, 60] }));
  bad('a repeated edge', dh({ edges: [0, 10, 10, 40, 60] }));
  bad('an edge over 1000', dh({ edges: [960, 970, 980, 1000, 1020] }));
  bad('a fractional density (R-P: 6.5 × 2 = 13 is whole, and still refused: F2)', dh({ densities: [2, 6.5, 4, 1] }));
  bad('a density off the step', { ...clone(DENSITY_TV), step: 2, densities: [2, 5, 4, 2] });
  bad('all zero', dh({ densities: [0, 0, 0, 0] }));
  bad('10 steps', dh({ densities: [2, 10, 4, 1] }));
  bad('a total over 999', dh({ edges: [0, 100, 200, 400, 600], densities: [1, 2, 3, 1] }));
  bad('-0', dh({ densities: [2, -0, 4, 1] }));
  bad('a hole', dh({ densities: [2, , 4, 1] })); // eslint-disable-line no-sparse-arrays
  bad('edges as an object', dh({ edges: { 0: 0, 1: 10, length: 2 } }));
  bad('an extra key', dh({ frequencies: [20, 50, 80, 20] }));
  bad('an own __proto__', JSON.parse('{"kind":"chart","mode":"density-histogram","step":1,"edges":[0,10,20,40,60],"densities":[2,5,4,1],"__proto__":{}}'));
});

describe('density-histogram: the answer guard (R-P: a frequency, the total, the densest class)', () => {
  const f = resolveChart(DENSITY_TV) as Density; // frequencies 20, 50, 80, 20; total 170; densest 10–20
  it('agrees with each frequency, the total, and the densest class written as its two edges', () => {
    for (const k of ['20', '50', '80', '170', '١٧٠', '10–20', '10-20', '١٠–٢٠']) assert.equal(chartAnswerAgrees(f, k), true, k);
  });
  it('refuses a density read alone, another class label, a wrong range, a near miss', () => {
    for (const k of ['5', '2', '4', '1', '20–40', '0–10', '10–19', '10—20', '171', '100', '-0', '50%', '13/2']) assert.equal(chartAnswerAgrees(f, k), false, k);
  });
  it('with two tallest bars no label agrees', () => {
    const tie = resolveChart(dh({ densities: [5, 5, 4, 1] })) as Density;
    assert.equal(chartAnswerAgrees(tie, '0–10'), false);
    assert.equal(chartAnswerAgrees(tie, '10–20'), false);
  });
  it('nothing printed is a datum', () => { for (const k of ['10', '20', '60']) assert.equal(chartLeaksAnswer(f, k), false); });
});

describe('density-histogram: alt text', () => {
  it('states the axis span and the density scale, never a density, a frequency, an edge between or the number of classes', () => {
    for (let s = 0; s < 200; s++) {
      const f = randomDensity(s);
      for (const lang of ['ar', 'en'] as const) {
        const alt = figureAltText(f, lang);
        const nums = (alt.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? []).map(Number).sort((a, b) => a - b);
        assert.deepEqual(nums, [f.edges[0]!, f.edges[f.edges.length - 1]!, f.step].sort((a, b) => a - b), alt);
      }
      assert.match(figureAltText(f, 'ar'), /^مدرج تكراري بالكثافة التكرارية لفئات غير متساوية الطول/);
    }
  });
});

// ─── Final fix round, I4: a key that carries words must be judged by the number or the class label inside it ───────────────────────────
const toArabic = (s: string) => s.replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!);
const histOf = (step: number, from: number, width: number, ...counts: number[]) => ({ kind: 'chart', mode: 'histogram', step, from, width, counts });

describe('density-histogram: a class range wrapped in words is judged by the same label rule as a bare one (I4a)', () => {
  const f = resolveChart(DENSITY_TV) as Density; // edges 0 10 20 40 60; frequencies 20, 50, 80, 20; the densest class is 10–20
  it('the densest class, wrapped in words, still agrees (hyphen or en dash, Latin or Arabic-Indic digits, spaces optional, «from … to»)', () => {
    for (const k of ['الفئة 10-20', 'الفئة 10–20', '10-20 دقيقة', 'the class 10-20', 'class 10 – 20', 'class 10–20 (the densest)', 'from 10 to 20', 'From 10 to under 20', 'between 10 and 20',
      'من 10 إلى 20', 'من 10 إلى أقل من 20', 'بين 10 و 20', 'الفئة ١٠–٢٠', 'من ١٠ إلى ٢٠', 'x = 10–20 دقيقة', 'class 010-020']) {
      assert.equal(chartAnswerAgrees(f, k), true, k);
    }
  });
  it('a wrong or non-existent class wrapped in words does NOT agree', () => {
    for (const k of ['الفئة 20-40', '20-40 دقيقة', 'from 20 to 40', 'the class 20-40', 'من 20 إلى 40', 'between 20 and 40', 'الفئة 0-10', 'الفئة ٢٠–٤٠', 'the class 40–60',
      'class 0–20', 'class 10–40', 'class 5–15', 'class 10–30', 'from 0 to 60', 'from 10 to 25', 'class 10—20', 'class 10−20', 'the class 15-25', 'class 10-20 or 20-40', 'الفئة 10-20 أو 20-40']) {
      assert.equal(chartAnswerAgrees(f, k), false, k);
    }
  });
  it('bare spanning and non-adjacent ranges, and leading zeros, keep their old verdicts', () => {
    for (const k of ['0–20', '10–40', '5–15', '0–60', '20–60', '0–10', '20–40']) assert.equal(chartAnswerAgrees(f, k), false, k);
    for (const k of ['010–020', '10-020', '0010–0020']) assert.equal(chartAnswerAgrees(f, k), true, k); // read by value, as before
    for (const k of ['000–010', '020–040']) assert.equal(chartAnswerAgrees(f, k), false, k);
  });
  it('words with no range in them are still not judged', () => {
    for (const k of ['الفئة الثانية', 'the second class', 'الأكثف']) assert.equal(chartAnswerAgrees(f, k), true, k);
  });
});

describe('histogram: a class range wrapped in words is judged by the same label rule as a bare one (I4a)', () => {
  const f = resolveChart(HIST_HEIGHTS) as ChartFigure; // from 140, width 10: 140–149 … 180–189
  it('a real class label wrapped in words agrees', () => {
    for (let i = 0; i < 5; i++) {
      const lo = 140 + 10 * i, hi = lo + 9;
      for (const k of [`الفئة ${lo}-${hi}`, `${lo}–${hi} سم`, `the class ${lo}-${hi}`, `from ${lo} to ${hi}`, `من ${lo} إلى ${hi}`, `between ${lo} and ${hi}`, toArabic(`الفئة ${lo}–${hi}`), `class ${lo} - ${hi}.`]) {
        assert.equal(chartAnswerAgrees(f, k), true, k);
      }
    }
  });
  it('a wrong or non-existent class wrapped in words does NOT agree (the old anchored rule let it through as «words»)', () => {
    for (const k of ['الفئة 140-150', '140-150 سم', 'from 140 to 150', 'the class 150-170', 'من 140 إلى 160', 'between 140 and 189', 'class 0–20', 'class 130-139', 'class 190–199', 'class 145–154',
      'the class 140—149', 'class 140−149', 'class 140–149 or 150–159', 'الفئة 140-189', 'class 150–179', 'class 10–40', 'class 5–15']) {
      assert.equal(chartAnswerAgrees(f, k), false, k);
    }
  });
  it('the same for a class starting at 0, a width that is not 10, leading zeros and a width-1 class', () => {
    const g = resolveChart(histOf(2, 0, 5, 4, 8, 6)) as ChartFigure; // 0–4, 5–9, 10–14
    for (const k of ['class 0-4', 'الفئة 5–9', 'from 10 to 14', 'class 00–04', 'class 05–09']) assert.equal(chartAnswerAgrees(g, k), true, k);
    for (const k of ['class 0-5', 'class 5–10', 'class 0-14', 'class 0–20', 'class 10–40', 'class 5–15', 'class 1–4']) assert.equal(chartAnswerAgrees(g, k), false, k);
    const h = resolveChart(histOf(1, 7, 1, 3, 5)) as ChartFigure;
    assert.equal(chartAnswerAgrees(h, 'class 7–7'), false);
  });
  it('a key made only of digits and separators keeps its old verdict (the wrapped rule never reads it)', () => {
    for (const k of ['140–149–159', '140–', '–149', '140–٢٠٠', '1,000', '4, 5']) assert.equal(chartAnswerAgrees(f, k), false, k);
  });
});

describe('other modes are unchanged by the wrapped-range rule (I4a)', () => {
  it('a bar, a box and a pie still treat a range in words as words', () => {
    for (const fx of [BAR_FRUIT, BOX_MARKS, PIE_SPORTS]) for (const k of ['class 20-40', 'from 20 to 40', 'الفئة 20–40', '≈35', '35 students']) {
      assert.equal(chartAnswerAgrees(resolveChart(fx) as ChartFigure, k), true, `${(fx as { mode: string }).mode} ${k}`);
    }
  });
});

describe('ogive and density-histogram: a number wrapped in an approximation or a unit is judged as the number (I4b)', () => {
  const f = resolveChart(OGIVE_MARKS) as Ogive; // cum 5 10 20 30 40: 35 is no point, no total, no class frequency; 30 is
  it('refuses an approximate or unit-carrying key whose number the curve does not determine', () => {
    for (const k of ['≈35', '≈ 35', '~35', '≃35', '35 ≈', 'تقريبًا 35', 'تقريبا 35', 'حوالي 35', 'نحو 35', 'حوالي ٣٥', 'approx 35', 'approx. 35', 'APPROX. 35', 'approximately 35', 'Approximately 35', 'about 35', 'around 35',
      '35 (approx.)', '35 (تقريبًا)', '35 students', '35 طالبًا', '35 طالب', '35 دقيقة', '35 min', '٣٥ طلاب', '35 minutes', '≈35%', '≈ 13/2', '≈ 22.5', '≈ -35', 'about 35.5 students',
      // an estimate with two numbers is never one determined value
      'approx 20-30', '≈ 20 or 30', 'حوالي 20 إلى 30']) {
      assert.equal(chartAnswerAgrees(f, k), false, k);
    }
  });
  it('a determined value in words keeps agreeing', () => {
    for (const k of ['≈30', '≈ 30', 'about 30', '30 students', '30 طالبًا', 'حوالي 30', 'تقريبًا ٣٠', '30 (approx.)', '10 students', '5 طلاب', '≈40.0', '40 min', 'approximately 5']) assert.equal(chartAnswerAgrees(f, k), true, k);
  });
  it('words with no number are still not judged, and a bare number is judged exactly as before', () => {
    for (const k of ['الوسيط تقريبًا خمسة وعشرون', 'approximately seven', 'about half', 'a = b = 4', 'الأكبر']) assert.equal(chartAnswerAgrees(f, k), true, k);
    assert.equal(chartAnswerAgrees(f, '35'), false);
    assert.equal(chartAnswerAgrees(f, '30'), true);
  });
  it('the live clause\'s ogive example (cum 20 30 40 60 80, frequencies 20 10 10 20 20): the same verdicts, and no cumulative value is on the axis', () => {
    const live = resolveChart(OGIVE_LIVE) as Ogive;
    assert.deepEqual(live, OGIVE_LIVE);
    const axis = [...Array.from({ length: live.cum.length + 1 }, (_, i) => live.from + i * live.width), live.step];
    for (const v of live.cum) assert.ok(!axis.includes(v), `${v} is printed on the axis`);
    for (const k of ['35', '≈35', '35 students', '35 (approx.)', 'حوالي 35', '50', '≈ 50', 'about 25 students']) assert.equal(chartAnswerAgrees(live, k), false, k);
    for (const k of ['80', '60', '10', '≈80', '80 students', '80 (approx.)', 'حوالي 60', '10 طلاب']) assert.equal(chartAnswerAgrees(live, k), true, k);
  });
  it('the flat example: a class frequency of 0 still agrees, wrapped or not', () => {
    const flat = resolveChart(OGIVE_FLAT) as Ogive;
    assert.equal(chartAnswerAgrees(flat, '0'), true);
    assert.equal(chartAnswerAgrees(flat, '0 students'), true);
    assert.equal(chartAnswerAgrees(flat, '≈35'), false);
  });
  it('the density histogram follows the same rule (live example edges 0 10 20 40 60, densities 2 5 4 1: 20, 50, 80, 170)', () => {
    const d = resolveChart(DENSITY_TV) as Density;
    for (const k of ['≈35', '35 students', '35 (approx.)', 'about 35', 'حوالي 35', '35 دقيقة', '≈ 5', '5 people', '≈ 20 or 50']) assert.equal(chartAnswerAgrees(d, k), false, k);
    for (const k of ['≈50', '50 students', '170 people', '170 (approx.)', 'حوالي 80', '20 دقيقة']) assert.equal(chartAnswerAgrees(d, k), true, k);
  });
});
