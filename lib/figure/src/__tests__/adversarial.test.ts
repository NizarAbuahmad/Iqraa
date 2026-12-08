import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureSvg } from '../svg.ts';
import { layoutFigure } from '../geometry.ts';
import { resolveFigure } from '../gate.ts';
import { figureAltText } from '../alt.ts';
import { layoutShape } from '../shapeLayout.ts';
import { RECT, TRI, RT, CIRCLE } from './shapeGen.ts';
import { LINE_COUNT_JUMPS, LINE_JUMP_ADD, LINE_JUMP_SUB, LINE_POINT } from './lineGen.ts';
import { layoutNumberLine } from '../numberLineLayout.ts';
import { layoutCounters } from '../countersLayout.ts';
import { COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TENS, COUNTERS_TWO } from './countersGen.ts';
import { layoutChart } from '../chartLayout.ts';
import { BAR_FRUIT, BAR_SPARSE, BOX_MARKS, BOX_NARROW, DBAR_SPORTS, DBAR_TIGHT, DOT_QUIZ, DOT_SPARSE, HIST_EDGE, HIST_HEIGHTS, LINE_FLAT_EDGE, LINE_TEMP, PICTO_PETS, PICTO_TWO, PIE_DEGREES, PIE_SPORTS, PIE_TWO, STEM_AGES, STEM_EMPTY_ROW, TALLY_CARS, TALLY_SPARSE } from './chartGen.ts';

// Figures the first gate accepted and every renderer then hung or threw on.
// Either the gate refuses them now, or they lay out and draw with finite numbers.
const g = (functions: unknown, x: unknown, y?: unknown) => ({ kind: 'function-graph', functions, x, ...(y ? { y } : {}) });

const probes: [string, unknown][] = [
  ['x [-50, -49.99999999999999]', g([{ expr: 'x' }], [-50, -49.99999999999999])],
  ['y [999.9999999999999, 1000]', g([{ expr: 'x' }], [-1, 1], [999.9999999999999, 1000])],
  ['10^12 + x/10000 on [-1, 1]', g([{ expr: '10^12 + x/10000' }], [-1, 1])],
  ['y [0, 1e-120]', g([{ expr: 'x' }], [-1, 1], [0, 1e-120])],
  ['x [0, 1e-300]', g([{ expr: 'x' }], [0, 1e-300])],
  ['10^300*x', g([{ expr: '10^300*x' }], [-1, 1])],
  ['1e8 + x/10000 on [-1, 1]', g([{ expr: '100000000 + x/10000' }], [-1, 1])],
  ['1000000*x on [-20, 20]', g([{ expr: '1000000*x' }], [-20, 20])],
];

describe('adversarial figures', () => {
  for (const [name, raw] of probes) {
    it(name, () => {
      const f = resolveFigure(raw);
      if (f === null) return;
      for (const [w, h] of [[480, 320], [300, 200]] as const) {
        if (f.kind === 'function-graph' || f.kind === 'vectors') {
          const lay = layoutFigure(f, { w, h });
          assert.ok(Number.isFinite(lay.viewport.sx) && Number.isFinite(lay.viewport.sy));
        }
        const svg = figureSvg(f, { width: w, height: h });
        assert.ok(!/NaN|Infinity/.test(svg), 'no NaN or Infinity in the svg');
        assert.ok(svg.length < 2_000_000, `svg is ${svg.length} bytes`);
      }
    });
  }
});

describe('blank angles figures are never accepted by default', () => {
  it('200 random objects near the blank shape: none resolves without the option', () => {
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    for (let i = 0; i < 200; i++) {
      const n = Math.floor(rnd() * 2);
      const x = {
        kind: 'angles',
        vertex: pick(['O', 'P', undefined, 'AB', '']),
        rays: Array.from({ length: n }, () => ({ deg: pick([0, 90, 359, 360, -1, 0.5, 45]), label: pick(['A', 'B', undefined, 'AB', 'O']) })),
        arcs: [],
      };
      assert.equal(resolveFigure(x), null, JSON.stringify(x));
    }
  });
});

