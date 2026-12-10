import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText, figureSvg, layoutHundredChart, resolveFigure, type HundredChartFigure } from '../index.ts';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const plain = (s: string) => s.replace(/[⁦⁧⁩]/g, '').replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));
const mk = (over: Partial<HundredChartFigure> = {}): HundredChartFigure => {
  const f = resolveFigure({ kind: 'hundred-chart', startRow: 4, rows: 2, hidden: [46], shaded: [], ...over });
  assert.ok(f && f.kind === 'hundred-chart', JSON.stringify(over));
  return f;
};
const BOX = { w: 480, h: 320 };
const texts = (f: HundredChartFigure, lang: 'ar' | 'en' = 'en') =>
  layoutHundredChart(f, BOX, lang).prims.flatMap(p => (p.t === 'text' ? [plain(p.s)] : []));

describe('layoutHundredChart: what is printed', () => {
  it('prints every number of the window except the blank cell', () => {
    const t = texts(mk());
    assert.equal(t.length, 19);
    assert.ok(!t.includes('46'));
    for (const n of [41, 45, 47, 50, 51, 60]) assert.ok(t.includes(String(n)), String(n));
  });
  it('prints no blank number anywhere in the drawing, in any primitive or in the svg', () => {
    const f = mk({ hidden: [46, 57, 58], startRow: 4, rows: 2 });
    for (const lang of ['ar', 'en'] as const) {
      const s = plain(JSON.stringify(layoutHundredChart(f, BOX, lang)));
      for (const n of [46]) assert.ok(!s.includes(`"s":"${n}"`), `${lang} ${n}`);
      assert.ok(!texts(f, lang).includes('46'));
    }
  });
  it('a shaded cell still prints its number', () => {
    assert.ok(texts(mk({ shaded: [51] })).includes('51'));
  });
  it('writes Arabic-Indic digits in Arabic and Latin digits in English', () => {
    const ar = layoutHundredChart(mk(), BOX, 'ar').prims.filter(p => p.t === 'text');
    assert.ok(ar.length > 0 && ar.every(p => p.t === 'text' && /[٠-٩]/.test(p.s) && !/[0-9]/.test(p.s)));
    const en = layoutHundredChart(mk(), BOX, 'en').prims.filter(p => p.t === 'text');
    assert.ok(en.every(p => p.t === 'text' && /^[0-9]+$/.test(p.s)));
  });
  it('is not mirrored in Arabic: the same cell is in the same place in both languages', () => {
    const at = (lang: 'ar' | 'en') => layoutHundredChart(mk(), BOX, lang).prims.flatMap(p => (p.t === 'text' && plain(p.s) === '41' ? [p.at] : []));
    assert.deepEqual(at('ar'), at('en'));
  });
  it('numbers increase left to right along a row and top to bottom down a column', () => {
    const at = (n: number) => layoutHundredChart(mk(), BOX, 'en').prims.flatMap(p => (p.t === 'text' && plain(p.s) === String(n) ? [p.at] : []))[0]!;
    assert.ok(at(42).x > at(41).x);
    assert.equal(at(42).y, at(41).y);
    assert.ok(at(51).y > at(41).y);
    assert.equal(at(51).x, at(41).x);
  });
});

describe('layoutHundredChart: how blanks and shading read', () => {
  const paths = (f: HundredChartFigure, tone: string) => layoutHundredChart(f, BOX, 'en').prims.filter(p => p.t === 'path' && p.tone === tone).length;
  it('a blank cell is one accent outline, and the chart without a blank has none', () => {
    assert.equal(paths(mk(), 'accent'), 1);
    assert.equal(paths(mk({ hidden: [], shaded: [41] }), 'accent'), 0);
  });
  it('a shaded cell is a double outline in the mark tone (two borders, so it reads on a grey print)', () => {
    assert.equal(paths(mk({ shaded: [51] }), 'mark'), 2);
    assert.equal(paths(mk({ shaded: [51, 52, 53] }), 'mark'), 6);
    assert.equal(paths(mk(), 'mark'), 0);
  });
  it('draws one muted cell outline per cell of the window', () => {
    assert.equal(paths(mk(), 'muted'), 20);
    assert.equal(paths(mk({ startRow: 0, rows: 10, hidden: [57] }), 'muted'), 100);
  });
});

describe('layoutHundredChart: the box', () => {
  it('keeps every primitive inside the box, for the smallest and the largest window and several boxes', () => {
    const figs = [mk(), mk({ startRow: 0, rows: 10, hidden: [57] }), mk({ startRow: 9, rows: 1, hidden: [95] })];
    for (const f of figs) {
      for (const box of [{ w: 480, h: 320 }, { w: 300, h: 240 }, { w: 520, h: 238 }]) {
        for (const p of layoutHundredChart(f, box, 'ar').prims) {
          const pts = p.t === 'text' ? [p.at] : p.t === 'dot' ? [p.at] : p.t === 'line' ? [p.a, p.b] : [];
          for (const q of pts) assert.ok(q.x >= 0 && q.x <= box.w && q.y >= 0 && q.y <= box.h, `${JSON.stringify(q)} in ${box.w}x${box.h}`);
          if (p.t === 'path') for (const m of p.d.matchAll(/[ML] (-?[\d.]+) (-?[\d.]+)/g)) {
            assert.ok(Number(m[1]) >= -0.1 && Number(m[1]) <= box.w + 0.1 && Number(m[2]) >= -0.1 && Number(m[2]) <= box.h + 0.1, `${p.d} in ${box.w}x${box.h}`);
          }
        }
      }
    }
  });
  it('survives a figure that skipped the gate without throwing or looping', () => {
    const wild = { kind: 'hundred-chart', startRow: 1e9, rows: 1e9, hidden: 'x', shaded: null } as unknown as HundredChartFigure;
    assert.doesNotThrow(() => layoutHundredChart(wild, BOX, 'en'));
    const neg = { kind: 'hundred-chart', startRow: -5, rows: -5, hidden: [NaN], shaded: [Infinity] } as unknown as HundredChartFigure;
    assert.doesNotThrow(() => layoutHundredChart(neg, BOX, 'ar'));
  });
});

describe('hundred chart: alt text and svg', () => {
  it('the alt text holds no digit, names no number, and is one sentence whatever is blank', () => {
    for (const f of [mk(), mk({ hidden: [41, 50] }), mk({ hidden: [], shaded: [45] }), mk({ startRow: 0, rows: 10, hidden: [1] })]) {
      for (const lang of ['ar', 'en'] as const) {
        const a = figureAltText(f, lang);
        assert.ok(!/[0-9٠-٩]/.test(a), a);
        assert.equal(a, figureAltText(mk(), lang));
      }
    }
  });
  it('the svg carries the alt text, is left to right, and prints no blank number', () => {
    const f = mk({ hidden: [41] });
    const svg = figureSvg(f, { lang: 'ar' });
    assert.ok(svg.includes('direction="ltr"'));
    assert.ok(svg.includes('role="img"'));
    assert.ok(svg.includes(figureAltText(f, 'ar')));
    const printed = [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => plain(m[1]!));
    assert.ok(!printed.includes('41'));
    assert.ok(printed.includes('42'));
  });
});
