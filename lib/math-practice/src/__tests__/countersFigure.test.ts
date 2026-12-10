import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { countersAnswerAgrees, figureAnswerAgrees, figureLeaksAnswer, resolveFigure, type CountersFigure } from '@workspace/figure';
import { COUNTERS_FAMILIES, countersFigureDraft, type CountersFamily } from '../countersFigure.ts';
import { EARLY_TOPICS } from '../early.ts';
import { TIERS, seeded } from './earlyGolden.ts';
import type { Draft } from '../topicKit.ts';

const N = 300;
const draws = (family: CountersFamily) => Array.from({ length: N }, (_, i) => countersFigureDraft(seeded(i * 104729 + 5), TIERS[i % 3]!, family));
const BY_FAMILY = Object.fromEntries(COUNTERS_FAMILIES.map(f => [f, draws(f)])) as Record<CountersFamily, Draft[]>;
const ALL: Array<{ family: CountersFamily; d: Draft }> = COUNTERS_FAMILIES.flatMap(f => BY_FAMILY[f].map(d => ({ family: f, d })));

const BARE = /^\d+$/;
const ARABIC_INDIC = /[٠-٩۰-۹]/;
const ARABIC_SCRIPT = /[؀-ۿ]/;
const fig = (d: Draft) => d.visual as CountersFigure;

/** The answer, worked out again from the figure's own counts (never from the generator's variables). */
function recompute(family: CountersFamily, f: CountersFigure): string {
  switch (family) {
    case 'tens_ones_value': {
      assert.ok(f.mode === 'base-ten');
      if (f.mode !== 'base-ten') throw new Error();
      return String(10 * f.tens + f.ones);
    }
    case 'ten_frame_rest': {
      assert.ok(f.mode === 'ten-frame');
      if (f.mode !== 'ten-frame') throw new Error();
      return String(10 * (f.frames ?? 1) - f.filled);
    }
    case 'crossed_left': {
      assert.ok(f.mode === 'groups' && f.groups.length === 1);
      if (f.mode !== 'groups') throw new Error();
      return String(f.groups.reduce((s, g) => s + g.n - (g.crossed ?? 0), 0));
    }
    case 'two_groups_total': {
      assert.ok(f.mode === 'groups' && f.groups.length === 2);
      if (f.mode !== 'groups') throw new Error();
      assert.ok(f.groups.every(g => g.crossed === undefined), 'nothing is crossed out');
      return String(f.groups.reduce((s, g) => s + g.n, 0));
    }
  }
}