describe('mutated near-valid shapes', () => {
  it('200 mutations never throw and never resolve unless they satisfy every rule', () => {
    let seed = 99;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const junk: unknown[] = [0, 101, 2.5, NaN, Infinity, -1, '8', null, undefined, true, [], {}, 'x', '٣', '12', { value: 3 }, { value: 3, show: 'given', letter: 'x' }, { value: 3, show: 'unknown' }, { value: 3, show: 'unknown', letter: 'ab' }, '__proto__'];
    const bases = [RECT, TRI, RT, CIRCLE];
    let accepted = 0;
    for (let i = 0; i < 200; i++) {
      const x = JSON.parse(JSON.stringify(pick(bases))) as Record<string, unknown>;
      const keys = Object.keys(x);
      const k = pick(keys);
      const how = Math.floor(rnd() * 5);
      if (how === 0) x[k] = pick(junk);
      else if (how === 1) delete x[k];
      else if (how === 2) x[pick(['extra', '__proto__', 'vertices', 'foot', 'center', 'unit'])] = pick(junk);
      else if (how === 3 && typeof x[k] === 'object' && x[k] !== null) (x[k] as Record<string, unknown>)[pick(['value', 'show', 'letter', 'zzz'])] = pick(junk);
      else x[k] = pick(['cm', 'km', 'rectangle', 'cuboid', 'radius', 'chord', 'shape']);
      let r: ReturnType<typeof resolveFigure> = null;
      assert.doesNotThrow(() => { r = resolveFigure(x); }, JSON.stringify(x));
      if (r === null) continue;
      accepted++;
      // Resolving its own output is a no-op, and everything downstream copes with it.
      assert.deepEqual(resolveFigure(r), r, JSON.stringify(x));
      const f = r as Parameters<typeof layoutShape>[0];
      assert.equal(f.kind, 'shape');
      for (const lang of ['ar', 'en'] as const) {
        assert.doesNotThrow(() => layoutShape(f, { w: 300, h: 200 }, lang));
        assert.ok(figureAltText(f, lang).length > 0);
      }
    }
    assert.ok(accepted < 150, `${accepted} accepted`);
  });
});

describe('mutated near-valid number lines', () => {
  it('200 mutations never throw, and what resolves resolves to itself and lays out', () => {
    let seed = 4242;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const junk: unknown[] = [0, 1, 21, 2.5, NaN, Infinity, -1, 1001, '8', null, undefined, true, [], {}, 'x', '٣', { at: 3 }, { at: 3, show: 'given', letter: 'x' }, { at: 3, show: 'unknown' }, { from: 1, to: 1 }, '__proto__', 'every'];
    const bases = [LINE_JUMP_ADD, LINE_JUMP_SUB, LINE_POINT, LINE_COUNT_JUMPS, { kind: 'number-line', from: 0, to: 50, step: 5, labels: 'ends', jumps: [{ from: 0, to: 5 }, { from: 5, to: 10 }] }];
    let accepted = 0;
    for (let i = 0; i < 200; i++) {
      const x = JSON.parse(JSON.stringify(pick(bases))) as Record<string, unknown>;
      const k = pick(Object.keys(x));
      const how = Math.floor(rnd() * 5);
      if (how === 0) x[k] = pick(junk);
      else if (how === 1) delete x[k];
      else if (how === 2) x[pick(['extra', '__proto__', 'points', 'jumps', 'labels', 'step'])] = pick(junk);
      else if (how === 3 && Array.isArray(x[k]) && (x[k] as unknown[]).length > 0) (x[k] as unknown[])[0] = pick(junk);
      else if (how === 3 && typeof x[k] === 'object' && x[k] !== null) (x[k] as Record<string, unknown>)[pick(['at', 'show', 'letter', 'from', 'to'])] = pick(junk);
      else x[k] = pick(['ends', 'every', 'none', 'km', 'number-line']);
      let r: ReturnType<typeof resolveFigure> = null;
      assert.doesNotThrow(() => { r = resolveFigure(x); }, JSON.stringify(x));
      if (r === null) continue;
      accepted++;
      assert.deepEqual(resolveFigure(r), r, JSON.stringify(x));
      const f = r as Parameters<typeof layoutNumberLine>[0];
      assert.equal(f.kind, 'number-line');
      for (const lang of ['ar', 'en'] as const) {
        assert.doesNotThrow(() => layoutNumberLine(f, { w: 300, h: 160 }, lang));
        assert.ok(figureAltText(f, lang).length > 0);
      }
    }
    assert.ok(accepted < 150, `${accepted} accepted`);
  });
});

