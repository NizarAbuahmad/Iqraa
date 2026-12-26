import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText, figureSvg, hasAnswerView, layoutFactTriangle, layoutHundredChart, resolveFigure, type FactTriangleFigure, type Figure, type HundredChartFigure } from '../index.ts';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const plain = (s: string) => s.replace(/[⁦⁧⁩]/g, '').replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));
const BOX = { w: 480, h: 320 };

const chart = (over: Partial<HundredChartFigure> = {}): HundredChartFigure => {
  const f = resolveFigure({ kind: 'hundred-chart', startRow: 4, rows: 2, hidden: [46, 57], shaded: [], ...over });
  assert.ok(f && f.kind === 'hundred-chart', JSON.stringify(over));
  return f;
};
const tri = (over: Partial<FactTriangleFigure> = {}): FactTriangleFigure => {
  const f = resolveFigure({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top', ...over });
  assert.ok(f && f.kind === 'fact-triangle', JSON.stringify(over));
  return f;
};
const must = (raw: unknown): Figure => {
  const f = resolveFigure(raw);
  assert.ok(f, JSON.stringify(raw));
  return f;
};

describe('hasAnswerView: which figures the key redraws', () => {
  it('a hundred chart with a blank, and every fact triangle', () => {
    assert.equal(hasAnswerView(chart()), true);
    assert.equal(hasAnswerView(tri()), true);
    for (const hidden of ['top', 'left', 'right'] as const) assert.equal(hasAnswerView(tri({ hidden })), true);
  });
  it('not a hundred chart with nothing blank: it asks about what is printed, so its key adds nothing', () => {
    assert.equal(hasAnswerView(chart({ hidden: [], shaded: [41, 43] })), false);
  });
  it('not any kind main already chose to leave off the key (number line, counters, chart, shape, graph)', () => {
    const others = [
      { kind: 'number-line', from: 0, to: 100, step: 10, labels: 'none', points: [{ at: 30, show: 'unknown', letter: '?' }, { at: 50, show: 'given' }] },
      { kind: 'counters', mode: 'ten-frame', filled: 7 },
      { kind: 'counters', mode: 'base-ten', tens: 2, ones: 3 },
      { kind: 'chart', mode: 'bar', step: 1, items: [{ name: 'أ', value: 3 }, { name: 'ب', value: 5 }] },
      { kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'given' } },
    ];
    for (const raw of others) assert.equal(hasAnswerView(must(raw)), false, JSON.stringify(raw));
  });
});

describe('the hundred chart key', () => {
  const texts = (f: HundredChartFigure, side: 'question' | 'answer', lang: 'ar' | 'en' = 'en') =>
    layoutHundredChart(f, BOX, lang, side).prims.flatMap(p => (p.t === 'text' ? [plain(p.s)] : []));

  it('the default side is the question: layoutHundredChart with no side prints no blank number', () => {
    const f = chart();
    assert.deepEqual(layoutHundredChart(f, BOX, 'en'), layoutHundredChart(f, BOX, 'en', 'question'));
    assert.ok(!texts(f, 'question').includes('46'));
    assert.ok(!texts(f, 'question').includes('57'));
  });
  it('the answer side writes exactly the blank numbers in, and prints nothing else extra', () => {
    const f = chart();
    const q = texts(f, 'question');
    const a = texts(f, 'answer');
    assert.equal(a.length, q.length + 2);
    assert.deepEqual(a.filter(t => !q.includes(t)).sort(), ['46', '57']);
    assert.ok(layoutHundredChart(f, BOX, 'en', 'answer').prims.some(p => p.t === 'text' && p.tone === 'accent' && plain(p.s) === '46'));
  });
  it('writes them in digits 0-9 in Arabic too, and keeps every other primitive where it was', () => {
    const f = chart();
    const q = layoutHundredChart(f, BOX, 'ar', 'question').prims;
    const a = layoutHundredChart(f, BOX, 'ar', 'answer').prims;
    const added = a.filter(p => !q.some(x => JSON.stringify(x) === JSON.stringify(p)));
    assert.equal(added.length, 2);
    for (const p of added) assert.ok(p.t === 'text' && /[0-9]/.test(p.s) && !/[٠-٩]/.test(p.s), JSON.stringify(p));
    for (const p of q) assert.ok(a.some(x => JSON.stringify(x) === JSON.stringify(p)), JSON.stringify(p));
  });
  it('the question svg names no blank number anywhere (alt text included), the answer svg does', () => {
    const f = chart();
    for (const lang of ['ar', 'en'] as const) {
      const qs = plain(figureSvg(f, { lang }));
      const as = plain(figureSvg(f, { lang, side: 'answer' }));
      assert.ok(!qs.includes('>46<') && !qs.includes('>57<'), lang);
      assert.ok(!/aria-label="[^"]*\b(46|57)\b/.test(qs), lang);
      assert.ok(as.includes('>46<') && as.includes('>57<'), lang);
      assert.ok(/aria-label="[^"]*\b46\b[^"]*\b57\b/.test(as), lang);
    }
  });
  it('the answer alt lists the blanks in ascending order whatever order they came in', () => {
    const f = chart({ hidden: [57, 46] });
    assert.ok(plain(figureAltText(f, 'en', 'answer')).endsWith('46, 57'));
    assert.ok(plain(figureAltText(f, 'ar', 'answer')).endsWith('46 و57'));
  });
  it('the answer side of a chart with no blank is the question drawing, unchanged', () => {
    const f = chart({ hidden: [], shaded: [41] });
    assert.equal(figureSvg(f, { lang: 'en', side: 'answer' }), figureSvg(f, { lang: 'en' }));
    assert.equal(figureAltText(f, 'en', 'answer'), figureAltText(f, 'en'));
  });
});

describe('the fact triangle key', () => {
  const texts = (f: FactTriangleFigure, side: 'question' | 'answer', lang: 'ar' | 'en' = 'en') =>
    layoutFactTriangle(f, { w: 420, h: 240 }, lang, side).prims.flatMap(p => (p.t === 'text' ? [plain(p.s)] : []));

  it('the question side is the default and prints no hidden number', () => {
    const f = tri();
    assert.deepEqual(layoutFactTriangle(f, { w: 420, h: 240 }, 'en'), layoutFactTriangle(f, { w: 420, h: 240 }, 'en', 'question'));
    assert.deepEqual(texts(f, 'question').sort(), ['+', '4', '5']);
  });
  it('the answer side writes the hidden corner in, whichever corner it is', () => {
    assert.deepEqual(texts(tri(), 'answer').sort(), ['+', '4', '5', '9']);
    assert.deepEqual(texts(tri({ hidden: 'left' }), 'answer').sort(), ['+', '4', '5', '9']);
    assert.deepEqual(texts(tri({ top: 24, left: 4, right: 6, op: 'mul', hidden: 'right' }), 'answer').sort(), ['24', '4', '6', '×']);
  });
  it('the number is drawn in the accent tone inside the corner that was blank', () => {
    const a = layoutFactTriangle(tri(), { w: 420, h: 240 }, 'en', 'answer').prims;
    const t = a.find(p => p.t === 'text' && plain(p.s) === '9');
    assert.ok(t && t.t === 'text' && t.tone === 'accent' && t.bold === true, JSON.stringify(t));
  });
  it('the answer alt names the number, the question alt still never does', () => {
    const f = tri({ top: 91, left: 13, right: 78, hidden: 'top' });
    for (const lang of ['ar', 'en'] as const) {
      assert.ok(!plain(figureAltText(f, lang)).includes('91'), lang);
      assert.ok(plain(figureAltText(f, lang, 'answer')).includes('91'), lang);
      assert.ok(!plain(figureSvg(f, { lang })).includes('91'), lang);
      assert.ok(plain(figureSvg(f, { lang, side: 'answer' })).includes('>91<'), lang);
    }
  });
});

describe('a side on a kind with no answer view', () => {
  it('draws exactly the question figure and its question alt text', () => {
    const f = must({ kind: 'number-line', from: 0, to: 100, step: 10, labels: 'none', points: [{ at: 30, show: 'unknown', letter: '?' }, { at: 50, show: 'given' }] });
    assert.equal(figureSvg(f, { lang: 'en', side: 'answer' }), figureSvg(f, { lang: 'en' }));
    assert.equal(figureAltText(f, 'ar', 'answer'), figureAltText(f, 'ar'));
  });
});