describe('countersFigureDraft', () => {
  it('draws every family', () => {
    assert.deepEqual([...COUNTERS_FAMILIES].sort(), ['crossed_left', 'ten_frame_rest', 'tens_ones_value', 'two_groups_total']);
  });

  it('every figure passes the gate unchanged', () => {
    for (const { d } of ALL) assert.deepEqual(resolveFigure(d.visual), d.visual, d.en);
  });

  it('the answer is recomputed from the figure, separately from the generator', () => {
    for (const { family, d } of ALL) assert.equal(d.answer, recompute(family, fig(d)), `${family}: ${JSON.stringify(d.visual)}`);
  });

  it('a bare-number answer is a quantity the figure determines, and nothing leaks', () => {
    for (const { d } of ALL) {
      assert.match(d.answer, BARE);
      assert.equal(countersAnswerAgrees(fig(d), d.answer), true, d.en);
      assert.equal(figureAnswerAgrees(fig(d), d.answer), true, d.en);
      assert.equal(figureLeaksAnswer(fig(d), d.answer), false, d.en);
    }
  });

  it('the answer is among the options once, and no wrong option equals it', () => {
    for (const { d } of ALL) {
      assert.equal(d.wrongs.length, 3, d.en);
      assert.ok(!d.wrongs.includes(d.answer), d.en);
      assert.equal(new Set([d.answer, ...d.wrongs]).size, 4, `options are distinct: ${d.en}`);
    }
  });

  it('a stem has no digit at all: the count is in the picture', () => {
    for (const { d } of ALL) {
      assert.doesNotMatch(d.ar, /\d/, d.ar);
      assert.doesNotMatch(d.en, /\d/, d.en);
      assert.doesNotMatch(d.ar, ARABIC_INDIC, d.ar);
      assert.doesNotMatch(d.en, ARABIC_SCRIPT, d.en);
    }
  });

  it('the stems are the ones the brief wrote', () => {
    const one = (f: CountersFamily) => BY_FAMILY[f][0]!;
    assert.equal(one('tens_ones_value').ar, 'ما العدد الذي يمثله الشكل؟');
    assert.equal(one('tens_ones_value').en, 'What number does the picture show?');
    assert.equal(one('ten_frame_rest').ar, 'في إطار العشرة المرسوم، كم خانةً فارغةً؟');
    assert.equal(one('crossed_left').ar, 'في الشكل مجموعة من الدوائر، وضعنا علامة × على الدوائر التي أُخذت. كم دائرة بقيت؟');
    assert.equal(one('two_groups_total').ar, 'في الشكل مجموعتان من المربعات. كم مربعًا في المجموعتين معًا؟');
  });

  it('tens_ones_value has both digits, never equal (the swap is the classic slip)', () => {
    for (const d of BY_FAMILY.tens_ones_value) {
      const f = fig(d);
      assert.ok(f.mode === 'base-ten' && f.tens >= 1 && f.ones >= 1 && f.tens !== f.ones, JSON.stringify(f));
    }
    // the swapped number is offered as a wrong option wherever it fits in a Grade 1 bank
    const swapped = BY_FAMILY.tens_ones_value.filter(d => { const f = fig(d); return f.mode === 'base-ten' && d.wrongs.includes(String(f.ones * 10 + f.tens)); });
    assert.ok(swapped.length > N * 0.9, `swapped digits among the options: ${swapped.length}`);
  });

  it('ten_frame_rest is one frame with 3–9 cells filled', () => {
    for (const d of BY_FAMILY.ten_frame_rest) {
      const f = fig(d);
      assert.ok(f.mode === 'ten-frame' && f.frames === undefined && f.filled >= 3 && f.filled <= 9, JSON.stringify(f));
    }
    assert.equal(new Set(BY_FAMILY.ten_frame_rest.map(d => d.eq)).size, 7);
  });

  it('crossed_left is one group of circles, 11–18 of them, with a few crossed and the rest left', () => {
    for (const d of BY_FAMILY.crossed_left) {
      const f = fig(d);
      assert.ok(f.mode === 'groups' && f.shape === 'circle' && f.groups.length === 1, JSON.stringify(f));
      if (f.mode !== 'groups') continue;
      const g = f.groups[0]!;
      assert.ok(g.n >= 11 && g.n <= 18 && g.crossed !== undefined && g.crossed >= 3 && g.crossed <= 9 && g.crossed < g.n, JSON.stringify(f));
      assert.equal(d.word, true);
    }
  });

  it('two_groups_total is two groups of squares, nothing crossed, at most 20 together', () => {
    for (const d of BY_FAMILY.two_groups_total) {
      const f = fig(d);
      assert.ok(f.mode === 'groups' && f.shape === 'square' && f.groups.length === 2, JSON.stringify(f));
      if (f.mode !== 'groups') continue;
      assert.ok(f.groups[0]!.n + f.groups[1]!.n <= 20 && f.groups.every(g => g.n >= 1 && g.crossed === undefined));
      assert.equal(d.word, true);
    }
  });

  it('eq is one string per parameter set: the same eq is the same figure, and different figures differ', () => {
    for (const f of COUNTERS_FAMILIES) {
      const byEq = new Map<string, string>();
      for (const d of BY_FAMILY[f]) {
        const v = JSON.stringify(d.visual);
        const prev = byEq.get(d.eq);
        if (prev !== undefined) assert.equal(prev, v, `${f}: one eq, two figures`);
        byEq.set(d.eq, v);
      }
      assert.equal(new Set(byEq.values()).size, byEq.size, `${f}: two eqs for one figure`);
    }
    assert.ok(new Set(BY_FAMILY.tens_ones_value.map(d => d.eq)).size >= 50);
  });

  it('the guard bites: a key the counts do not determine is refused', () => {
    for (const { d } of ALL.slice(0, 200)) {
      assert.equal(countersAnswerAgrees(fig(d), String(Number(d.answer) + 1000)), false);
      assert.equal(countersAnswerAgrees(fig(d), d.answer), true);
    }
  });

  it('is never labelled verified: a draft has no check and no verification fields', () => {
    for (const { d } of ALL) assert.ok(!('check' in d) && !('verified' in d) && !('verificationSource' in d));
  });

  it('is deterministic for a seed', () => {
    for (const f of COUNTERS_FAMILIES) assert.deepEqual(countersFigureDraft(seeded(9), 'medium', f), countersFigureDraft(seeded(9), 'medium', f));
  });
});

