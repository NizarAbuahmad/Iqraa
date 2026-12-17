import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { figureAnswerAgrees, figureLeaksAnswer, resolveFigure, shapeAnswerAgrees, shapeLeaksAnswer, type ShapeFigure } from '@workspace/figure';
import { SHAPE_FAMILIES, shapeFigureDraft, type ShapeFamily } from '../shapesFigure.ts';
import { GEOMETRY_TOPICS } from '../geometry.ts';
import { HOOKED, SEEDS, TIERS, drawGolden, seeded } from './shapesGoldenDraw.ts';
import type { Draft } from '../topicKit.ts';

const here = dirname(fileURLToPath(import.meta.url));
const GOLDEN: Record<string, string> = JSON.parse(readFileSync(join(here, 'fixtures', 'shapesGolden.json'), 'utf8'));

const N = 300;
const draws = (family: ShapeFamily, max?: number) =>
  Array.from({ length: N }, (_, i) => shapeFigureDraft(seeded(i * 104729 + 5), TIERS[i % 3]!, family, max === undefined ? {} : { max }));
const BY_FAMILY = Object.fromEntries(SHAPE_FAMILIES.map(f => [f, draws(f)])) as Record<ShapeFamily, Draft[]>;
const ALL: Array<{ family: ShapeFamily; d: Draft }> = SHAPE_FAMILIES.flatMap(f => BY_FAMILY[f].map(d => ({ family: f, d })));

const BARE = /^\d+$/;
const ARABIC_INDIC = /[٠-٩۰-۹]/;
const ARABIC_SCRIPT = /[؀-ۿ]/;
const fig = (d: Draft) => d.visual as ShapeFigure;
const given = (l: { value: number; show: string }) => (l.show === 'given' ? l.value : null);
/** The numbers a stem prints. */
const stemNumbers = (s: string) => (s.match(/\d+/g) ?? []).map(Number);

/** The answer, worked out again from the figure's own lengths (never from the generator's variables). */
function recompute(family: ShapeFamily, f: ShapeFigure, stem: string): string {
  switch (family) {
    case 'rect_perimeter': {
      assert.equal(f.shape, 'rectangle');
      if (f.shape !== 'rectangle') throw new Error();
      return String(2 * (f.w.value + f.h.value));
    }
    case 'rect_area': {
      if (f.shape !== 'rectangle') throw new Error();
      return String(f.w.value * f.h.value);
    }
    case 'rect_missing': {
      if (f.shape !== 'rectangle') throw new Error();
      const [P] = stemNumbers(stem);
      assert.equal(P, 2 * (f.w.value + f.h.value), `the perimeter in the stem fits the figure: ${stem}`);
      return String(f.h.value);
    }
    case 'triangle_area': {
      if (f.shape !== 'triangle') throw new Error();
      return String((f.base.value * f.height.value) / 2);
    }
    case 'triangle_height': {
      if (f.shape !== 'triangle') throw new Error();
      const [A] = stemNumbers(stem);
      assert.equal(A, (f.base.value * f.height.value) / 2, `the area in the stem fits the figure: ${stem}`);
      return String(f.height.value);
    }
    case 'pythagoras_hyp':
    case 'pythagoras_leg': {
      if (f.shape !== 'right-triangle') throw new Error();
      const { a, b, c } = f;
      assert.equal(a.value ** 2 + b.value ** 2, c.value ** 2, 'a² + b² = c²');
      const u = [a, b, c].find(l => l.show === 'unknown')!;
      return String(u.value);
    }
    case 'circle_circumference':
    case 'circle_area': {
      if (f.shape !== 'circle') throw new Error();
      const r = f.measure === 'radius' ? f.len.value : f.len.value / 2;
      const k = family === 'circle_circumference' ? 2 * r : r * r;
      return k === 1 ? 'π' : `${k}π`;
    }
  }
}

