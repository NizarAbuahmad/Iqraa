import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  figureAltText, figureAnswerAgrees, figureLeaksAnswer, figureSvg, layoutTriangles, resolveFigure, solveTriangle,
  type Prim, type TrianglesFigure,
} from '../index.ts';

const tri = (extra: Record<string, unknown> = {}, vertices = ['A', 'B', 'C']) => ({ vertices, ...extra });
const fig = (...triangles: unknown[]) => ({ kind: 'triangles', triangles });
const ok = (raw: unknown) => resolveFigure(raw) as TrianglesFigure | null;

// The textbook's page-141 figure: y° is the unknown at M, a 63° corner at L, and a right angle at O.
const PAGE_141 = fig(tri({ angles: { a: { unknown: 'y' }, b: { given: 63 }, c: { right: true } } }, ['M', 'L', 'O']));

describe('triangles gate', () => {
  it('accepts the page-141 figure and returns it unchanged', () => {
    const f = ok(PAGE_141);
    assert.ok(f);
    assert.equal(f!.kind, 'triangles');
    assert.deepEqual(f!.triangles[0]!.vertices, ['M', 'L', 'O']);
  });

  it('accepts two congruent triangles with ticks, arcs and printed lengths', () => {
    const f = ok({
      kind: 'triangles',
      unit: 'cm',
      triangles: [
        tri({ sides: { ab: { ticks: 1, given: 5 }, bc: { ticks: 2 } }, angles: { b: { arcs: 1 } } }),
        tri({ sides: { ab: { ticks: 1, given: 5 }, bc: { ticks: 2 } }, angles: { b: { arcs: 1 } } }, ['D', 'E', 'F']),
      ],
    });
    assert.ok(f);
  });

  it('refuses what it cannot draw or would make say two things', () => {
    const cases: [string, unknown][] = [
      ['no triangles', { kind: 'triangles', triangles: [] }],
      ['three triangles', fig(tri(), tri({}, ['D', 'E', 'F']), tri({}, ['G', 'H', 'I']))],
      ['extra top-level key', { ...fig(tri()), note: 'x' }],
      ['extra triangle key', fig({ ...tri(), shape: 'right' })],
      ['reused vertex across triangles', fig(tri(), tri())],
      ['Arabic-digit-free but digit label', fig(tri({}, ['A', 'B', 'C5']))],
      ['two unknowns', fig(tri({ angles: { a: { unknown: 'x' }, b: { unknown: 'y' } } }))],
      ['unknown letter equals a vertex', fig(tri({ angles: { a: { unknown: 'b' }, b: { given: 40 } } }))],
      ['given 90 instead of the square', fig(tri({ angles: { a: { given: 90 } } }))],
      ['right and given on one corner', fig(tri({ angles: { a: { right: true, given: 40 } } }))],
      ['angles that sum past 180', fig(tri({ angles: { a: { given: 100 }, b: { given: 80 }, c: { given: 40 } } }))],
      ['two right angles', fig(tri({ angles: { a: { right: true }, b: { right: true } } }))],
      ['a length without a unit', fig(tri({ sides: { ab: { given: 5 } } }))],
      ['a unit without a length', { ...fig(tri()), unit: 'cm' }],
      ['one tick count, two lengths', { ...fig(tri({ sides: { ab: { ticks: 1, given: 5 }, bc: { ticks: 1, given: 6 } } })), unit: 'cm' }],
      ['sides that cannot close', { ...fig(tri({ sides: { ab: { given: 1 }, bc: { given: 1 }, ca: { given: 9 } } })), unit: 'cm' }],
      ['an unknown the marks cannot decide', fig(tri({ angles: { a: { unknown: 'x' } } }))],
      ['a fractional measure', fig(tri({ angles: { a: { given: 40.5 } } }))],
      ['four ticks', { ...fig(tri({ sides: { ab: { ticks: 4 } } })) }],
      ['an empty mark', fig(tri({ angles: { a: {} } }))],
    ];
    for (const [name, raw] of cases) assert.equal(resolveFigure(raw), null, name);
  });
});

describe('triangles solver', () => {
  const solve = (extra: Record<string, unknown>) => solveTriangle(ok(fig(tri(extra)))!.triangles[0]!);

  it('finds the third angle from the sum', () => {
    const s = solve({ angles: { a: { given: 63 }, b: { right: true }, c: { unknown: 'y' } } });
    assert.deepEqual(s!.deg, [63, 90, 27]);
    assert.equal(s!.exact, true);
  });

  it('reads equal arcs and equal ticks as equal angles', () => {
    assert.deepEqual(solve({ angles: { a: { given: 40, arcs: 1 }, b: { arcs: 1 } } })!.deg, [40, 40, 100]);
    // ab = bc (ticks) makes the corners opposite them, c and a, equal.
    assert.deepEqual(solve({ sides: { ab: { ticks: 1 }, bc: { ticks: 1 } }, angles: { a: { given: 70 } } })!.deg, [70, 40, 70]);
  });

  it('draws an equilateral triangle from three equal tick counts', () => {
    const s = solve({ sides: { ab: { ticks: 1 }, bc: { ticks: 1 }, ca: { ticks: 1 } } });
    for (const d of s!.deg) assert.ok(Math.abs(d - 60) < 1e-9);
  });

  it('is not exact when more than one angle is free, and never makes unmarked corners equal', () => {
    const s = solve({ angles: { a: { given: 40 } } });
    assert.equal(s!.exact, false);
    assert.ok(Math.abs(s!.deg[1]! - s!.deg[2]!) > 1);
    assert.ok(Math.abs(s!.deg.reduce((x, y) => x + y, 0) - 180) < 1e-9);
  });

  it('is null for marks that contradict', () => {
    assert.equal(solveTriangle({ vertices: ['A', 'B', 'C'], angles: { a: { given: 50, arcs: 1 }, b: { given: 60, arcs: 1 } } }), null);
  });
});

