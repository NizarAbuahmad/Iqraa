import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FIGURE_LIMITS, arcSpan, figureAnswerAgrees, parseLinear, resolveFigure, type AnglesFigure } from '../index.ts';

/** Two lines crossing: A–C and B–D. Spans: A→B 100, B→C 80 (unknown), C→D 100, D→A 80. */
export const CROSS = {
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 30, label: 'A' }, { deg: 130, label: 'B' }, { deg: 210, label: 'C' }, { deg: 310, label: 'D' }],
  arcs: [{ from: 0, to: 1, given: 100 }, { from: 1, to: 2, unknown: 'x' }],
} as const;
/** A line A–O–C with ray OB. */
export const STRAIGHT = {
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }],
} as const;
/** A right angle split by OB: 35 + 55. */
export const RIGHT = {
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 35, label: 'B' }, { deg: 90, label: 'C' }],
  arcs: [{ from: 0, to: 2, right: true }, { from: 0, to: 1, given: 35 }, { from: 1, to: 2, unknown: 'x' }],
} as const;
/** (3x+5)° and (x+115)° on a line: x = 15, spans 50 and 130. */
export const EXPR = {
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }],
  arcs: [{ from: 0, to: 1, expr: '3x+5' }, { from: 1, to: 2, expr: 'x+115' }],
} as const;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const with_ = (base: object, patch: object) => ({ ...clone(base), ...patch });

describe('angles gate: accepts', () => {
  for (const [name, fig] of Object.entries({ CROSS, STRAIGHT, RIGHT, EXPR })) {
    it(`${name}`, () => {
      const out = resolveFigure(fig) as AnglesFigure | null;
      assert.ok(out, name);
      assert.equal(out.kind, 'angles');
      assert.deepEqual(out.arcs.length, fig.arcs.length);
    });
  }
  it('accepts «؟» and "?" as the unknown, and stores "?"', () => {
    for (const u of ['?', '؟']) {
      const f = clone(STRAIGHT) as unknown as { arcs: { unknown?: string }[] };
      f.arcs[1]!.unknown = u;
      const out = resolveFigure(f) as AnglesFigure;
      assert.equal(out.arcs[1]!.unknown, '?');
    }
  });
  it('drops fields it does not know instead of carrying them', () => {
    const out = resolveFigure({ ...clone(STRAIGHT), note: 'x = 130', rays: STRAIGHT.rays.map(r => ({ ...r, value: 130 })) }) as AnglesFigure;
    assert.ok(!('note' in out));
    assert.ok(out.rays.every(r => !('value' in r)));
  });
});

describe('angles gate: the unknown never prints its value', () => {
  const bad = (label: string, mutate: (f: any) => void) =>
    it(`refuses ${label}`, () => {
      const f = clone(STRAIGHT) as any;
      mutate(f);
      assert.equal(resolveFigure(f), null);
    });
  bad('an unknown named «130»', f => { f.arcs[1].unknown = '130'; });
  bad('an unknown named «130°»', f => { f.arcs[1].unknown = '130°'; });
  bad('an unknown named by a number word', f => { f.arcs[1].unknown = 'ten'; });
  bad('an unknown that also carries a given', f => { f.arcs[1].given = 130; });
  bad('an unknown that also carries an expr', f => { f.arcs[1].expr = 'x+80'; });
  bad('an unknown named like a ray', f => { f.arcs[1].unknown = 'A'; });
  bad('an unknown named like the vertex', f => { f.arcs[1].unknown = 'O'; });
  bad('an arc with no mark at all', f => { delete f.arcs[1].unknown; });
});

