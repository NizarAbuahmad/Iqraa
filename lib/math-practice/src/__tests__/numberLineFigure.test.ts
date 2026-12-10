import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { figureAnswerAgrees, figureLeaksAnswer, lineAnswerAgrees, lineLeaksAnswer, resolveFigure, type NumberLineFigure } from '@workspace/figure';
import { LINE_FAMILIES, lineFigureDraft, type LineFamily } from '../numberLineFigure.ts';
import { EARLY_TOPICS } from '../early.ts';
import { TIERS, seeded } from './earlyGolden.ts';
import type { Draft } from '../topicKit.ts';

const N = 300;
const draws = (family: LineFamily, opts: Parameters<typeof lineFigureDraft>[3] = {}) =>
  Array.from({ length: N }, (_, i) => lineFigureDraft(seeded(i * 104729 + 5), TIERS[i % 3]!, family, opts));
/** The two skip-counting lessons' own options, as the hooks pass them. */
const SKIP_G1 = { steps: [2, 5, 10], limit: 60 } as const;
const SKIP_G2 = { steps: [1, 10, 100], limit: 600 } as const;
const SKIP_LINE_G2 = { steps: [5, 10], min: 100, limit: 1000 } as const;
const BY_FAMILY = Object.fromEntries(LINE_FAMILIES.map(f => [f, draws(f, f === 'skip_land' ? SKIP_LINE_G2 : {})])) as Record<LineFamily, Draft[]>;
const ALL: Array<{ family: LineFamily; d: Draft }> = LINE_FAMILIES.flatMap(f => BY_FAMILY[f].map(d => ({ family: f, d })));

const BARE = /^\d+$/;
const ARABIC_INDIC = /[٠-٩۰-۹]/;
const ARABIC_SCRIPT = /[؀-ۿ]/;
const fig = (d: Draft) => d.visual as NumberLineFigure;
const digitRuns = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
const unknownOf = (f: NumberLineFigure) => f.points?.find(p => p.show === 'unknown');
const givenOf = (f: NumberLineFigure) => (f.points ?? []).filter(p => p.show === 'given').map(p => p.at);
/** Every number the drawing prints or holds: the ends, the points, the jump count and the jumps' ticks. */
const figureNumbers = (f: NumberLineFigure) => new Set<number>([f.from, f.to, ...(f.points ?? []).map(p => p.at), ...(f.jumps ? [f.jumps.length, ...f.jumps.flatMap(j => [j.from, j.to])] : [])]);

/** The answer, worked out again from the figure's own numbers (never from the generator's variables). */
function recompute(family: LineFamily, f: NumberLineFigure): string {
  const jumps = f.jumps ?? [];
  const first = jumps[0];
  const last = jumps[jumps.length - 1];
  const un = unknownOf(f);
  switch (family) {
    case 'jump_land_add':
    case 'jump_land_sub': {
      assert.ok(first && last && un);
      assert.deepEqual(givenOf(f), [first.from], 'the given point is where the jumps start');
      assert.equal(un.at, last.to, 'the unknown is where they end');
      assert.ok(jumps.every(j => Math.abs(j.to - j.from) === 1), 'one unit per jump');
      assert.equal(Math.sign(last.to - first.from), family === 'jump_land_add' ? 1 : -1);
      return String(first.from + (family === 'jump_land_add' ? 1 : -1) * jumps.length);
    }
    case 'jump_start_add':
    case 'jump_start_sub': {
      assert.ok(first && last && un);
      assert.deepEqual(givenOf(f), [last.to], 'the given point is where the jumps end');
      assert.equal(un.at, first.from, 'the unknown is where they start');
      assert.ok(jumps.every(j => Math.abs(j.to - j.from) === 1));
      assert.equal(Math.sign(last.to - first.from), family === 'jump_start_add' ? 1 : -1);
      return String(last.to - (family === 'jump_start_add' ? 1 : -1) * jumps.length);
    }
    case 'jump_count': {
      assert.ok(first && last);
      assert.equal(un, undefined);
      assert.deepEqual(givenOf(f).sort((a, b) => a - b), [first.from, last.to].sort((a, b) => a - b));
      return String(Math.abs(last.to - first.from));
    }
    case 'point_mid': {
      assert.ok(un && jumps.length === 0 && f.step === 10);
      assert.equal((f.to - f.from) % 20, 0, 'the midpoint is a tick');
      return String((f.from + f.to) / 2);
    }
    case 'point_tens': {
      assert.ok(un && jumps.length === 0);
      assert.equal(f.to - f.from, 100);
      assert.equal(f.step, 10);
      return String(f.from + 10 * Math.round((un.at - f.from) / 10));
    }
    case 'skip_land': {
      assert.ok(first && last && un);
      const size = first.to - first.from;
      assert.ok(size > 0 && jumps.every(j => j.to - j.from === size), 'equal jumps to the right');
      assert.deepEqual(givenOf(f), [first.from]);
      assert.equal(un.at, last.to);
      return String(givenOf(f)[0]! + size * jumps.length);
    }
  }
}