describe('triangles never answer their own question', () => {
  const f = ok(PAGE_141)!;

  it('prints the unknown as its letter and no number equal to it', () => {
    for (const lang of ['ar', 'en'] as const) {
      const d = layoutTriangles(f, { w: 320, h: 220 }, lang);
      const text = d.prims.filter((p): p is Extract<Prim, { t: 't' | 'text' }> => p.t === 'text').map(p => p.s).join(' ');
      assert.ok(/y|[?؟]/.test(text) || lang === 'ar');
      assert.ok(!/(?<![0-9٠-٩])(27|٢٧)(?![0-9٠-٩])/.test(text), `${lang}: ${text}`);
      assert.ok(!/(27|٢٧)/.test(figureAltText(f, lang)), `${lang} alt`);
      const printed = [...figureSvg(f, { lang }).matchAll(/>([^<]*)</g)].map(m => m[1]).join(' ');
      assert.ok(!/(?<![0-9٠-٩])(27|٢٧)(?![0-9٠-٩])/.test(printed), `${lang} svg text: ${printed}`);
    }
  });

  it('judges a bare-number key by the solved unknown', () => {
    assert.equal(figureAnswerAgrees(f, '27'), true);
    assert.equal(figureAnswerAgrees(f, 'y = 27°'), true);
    assert.equal(figureAnswerAgrees(f, '٢٧'), true);
    assert.equal(figureAnswerAgrees(f, '63'), false);
    assert.equal(figureAnswerAgrees(f, 'مجموع الزوايا'), true, 'words cannot be judged');
  });

  it('flags a key that is read straight off an unmarked figure', () => {
    const plain = ok(fig(tri({ angles: { a: { given: 63 } } })))!;
    assert.equal(figureLeaksAnswer(plain, '63'), true);
    // With an unknown, a wrong number is `figureAnswerAgrees`' to refuse and a right one is not a leak.
    assert.equal(figureLeaksAnswer(f, '27'), false);
    // Ticks relate parts of the figure: «DE = 5» is what they prove.
    const marked = ok({ ...fig(tri({ sides: { ab: { ticks: 1, given: 5 } } })), unit: 'cm' })!;
    assert.equal(figureLeaksAnswer(marked, '5'), false);
  });
});

describe('triangles layout', () => {
  const figures: TrianglesFigure[] = [
    ok(PAGE_141)!,
    ok({
      kind: 'triangles', unit: 'cm',
      triangles: [
        tri({ sides: { ab: { ticks: 1, given: 5 }, bc: { ticks: 2, given: 7 }, ca: { ticks: 3, given: 4 } }, angles: { a: { arcs: 1, given: 20 }, b: { arcs: 2, given: 60 }, c: { unknown: 'x' } } }),
        tri({ sides: { ab: { ticks: 1 }, bc: { ticks: 2 }, ca: { ticks: 3 } }, angles: { a: { arcs: 1 }, b: { arcs: 2, given: 25 } } }, ['D', 'E', 'F']),
      ],
    })!,
    ok(fig(tri({ sides: { ab: { ticks: 1 }, bc: { ticks: 1 }, ca: { ticks: 1 } } })))!,
    ok(fig(tri({ angles: { a: { given: 5 } } })))!, // a sliver
    ok(fig(tri({ angles: { b: { given: 170 } } })))!, // an obtuse sliver
  ];

  it('keeps every primitive finite and inside the box, in both languages and four box sizes', () => {
    for (const f of figures) {
      for (const lang of ['ar', 'en'] as const) {
        for (const [w, h] of [[262, 180], [320, 220], [480, 320], [600, 240]] as const) {
          for (const p of layoutTriangles(f, { w, h }, lang).prims) {
            const pts = p.t === 'line' ? [p.a, p.b] : p.t === 'text' || p.t === 'dot' ? [p.at] : [];
            for (const q of pts) {
              assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y));
              // A label may reach into the margin, never past the box.
              assert.ok(q.x >= 0 && q.x <= w && q.y >= 0 && q.y <= h, `${w}x${h} ${lang}: ${JSON.stringify(p)}`);
            }
          }
        }
      }
    }
  });

  it('draws the right angle as a square and the triangle to scale', () => {
    const d = layoutTriangles(ok(PAGE_141)!, { w: 320, h: 220 }, 'en');
    assert.ok(d.prims.some(p => p.t === 'path' && p.d.includes(' L ')), 'a right-angle square');
    const sides = d.prims.filter((p): p is Extract<Prim, { t: 'line' }> => p.t === 'line' && p.tone === 'ink');
    const len = (p: { a: { x: number; y: number }; b: { x: number; y: number } }) => Math.hypot(p.a.x - p.b.x, p.a.y - p.b.y);
    // 63° at L, 90° at O, 27° at M: the hypotenuse is opposite O, so it is the longest side.
    const ls = sides.slice(0, 3).map(len).sort((x, y) => y - x);
    assert.ok(Math.abs(ls[1]! / ls[0]! - Math.sin((63 * Math.PI) / 180)) < 0.02);
  });

  it('draws the unknown in the accent tone and the equal-side ticks as short lines', () => {
    const d = layoutTriangles(figures[1]!, { w: 480, h: 320 }, 'en');
    assert.ok(d.prims.some(p => p.t === 'text' && p.tone === 'accent'));
    assert.ok(d.prims.filter(p => p.t === 'line').length > 6 * 2);
  });
});
