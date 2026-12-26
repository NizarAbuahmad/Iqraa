import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rng, randomShape } from './shapeGen.ts';
import { FIGURE_LIMITS, figureAltText, figureAnswerAgrees, figureLeaksAnswer, layoutShape, resolveFigure, resolveShape, shapeAnswerAgrees, shapeLeaksAnswer, type ShapeFigure } from '../index.ts';

// Fixtures later tasks import (they live in shapeGen.ts so a file that only needs them does not re-run these tests).
import { RECT, TRI, RT, CIRCLE } from './shapeGen.ts';
export { RECT, TRI, RT, CIRCLE };

const FIXTURES = { RECT, TRI, RT, CIRCLE };
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const rs = (v: unknown) => resolveFigure(v);

describe('resolveShape: accepts', () => {
  for (const [name, fx] of Object.entries(FIXTURES)) {
    it(`${name} resolves to itself, through the shape gate and through resolveFigure`, () => {
      assert.deepEqual(resolveFigure(fx), fx);
      assert.deepEqual(resolveShape(fx), fx);
    });
  }
  it('takes vertices, a foot and a centre', () => {
    for (const f of [{ ...RECT, vertices: ['A', 'B', 'C', 'D'] }, { ...TRI, vertices: ['A', 'B', 'C'], foot: 30 }, { ...RT, vertices: ['A', 'B', 'C'] }, { ...CIRCLE, center: 'O' }, { ...TRI, foot: 0 }, { ...TRI, foot: 100 }]) {
      assert.deepEqual(rs(f), f, JSON.stringify(f));
    }
  });
  it('takes a length that shows nothing, and the two units', () => {
    const f = { ...RECT, unit: 'm', h: { value: 5, show: 'none' } };
    assert.deepEqual(rs(f), f);
  });
  it('a re-resolved figure is deeply equal to itself', () => {
    for (const fx of Object.values(FIXTURES)) assert.deepEqual(rs(rs(fx)), rs(fx));
  });
});

