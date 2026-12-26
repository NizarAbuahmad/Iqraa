import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureSvg } from '../svg.ts';
import { resolveFigure } from '../gate.ts';
import { BAR_FRUIT, BAR_SPARSE, DOT_QUIZ, DOT_SPARSE, PICTO_PETS, PICTO_TWO, STEM_AGES, STEM_EMPTY_ROW, randomBar, randomDot, randomPicto, randomStem } from './chartGen.ts';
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
  it('escapes text and names the axes x as the book does, in both languages', () => {
    const f = resolveFigure({ kind: 'function-graph', functions: [{ expr: 'x' }], x: [-2, 2] })!;
    assert.ok(figureSvg(f, { lang: 'ar' }).includes('>x<'));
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

describe('figureSvg for a chart', () => {
  const textsOf = (svg: string) => [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(m => m[1]!.replace(/[⁦⁧⁩]/g, ''));
  it('is a standalone svg with an alt that holds only the scale or key, in both languages, and no NaN', () => {
    for (const fx of [BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO]) {
      for (const lang of ['ar', 'en'] as const) {
        const svg = figureSvg(resolveFigure(fx)!, { lang, width: 400, height: 240 });
        assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'));
        assert.ok(!/NaN|Infinity/.test(svg));
        assert.ok(/aria-label="[^"]+"/.test(svg));
        const alt = /aria-label="([^"]*)"/.exec(svg)![1]!;
        assert.equal((alt.match(/[0-9٠-٩]+/g) ?? []).length, 1, alt);
      }
    }
  });
  it('a dot plot and a stem-and-leaf plot export finite svgs whose alt holds the axis range (two numbers) or the number of stems (one) and nothing else', () => {
    for (const [fx, n] of [[DOT_QUIZ, 2], [DOT_SPARSE, 2], [STEM_AGES, 1], [STEM_EMPTY_ROW, 1]] as const) {
      for (const lang of ['ar', 'en'] as const) {
        const svg = figureSvg(resolveFigure(fx)!, { lang, width: 400, height: 240 });
        assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>') && !/NaN|Infinity/.test(svg));
        const alt = /aria-label="([^"]*)"/.exec(svg)![1]!;
        assert.equal((alt.match(/[0-9٠-٩]+/g) ?? []).length, n, alt);
      }
    }
    const dots = figureSvg(resolveFigure(DOT_QUIZ)!, { lang: 'en', width: 400, height: 240 });
    assert.equal((dots.match(/<circle /g) ?? []).length, 14);
    assert.deepEqual(textsOf(dots), ['4', '5', '6', '7', '8', '9', '10']);
    const stem = figureSvg(resolveFigure(STEM_AGES)!, { lang: 'en', width: 400, height: 240 });
    assert.deepEqual(textsOf(stem).filter(t => /\d/.test(t)), ['1', '2', '5', '8', '2', '0', '3', '3', '4', '7', '3', '1', '4', '4', '2', '9']);
    assert.ok(textsOf(stem).includes('Stem') && textsOf(stem).includes('Leaf'));
    const ar = figureSvg(resolveFigure(STEM_AGES)!, { lang: 'ar', width: 400, height: 240 });
    assert.ok(textsOf(ar).includes('الساق') && textsOf(ar).includes('الورقة'));
    assert.ok(!textsOf(ar).some(t => /[0-9]/.test(t)));
  });
  it('a chart svg is drawn left to right whatever the page around it says: its end- and start-anchored labels sit on the side the layout chose', () => {
    // Found by looking at an Arabic print (`dir="rtl"` on the page): Chrome reads `text-anchor` start/end through the
    // inherited direction, so every bar-scale number and every stem sat on the wrong side of its x, on top of the axis.
    // A figure is never mirrored, so the root says so.
    for (const fx of [BAR_FRUIT, BAR_SPARSE, PICTO_PETS, PICTO_TWO, DOT_QUIZ, DOT_SPARSE, STEM_AGES, STEM_EMPTY_ROW]) {
      for (const lang of ['ar', 'en'] as const) {
        const svg = figureSvg(resolveFigure(fx)!, { lang, width: 400, height: 240 });
        const root = /^<svg [^>]*>/.exec(svg)![0];
        assert.ok(/ direction="ltr"/.test(root), root);
      }
    }
    // the reason: bar scales and stems are end-anchored, a stem-and-leaf header start-anchored
    const bar = figureSvg(resolveFigure(BAR_FRUIT)!, { lang: 'ar', width: 400, height: 240 });
    const stem = figureSvg(resolveFigure(STEM_AGES)!, { lang: 'ar', width: 400, height: 240 });
    assert.ok(/text-anchor="end"/.test(bar) && /text-anchor="end"/.test(stem) && /text-anchor="start"/.test(stem));
  });
  it('random dot and stem plots: finite svgs in both languages', () => {
    for (let seed = 1; seed <= 80; seed++) {
      for (const f of [randomDot(seed), randomStem(seed)]) {
        for (const lang of ['ar', 'en'] as const) assert.ok(!/NaN|Infinity/.test(figureSvg(f, { lang, width: 300, height: 240 })), JSON.stringify(f));
      }
    }
  });
  it('a bar chart prints its scale in the language’s digits and a name under each column, and draws one path a column', () => {
    const en = figureSvg(resolveFigure(BAR_FRUIT)!, { lang: 'en', width: 400, height: 240 });
    assert.deepEqual(textsOf(en).filter(t => /^\d+$/.test(t)).sort((a, b) => Number(a) - Number(b)), ['0', '2', '4', '6', '8', '10', '12']);
    assert.ok(['تفاح', 'موز', 'برتقال', 'عنب'].every(n => textsOf(en).includes(n)));
    assert.equal((en.match(/<path /g) ?? []).length, 4);
    const ar = figureSvg(resolveFigure(BAR_FRUIT)!, { lang: 'ar', width: 400, height: 240 });
    assert.deepEqual(textsOf(ar).filter(t => /^[٠-٩]+$/.test(t)).length, 7);
    assert.ok(!textsOf(ar).some(t => /[0-9]/.test(t)));
  });
  it('a picture graph draws one symbol a unit and one key line: 12 stars and a key, or 10 dots and a key', () => {
    const stars = figureSvg(resolveFigure(PICTO_PETS)!, { lang: 'en', width: 400, height: 240 });
    assert.equal((stars.match(/<path /g) ?? []).length, 12 + 1);
    assert.deepEqual(textsOf(stars).filter(t => /\d/.test(t)), ['= 2']);
    const dots = figureSvg(resolveFigure(PICTO_TWO)!, { lang: 'ar', width: 400, height: 240 });
    assert.equal((dots.match(/<circle /g) ?? []).length, 10 + 1);
    assert.deepEqual(textsOf(dots).filter(t => /[\d٠-٩]/.test(t)), ['= ١']);
  });
  it('200 random charts: every svg is finite and never prints a column’s value unless it is on the scale', () => {
    for (let seed = 1; seed <= 100; seed++) {
      for (const f of [randomBar(seed), randomPicto(seed)]) {
        for (const lang of ['ar', 'en'] as const) {
          const svg = figureSvg(f, { lang, width: 300, height: 240 });
          assert.ok(!/NaN|Infinity/.test(svg), JSON.stringify(f));
          if (f.mode === 'picto') {
            const printed = new Set(textsOf(svg).flatMap(t => (t.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? []).map(Number)));
            assert.deepEqual([...printed], [f.each], JSON.stringify(f));
          }
        }
      }
    }
  });
});
