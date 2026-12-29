import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  circleAngle, figureAltText, figureAnswerAgrees, figureLeaksAnswer, figureSvg, layoutCircle, resolveFigure,
  type CircleFigure,
} from '../index.ts';

// A diameter AB, C above it with AC = CB, and the angle at A unknown.
const HALF = {
  kind: 'circle',
  center: 'O',
  points: [{ label: 'A', deg: 180 }, { label: 'B', deg: 0 }, { label: 'C', deg: 90 }],
  segments: [['A', 'B'], ['A', 'C'], ['C', 'B']],
  ticks: [['A', 'C'], ['C', 'B']],
  angles: [{ at: 'A', from: 'C', to: 'B', unknown: 'x' }],
};

// Two tangents meeting outside at P, 106° between them.
const TANGENTS = {
  kind: 'circle',
  points: [{ label: 'A', deg: 265 }, { label: 'B', deg: 85 }, { label: 'C', deg: 339 }],
  outside: [{ label: 'P', meet: [['A'], ['C']] }],
  segments: [['A', 'B'], ['B', 'C'], ['A', 'C'], ['A', 'P'], ['C', 'P']],
  angles: [{ at: 'P', from: 'A', to: 'C', given: 106 }, { at: 'C', from: 'A', to: 'P', unknown: 'a' }],
};

const ok = (raw: unknown) => resolveFigure(raw) as CircleFigure | null;

describe('circle gate', () => {
  it('accepts a figure drawn to its own measures and returns it unchanged', () => {
    assert.deepEqual(ok(HALF), HALF);
    assert.deepEqual(ok(TANGENTS), TANGENTS);
  });

  it('measures any angle of the drawing, at a point on the circle, the centre or outside', () => {
    const f = ok(TANGENTS)!;
    assert.ok(Math.abs(circleAngle(f, 'P', 'A', 'C')! - 106) < 0.01);
    assert.ok(Math.abs(circleAngle(f, 'C', 'A', 'P')! - 37) < 0.01);
    assert.ok(Math.abs(circleAngle(f, 'B', 'A', 'C')! - 37) < 0.01);
    assert.ok(Math.abs(circleAngle(ok(HALF)!, 'O', 'A', 'C')! - 90) < 0.01);
  });

  it('reads a direction along the tangent at a point', () => {
    const f = ok({
      kind: 'circle',
      points: [{ label: 'A', deg: 90 }, { label: 'B', deg: 240 }, { label: 'C', deg: 300 }],
      segments: [['A', 'B'], ['A', 'C'], ['B', 'C']],
      tangents: ['A'],
      angles: [{ at: 'A', from: 'A-', to: 'C', unknown: 'b' }],
    })!;
    assert.ok(Math.abs(circleAngle(f, 'A', 'A-', 'C')! - 75) < 0.01);
    assert.ok(Math.abs(circleAngle(f, 'A', 'A+', 'B')! - 75) < 0.01);
    assert.ok(Math.abs(circleAngle(f, 'A', 'B', 'C')! - 30) < 0.01);
  });

  it('refuses a drawing that would lie or that it cannot draw', () => {
    const cases: [string, unknown][] = [
      ['a printed measure the drawing does not have', { ...TANGENTS, angles: [{ at: 'P', from: 'A', to: 'C', given: 100 }] }],
      ['unequal sides marked equal', { ...HALF, ticks: [['A', 'C'], ['A', 'B']] }],
      ['a segment to no point', { ...HALF, segments: [['A', 'Z']] }],
      ['O without a centre', { ...HALF, center: undefined, segments: [['A', 'O']] }],
      ['two points in one place', { ...HALF, points: [{ label: 'A', deg: 0 }, { label: 'B', deg: 3 }, { label: 'C', deg: 90 }] }],
      ['a value as a label', { ...HALF, angles: [{ at: 'A', from: 'C', to: 'B', unknown: '45' }] }],
      ['lines that never meet', { ...TANGENTS, outside: [{ label: 'P', meet: [['A', 'B'], ['A', 'B']] }] }],
      ['an extra key', { ...HALF, note: 'x = 45' }],
    ];
    for (const [why, raw] of cases) assert.equal(ok(JSON.parse(JSON.stringify(raw))), null, why);
  });

  it('judges a bare-number key against the drawing', () => {
    const f = ok(TANGENTS)!;
    assert.equal(figureAnswerAgrees(f, '37'), true);
    assert.equal(figureAnswerAgrees(f, '50'), false);
    assert.equal(figureLeaksAnswer(f, '106'), true);
    assert.equal(figureLeaksAnswer(f, '37'), false);
  });
});

describe('circle drawing', () => {
  it('prints the given measure and the unknown’s letter, never the unknown’s value', () => {
    const svg = figureSvg(ok(TANGENTS)!, { lang: 'ar' });
    assert.match(svg, />\u2066106°\u2069</);
    assert.match(svg, />a</);
    const printed = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]);
    assert.ok(printed.length > 0 && !printed.some(t => t!.includes('37')), printed.join(' '));
    assert.match(svg, /direction="ltr"/);
  });

  it('keeps every mark and letter inside the box, on a phone width too', () => {
    for (const raw of [HALF, TANGENTS]) {
      for (const box of [{ w: 280, h: 200 }, { w: 480, h: 320 }]) {
        for (const p of layoutCircle(ok(raw)!, box, 'ar').prims) {
          const pts = p.t === 'line' ? [p.a, p.b] : p.t === 'path' ? [] : [p.at];
          for (const q of pts) {
            assert.ok(q.x >= 0 && q.x <= box.w && q.y >= 0 && q.y <= box.h, `${p.t} ${q.x},${q.y} in ${box.w}x${box.h}`);
          }
        }
      }
    }
  });

  it('describes the drawing in words without solving it', () => {
    const alt = figureAltText(ok(TANGENTS)!, 'ar');
    assert.match(alt, /دائرة/);
    assert.match(alt, /106/);
    assert.ok(!alt.includes('37'));
  });
});