describe('angles gate: refuses whole', () => {
  const bad = (label: string, mutate: (f: any) => void, base: object = STRAIGHT) =>
    it(label, () => {
      const f = clone(base) as any;
      mutate(f);
      assert.equal(resolveFigure(f), null);
    });
  bad('a given that disagrees with the drawn angle', f => { f.arcs[0].given = 60; });
  bad('a given of 0 or 180', f => { f.arcs[0].given = 180; });
  bad('a non-integer ray direction', f => { f.rays[1].deg = 50.5; });
  bad('a ray direction of 360', f => { f.rays[1].deg = 360; });
  bad('two rays closer than the minimum', f => { f.rays[1].deg = 10; f.arcs[0].given = 10; });
  bad('one ray', f => { f.rays = [f.rays[0]]; f.arcs = []; });
  bad('five rays', f => {
    f.rays = [0, 40, 80, 120, 160].map((deg, i) => ({ deg, label: 'ABCDE'[i] }));
    f.arcs = [{ from: 0, to: 1, given: 40 }];
  });
  bad('no arcs', f => { f.arcs = []; });
  bad('an arc to itself', f => { f.arcs[0].to = 0; });
  bad('an arc to a ray that does not exist', f => { f.arcs[0].to = 7; });
  bad('a reflex arc', f => { f.arcs[1] = { from: 2, to: 1, unknown: 'x' }; });
  bad('an arc with a ray strictly inside it', f => { f.arcs[1] = { from: 0, to: 2, unknown: 'x' }; });
  bad('the same arc twice', f => { f.arcs[1] = { from: 0, to: 1, unknown: 'x' }; });
  bad('a repeated ray label', f => { f.rays[1].label = 'A'; });
  bad('a ray label equal to the vertex', f => { f.rays[1].label = 'O'; });
  bad('a ray label that is a value', f => { f.rays[1].label = '50'; });
  bad('a right mark on a 50° arc', f => { f.arcs[0] = { from: 0, to: 1, right: true }; });
  bad('an expr that does not solve to a whole x', f => { f.arcs[0] = { from: 0, to: 1, expr: '3x+6' }; }, EXPR);
  bad('two exprs that disagree about x', f => { f.arcs[1] = { from: 1, to: 2, expr: 'x+110' }; }, EXPR);
  bad('an expr that is not linear', f => { f.arcs[0] = { from: 0, to: 1, expr: 'x^2' }; }, EXPR);
  bad('an expr with a coefficient above the limit', f => { f.arcs[0] = { from: 0, to: 1, expr: '10x' }; }, EXPR);
  bad('a label longer than three letters', f => { f.rays[1].label = 'ABCD'; });
});

describe('angles helpers', () => {
  it('arcSpan runs counter-clockwise and wraps', () => {
    assert.equal(arcSpan([350, 20], { from: 0, to: 1 }), 30);
    assert.equal(arcSpan([30, 130, 210, 310], { from: 3, to: 0 }), 80);
  });
  it('parseLinear', () => {
    assert.deepEqual(parseLinear('3x+5'), { a: 3, b: 5 });
    assert.deepEqual(parseLinear('x-10'), { a: 1, b: -10 });
    assert.deepEqual(parseLinear('2x'), { a: 2, b: 0 });
    for (const s of ['x^2', '10x', '3x+', '3 x + 5', '5', '3x+999', 'y+1']) assert.equal(parseLinear(s), null, s);
  });
});

describe('figureAnswerAgrees', () => {
  const fig = (f: object) => resolveFigure(f)!;
  it('the unknown angle’s measure agrees, in Latin or Arabic digits, with or without °', () => {
    for (const a of ['130', '130°', '١٣٠', '١٣٠°', ' 130 ']) assert.equal(figureAnswerAgrees(fig(STRAIGHT), a), true, a);
  });
  it('x agrees for an expr figure', () => {
    assert.equal(figureAnswerAgrees(fig(EXPR), '15'), true);
    assert.equal(figureAnswerAgrees(fig(EXPR), 'x = 15'), true);
  });
  it('a bare number unrelated to the figure does not', () => {
    assert.equal(figureAnswerAgrees(fig(STRAIGHT), '77'), false);
    assert.equal(figureAnswerAgrees(fig(EXPR), '16'), false);
  });
  it('an answer in words cannot be judged, so it passes', () => {
    assert.equal(figureAnswerAgrees(fig(STRAIGHT), 'زاويتان متكاملتان'), true);
  });
  it('other kinds always pass', () => {
    assert.equal(figureAnswerAgrees(fig({ kind: 'vectors', vectors: [{ from: [0, 0], to: [1, 1] }] }), '999'), true);
  });
});