describe('lineFigureDraft', () => {
  it('draws every family', () => {
    assert.deepEqual([...LINE_FAMILIES].sort(), ['jump_count', 'jump_land_add', 'jump_land_sub', 'jump_start_add', 'jump_start_sub', 'point_mid', 'point_tens', 'skip_land']);
  });

  it('every figure passes the gate unchanged', () => {
    for (const { d } of ALL) assert.deepEqual(resolveFigure(d.visual), d.visual, d.en);
  });

  it('the answer is recomputed from the figure, separately from the generator', () => {
    for (const { family, d } of ALL) assert.equal(d.answer, recompute(family, fig(d)), `${family}: ${JSON.stringify(d.visual)}`);
  });

  it('a bare-number answer agrees with the figure and does not leak it', () => {
    let bare = 0;
    for (const { d } of ALL) {
      assert.match(d.answer, BARE);
      bare++;
      assert.equal(lineAnswerAgrees(fig(d), d.answer), true, d.en);
      assert.equal(lineLeaksAnswer(fig(d), d.answer), false, `${d.answer} leaks: ${JSON.stringify(d.visual)}`);
      assert.equal(figureAnswerAgrees(fig(d), d.answer), true, d.en);
      assert.equal(figureLeaksAnswer(fig(d), d.answer), false, d.en);
    }
    assert.equal(bare, ALL.length);
  });

  it('the answer is among the options once, and no wrong option equals it', () => {
    for (const { d } of ALL) {
      assert.equal(d.wrongs.length, 3, d.en);
      assert.ok(!d.wrongs.includes(d.answer), d.en);
      assert.equal(new Set([d.answer, ...d.wrongs]).size, 4, `options are distinct: ${d.en}`);
    }
  });

  it('no printed number is the answer: the ends, the given points and the stem hold none of it', () => {
    for (const { family, d } of ALL) {
      const f = fig(d);
      const printed = [f.from, f.to, ...givenOf(f)];
      // a jump count the drawing shows is not printed; it is the answer the student counts
      assert.ok(!printed.includes(Number(d.answer)), `${family}: ${d.answer} is printed in ${JSON.stringify(f)}`);
    }
  });

  it('the unknown is never on an end tick', () => {
    for (const { d } of ALL) {
      const f = fig(d);
      const u = unknownOf(f);
      if (u) assert.ok(u.at > f.from && u.at < f.to, JSON.stringify(f));
    }
  });

  it('the stems are the ones the brief wrote, and no digit of an Arabic-Indic or English kind slips in', () => {
    const one = (f: LineFamily) => BY_FAMILY[f][0]!;
    assert.equal(one('jump_land_add').ar, 'ابدأ من النقطة المعلومة على خط الأعداد. قفزاتك مرسومة. عند أي عدد انتهت القفزات؟');
    assert.equal(one('jump_land_sub').ar, one('jump_land_add').ar);
    assert.equal(one('jump_land_add').en, 'Start at the marked point on the number line. The jumps are drawn. Which number do the jumps end at?');
    assert.equal(one('jump_start_add').ar, 'على خط الأعداد قفزات انتهت عند النقطة المعلومة. من أي عدد بدأت؟');
    assert.equal(one('jump_start_sub').ar, one('jump_start_add').ar);
    assert.equal(one('jump_count').ar, 'كم قفزة (قفزة واحدة لكل وحدة) بين النقطتين المعلومتين؟');
    assert.equal(one('point_mid').ar, 'ما العدد الذي تدل عليه النقطة المُعلَّمة بـ «؟» على خط الأعداد؟');
    assert.equal(one('point_tens').ar, one('point_mid').ar);
    assert.equal(one('point_mid').en, 'What number is the point marked ? on the number line?');
    assert.equal(one('point_mid').en, one('point_tens').en);
    assert.match(one('skip_land').ar, /^ابدأ من النقطة المعلومة\. قفزاتك مرسومة، طول كل قفزة \d+\. عند أي عدد وصلت؟$/);
    assert.match(one('skip_land').en, /^Start at the marked point\. The jumps are drawn; each jump is \d+ long\. Which number do you reach\?$/);
    for (const { d } of ALL) {
      assert.doesNotMatch(d.ar, ARABIC_INDIC, d.ar);
      assert.doesNotMatch(d.en, ARABIC_SCRIPT, d.en);
    }
  });

  it('the stem states none of the numbers the drawing is read for; only skip_land states its jump size', () => {
    for (const { family, d } of ALL) {
      const f = fig(d);
      const ar = digitRuns(d.ar);
      const en = digitRuns(d.en);
      if (family === 'skip_land') {
        const size = f.jumps![0]!.to - f.jumps![0]!.from;
        assert.deepEqual(ar, [size], d.ar);
        assert.deepEqual(en, [size], d.en);
        // it is the rule, and equals nothing the figure draws as the thing to read
        assert.ok(!figureNumbers(f).has(size), `the stated size ${size} is a number of the figure: ${JSON.stringify(f)}`);
        assert.notEqual(String(size), d.answer);
      } else {
        assert.deepEqual(ar, [], `${family}: no number in the stem: ${d.ar}`);
        assert.deepEqual(en, [], d.en);
      }
    }
  });

  it('the unknown mark is «?» in every family that has an unknown, and jump_count has none', () => {
    for (const { family, d } of ALL) {
      const u = unknownOf(fig(d));
      if (family === 'jump_count') { assert.equal(u, undefined); continue; }
      assert.equal(u?.letter, '?', `${family}`);
      assert.equal(u?.show, 'unknown');
    }
  });

  it('b equals no printed number: not an end label, not the start, not the landing', () => {
    for (const d of BY_FAMILY.jump_count) {
      const f = fig(d);
      assert.ok(![f.from, f.to, f.jumps![0]!.from, f.jumps![f.jumps!.length - 1]!.to].includes(Number(d.answer)), JSON.stringify(f));
      assert.ok(f.jumps!.length >= 3 && f.jumps!.length <= 8);
    }
    for (const fam of ['jump_land_add', 'jump_land_sub', 'jump_start_add', 'jump_start_sub'] as const) {
      for (const d of BY_FAMILY[fam]) {
        const f = fig(d);
        const b = f.jumps!.length;
        const ends = [f.jumps![0]!.from, f.jumps![b - 1]!.to];
        assert.ok(![0, 20, f.jumps![0]!.from].includes(b), `${fam}: b=${b} in ${JSON.stringify(f)}`);
        assert.ok(!ends.includes(0) && !ends.includes(20), `${fam}: an end label is a point: ${JSON.stringify(f)}`);
        assert.equal(f.from, 0);
        assert.equal(f.to, 20);
      }
    }
  });

  it('the Grade 1 ranges are the brief’s: a 6–12 / 8–19, b 3–8, jumps drawn the right way', () => {
    for (const d of BY_FAMILY.jump_land_add) { const f = fig(d); const a = f.jumps![0]!.from; assert.ok(a >= 6 && a <= 12 && f.jumps!.length >= 3 && f.jumps!.length <= 8); }
    for (const d of BY_FAMILY.jump_land_sub) { const f = fig(d); const a = f.jumps![0]!.from; assert.ok(a >= 8 && a <= 19 && f.jumps!.length >= 3 && f.jumps!.length <= 8); }
    const starts = new Set(BY_FAMILY.jump_land_add.map(d => fig(d).jumps![0]!.from));
    assert.ok(starts.size >= 6, `a varies: ${starts.size}`);
  });

  it('point_mid and point_tens follow the Grade 2 template’s own ranges', () => {
    for (const d of BY_FAMILY.point_mid) {
      const f = fig(d);
      assert.ok(f.from >= 100 && f.from <= 900 && f.from % 10 === 0 && [20, 40, 60, 80].includes(f.to - f.from), JSON.stringify(f));
      assert.equal(f.labels, 'ends');
    }
    for (const d of BY_FAMILY.point_tens) {
      const f = fig(d);
      const j = (unknownOf(f)!.at - f.from) / 10;
      assert.ok(f.from % 100 === 0 && f.from >= 100 && f.from <= 800 && j >= 3 && j <= 9, JSON.stringify(f));
    }
    assert.ok(new Set(BY_FAMILY.point_tens.map(d => d.eq)).size >= 30);
  });

  it('skip_land leaves a varying room around the jumps, so the answer is not «end − the stated size»', () => {
    for (const opts of [SKIP_LINE_G2, SKIP_G1, SKIP_G2]) {
      const after = new Set<number>();
      const before = new Set<number>();
      let notEndMinusStep = 0;
      const many = Array.from({ length: N }, (_, i) => lineFigureDraft(seeded(i * 6151 + 3), TIERS[i % 3]!, 'skip_land', opts));
      for (const d of many) {
        const f = fig(d);
        const s = f.step;
        const r = unknownOf(f)!.at;
        const a = givenOf(f)[0]!;
        after.add((f.to - r) / s);
        before.add((a - f.from) / s);
        assert.ok(f.to > r && (f.to - r) / s <= 3, JSON.stringify(f));
        assert.ok((a - f.from) / s <= 3);
        assert.ok(f.to <= 1000 && (f.to - f.from) / s <= 20);
        if (r !== f.to - s) notEndMinusStep++;
      }
      assert.ok(after.size >= 3, `room after the landing takes ${[...after]} (${JSON.stringify(opts)})`);
      assert.ok(before.size >= 3, `room before the start takes ${[...before]} (${JSON.stringify(opts)})`);
      assert.ok(notEndMinusStep > N * 0.5 && notEndMinusStep < N, `answer is end − step in ${N - notEndMinusStep} of ${N}`);
    }
  });

  it('every distractor of point_mid and point_tens is on the line’s grid or a digit slip, and none is an end label', () => {
    for (const fam of ['point_mid', 'point_tens'] as const) {
      for (const d of BY_FAMILY[fam]) {
        const f = fig(d);
        for (const w of d.wrongs) {
          const v = Number(w);
          assert.ok(v % 5 === 0 || v % 100 < 10, `${fam}: ${w} is neither on the grid nor a digit slip: ${JSON.stringify(f)}`);
          assert.ok(v !== f.from && v !== f.to, `${fam}: ${w} is an end label: ${JSON.stringify(f)}`);
        }
      }
    }
    // the short line: the neighbouring ticks are the ends, and the options are still three real ones
    const short = BY_FAMILY.point_mid.filter(d => fig(d).to - fig(d).from === 20);
    assert.ok(short.length > 20);
    for (const d of short) assert.equal(new Set([d.answer, ...d.wrongs]).size, 4);
  });

  it('skip_land honours the lesson’s jump sizes and ceiling', () => {
    for (const [opts, sizes, limit] of [[SKIP_G1, [2, 5, 10], 60], [SKIP_G2, [1, 10, 100], 600]] as const) {
      const seen = new Set<number>();
      for (const d of draws('skip_land', opts)) {
        const f = fig(d);
        const s = f.jumps![0]!.to - f.jumps![0]!.from;
        seen.add(s);
        assert.ok((sizes as readonly number[]).includes(s));
        assert.ok(f.to <= limit, `${f.to} <= ${limit}: ${JSON.stringify(f)}`);
        assert.equal(f.step, s);
        assert.ok(f.jumps!.length >= 3 && f.jumps!.length <= 5);
      }
      assert.equal(seen.size, sizes.length, `every size appears: ${[...seen]}`);
    }
    for (const d of BY_FAMILY.skip_land) {
      const f = fig(d);
      assert.ok(f.jumps![0]!.from >= 100, `three-digit start: ${JSON.stringify(f)}`);
      assert.ok([5, 10].includes(f.step));
    }
  });

  it('eq is one string per parameter set: the same eq is the same figure, and different figures differ', () => {
    for (const f of LINE_FAMILIES) {
      const byEq = new Map<string, string>();
      for (const d of BY_FAMILY[f]) {
        const v = JSON.stringify(d.visual);
        const prev = byEq.get(d.eq);
        if (prev !== undefined) assert.equal(prev, v, `${f}: one eq, two figures`);
        byEq.set(d.eq, v);
      }
      assert.equal(new Set(byEq.values()).size, byEq.size, `${f}: two eqs for one figure`);
    }
  });

  it('the guards bite: a key that is only a printed end, or a number the line does not determine, is caught', () => {
    for (const d of BY_FAMILY.jump_land_add.slice(0, 50)) {
      const f = fig(d);
      assert.equal(lineLeaksAnswer(f, String(f.to)), true, 'an end label as the key is the answer on the page');
      assert.equal(lineAnswerAgrees(f, String(f.to + 1)), false, 'a number the line does not determine');
      // the unknown's own value is what the line determines, and it is printed nowhere
      assert.equal(lineAnswerAgrees(f, d.answer), true);
      assert.ok(!digitRuns(d.ar).includes(Number(d.answer)) && !digitRuns(d.en).includes(Number(d.answer)));
    }
  });

  it('is never labelled verified: a draft has no check and no verification fields', () => {
    for (const { d } of ALL) assert.ok(!('check' in d) && !('verified' in d) && !('verificationSource' in d));
  });

  it('is deterministic for a seed', () => {
    for (const f of LINE_FAMILIES) assert.deepEqual(lineFigureDraft(seeded(9), 'medium', f), lineFigureDraft(seeded(9), 'medium', f));
  });

  it('jump_count can be asked either way round, or the way the template says', () => {
    const dirs = new Set(BY_FAMILY.jump_count.map(d => Math.sign(fig(d).jumps![0]!.to - fig(d).jumps![0]!.from)));
    assert.deepEqual([...dirs].sort(), [-1, 1]);
    for (const d of draws('jump_count', { dir: 'left' })) assert.ok(fig(d).jumps![0]!.to < fig(d).jumps![0]!.from);
    for (const d of draws('jump_count', { dir: 'right' })) assert.ok(fig(d).jumps![0]!.to > fig(d).jumps![0]!.from);
  });
});

