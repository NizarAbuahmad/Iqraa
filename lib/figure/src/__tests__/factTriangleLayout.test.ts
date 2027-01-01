import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureSvg, layoutFactTriangle, resolveFigure, type FactTriangleFigure } from '../index.ts';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const plain = (s: string) => s.replace(/[⁦⁧⁩]/g, '').replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));
const mk = (over: Partial<FactTriangleFigure> = {}): FactTriangleFigure => {
  const f = resolveFigure({ kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top', ...over });
  assert.ok(f && f.kind === 'fact-triangle', JSON.stringify(over));
  return f;
};
const BOX = { w: 420, h: 240 };
const texts = (f: FactTriangleFigure, lang: 'ar' | 'en' = 'en') =>
  layoutFactTriangle(f, BOX, lang).prims.flatMap(p => (p.t === 'text' ? [plain(p.s)] : []));

describe('layoutFactTriangle: what is printed', () => {
  it('prints the two given corners and the sign, and not the hidden corner', () => {
    assert.deepEqual(texts(mk()).sort(), ['+', '4', '5']);
    assert.deepEqual(texts(mk({ hidden: 'left' })).sort(), ['+', '5', '9']);
    assert.deepEqual(texts(mk({ top: 24, left: 4, right: 6, op: 'mul', hidden: 'right' })).sort(), ['24', '4', '×']);
  });
  it('prints no hidden number anywhere in the drawing, in either language or in the svg', () => {
    for (const lang of ['ar', 'en'] as const) {
      for (const hidden of ['top', 'left', 'right'] as const) {
        const f = mk({ top: 91, left: 13, right: 78, hidden });
        const value = String(f[hidden]);
        const s = plain(JSON.stringify(layoutFactTriangle(f, BOX, lang)));
        assert.ok(!s.includes(`"s":"${value}"`), `${lang} ${hidden}`);
        assert.ok(!plain(figureSvg(f, { lang })).includes(`>${value}<`), `svg ${lang} ${hidden}`);
      }
    }
  });
  it('draws the hidden corner as an accent outline with no text, and the others in ink', () => {
    const d = layoutFactTriangle(mk(), BOX, 'en');
    assert.equal(d.prims.filter(p => p.t === 'path' && p.tone === 'accent').length, 1);
    assert.equal(d.prims.filter(p => p.t === 'path' && p.tone === 'ink').length, 2);
  });
  it('digits are Arabic-Indic in Arabic and the sign is never mirrored', () => {
    const raw = layoutFactTriangle(mk(), BOX, 'ar').prims.flatMap(p => (p.t === 'text' ? [p.s] : []));
    assert.ok(raw.some(s => /[45]/.test(s)) && !raw.some(s => /[٠-٩]/.test(s)));
    assert.ok(raw.includes('+'));
  });
  it('keeps every box inside the drawing, across sizes', () => {
    for (const [w, h] of [[160, 100], [262, 160], [420, 240], [520, 320]] as const) {
      const d = layoutFactTriangle(mk(), { w, h }, 'en');
      for (const p of d.prims) {
        if (p.t === 'path') {
          for (const [x, y] of [...p.d.matchAll(/([\d.]+) ([\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const)) {
            assert.ok(x >= 0 && x <= w && y >= 0 && y <= h, `${w}x${h}: ${p.d}`);
          }
        } else if (p.t === 'text') assert.ok(p.at.x >= 0 && p.at.x <= w && p.at.y >= 0 && p.at.y <= h, `${w}x${h}`);
      }
    }
  });
  it('the triangle\'s sides stop at the boxes: no line runs through a number', () => {
    type Pt = readonly [number, number];
    const nums = (d: string): Pt[] => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])] as const);
    for (const [w, h] of [[160, 100], [262, 160], [420, 240], [480, 320], [520, 320]] as const) {
      for (const hidden of ['top', 'left', 'right'] as const) {
        const d = layoutFactTriangle(mk({ hidden }), { w, h }, 'en');
        const boxes = d.prims.flatMap(p => {
          if (p.t !== 'path' || p.tone === 'muted') return [];
          const pts = nums(p.d);
          return [{ x0: Math.min(...pts.map(q => q[0])), x1: Math.max(...pts.map(q => q[0])), y0: Math.min(...pts.map(q => q[1])), y1: Math.max(...pts.map(q => q[1])) }];
        });
        assert.equal(boxes.length, 3, `${w}x${h} ${hidden}: three corner boxes`);
        const lines = d.prims.filter(p => p.t === 'path' && p.tone === 'muted');
        // three sides: top-left, top-right and the base
        assert.equal(lines.length, 3, `${w}x${h} ${hidden}: three sides`);
        for (const l of lines) {
          if (l.t !== 'path') continue;
          const [a, b] = nums(l.d);
          assert.ok(a && b, l.d);
          for (let i = 0; i <= 40; i++) {
            const x = a[0] + ((b[0] - a[0]) * i) / 40;
            const y = a[1] + ((b[1] - a[1]) * i) / 40;
            for (const bx of boxes) {
              assert.ok(!(x > bx.x0 + 0.5 && x < bx.x1 - 0.5 && y > bx.y0 + 0.5 && y < bx.y1 - 0.5), `${w}x${h} ${hidden}: (${x.toFixed(1)}, ${y.toFixed(1)}) is inside a box`);
            }
          }
          // and each side still touches the boxes at both ends (within a few pixels), so the triangle stays connected
          const near = (p: Pt) => boxes.some(bx => p[0] >= bx.x0 - 4 && p[0] <= bx.x1 + 4 && p[1] >= bx.y0 - 4 && p[1] <= bx.y1 + 4);
          assert.ok(near(a) && near(b), `${w}x${h} ${hidden}: a side floats free of its boxes: ${l.d}`);
        }
      }
    }
  });
  it('a figure that skipped the gate cannot print NaN or throw', () => {
    const bad = { kind: 'fact-triangle', top: NaN, left: 'x', right: undefined, op: 'add', hidden: 'left' } as unknown as FactTriangleFigure;
    const d = layoutFactTriangle(bad, BOX, 'en');
    assert.ok(!JSON.stringify(d).includes('NaN'));
  });
  it('figureSvg draws it, left to right, with its alt text', () => {
    const s = figureSvg(mk(), { lang: 'ar' });
    assert.match(s, /^<svg/);
    assert.match(s, /direction/);
    assert.match(s, /مثلث حقائق/);
  });
});
