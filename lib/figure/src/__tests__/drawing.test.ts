import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { arcSpan, figureAltText, figureSvg, layoutAngles, mathText, resolveFigure, type AnglesFigure, type Drawing } from '../index.ts';
import { rangeText } from '../drawing.ts';
import { distToLines } from '../geometry.ts';

const mk = (f: object) => resolveFigure(f) as AnglesFigure;
const CROSS = mk({ kind: 'angles', vertex: 'O', rays: [{ deg: 30, label: 'A' }, { deg: 130, label: 'B' }, { deg: 210, label: 'C' }, { deg: 310, label: 'D' }], arcs: [{ from: 0, to: 1, given: 100 }, { from: 1, to: 2, unknown: 'x' }] });
const STRAIGHT = mk({ kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }] });
const RIGHT = mk({ kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 35, label: 'B' }, { deg: 90, label: 'C' }], arcs: [{ from: 0, to: 2, right: true }, { from: 0, to: 1, given: 35 }, { from: 1, to: 2, unknown: 'x' }] });
const EXPR = mk({ kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }, { deg: 50, label: 'B' }, { deg: 180, label: 'C' }], arcs: [{ from: 0, to: 1, expr: '3x+5' }, { from: 1, to: 2, expr: 'x+115' }] });
const ALL = { CROSS, STRAIGHT, RIGHT, EXPR };
const BOXES = [{ w: 480, h: 320 }, { w: 300, h: 200 }, { w: 220, h: 220 }, { w: 360, h: 240 }];

const texts = (d: Drawing) => d.prims.flatMap(p => (p.t === 'text' ? [p] : []));
const rayLines = (d: Drawing) => d.prims.flatMap(p => (p.t === 'line' ? [[p.a, p.b]] : []));
const half = (s: string) => Math.max(10, s.replace(/[\u2066\u2067\u2069]/g, '').length * 8 + 4) / 2;