describe('the number-line hooks in early.ts', () => {
  const topic = (id: string) => EARLY_TOPICS.find(t => t.id === id)!;
  const HOOKS: Array<{ id: string; grade: number }> = [
    { id: 'line_add', grade: 1 }, { id: 'line_sub', grade: 1 }, { id: 'number_line_g2', grade: 2 }, { id: 'skip_g1', grade: 1 }, { id: 'skip_g2', grade: 2 },
  ];

  it('with figures false or absent no draw carries a visual, and both are the same item', () => {
    for (const { id, grade } of HOOKS) for (const diff of TIERS) for (let s = 0; s < 40; s++) {
      const a = topic(id).make({ rng: seeded(s), diff, grade });
      const b = topic(id).make({ rng: seeded(s), diff, grade, figures: false });
      assert.deepEqual(a, b);
      assert.ok(!('visual' in a), `${id} drew a figure without being asked`);
    }
  });

  it('with figures on, 30–50 % of the draws carry a figure, and each figure is sound', () => {
    for (const { id, grade } of HOOKS) for (const diff of TIERS) {
      let withFigure = 0;
      for (let s = 0; s < 400; s++) {
        const d = topic(id).make({ rng: seeded(s * 31 + 1), diff, grade, figures: true });
        if (!d.visual) continue;
        withFigure++;
        const f = d.visual as NumberLineFigure;
        assert.equal(f.kind, 'number-line');
        assert.deepEqual(resolveFigure(d.visual), d.visual, `${id}: ${d.en}`);
        assert.ok(!d.wrongs.includes(d.answer) && d.wrongs.length === 3, `${id}: ${d.en}`);
        assert.ok(!('check' in d) && !('verified' in d));
        assert.equal(lineAnswerAgrees(f, d.answer), true, d.en);
        assert.equal(lineLeaksAnswer(f, d.answer), false, d.en);
      }
      assert.ok(withFigure >= 120 && withFigure <= 200, `${id} grade ${grade} ${diff}: ${withFigure} of 400`);
    }
  });

  it('a template draws only the families its lesson teaches', () => {
    const kinds = (id: string, grade: number) => {
      const out = new Set<string>();
      for (const diff of TIERS) for (let s = 0; s < 400; s++) {
        const d = topic(id).make({ rng: seeded(s * 17 + 2), diff, grade, figures: true });
        const f = d.visual as NumberLineFigure | undefined;
        if (!f) continue;
        const dir = f.jumps ? Math.sign(f.jumps[0]!.to - f.jumps[0]!.from) : 0;
        out.add(`${f.points?.some(p => p.show === 'unknown') ? 'u' : 'g'}${dir}${f.step === 1 ? '' : `/${f.step}`}`);
      }
      return [...out].sort();
    };
    // line_add: unknown landing / unknown start / a count, jumps to the right; line_sub: the same to the left
    assert.deepEqual(kinds('line_add', 1), ['g1', 'u1']);
    assert.deepEqual(kinds('line_sub', 1), ['g-1', 'u-1']);
    // number_line_g2: the midpoint and the tens line (no jumps, step 10) and the skip count (jumps right, step 5 or 10)
    assert.deepEqual(kinds('number_line_g2', 2), ['u0/10', 'u1/10', 'u1/5']);
    for (const k of kinds('skip_g1', 1)) assert.match(k, /^u1\/(2|5|10)$/);
    for (const k of kinds('skip_g2', 2)) assert.match(k, /^u1(\/(10|100))?$/);
  });

  it('only grades 1 and 2 skip count on a line, and the other Grade 1–2 lessons are untouched', () => {
    for (const id of ['skip_g3', 'tens_ones_a', 'add_props_g1']) {
      const t = topic(id);
      for (let s = 0; s < 100; s++) assert.ok(!t.make({ rng: seeded(s), diff: 'medium', grade: t.grades[0], figures: true }).visual, id);
    }
  });
});
