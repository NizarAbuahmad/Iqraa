import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureSvg } from '../svg.ts';
import { resolveFigure } from '../gate.ts';
import { COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TENS, COUNTERS_TWO } from './countersGen.ts';
import { LINE_COUNT_JUMPS, LINE_JUMP_ADD } from './lineGen.ts';

describe('figureSvg', () => {
  it('draws a graph: a curve, a point, its label', () => {
    const svg = figureSvg(resolveFigure({ kind: 'function-graph', functions: [{ expr: 'x^2 - 4', label: 'f' }], x: [-3, 3], points: [{ at: 2, label: 'A' }] })!);
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
    assert.equal((svg.match(/<polyline /g) ?? []).length, 1);
    assert.equal((svg.match(/<circle /g) ?? []).length, 1);
    assert.ok(svg.includes('>f<') && svg.includes('>A<'));
  });
  it('draws vectors: a shaft and a head each, dashes for components', () => {
    const svg = figureSvg(resolveFigure({ kind: 'vectors', vectors: [{ from: [0, 0], to: [3, 2], label: 'u' }], components: true })!);
    assert.equal((svg.match(/<polygon /g) ?? []).length, 1);
    assert.ok(svg.includes('stroke-dasharray'));
  });
  it('escapes text and names the axes for the language', () => {
    const f = resolveFigure({ kind: 'function-graph', functions: [{ expr: 'x' }], x: [-2, 2] })!;
    assert.ok(figureSvg(f, { lang: 'ar' }).includes('>س<'));
    assert.ok(figureSvg(f, { lang: 'en' }).includes('>x<'));
    assert.ok(!figureSvg(f).includes('<script'));
  });
  it('clips everything to the box, since curves are laid out far outside it', () => {
    const svg = figureSvg(resolveFigure({ kind: 'function-graph', functions: [{ expr: '1/x' }], x: [-2, 2] })!, { width: 300, height: 200 });
    assert.ok(svg.includes('overflow="hidden"'), 'root svg clips');
    const id = /<clipPath id="([^"]+)"><rect width="300" height="200"\/><\/clipPath>/.exec(svg)?.[1];
    assert.ok(id, 'clipPath over the box');
    assert.ok(svg.includes(`clip-path="url(#${id})"`), 'drawing is wrapped in the clip');
  });
});

describe('figureSvg for a shape', () => {
  const rect = resolveFigure({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'unknown', letter: 'x' } })!;
  it('draws the sides and the labels, with an alt text, and no layout of the coordinate plane', () => {
    const svg = figureSvg(rect, { lang: 'en', width: 300, height: 200 });
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
    assert.equal((svg.match(/<line /g) ?? []).length, 4);
    assert.ok(svg.includes('>8 cm<') && svg.includes('>x<'));
    assert.ok(svg.includes('aria-label="Rectangle'));
    assert.ok(!svg.includes('>5 cm<') && !/NaN|Infinity/.test(svg));
    assert.ok(figureSvg(rect, { lang: 'ar' }).includes('٨ سم'));
  });
  it('draws a circle as one path', () => {
    const svg = figureSvg(resolveFigure({ kind: 'shape', shape: 'circle', unit: 'cm', measure: 'radius', len: { value: 7, show: 'given' } })!, { lang: 'en' });
    assert.equal((svg.match(/<path /g) ?? []).length, 1);
  });
});

describe('figureSvg for a number line', () => {
  const add = resolveFigure(LINE_JUMP_ADD)!;
  it('draws the line, its 21 ticks, five arcs with arrowheads, two dots and the labels, with an alt text', () => {
    const svg = figureSvg(add, { lang: 'en', width: 400, height: 180 });
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
    assert.equal((svg.match(/<line /g) ?? []).length, 22);
    assert.equal((svg.match(/<path /g) ?? []).length, 10);
    assert.equal((svg.match(/<circle /g) ?? []).length, 2);
    assert.ok(svg.includes('>0<') && svg.includes('>20<') && svg.includes('>6<') && svg.includes('>?<'));
    assert.ok(!svg.includes('>11<') && !/NaN|Infinity/.test(svg));
    assert.ok(svg.includes('aria-label="Number line from 0 to 20'));
  });
  it('prints Arabic-Indic digits and «؟» in Arabic, and never the unknown’s value', () => {
    const svg = figureSvg(add, { lang: 'ar' });
    assert.ok(svg.includes('٢٠') && svg.includes('٦') && svg.includes('؟'));
    const printed = (svg.match(/>[^<]+</g) ?? []).join('');
    assert.ok(!printed.includes('١١') && !printed.includes('11'), printed);
  });
  it('a count line draws every given point and no unknown', () => {
    const svg = figureSvg(resolveFigure(LINE_COUNT_JUMPS)!, { lang: 'en' });
    assert.equal((svg.match(/<circle /g) ?? []).length, 2);
    assert.ok(!svg.includes('>?<'));
  });
});

describe('figureSvg for counters', () => {
  it('prints nothing: no <text> element, whatever the figure or language, and an alt text that states no count', () => {
    for (const fx of [COUNTERS_TENS, COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TWO]) {
      for (const lang of ['ar', 'en'] as const) {
        const svg = figureSvg(resolveFigure(fx)!, { lang, width: 400, height: 200 });
        assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
        assert.ok(!svg.includes('<text'), svg);
        assert.ok(!/NaN|Infinity/.test(svg));
        assert.ok(/aria-label="[^"]+"/.test(svg));
        assert.ok(!/aria-label="[^"]*[0-9٠-٩]/.test(svg), 'no digit in the alt');
      }
    }
  });
  it('draws the units: 34 is three rods and four cubes; six filled of a ten-frame is ten cells and six dots; 15 crossed 6 is 15 dots and 12 lines', () => {
    const t = figureSvg(resolveFigure(COUNTERS_TENS)!, { lang: 'en' });
    assert.equal((t.match(/<path /g) ?? []).length, 7);
    const f = figureSvg(resolveFigure(COUNTERS_FRAME)!, { lang: 'ar' });
    assert.equal((f.match(/<path /g) ?? []).length, 10);
    assert.equal((f.match(/<circle /g) ?? []).length, 6);
    const g = figureSvg(resolveFigure(COUNTERS_TAKEN)!, { lang: 'en' });
    assert.equal((g.match(/<circle /g) ?? []).length, 15);
    assert.equal((g.match(/<line /g) ?? []).length, 12);
  });
});
