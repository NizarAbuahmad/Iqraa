import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureSvg } from '../svg.ts';
import { figureAltText } from '../alt.ts';
import { resolveFigure } from '../gate.ts';

const F = (raw: unknown) => resolveFigure(raw, { early: 'teaching' })!;
const LINE = F({ kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] });
const FRAME = F({ kind: 'ten-frame', frames: [{ filled: 6, added: 4 }] });
const CHART = F({ kind: 'hundred-chart', startRow: 2, rows: 2, hidden: [27], shaded: [38], arrows: [{ from: 23, by: 10 }] });
const TRI = F({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' });
const textNodes = (svg: string) => [...svg.matchAll(/>([^<]+)<\/text>/g)].map(m => m[1]);

describe('figureSvg: early kinds', () => {
  it('draws each as a clean standalone svg', () => {
    for (const f of [LINE, FRAME, CHART, TRI]) {
      const svg = figureSvg(f, { mode: 'answer' });
      assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), f.kind);
      assert.ok(!svg.includes('<script'));
    }
  });
  it('defaults to the question view', () => {
    assert.ok(!textNodes(figureSvg(LINE)).includes('8'));
    assert.ok(textNodes(figureSvg(LINE, { mode: 'answer' })).includes('8'));
  });
  it('the question view never prints the answer, for every kind', () => {
    const leaks: [typeof LINE, string][] = [[LINE, '8'], [CHART, '27'], [CHART, '33'], [TRI, '9']];
    for (const [f, answer] of leaks) {
      assert.ok(!textNodes(figureSvg(f, { mode: 'question', lang: 'en' })).includes(answer), `${f.kind} leaks ${answer}`);
    }
    assert.ok(!textNodes(figureSvg(FRAME, { mode: 'question' })).includes('10'));
  });
  it('does not put the answer in the aria-label of a question either', () => {
    assert.ok(!/aria-label="[^"]*\b8\b/.test(figureSvg(LINE, { mode: 'question', lang: 'en' })));
  });
  it('keeps +٣ in the order it was written: every label is an LTR override', () => {
    const svg = figureSvg(LINE, { mode: 'question', lang: 'ar' });
    const labels = svg.match(/<text [^>]*>/g) ?? [];
    assert.ok(labels.length > 5);
    for (const l of labels) assert.ok(l.includes('direction="ltr"') && l.includes('unicode-bidi="bidi-override"'), l);
  });
  it('prints Arabic-Indic digits in Arabic', () => {
    assert.ok(textNodes(figureSvg(LINE, { mode: 'answer', lang: 'ar' })).includes('٨'));
  });
});

describe('figureAltText: early kinds', () => {
  it('the question text never names the blanked number, in either language', () => {
    for (const lang of ['ar', 'en'] as const) {
      const q = figureAltText(LINE, lang, 'question');
      assert.ok(!/[8٨]/.test(q), q);
      assert.ok(/[5٥]/.test(q) && /[3٣]/.test(q), q);
      assert.ok(!/[9٩]/.test(figureAltText(TRI, lang, 'question').replace(/[45٤٥]/g, '')), 'triangle names its hidden corner');
      assert.ok(!/(27|٢٧|33|٣٣)/.test(figureAltText(CHART, lang, 'question')));
    }
  });
  it('the answer text does', () => {
    assert.ok(/[8٨]/.test(figureAltText(LINE, 'en', 'answer')));
    assert.ok(/[9٩]/.test(figureAltText(TRI, 'ar', 'answer')));
  });
  it('is never empty', () => {
    for (const f of [LINE, FRAME, CHART, TRI]) for (const lang of ['ar', 'en'] as const) assert.ok(figureAltText(f, lang, 'question').length > 10);
  });
  it('graphs and vectors are unchanged by the new parameter', () => {
    const g = resolveFigure({ kind: 'function-graph', functions: [{ expr: 'x^2', label: 'f' }], x: [-2, 2] })!;
    assert.equal(figureAltText(g, 'en'), figureAltText(g, 'en', 'answer'));
  });
});