describe('shapeFigureDraft', () => {
  it('draws every family', () => {
    assert.deepEqual([...SHAPE_FAMILIES].sort(), ['circle_area', 'circle_circumference', 'pythagoras_hyp', 'pythagoras_leg', 'rect_area', 'rect_missing', 'rect_perimeter', 'triangle_area', 'triangle_height']);
  });

  it('every figure passes the gate unchanged', () => {
    for (const { d } of ALL) assert.deepEqual(resolveFigure(d.visual), d.visual, d.en);
  });

  it('the answer is recomputed from the figure, separately from the generator', () => {
    for (const { family, d } of ALL) assert.equal(d.answer, recompute(family, fig(d), d.ar), `${family}: ${d.en}`);
  });

  it('a bare-number answer agrees with the figure and does not leak it', () => {
    let bare = 0;
    for (const { d } of ALL) {
      if (!BARE.test(d.answer)) continue;
      bare++;
      assert.equal(shapeAnswerAgrees(fig(d), d.answer), true, d.en);
      assert.equal(shapeLeaksAnswer(fig(d), d.answer), false, d.en);
      assert.equal(figureAnswerAgrees(fig(d), d.answer), true, d.en);
      assert.equal(figureLeaksAnswer(fig(d), d.answer), false, d.en);
    }
    assert.ok(bare > 1500, `bare-number answers checked: ${bare}`);
  });

  it('a circle answer is in terms of π and its figure has no unknown', () => {
    for (const f of ['circle_circumference', 'circle_area'] as const) {
      for (const d of BY_FAMILY[f]) {
        assert.match(d.answer, /π$/, d.answer);
        const c = fig(d);
        assert.equal(c.shape, 'circle');
        if (c.shape === 'circle') assert.equal(c.len.show, 'given');
      }
    }
  });

  it('the answer is among the options once, and no wrong option equals it', () => {
    for (const { d } of ALL) {
      assert.equal(d.wrongs.length, 3, d.en);
      assert.ok(!d.wrongs.includes(d.answer), d.en);
      assert.equal(new Set([d.answer, ...d.wrongs]).size, 4, `options are distinct: ${d.en}`);
    }
  });

  it('a stem has no Arabic-Indic digit, an English one no Arabic script, and neither prints the figure’s given', () => {
    for (const { family, d } of ALL) {
      assert.doesNotMatch(d.ar, ARABIC_INDIC, d.ar);
      assert.doesNotMatch(d.en, ARABIC_SCRIPT, d.en);
      // the Pythagoras stems are «ما قيمة س؟» alone: the triangle is the only thing on the page to ask about
      if (!family.startsWith('pythagoras')) assert.match(d.ar, /في الشكل/, d.ar);
      const f = fig(d);
      const lens = f.shape === 'rectangle' ? [f.w, f.h] : f.shape === 'triangle' ? [f.base, f.height] : f.shape === 'right-triangle' ? [f.a, f.b, f.c] : [f.len];
      if (family === 'rect_missing' || family === 'triangle_height') {
        const printed = stemNumbers(d.ar);
        assert.equal(printed.length, 1, d.ar);
        assert.deepEqual(stemNumbers(d.en), printed, d.en);
        for (const l of lens) assert.notEqual(given(l), printed[0], `the stem's number is a given of the figure: ${d.ar}`);
      } else {
        assert.deepEqual(stemNumbers(d.ar), [], `no number in the stem: ${d.ar}`);
        assert.deepEqual(stemNumbers(d.en), [], d.en);
      }
    }
  });

  it('a question about x names the unknown «س» in Arabic, x in English, and the figure says x', () => {
    let asked = 0;
    for (const { family, d } of ALL) {
      const f = fig(d);
      const unknown = f.shape === 'rectangle' ? [f.w, f.h].find(l => l.show === 'unknown')
        : f.shape === 'triangle' ? [f.base, f.height].find(l => l.show === 'unknown')
        : f.shape === 'right-triangle' ? [f.a, f.b, f.c].find(l => l.show === 'unknown')
        : undefined;
      if (family.startsWith('circle') || family.endsWith('perimeter') || family === 'rect_area' || family === 'triangle_area') {
        assert.equal(unknown, undefined, `${family} has no unknown`);
        continue;
      }
      if (family === 'rect_missing') {
        // The drawing says «؟» and the stem asks for «the unknown side», not for a letter.
        assert.equal(unknown?.letter, '?', d.en);
        assert.match(d.ar, /ما طول الضلع المجهول؟$/, d.ar);
        assert.match(d.en, /What is the length of the unknown side\?$/, d.en);
        assert.doesNotMatch(d.ar, /قيمة س/, d.ar);
        assert.doesNotMatch(d.en, /\bx\b/, d.en);
        continue;
      }
      asked++;
      assert.equal(unknown?.letter, 'x', d.en);
      assert.match(d.ar, /ما قيمة س؟$/, d.ar);
      assert.doesNotMatch(d.ar, /\bx\b/, d.ar);
      assert.match(d.en, /(What is x\?|Find x\.)$/, d.en);
    }
    assert.ok(asked > 800, `x questions: ${asked}`);
  });

  it('the stems are the ones the brief wrote', () => {
    const one = (f: ShapeFamily) => BY_FAMILY[f][0]!;
    assert.equal(one('rect_perimeter').ar, 'ما محيط المستطيل المرسوم في الشكل؟');
    assert.equal(one('rect_perimeter').en, 'What is the perimeter of the rectangle in the figure?');
    assert.equal(one('rect_area').ar, 'ما مساحة المستطيل في الشكل؟');
    assert.equal(one('triangle_area').ar, 'ما مساحة المثلث في الشكل؟');
    assert.equal(one('pythagoras_hyp').ar, 'ما قيمة س؟');
    assert.equal(one('pythagoras_hyp').en, 'Find x.');
    assert.equal(one('circle_circumference').ar, 'ما محيط الدائرة في الشكل؟ (اترك الإجابة بدلالة π)');
    assert.equal(one('circle_area').ar, 'ما مساحة الدائرة في الشكل؟ (اترك الإجابة بدلالة π)');
    assert.match(one('rect_missing').ar, /^محيط المستطيل في الشكل \d+ سم\. ما طول الضلع المجهول؟$/);
    assert.match(one('rect_missing').en, /^The perimeter of the rectangle in the figure is \d+ cm\. What is the length of the unknown side\?$/);
  });

  it('the Pythagoras figures use the template’s own triples, with the unknown where the family says', () => {
    for (const d of BY_FAMILY.pythagoras_hyp) {
      const f = fig(d);
      assert.ok(f.shape === 'right-triangle' && f.c.show === 'unknown' && f.a.show === 'given' && f.b.show === 'given');
    }
    const flipped = new Set<string>();
    for (const d of BY_FAMILY.pythagoras_leg) {
      const f = fig(d);
      assert.ok(f.shape === 'right-triangle' && f.c.show === 'given');
      if (f.shape === 'right-triangle') {
        assert.equal([f.a, f.b].filter(l => l.show === 'unknown').length, 1);
        flipped.add(f.a.show);
      }
    }
    assert.equal(flipped.size, 2, 'either leg can be the unknown');
  });

  it('a figure never prints an unknown’s value: no unknown carries a given', () => {
    for (const { d } of ALL) {
      const f = fig(d);
      const lens = f.shape === 'rectangle' ? [f.w, f.h] : f.shape === 'triangle' ? [f.base, f.height] : f.shape === 'right-triangle' ? [f.a, f.b, f.c] : [f.len];
      assert.ok(lens.filter(l => l.show === 'unknown').length <= 1);
      assert.ok(lens.some(l => l.show === 'given'));
    }
  });

  it('the triangle’s foot is drawn between 20 and 80, and its base times height is even', () => {
    const feet = new Set<number>();
    for (const f of ['triangle_area', 'triangle_height'] as const) {
      for (const d of BY_FAMILY[f]) {
        const t = fig(d);
        assert.equal(t.shape, 'triangle');
        if (t.shape !== 'triangle') continue;
        assert.ok(t.foot !== undefined && t.foot >= 20 && t.foot <= 80, String(t.foot));
        feet.add(t.foot!);
        assert.equal((t.base.value * t.height.value) % 2, 0);
      }
    }
    assert.ok(feet.size > 20);
  });

  it('a triangle_height answer is not on the page: it equals no printed given, and neither does the stem’s area', () => {
    const many = Array.from({ length: 3000 }, (_, i) => shapeFigureDraft(seeded(i * 6151 + 1), TIERS[i % 3]!, 'triangle_height'));
    for (const d of many) {
      const f = fig(d);
      assert.equal(f.shape, 'triangle');
      if (f.shape !== 'triangle') continue;
      assert.notEqual(f.base.value, f.height.value, d.en);
      const printed = [given(f.base), given(f.height)].filter(v => v !== null);
      assert.ok(!printed.includes(Number(d.answer)), `answer ${d.answer} is printed: ${d.en}`);
      assert.ok(!printed.includes(stemNumbers(d.ar)[0]!), `the area is printed: ${d.ar}`);
      assert.equal(shapeLeaksAnswer(f, d.answer), false);
      assert.ok(f.base.value <= 100 && Math.max(f.base.value, f.height.value) / Math.min(f.base.value, f.height.value) <= 6);
      assert.equal(d.wrongs.length, 3);
      assert.ok(!d.wrongs.includes(d.answer));
    }
  });

  it('eq is one string per parameter set: the same eq is the same figure, and different figures differ', () => {
    for (const f of SHAPE_FAMILIES) {
      const byEq = new Map<string, string>();
      const strip = (d: Draft) => {
        const v = JSON.parse(JSON.stringify(d.visual)) as Record<string, unknown>;
        delete v['foot']; // where the apex sits is drawn at random; it is not a parameter of the question
        return JSON.stringify(v);
      };
      for (const d of BY_FAMILY[f]) {
        const prev = byEq.get(d.eq);
        if (prev !== undefined) assert.equal(prev, strip(d), `${f}: one eq, two figures`);
        byEq.set(d.eq, strip(d));
      }
      assert.equal(new Set(byEq.values()).size, byEq.size, `${f}: two eqs for one figure`);
    }
  });

  it('the parameters vary: the big families do not repeat themselves', () => {
    for (const f of ['rect_perimeter', 'rect_area', 'rect_missing', 'triangle_area', 'triangle_height'] as const) {
      const eqs = new Set(draws(f, 25).map(d => d.eq));
      assert.ok(eqs.size >= 0.8 * N * 0.5, `${f}: ${eqs.size} distinct of ${N}`);
    }
    assert.ok(new Set(BY_FAMILY.circle_area.map(d => d.eq)).size >= 30);
    assert.ok(new Set(BY_FAMILY.pythagoras_hyp.map(d => d.eq)).size >= 7, 'every triple appears');
  });

  it('honours the largest side a template allows', () => {
    for (const max of [8, 12, 25, 40]) {
      for (const d of draws('rect_perimeter', max).concat(draws('rect_area', max), draws('rect_missing', max))) {
        const f = fig(d);
        assert.ok(f.shape === 'rectangle' && Math.max(f.w.value, f.h.value) <= max, `${max}: ${d.en}`);
      }
    }
  });

  it('is never labelled verified: a draft has no check and no verification fields', () => {
    for (const { d } of ALL) assert.ok(!('check' in d) && !('verified' in d) && !('verificationSource' in d));
  });

  it('is deterministic for a seed', () => {
    for (const f of SHAPE_FAMILIES) assert.deepEqual(shapeFigureDraft(seeded(9), 'medium', f), shapeFigureDraft(seeded(9), 'medium', f));
  });
});

