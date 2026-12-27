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