describe('the counters hooks in early.ts', () => {
  const topic = (id: string) => EARLY_TOPICS.find(t => t.id === id)!;
  const HOOKS: Array<{ id: string; grade: number; word?: boolean; mode: CountersFigure['mode'] }> = [
    { id: 'tens_ones_b', grade: 1, mode: 'base-ten' },
    { id: 'tens_ones_c', grade: 1, mode: 'base-ten' },
    { id: 'make_ten', grade: 1, mode: 'ten-frame' },
    { id: 'sub_make_ten_g1', grade: 1, mode: 'groups' },
    { id: 'sub_make_ten_g1', grade: 1, word: true, mode: 'groups' },
    { id: 'add_make_ten_g1', grade: 1, mode: 'groups' },
    { id: 'add_make_ten_g1', grade: 1, word: true, mode: 'groups' },
  ];

  it('with figures false or absent no draw carries a visual, and both are the same item', () => {
    for (const { id, grade, word } of HOOKS) for (const diff of TIERS) for (let s = 0; s < 40; s++) {
      const w = word ? { word: true } : {};
      const a = topic(id).make({ rng: seeded(s), diff, grade, ...w });
      const b = topic(id).make({ rng: seeded(s), diff, grade, figures: false, ...w });
      assert.deepEqual(a, b);
      assert.ok(!('visual' in a), `${id} drew a figure without being asked`);
    }
  });

  it('with figures on, 30–50 % of the draws carry a figure, and each figure is sound', () => {
    for (const { id, grade, word, mode } of HOOKS) for (const diff of TIERS) {
      let withFigure = 0;
      for (let s = 0; s < 400; s++) {
        const d = topic(id).make({ rng: seeded(s * 31 + 1), diff, grade, figures: true, ...(word ? { word: true } : {}) });
        if (!d.visual) continue;
        withFigure++;
        const f = d.visual as CountersFigure;
        assert.equal(f.kind, 'counters');
        assert.equal(f.mode, mode, `${id}`);
        assert.deepEqual(resolveFigure(d.visual), d.visual, `${id}: ${d.en}`);
        assert.ok(!d.wrongs.includes(d.answer) && d.wrongs.length === 3, `${id}: ${d.en}`);
        assert.doesNotMatch(d.ar, /\d/, d.ar);
        assert.ok(!('check' in d) && !('verified' in d));
        assert.equal(countersAnswerAgrees(f, d.answer), true, d.en);
        assert.equal(figureLeaksAnswer(f, d.answer), false, d.en);
      }
      assert.ok(withFigure >= 120 && withFigure <= 200, `${id}${word ? ' (word)' : ''} grade ${grade} ${diff}: ${withFigure} of 400`);
    }
  });

  it('the whole-tens lesson («العشرات») never draws a model', () => {
    const t = topic('tens_ones_a');
    for (let s = 0; s < 200; s++) assert.ok(!t.make({ rng: seeded(s), diff: 'medium', grade: 1, figures: true }).visual);
  });
});