describe('resolveShape: refuses', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => assert.equal(rs(f), null, JSON.stringify(f)));
  const withRect = (patch: object) => ({ ...clone(RECT), ...patch });
  for (const value of [0, 101, 2.5, NaN, Infinity, -3, '8', null, undefined, true]) {
    bad(`a rectangle width of ${String(value)}`, withRect({ w: { value, show: 'given' } }));
  }
  bad('ratio 7', withRect({ w: { value: 7, show: 'given' }, h: { value: 1, show: 'given' } }));
  bad('ratio 7 the other way', withRect({ w: { value: 1, show: 'given' }, h: { value: 7, show: 'given' } }));
  it('accepts ratio exactly 6', () => assert.ok(rs(withRect({ w: { value: 6, show: 'given' }, h: { value: 1, show: 'given' } }))));
  bad('a triangle past the ratio', { ...clone(TRI), base: { value: 70, show: 'given' }, height: { value: 10, show: 'unknown', letter: 'x' } });
  bad('a right triangle with 6, 8, 11', { ...clone(RT), c: { value: 11, show: 'unknown', letter: 'x' } });
  bad('a right triangle with 6, 8, 11 given', { ...clone(RT), c: { value: 11, show: 'given' } });
  bad('an unknown with no letter', withRect({ h: { value: 5, show: 'unknown' } }));
  for (const letter of ['12', 'ab', '٣', '', ' ', 'xx', '1', '؟']) bad(`an unknown with the letter ${JSON.stringify(letter)}`, withRect({ h: { value: 5, show: 'unknown', letter } }));
  bad('a given that carries a letter', withRect({ w: { value: 8, show: 'given', letter: 'x' } }));
  bad('a none that carries a letter', withRect({ w: { value: 8, show: 'none', letter: 'x' } }));
  bad('two unknowns', withRect({ w: { value: 8, show: 'unknown', letter: 'x' }, h: { value: 5, show: 'unknown', letter: 'y' } }));
  bad('no given at all', withRect({ w: { value: 8, show: 'none' }, h: { value: 5, show: 'none' } }));
  bad('one unknown and nothing given', withRect({ w: { value: 8, show: 'none' }, h: { value: 5, show: 'unknown', letter: 'x' } }));
  bad('a circle whose only length is unknown', { ...clone(CIRCLE), len: { value: 7, show: 'unknown', letter: 'r' } });
  bad('a circle whose only length shows nothing', { ...clone(CIRCLE), len: { value: 7, show: 'none' } });
  bad('a show of anything else', withRect({ w: { value: 8, show: 'hidden' } }));
  bad('a length with an extra key', withRect({ w: { value: 8, show: 'given', extra: 1 } }));
  bad('a length that is not an object', withRect({ w: 8 }));
  bad('unit km', withRect({ unit: 'km' }));
  bad('no unit', (() => { const f: Record<string, unknown> = clone(RECT); delete f['unit']; return f; })());
  bad('foot 101', { ...clone(TRI), foot: 101 });
  bad('foot -1', { ...clone(TRI), foot: -1 });
  bad('foot 50.5', { ...clone(TRI), foot: 50.5 });
  bad('foot as a string', { ...clone(TRI), foot: '50' });
  bad('a foot on a rectangle', withRect({ foot: 50 }));
  bad('vertices of the wrong length for a rectangle', withRect({ vertices: ['A', 'B', 'C'] }));
  bad('vertices of the wrong length for a triangle', { ...clone(TRI), vertices: ['A', 'B', 'C', 'D'] });
  bad('vertices of the wrong length for a right triangle', { ...clone(RT), vertices: ['A', 'B'] });
  bad('duplicate vertices', withRect({ vertices: ['A', 'B', 'A', 'D'] }));
  bad('a vertex that is the unknown letter', { ...clone(TRI), vertices: ['A', 'x', 'C'] });
  bad('a vertex that is the unknown letter in another case', { ...clone(TRI), vertices: ['A', 'X', 'C'] });
  bad('a vertex that is not a label', withRect({ vertices: ['A', 'B', 'C', '12'] }));
  bad('vertices that are not an array', withRect({ vertices: 'ABCD' }));
  // A label's digit would be printed beside the figure: an unknown of 5 would be on the page as «C5».
  bad('a vertex with a digit (C5) beside an unknown of 5', { ...clone(TRI), height: { value: 5, show: 'unknown', letter: 'x' }, vertices: ['A', 'B', 'C5'] });
  bad('a vertex with a digit', withRect({ vertices: ['A', 'B', 'C', 'D1'] }));
  bad('a vertex with an Arabic-Indic digit', { ...clone(RT), vertices: ['A', 'B', 'C٥'] });
  bad('a centre with a digit (O5)', { ...clone(CIRCLE), center: 'O5' });
  bad('a centre that is not a label', { ...clone(CIRCLE), center: '5' });
  bad('a centre on a rectangle', withRect({ center: 'O' }));
  bad('a circle with a measure of anything else', { ...clone(CIRCLE), measure: 'chord' });
  bad('an extra top-level key', withRect({ colour: 'red' }));
  bad('an extra top-level key __proto__', JSON.parse('{"kind":"shape","shape":"rectangle","unit":"cm","w":{"value":8,"show":"given"},"h":{"value":5,"show":"given"},"__proto__":{"x":1}}'));
  bad('shape cuboid', withRect({ shape: 'cuboid' }));
  bad('no shape', (() => { const f: Record<string, unknown> = clone(RECT); delete f['shape']; return f; })());
  bad('a rectangle given the triangle’s keys', { kind: 'shape', shape: 'rectangle', unit: 'cm', base: RECT.w, height: RECT.h });
  bad('a body over maxBytes', withRect({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  for (const junk of [null, 5, 'shape', [], [RECT]]) bad(`junk ${JSON.stringify(junk)}`, junk);
  it('resolveShape never throws on junk and refuses it', () => {
    for (const junk of [{}, { shape: 'circle' }, { kind: 'shape' }, { kind: 'shape', shape: 'circle', unit: 'cm', measure: 'radius' }]) assert.equal(resolveShape(junk), null);
  });
});

const digitRuns = (s: string): string[] =>
  s.replace(/[⁦⁧⁩]/g, '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? [];

describe('the giveaway rule: an unknown’s value is never printed', () => {
  for (const shape of ['rectangle', 'triangle', 'right-triangle'] as const) {
    it(`${shape}: 300 random figures with an unknown print the letter and never the number`, () => {
      const r = rng(7 + shape.length);
      let excluded = 0;
      let checked = 0;
      for (let i = 0; i < 300; i++) {
        const f = randomShape(r, shape, true);
        const lens = f.shape === 'rectangle' ? [f.w, f.h] : f.shape === 'triangle' ? [f.base, f.height] : f.shape === 'right-triangle' ? [f.a, f.b, f.c] : [f.len];
        const unk = lens.find(l => l.show === 'unknown');
        assert.ok(unk, JSON.stringify(f));
        assert.deepEqual(rs(f), f, `a generated figure must be valid: ${JSON.stringify(f)}`);
        // The same number may legitimately be a printed given (a square, a 3-4-5 reuse): excluded, and counted.
        if (lens.some(l => l.show === 'given' && l.value === unk.value)) { excluded++; continue; }
        checked++;
        for (const lang of ['ar', 'en'] as const) {
          const d = layoutShape(f, { w: 300, h: 200 }, lang);
          for (const p of d.prims) {
            if (p.t !== 'text') continue;
            assert.ok(!digitRuns(p.s).includes(String(unk.value)), `${lang} prints ${unk.value} in ${p.s} for ${JSON.stringify(f)}`);
          }
          assert.ok(!digitRuns(figureAltText(f, lang)).includes(String(unk.value)), `${lang} alt gives ${unk.value}: ${figureAltText(f, lang)}`);
        }
      }
      assert.ok(excluded / 300 < 0.2, `excluded ${excluded}`);
      assert.ok(checked > 240);
    });
  }
  it('prints each unknown letter, x as the book writes it and «؟» for ?', () => {
    const ar = layoutShape(resolveShape(TRI)!, { w: 300, h: 200 }, 'ar').prims.flatMap(p => (p.t === 'text' ? [p.s.replace(/[⁦⁧⁩]/g, '')] : []));
    assert.ok(ar.includes('x'), ar.join('|'));
    const q = layoutShape(resolveShape({ ...TRI, height: { value: 6, show: 'unknown', letter: '?' } })!, { w: 300, h: 200 }, 'ar').prims.flatMap(p => (p.t === 'text' ? [p.s.replace(/[⁦⁧⁩]/g, '')] : []));
    assert.ok(q.includes('؟'), q.join('|'));
    const en = layoutShape(resolveShape(TRI)!, { w: 300, h: 200 }, 'en').prims.flatMap(p => (p.t === 'text' ? [p.s] : []));
    assert.ok(en.includes('x') && en.some(s => s === '10 cm'), en.join('|'));
  });
});

describe('shapeAnswerAgrees', () => {
  const tri = resolveShape(TRI)!;
  it('a bare number must be the unknown’s value', () => {
    assert.equal(shapeAnswerAgrees(tri, '6'), true);
    assert.equal(shapeAnswerAgrees(tri, '7'), false);
    assert.equal(shapeAnswerAgrees(tri, '٦'), true);
    assert.equal(shapeAnswerAgrees(tri, '6.0'), true);
    assert.equal(shapeAnswerAgrees(tri, 'x = 6'), true);
  });
  it('tolerates a unit', () => {
    for (const a of ['6 سم', '6سم', '٦ سم', '6 cm', '6cm', '6 m', '6 م']) assert.equal(shapeAnswerAgrees(tri, a), true, a);
    for (const a of ['7 سم', '7 cm']) assert.equal(shapeAnswerAgrees(tri, a), false, a);
  });
  it('words cannot be judged and pass', () => {
    assert.equal(shapeAnswerAgrees(tri, 'الجواب ستة'), true);
    assert.equal(shapeAnswerAgrees(tri, 'six'), true);
    assert.equal(shapeAnswerAgrees(tri, ''), true);
  });
  it('a figure with no unknown agrees with anything', () => {
    for (const f of [resolveShape(RECT)!, resolveShape(CIRCLE)!]) for (const a of ['40', '3', 'x', 'كلام']) assert.equal(shapeAnswerAgrees(f, a), true);
  });
  it('the right triangle’s unknown is the hypotenuse', () => {
    const rt = resolveShape(RT)!;
    assert.equal(shapeAnswerAgrees(rt, '10'), true);
    assert.equal(shapeAnswerAgrees(rt, '14'), false);
  });
  it('an equation key is judged by its right-hand side: any letter, with or without a unit', () => {
    const rt = resolveShape(RT)!; // unknown c = 10
    for (const k of ['c = 12', 'x = 12', 'AB = 12 cm', 'الوتر = ١٢ سم']) assert.equal(shapeAnswerAgrees(rt, k), false, k);
    for (const k of ['c = 10', 'x = 10 cm', 'c=10', 'الوتر = ١٠ سم']) assert.equal(shapeAnswerAgrees(rt, k), true, k);
    assert.equal(shapeAnswerAgrees(rt, 'a = b = 12'), true, 'more than one «=» cannot be judged');
  });
  it('is reached through figureAnswerAgrees, and angles are unchanged', () => {
    assert.equal(figureAnswerAgrees(tri, '6'), true);
    assert.equal(figureAnswerAgrees(tri, '7'), false);
    const ang = resolveFigure({ kind: 'angles', rays: [{ deg: 0 }, { deg: 50 }, { deg: 180 }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }] })!;
    assert.equal(figureAnswerAgrees(ang, '130'), true);
    assert.equal(figureAnswerAgrees(ang, '131'), false);
  });
});

describe('shapeLeaksAnswer', () => {
  const [rect, tri, rt] = [resolveShape(RECT)!, resolveShape(TRI)!, resolveShape(RT)!];
  it('a printed given that nothing produces is the answer on the page', () => {
    assert.equal(shapeLeaksAnswer(rect, '8'), true);
    assert.equal(shapeLeaksAnswer(rect, '5'), true);
    assert.equal(shapeLeaksAnswer(rect, '٨'), true);
    assert.equal(shapeLeaksAnswer(rect, '8 سم'), true);
    assert.equal(shapeLeaksAnswer(tri, '10'), true);
    assert.equal(shapeLeaksAnswer(rt, '6'), true);
  });
  it('a number the figure does not print, or that its unknown produces, does not leak', () => {
    assert.equal(shapeLeaksAnswer(rect, '40'), false);
    assert.equal(shapeLeaksAnswer(tri, '6'), false);
    assert.equal(shapeLeaksAnswer(rt, '10'), false);
    assert.equal(shapeLeaksAnswer(rt, '7'), false);
  });
  it('a length that shows nothing is not printed, so it does not leak', () => {
    const f = resolveShape({ ...RECT, h: { value: 5, show: 'none' } })!;
    assert.equal(shapeLeaksAnswer(f, '5'), false);
    assert.equal(shapeLeaksAnswer(f, '8'), true);
  });
  it('a key written as an equation or with a unit is read by what follows the «=»', () => {
    const all = resolveShape({ ...RT, c: { value: 10, show: 'given' } })!; // 6, 8, 10 all printed
    for (const k of ['10', '10 cm', '١٠ سم', 'c = 10 cm', 'AB = 10', 'الوتر = ١٠ سم', 'c=10']) assert.equal(shapeLeaksAnswer(all, k), true, k);
    assert.equal(shapeLeaksAnswer(all, '10 cm²'), true, 'the number is read through the squared unit');
    for (const k of ['x = 12 cm', 'A = 24 سم²', '24 cm^2']) assert.equal(shapeLeaksAnswer(all, k), false, k);
    assert.equal(shapeLeaksAnswer(all, 'a = 6 = 6'), false, 'more than one «=» is not judged');
  });
  it('a unit squared is read as the number, as the unit alone is', () => {
    const f = resolveShape({ ...RECT, h: { value: 5, show: 'unknown', letter: 'x' } })!;
    assert.equal(shapeAnswerAgrees(f, '5 cm²'), true);
    assert.equal(shapeAnswerAgrees(f, '٦ سم²'), false);
  });
  it('only a rectangle may have its unknown excuse a printed given (the square); a triangle that prints 8 and asks for 8 leaks', () => {
    const square = resolveShape({ ...RECT, w: { value: 8, show: 'given' }, h: { value: 8, show: 'unknown', letter: 'x' } })!;
    assert.equal(shapeLeaksAnswer(square, '8'), false);
    const tri8 = resolveShape({ ...TRI, base: { value: 8, show: 'given' }, height: { value: 8, show: 'unknown', letter: 'x' } })!;
    assert.equal(shapeLeaksAnswer(tri8, '8'), true);
    assert.equal(shapeLeaksAnswer(tri8, 'x = 8 cm'), true);
    const rt = resolveShape({ kind: 'shape', shape: 'right-triangle', unit: 'cm', a: { value: 6, show: 'given' }, b: { value: 8, show: 'given' }, c: { value: 10, show: 'unknown', letter: 'x' } })!;
    assert.equal(shapeLeaksAnswer(rt, '10'), false);
  });
  it('words are never a leak', () => {
    assert.equal(shapeLeaksAnswer(rect, 'ثمانية'), false);
    assert.equal(shapeLeaksAnswer(tri, ''), false);
  });
  it('is reached through figureLeaksAnswer, and angles are unchanged', () => {
    assert.equal(figureLeaksAnswer(rect, '8'), true);
    assert.equal(figureLeaksAnswer(tri, '6'), false);
    const ang = resolveFigure({ kind: 'angles', rays: [{ deg: 0 }, { deg: 50 }, { deg: 180 }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }] })!;
    assert.equal(figureLeaksAnswer(ang, '50'), true);
    assert.equal(figureLeaksAnswer(ang, '130'), false);
  });
});