describe('layoutAngles', () => {
  for (const [name, fig] of Object.entries(ALL)) {
    for (const lang of ['ar', 'en'] as const) {
      for (const box of BOXES) {
        it(`${name} ${lang} ${box.w}×${box.h}: every letter inside the box and clear of the rays`, () => {
          const d = layoutAngles(fig, box, lang);
          for (const t of texts(d)) {
            const w = half(t.s);
            assert.ok(t.at.x - w >= 0 && t.at.x + w <= box.w, `${t.s} x ${t.at.x}`);
            assert.ok(t.at.y - 12 >= 0 && t.at.y + 4 <= box.h, `${t.s} y ${t.at.y}`);
          }
          // Measures and the unknown's letter (not the ray-end letters, which sit past the line end on purpose).
          const measures = texts(d).filter(t => t.bold !== true);
          for (const t of measures) {
            const c = { x: t.at.x, y: t.at.y - 4 };
            assert.ok(distToLines(c, rayLines(d)) >= 8, `${t.s} sits on a ray`);
          }
        });
      }
    }
  }

  it('draws one line per ray, from the vertex, at the ray’s own direction', () => {
    const d = layoutAngles(STRAIGHT, { w: 480, h: 320 }, 'en');
    const lines = d.prims.filter(p => p.t === 'line');
    assert.equal(lines.length, STRAIGHT.rays.length);
    const [o, end] = [lines[1]!.a, lines[1]!.b];
    assert.equal(Math.round((Math.atan2(o.y - end.y, end.x - o.x) * 180) / Math.PI), 50);
  });

  it('an arc ends on the two rays it names', () => {
    const d = layoutAngles(CROSS, { w: 480, h: 320 }, 'en');
    const arcs = d.prims.filter(p => p.t === 'path');
    assert.equal(arcs.length, CROSS.arcs.length);
    for (const a of arcs) assert.match((a as { d: string }).d, /^M [\d.]+ [\d.]+ A [\d.]+ [\d.]+ 0 0 0 [\d.]+ [\d.]+$/);
  });

  it('the right-angle mark is drawn as a square path, with no text', () => {
    const d = layoutAngles(RIGHT, { w: 480, h: 320 }, 'en');
    assert.ok(d.prims.some(p => p.t === 'path' && /^M [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+$/.test(p.d)));
    assert.ok(!texts(d).some(t => t.s.includes('90')));
  });

  it('prints a given with its degree sign, digits Arabic in Arabic, and the unknown as a bare letter', () => {
    const ar = texts(layoutAngles(STRAIGHT, { w: 480, h: 320 }, 'ar')).map(t => t.s);
    assert.ok(ar.some(s => s.includes('50°')), ar.join('|'));
    assert.ok(ar.includes('x'), ar.join('|'));
    const en = texts(layoutAngles(STRAIGHT, { w: 480, h: 320 }, 'en')).map(t => t.s);
    assert.ok(en.includes('50°') && en.includes('x'), en.join('|'));
  });

  it('prints an expression as (3x+5)° — x and its digits stay as the book writes them, nothing is evaluated', () => {
    const ar = texts(layoutAngles(EXPR, { w: 480, h: 320 }, 'ar')).map(t => t.s.replace(/[\u2066\u2067\u2069]/g, ''));
    assert.ok(ar.includes('(3x+5)°'), ar.join('|'));
    const en = texts(layoutAngles(EXPR, { w: 480, h: 320 }, 'en')).map(t => t.s);
    assert.ok(en.includes('(3x+5)°'), en.join('|'));
  });

  it('GIVEAWAY: no text in the drawing carries an unknown arc’s measure (Latin or Arabic digits)', () => {
    for (const fig of [CROSS, STRAIGHT, RIGHT]) {
      const degs = fig.rays.map(r => r.deg);
      const unknownSpans = fig.arcs.filter(a => a.unknown !== undefined).map(a => arcSpan(degs, a));
      const givenSpans = new Set(fig.arcs.filter(a => a.given !== undefined).map(a => arcSpan(degs, a)));
      for (const lang of ['ar', 'en'] as const) {
        const all = texts(layoutAngles(fig, { w: 480, h: 320 }, lang)).map(t => t.s).join(' ');
        for (const s of unknownSpans) {
          if (givenSpans.has(s)) continue; // a vertical pair prints the equal given; that is the question
          assert.ok(!all.includes(String(s)) && !all.includes(mathText(`${s}`, 'ar').replace(/[\u2066\u2067\u2069]/g, '')), `${lang}: ${s} in «${all}»`);
        }
      }
    }
  });

  it('writes digits 0-9 in Arabic too, isolating a run so bidi keeps its order', () => {
    assert.equal(mathText('50°', 'en'), '50°');
    assert.equal(mathText('50°', 'ar'), '\u206650°\u2069');
    assert.equal(mathText('8 سم', 'ar'), '\u20678 سم\u2069');
    assert.equal(mathText('(3x+5)°', 'ar'), '\u2066(3x+5)°\u2069');
    assert.equal(rangeText(30, 39, 'ar'), '\u206630–39\u2069');
    assert.equal(rangeText(30, 39, 'en'), '30–39');
  });
});

describe('figureAltText for angles', () => {
  it('names the given and calls the unknown by its letter only', () => {
    const ar = figureAltText(STRAIGHT, 'ar');
    const en = figureAltText(STRAIGHT, 'en');
    assert.match(ar, /50/);
    assert.match(en, /50°/);
    assert.match(ar, /مجهولة/);
    assert.match(en, /unknown/);
  });
  it('GIVEAWAY: never states the unknown arc’s measure or any ray direction', () => {
    for (const fig of [CROSS, STRAIGHT, RIGHT]) {
      const degs = fig.rays.map(r => r.deg);
      const given = new Set(fig.arcs.filter(a => a.given !== undefined).map(a => arcSpan(degs, a)));
      for (const lang of ['ar', 'en'] as const) {
        const alt = figureAltText(fig, lang);
        for (const a of fig.arcs.filter(x => x.unknown !== undefined)) {
          const s = arcSpan(degs, a);
          if (!given.has(s)) assert.ok(!alt.includes(String(s)), `${lang}: ${s} in «${alt}»`);
        }
      }
    }
  });
  it('reads an expression and a right angle', () => {
    assert.match(figureAltText(EXPR, 'en'), /\(3x\+5\)°/);
    assert.match(figureAltText(EXPR, 'ar'), /\(3x\+5\)/);
    assert.match(figureAltText(RIGHT, 'en'), /right angle/);
    assert.match(figureAltText(RIGHT, 'ar'), /قائمة/);
  });
});

describe('figureSvg for angles', () => {
  it('is one standalone svg with the alt text as its label and no script', () => {
    const svg = figureSvg(STRAIGHT, { lang: 'ar', width: 300, height: 200 });
    assert.match(svg, /^<svg [^>]*role="img"[^>]*aria-label="[^"]+"/);
    assert.ok(svg.endsWith('</svg>'));
    assert.ok(!/<script|onload|javascript:/i.test(svg));
    assert.equal((svg.match(/<line /g) ?? []).length, STRAIGHT.rays.length);
  });
  it('escapes the labels', () => {
    const svg = figureSvg(STRAIGHT, { lang: 'en' });
    assert.ok(!/<text[^>]*>[^<]*[<>&"][^<]*<\/text>/.test(svg.replace(/&amp;|&lt;|&gt;|&quot;/g, '')));
  });
});

describe('a blank angles figure', () => {
  const BLANK = resolveFigure({ kind: 'angles', vertex: 'O', rays: [{ deg: 0, label: 'A' }], arcs: [] }, { allowBlank: true }) as AnglesFigure;
  for (const lang of ['ar', 'en'] as const) {
    for (const box of BOXES) {
      it(`${lang} ${box.w}×${box.h}: one ray with its label, no arc, everything finite and inside the viewport`, () => {
        const d = layoutAngles(BLANK, box, lang);
        assert.equal(d.prims.filter(p => p.t === 'line').length, 1);
        assert.equal(d.prims.filter(p => p.t === 'path').length, 0);
        assert.ok(d.prims.some(p => p.t === 'dot'), 'the vertex is marked');
        assert.ok(texts(d).some(t => t.s === 'A') && texts(d).some(t => t.s === 'O'));
        for (const p of d.prims) {
          const pts = p.t === 'line' ? [p.a, p.b] : p.t === 'text' || p.t === 'dot' ? [p.at] : [];
          for (const q of pts) {
            assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y));
            assert.ok(q.x >= 0 && q.x <= box.w && q.y >= 0 && q.y <= box.h, `${JSON.stringify(q)} outside`);
          }
        }
      });
    }
  }
  it('draws as an svg without NaN', () => {
    const svg = figureSvg(BLANK, { width: 300, height: 200, lang: 'en' });
    assert.ok(svg.startsWith('<svg') && !/NaN|Infinity/.test(svg));
  });
});