describe('the six hooked templates', () => {
  it('a default draw is byte for byte what it was before the hook (golden recorded from the unmodified geometry.ts)', () => {
    const now = drawGolden();
    assert.deepEqual(Object.keys(now), Object.keys(GOLDEN));
    for (const k of Object.keys(GOLDEN)) assert.equal(now[k], GOLDEN[k], `${k}: a default draw changed, or the random stream moved`);
  });

  it('the same seed gives the same item with figures false as with figures absent, and neither carries a visual', () => {
    for (const { id, grades } of HOOKED) {
      const topic = GEOMETRY_TOPICS.find(t => t.id === id)!;
      for (const grade of grades) for (const diff of TIERS) for (let s = 0; s < 40; s++) {
        const a = topic.make({ rng: seeded(s), diff, grade });
        const b = topic.make({ rng: seeded(s), diff, grade, figures: false });
        assert.deepEqual(a, b);
        assert.ok(!('visual' in a), `${id} drew a figure without being asked`);
      }
    }
  });

  it('with figures on, 30–50 % of the draws carry a figure, and each figure is sound', () => {
    for (const { id, grades } of HOOKED) {
      const topic = GEOMETRY_TOPICS.find(t => t.id === id)!;
      for (const grade of grades) for (const diff of TIERS) {
        let withFigure = 0;
        for (let s = 0; s < 400; s++) {
          const d = topic.make({ rng: seeded(s * 31 + 1), diff, grade, figures: true });
          if (!d.visual) continue;
          withFigure++;
          assert.deepEqual(resolveFigure(d.visual), d.visual, `${id}: ${d.en}`);
          assert.ok(!d.wrongs.includes(d.answer) && d.wrongs.length === 3, `${id}: ${d.en}`);
          assert.match(d.ar, /في الشكل|^ما قيمة س؟$/, d.ar);
          assert.ok(!('check' in d) && !('verified' in d));
          if (BARE.test(d.answer)) {
            assert.equal(shapeAnswerAgrees(d.visual as ShapeFigure, d.answer), true, d.en);
            assert.equal(shapeLeaksAnswer(d.visual as ShapeFigure, d.answer), false, d.en);
          }
        }
        assert.ok(withFigure >= 120 && withFigure <= 200, `${id} grade ${grade} ${diff}: ${withFigure} of 400`);
      }
    }
  });

  it('a template draws only the families its lesson teaches', () => {
    const seen = (id: string, grade: number) => {
      const topic = GEOMETRY_TOPICS.find(t => t.id === id)!;
      const out = new Set<string>();
      for (const diff of TIERS) for (let s = 0; s < 300; s++) {
        const d = topic.make({ rng: seeded(s * 17 + 2), diff, grade, figures: true });
        const f = d.visual as ShapeFigure | undefined;
        if (f) out.add(f.shape);
      }
      return [...out];
    };
    assert.deepEqual(seen('perimeter', 3), ['rectangle']);
    assert.deepEqual(seen('perimeter', 4), ['rectangle']);
    assert.deepEqual(seen('area_rect', 4), ['rectangle']);
    assert.deepEqual(seen('area_triangle', 6), ['triangle']);
    assert.deepEqual(seen('circle_circumference', 7), ['circle']);
    assert.deepEqual(seen('circle_area', 7), ['circle']);
    assert.deepEqual(seen('pythagoras', 8), ['right-triangle']);
  });

  it('rectangle sides stay inside the template’s own range for the grade', () => {
    const maxSide = (id: string, grade: number, diff: 'easy' | 'medium' | 'hard') => {
      const topic = GEOMETRY_TOPICS.find(t => t.id === id)!;
      let m = 0;
      for (let s = 0; s < 400; s++) {
        const d = topic.make({ rng: seeded(s * 13 + 4), diff, grade, figures: true });
        const f = d.visual as ShapeFigure | undefined;
        if (f?.shape === 'rectangle') m = Math.max(m, f.w.value, f.h.value);
      }
      return m;
    };
    assert.ok(maxSide('perimeter', 3, 'hard') <= 15);
    assert.ok(maxSide('perimeter', 3, 'easy') <= 8);
    assert.ok(maxSide('perimeter', 4, 'hard') <= 40);
    assert.ok(maxSide('area_rect', 3, 'easy') <= 6);
    assert.ok(maxSide('area_rect', 4, 'hard') <= 25);
  });
});
