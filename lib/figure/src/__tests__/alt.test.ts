import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAltText } from '../alt.ts';
import { resolveFigure } from '../gate.ts';

const g = resolveFigure({ kind: 'function-graph', functions: [{ expr: 'x^2 - 4', label: 'f' }, { expr: 'sin(x)' }], x: [-3, 3] })!;
const v = resolveFigure({ kind: 'vectors', vectors: [{ from: [0, 0], to: [3, 2], label: 'u' }, { from: [1, 1], to: [-1, 2.5] }] })!;

describe('figureAltText', () => {
  it('describes a graph and shows the variable as س in Arabic only', () => {
    const ar = figureAltText(g, 'ar');
    assert.ok(ar.includes('س^2 - 4') && ar.includes('sin(س)'), ar);
    assert.ok(!/\bx\b/.test(ar), ar);
    const en = figureAltText(g, 'en');
    assert.ok(en.includes('x^2 - 4') && en.includes('f:'), en);
  });
  it('describes vectors by their end points', () => {
    const ar = figureAltText(v, 'ar');
    assert.ok(ar.includes('(0, 0)') && ar.includes('(3, 2)') && ar.includes('u'), ar);
    assert.ok(figureAltText(v, 'en').includes('(1, 1)'));
  });
});

describe('figureAltText for a blank angles figure', () => {
  const blank = resolveFigure({ kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] }, { allowBlank: true })!;
  it('names the vertex and the ray and says nothing about a measure', () => {
    const ar = figureAltText(blank, 'ar');
    const en = figureAltText(blank, 'en');
    assert.ok(ar.includes('O') && ar.includes('A'), ar);
    assert.ok(en.includes('O') && en.includes('ray A'), en);
    for (const t of [ar, en]) assert.ok(!/\d|°|measure|قياس/.test(t), t);
  });
});

describe('figureAltText for a shape', () => {
  const rect = resolveFigure({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'unknown', letter: 'x' } })!;
  const tri = resolveFigure({ kind: 'shape', shape: 'triangle', unit: 'm', base: { value: 10, show: 'given' }, height: { value: 6, show: 'none' } })!;
  const rt = resolveFigure({ kind: 'shape', shape: 'right-triangle', unit: 'cm', a: { value: 6, show: 'given' }, b: { value: 8, show: 'given' }, c: { value: 10, show: 'unknown', letter: '?' } })!;
  const circle = resolveFigure({ kind: 'shape', shape: 'circle', unit: 'cm', measure: 'diameter', len: { value: 14, show: 'given' }, center: 'O' })!;
  it('names the shape, each given with its unit, and says an unknown is unknown and marked by its letter', () => {
    const en = figureAltText(rect, 'en');
    assert.ok(/rectangle/i.test(en) && en.includes('8 cm'), en);
    assert.ok(/unknown/.test(en) && /marked x/.test(en), en);
    assert.ok(!/\b5\b/.test(en), `the unknown's value must not be in the alt: ${en}`);
    const ar = figureAltText(rect, 'ar');
    assert.ok(ar.includes('مستطيل') && ar.includes('8 سم') && ar.includes('مجهول') && ar.includes('س'), ar);
    assert.ok(!/\bx\b/.test(ar) && !/cm/.test(ar) && !/\b5\b/.test(ar), ar);
  });
  it('a rectangle names its sides by where they are drawn, never «length»/«width», which would be wrong for a tall one', () => {
    const tall = resolveFigure({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 3, show: 'given' }, h: { value: 9, show: 'given' } })!;
    const ar = figureAltText(tall, 'ar');
    assert.ok(!ar.includes('الطول') && !ar.includes('العرض'), ar);
    assert.ok(ar.includes('الأفقي 3 سم') && ar.includes('الرأسي 9 سم'), ar);
  });
  it('says nothing about a length that shows nothing', () => {
    for (const lang of ['ar', 'en'] as const) assert.ok(!/\b6\b/.test(figureAltText(tri, lang)), figureAltText(tri, lang));
    assert.ok(figureAltText(tri, 'en').includes('10 m') && figureAltText(tri, 'ar').includes('10 م'));
  });
  it('a right triangle names its right angle, and a ? is read as a question mark', () => {
    assert.ok(/right/i.test(figureAltText(rt, 'en')) && /marked \?/.test(figureAltText(rt, 'en')));
    const ar = figureAltText(rt, 'ar');
    assert.ok(ar.includes('قائم') && ar.includes('؟') && !/\b10\b/.test(ar), ar);
  });
  it('a circle says radius or diameter and names its centre', () => {
    assert.ok(/circle/i.test(figureAltText(circle, 'en')) && /diameter/.test(figureAltText(circle, 'en')) && figureAltText(circle, 'en').includes('14 cm') && figureAltText(circle, 'en').includes('O'));
    const ar = figureAltText(circle, 'ar');
    assert.ok(ar.includes('دائرة') && ar.includes('القطر') && ar.includes('14 سم'), ar);
  });
});