describe('mutated near-valid counters', () => {
  it('200 mutations never throw, and what resolves resolves to itself and lays out', () => {
    let seed = 9137;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const junk: unknown[] = [0, 1, 9, 10, 20, 21, 2.5, NaN, Infinity, -1, -0, '8', null, undefined, true, [], {}, 'x', '٣', { n: 3 }, { n: 3, crossed: 9 }, { n: 0 }, '__proto__', 'groups'];
    const bases = [COUNTERS_TENS, COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TWO];
    let accepted = 0;
    for (let i = 0; i < 200; i++) {
      const x = JSON.parse(JSON.stringify(pick(bases))) as Record<string, unknown>;
      const k = pick(Object.keys(x));
      const how = Math.floor(rnd() * 5);
      if (how === 0) x[k] = pick(junk);
      else if (how === 1) delete x[k];
      else if (how === 2) x[pick(['extra', '__proto__', 'tens', 'ones', 'filled', 'frames', 'shape', 'groups'])] = pick(junk);
      else if (how === 3 && Array.isArray(x[k]) && (x[k] as unknown[]).length > 0) (x[k] as unknown[])[0] = pick(junk);
      else if (how === 3 && typeof x[k] === 'object' && x[k] !== null) (x[k] as Record<string, unknown>)[pick(['n', 'crossed'])] = pick(junk);
      else x[k] = pick(['base-ten', 'ten-frame', 'groups', 'circle', 'star', 'counters']);
      let r: ReturnType<typeof resolveFigure> = null;
      assert.doesNotThrow(() => { r = resolveFigure(x); }, JSON.stringify(x));
      if (r === null) continue;
      accepted++;
      assert.deepEqual(resolveFigure(r), r, JSON.stringify(x));
      const f = r as Parameters<typeof layoutCounters>[0];
      assert.equal(f.kind, 'counters');
      for (const lang of ['ar', 'en'] as const) {
        assert.doesNotThrow(() => layoutCounters(f, { w: 300, h: 160 }, lang));
        assert.ok(figureAltText(f, lang).length > 0);
      }
    }
    assert.ok(accepted < 150, `${accepted} accepted`);
  });
});

describe('mutated near-valid charts', () => {
  it('300 mutations never throw, and what resolves resolves to itself and lays out', () => {
    let seed = 4417;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)]!;
    const junk: unknown[] = [0, 1, 2, 3, 10, 11, 100, 101, 2.5, NaN, Infinity, -1, -0, '8', null, undefined, true, [], {}, 'x', '٣', 'a1', 'a b', ' a', 'abcdefghi', { name: 'a', value: 2 }, { name: 'a', n: 3 }, '__proto__', 'bar', 'picto', 'dot', 'star'];
    const bases = [BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO, DOT_QUIZ, DOT_SPARSE, STEM_AGES, STEM_EMPTY_ROW, TALLY_CARS, TALLY_SPARSE, LINE_TEMP, LINE_FLAT_EDGE, DBAR_SPORTS, DBAR_TIGHT, PIE_SPORTS, PIE_DEGREES, PIE_TWO, HIST_HEIGHTS, HIST_EDGE, BOX_MARKS, BOX_NARROW];
    let accepted = 0;
    for (let i = 0; i < 300; i++) {
      const x = JSON.parse(JSON.stringify(pick(bases))) as Record<string, unknown>;
      const k = pick(Object.keys(x));
      const how = Math.floor(rnd() * 5);
      if (how === 0) x[k] = pick(junk);
      else if (how === 1) delete x[k];
      else if (how === 2) x[pick(['extra', '__proto__', 'step', 'each', 'symbol', 'items', 'values', 'counts', 'rows', 'from', 'to', 'series', 'unit', 'unknown', 'total', 'width', 'tick', 'min', 'q1', 'median', 'q3', 'max'])] = pick(junk);
      else if (how === 3 && Array.isArray(x[k]) && (x[k] as unknown[]).length > 0) {
        const it = (x[k] as unknown[])[Math.floor(rnd() * (x[k] as unknown[]).length)] as Record<string, unknown>;
        if (it && typeof it === 'object') it[pick(['name', 'value', 'n', 'a', 'b', 'stem', 'leaves'])] = pick(junk);
        else (x[k] as unknown[])[0] = pick(junk);
      } else x[k] = pick(['bar', 'picto', 'chart', 'star', 'circle', 'dot', 'tally', 'line', 'double-bar', 'pie', 'histogram', 'box', 'percent', 'degree']);
      let r: ReturnType<typeof resolveFigure> = null;
      assert.doesNotThrow(() => { r = resolveFigure(x); }, JSON.stringify(x));
      if (r === null) continue;
      accepted++;
      assert.deepEqual(resolveFigure(r), r, JSON.stringify(x));
      const f = r as Parameters<typeof layoutChart>[0];
      assert.equal(f.kind, 'chart');
      for (const lang of ['ar', 'en'] as const) {
        assert.doesNotThrow(() => layoutChart(f, { w: 262, h: 238 }, lang));
        assert.ok(figureAltText(f, lang).length > 0);
        assert.ok(!/NaN|Infinity/.test(figureSvg(f, { lang, width: 300, height: 240 })));
      }
    }
    assert.ok(accepted < 200, `${accepted} accepted`);
  });
});
