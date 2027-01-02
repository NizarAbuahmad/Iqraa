import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LINE_COUNT_JUMPS, LINE_JUMP_ADD, LINE_JUMP_SUB, LINE_POINT, randomLine } from './lineGen.ts';
import {
  FIGURE_LIMITS, figureAltText, figureAnswerAgrees, figureLeaksAnswer, layoutNumberLine, lineAnswerAgrees, lineLeaksAnswer,
  resolveFigure, resolveNumberLine,
} from '../index.ts';

// Fixtures later tasks import.
export { LINE_COUNT_JUMPS, LINE_JUMP_ADD, LINE_JUMP_SUB, LINE_POINT };

const FIXTURES = { LINE_JUMP_ADD, LINE_JUMP_SUB, LINE_POINT, LINE_COUNT_JUMPS };
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const rs = (v: unknown) => resolveFigure(v);
const FIVES = { kind: 'number-line', from: 0, to: 50, step: 5, labels: 'ends', jumps: [{ from: 0, to: 5 }, { from: 5, to: 10 }] };

describe('resolveNumberLine: accepts', () => {
  for (const [name, fx] of Object.entries(FIXTURES)) {
    it(`${name} resolves to itself, through the number-line gate and through resolveFigure`, () => {
      assert.deepEqual(resolveFigure(fx), fx);
      assert.deepEqual(resolveNumberLine(fx), fx);
    });
  }
  it('takes a 2-jump-by-5 line with no points', () => assert.deepEqual(rs(FIVES), FIVES));
  it('takes every label option, 20 intervals, 1000, and a line of points only', () => {
    for (const labels of ['ends', 'every', 'none']) {
      const f = { kind: 'number-line', from: 980, to: 1000, step: 1, labels, points: [{ at: 990, show: 'given' }] };
      assert.deepEqual(rs(f), f, labels);
    }
    const unknown = { kind: 'number-line', from: 0, to: 100, step: 10, labels: 'none', points: [{ at: 30, show: 'unknown', letter: '?' }, { at: 50, show: 'given' }, { at: 90, show: 'given' }] };
    assert.deepEqual(rs(unknown), unknown);
  });
  it('takes 10 jumps and 3 points, and stays under maxBytes', () => {
    const f = { kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends', points: [{ at: 1, show: 'given' }, { at: 2, show: 'given' }, { at: 3, show: 'given' }], jumps: Array.from({ length: 10 }, (_, i) => ({ from: i, to: i + 1 })) };
    assert.deepEqual(rs(f), f);
    assert.ok(JSON.stringify(f).length <= FIGURE_LIMITS.maxBytes);
  });
  it('a re-resolved figure is deeply equal to itself', () => {
    for (const fx of Object.values(FIXTURES)) assert.deepEqual(rs(rs(fx)), rs(fx));
  });
  it('300 random valid lines resolve to themselves', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const f = randomLine(seed);
      assert.deepEqual(rs(f), f, JSON.stringify(f));
    }
  });
});

describe('resolveNumberLine: refuses', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => assert.equal(rs(f), null, JSON.stringify(f)));
  const w = (patch: object) => ({ ...clone(LINE_JUMP_ADD), ...patch });
  const without = (f: object, key: string) => { const o = clone(f) as Record<string, unknown>; delete o[key]; return o; };

  for (const v of [2.5, NaN, Infinity, '0', null, undefined, true]) bad(`from ${String(v)}`, w({ from: v }));
  for (const v of [20.5, NaN, Infinity, '20', null, undefined]) bad(`to ${String(v)}`, w({ to: v }));
  bad('a negative zero from', w({ from: -0, to: 20 }));
  bad('a negative zero point', w({ points: [{ at: -0, show: 'given' }], jumps: undefined }));
  bad('a negative zero jump endpoint', w({ points: undefined, jumps: [{ from: -0, to: 1 }] }));
  it('every figure that resolves survives a JSON round trip unchanged, under strict equality', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const f = randomLine(seed);
      assert.deepStrictEqual(rs(JSON.parse(JSON.stringify(rs(f)))), rs(f));
    }
  });
  bad('a from below the lowest allowed', w({ from: FIGURE_LIMITS.minLineValue - 5, to: FIGURE_LIMITS.minLineValue + 15 }));
  bad('to equal to from', w({ from: 10, to: 10, points: [{ at: 10, show: 'given' }], jumps: undefined }));
  bad('to below from', w({ from: 20, to: 0 }));
  bad('to past 1000', { kind: 'number-line', from: 990, to: 1001, step: 1, labels: 'ends', points: [{ at: 995, show: 'given' }] });
  bad('a step outside the set (3)', { kind: 'number-line', from: 0, to: 30, step: 3, labels: 'ends', points: [{ at: 6, show: 'given' }] });
  bad('a step of 0', w({ step: 0 }));
  bad('a step of 200', { kind: 'number-line', from: 0, to: 400, step: 200, labels: 'ends', points: [{ at: 200, show: 'given' }] });
  bad('a fractional step', w({ step: 0.5 }));
  bad('no step', without(LINE_JUMP_ADD, 'step'));
  bad('a range that is not a whole number of steps', { kind: 'number-line', from: 0, to: 25, step: 10, labels: 'ends', points: [{ at: 10, show: 'given' }] });
  bad('21 intervals', { kind: 'number-line', from: 0, to: 21, step: 1, labels: 'ends', points: [{ at: 5, show: 'given' }] });
  bad('labels of anything else', w({ labels: 'all' }));
  bad('no labels', without(LINE_JUMP_ADD, 'labels'));
  bad('a point off a tick', w({ points: [{ at: 6.5, show: 'given' }], jumps: undefined }));
  bad('a point off a tick of a coarse line', { ...clone(LINE_POINT), points: [{ at: 245, show: 'unknown', letter: '?' }] });
  bad('a point outside the range', w({ points: [{ at: 25, show: 'given' }], jumps: undefined }));
  bad('a negative point', w({ points: [{ at: -1, show: 'given' }], jumps: undefined }));
  bad('a jump endpoint off a tick', { ...clone(LINE_POINT), jumps: [{ from: 205, to: 210 }] });
  bad('a jump endpoint outside the range', w({ jumps: [{ from: 18, to: 21 }] }));
  bad('duplicate points', w({ points: [{ at: 6, show: 'given' }, { at: 6, show: 'given' }], jumps: undefined }));
  bad('two unknown points', w({ points: [{ at: 6, show: 'unknown', letter: '?' }, { at: 11, show: 'unknown', letter: '?' }], jumps: undefined }));
  for (const letter of ['x', 'ب', '؟', '5', '', '??']) bad(`an unknown with the letter ${JSON.stringify(letter)}`, w({ points: [{ at: 11, show: 'unknown', letter }], jumps: undefined }));
  bad('an unknown with no letter', w({ points: [{ at: 11, show: 'unknown' }], jumps: undefined }));
  bad('a given with a letter', w({ points: [{ at: 6, show: 'given', letter: '?' }], jumps: undefined }));
  bad('a show of anything else', w({ points: [{ at: 6, show: 'hidden' }], jumps: undefined }));
  bad('a point with an extra key', w({ points: [{ at: 6, show: 'given', extra: 1 }], jumps: undefined }));
  bad('a point that is not an object', w({ points: [6], jumps: undefined }));
  bad('labels every with an unknown point', w({ labels: 'every' }));
  bad('an unknown on the left end tick', w({ points: [{ at: 0, show: 'unknown', letter: '?' }], jumps: undefined }));
  bad('an unknown on the right end tick', w({ labels: 'none', points: [{ at: 20, show: 'unknown', letter: '?' }], jumps: undefined }));
  bad('no points and no jumps', { kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends' });
  bad('empty points and no jumps', { kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends', points: [] });
  bad('an empty points list beside jumps', w({ points: [] }));
  bad('an empty jumps list beside points', w({ jumps: [] }));
  bad('points that are not an array', w({ points: { at: 6 } }));
  bad('jumps that are not an array', w({ jumps: 'many' }));
  bad('jumps that are not chained', w({ jumps: [{ from: 6, to: 7 }, { from: 8, to: 9 }] }));
  bad('jumps that repeat', w({ jumps: [{ from: 6, to: 7 }, { from: 6, to: 7 }] }));
  bad('jumps in mixed directions', w({ jumps: [{ from: 6, to: 8 }, { from: 8, to: 7 }] }));
  bad('a zero-length jump', w({ jumps: [{ from: 6, to: 6 }] }));
  bad('a jump with an extra key', w({ jumps: [{ from: 6, to: 7, label: 'a' }] }));
  bad('a jump that is not an object', w({ jumps: [[6, 7]] }));
  bad('a jump with no `to`', w({ jumps: [{ from: 6 }] }));
  bad('11 jumps', w({ jumps: Array.from({ length: 11 }, (_, i) => ({ from: i, to: i + 1 })) }));
  bad('4 points', w({ points: [1, 2, 3, 4].map(at => ({ at, show: 'given' })), jumps: undefined }));
  bad('an extra top-level key', w({ colour: 'red' }));
  bad('an extra top-level key __proto__', JSON.parse('{"kind":"number-line","from":0,"to":20,"step":1,"labels":"ends","points":[{"at":6,"show":"given"}],"__proto__":{"x":1}}'));
  bad('a body over maxBytes', w({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  for (const junk of [null, 5, 'number-line', [], [LINE_POINT]]) bad(`junk ${JSON.stringify(junk)}`, junk);
  it('resolveNumberLine never throws on junk and refuses it', () => {
    for (const junk of [{}, { kind: 'number-line' }, { kind: 'number-line', from: 0, to: 10 }]) assert.equal(resolveNumberLine(junk), null);
  });
  it('a body of 1500 bytes or less is the only one let through', () => {
    // 3 points + 10 jumps at 4-digit values is the longest legal body: it must still fit.
    const f = { kind: 'number-line', from: 900, to: 1000, step: 10, labels: 'ends', points: [{ at: 900, show: 'given' }, { at: 910, show: 'given' }, { at: 920, show: 'given' }], jumps: Array.from({ length: 10 }, (_, i) => ({ from: 900 + 10 * i, to: 910 + 10 * i })) };
    assert.ok(JSON.stringify(f).length <= FIGURE_LIMITS.maxBytes);
    assert.deepEqual(rs(f), f);
  });
});

const digitRuns = (s: string): string[] =>
  s.replace(/[⁦⁧⁩]/g, '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? [];

describe('the giveaway rule: an unknown point’s value is never printed', () => {
  it('300 random lines with an unknown: no text primitive and no alt text carries its value', () => {
    let excluded = 0;
    let checked = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const f = randomLine(seed * 7, { unknown: true });
      assert.deepEqual(rs(f), f, `a generated line must be valid: ${JSON.stringify(f)}`);
      const unk = f.points!.find(p => p.show === 'unknown')!;
      // Where the same number is legitimately printed anyway (an end label or a given point) it is excluded and counted.
      const legit = f.points!.some(p => p.show === 'given' && p.at === unk.at) || (f.labels !== 'none' && (f.from === unk.at || f.to === unk.at));
      if (legit) { excluded++; continue; }
      checked++;
      for (const lang of ['ar', 'en'] as const) {
        for (const p of layoutNumberLine(f, { w: 320, h: 140 }, lang).prims) {
          if (p.t !== 'text') continue;
          assert.ok(!digitRuns(p.s).includes(String(unk.at)), `${lang} prints ${unk.at} in ${p.s} for ${JSON.stringify(f)}`);
        }
        assert.ok(!digitRuns(figureAltText(f, lang)).includes(String(unk.at)), `${lang} alt gives ${unk.at}: ${figureAltText(f, lang)}`);
      }
    }
    assert.ok(excluded / 300 < 0.25, `excluded ${excluded}`);
    assert.ok(checked > 225);
  });
  it('the gate never lets the unknown sit where an end label or the alt’s range would print it', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const f = randomLine(seed, { unknown: true });
      const unk = f.points!.find(p => p.show === 'unknown')!;
      assert.ok(unk.at !== f.from && unk.at !== f.to, JSON.stringify(f));
    }
  });
  it('a figure handed to the layout without the gate still prints no unknown value', () => {
    const raw = { kind: 'number-line' as const, from: 0, to: 20, step: 1, labels: 'every' as const, points: [{ at: 7, show: 'unknown' as const, letter: '?' }, { at: 3, show: 'given' as const }] };
    for (const lang of ['ar', 'en'] as const) {
      const texts = layoutNumberLine(raw, { w: 320, h: 160 }, lang).prims.flatMap(p => (p.t === 'text' ? [p.s] : []));
      assert.ok(!texts.some(s => digitRuns(s).includes('7')), texts.join('|'));
      assert.ok(texts.some(s => digitRuns(s).includes('6')) && texts.some(s => digitRuns(s).includes('8')));
    }
  });
});

describe('lineAnswerAgrees', () => {
  const add = resolveNumberLine(LINE_JUMP_ADD)!;
  const point = resolveNumberLine(LINE_POINT)!;
  const count = resolveNumberLine(LINE_COUNT_JUMPS)!;
  it('a bare number must be a quantity the figure determines', () => {
    for (const a of ['11', '5', '٥', '11 ', '١١', '11.0', 'x = 11', '1', '6']) assert.equal(lineAnswerAgrees(add, a), true, a);
    for (const a of ['7', '12', '0', '20', '55', '5.5']) assert.equal(lineAnswerAgrees(add, a), false, a);
  });
  it('a jump’s length is in units, not ticks', () => {
    const f = resolveNumberLine({ kind: 'number-line', from: 0, to: 100, step: 10, labels: 'ends', points: [{ at: 40, show: 'unknown', letter: '?' }], jumps: [{ from: 0, to: 20 }, { from: 20, to: 40 }] })!;
    for (const a of ['20', '40', '2']) assert.equal(lineAnswerAgrees(f, a), true, a);
    for (const a of ['4', '10', '3']) assert.equal(lineAnswerAgrees(f, a), false, a);
  });
  it('a subtraction line’s count, length and net', () => {
    const sub = resolveNumberLine(LINE_JUMP_SUB)!;
    for (const a of ['11', '4', '1', '15']) assert.equal(lineAnswerAgrees(sub, a), true, a);
    assert.equal(lineAnswerAgrees(sub, '9'), false);
  });
  it('a lone unknown point: its value and nothing else', () => {
    assert.equal(lineAnswerAgrees(point, '240'), true);
    assert.equal(lineAnswerAgrees(point, '250'), false);
    assert.equal(lineAnswerAgrees(point, '٢٤٠'), true);
    assert.equal(lineAnswerAgrees(point, '24'), false);
  });
  it('words cannot be judged and pass', () => {
    for (const a of ['الجواب أحد عشر', 'eleven', '']) assert.equal(lineAnswerAgrees(add, a), true, a);
  });
  it('a line with jumps and no unknown: a bare number must be a quantity the line itself produces', () => {
    // 4 → 9 in five unit jumps on a line of 0–20: the points, the chain's ends, the length, the count and the net.
    for (const a of ['4', '9', '5', '1', '5.0', '٥', 'x = 5', '20']) assert.equal(lineAnswerAgrees(count, a), true, a);
    // a wrong key for «how many jumps / where do they end» drops the drawing
    for (const a of ['6', '7', '8', '40', '3', '0', '19', 'x = 6']) assert.equal(lineAnswerAgrees(count, a), false, a);
    assert.equal(figureAnswerAgrees(count, '6'), false, 'reached through the whole gate');
    assert.equal(figureAnswerAgrees(count, '5'), true);
  });
  it('a jump chain 4 → 9 with only the start given: the wrong key «6» does not keep its drawing', () => {
    const f = resolveNumberLine({ kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends', points: [{ at: 4, show: 'given' }], jumps: [{ from: 4, to: 5 }, { from: 5, to: 6 }, { from: 6, to: 7 }, { from: 7, to: 8 }, { from: 8, to: 9 }] })!;
    assert.equal(lineAnswerAgrees(f, '6'), false);
    for (const a of ['9', '5', '4', '1']) assert.equal(lineAnswerAgrees(f, a), true, a);
    const one = resolveNumberLine({ kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends', points: [{ at: 4, show: 'given' }], jumps: [{ from: 4, to: 9 }] })!;
    assert.equal(lineAnswerAgrees(one, '6'), false);
    for (const a of ['9', '5', '4', '1']) assert.equal(lineAnswerAgrees(one, a), true, a);
  });
  it('a line with jumps and no unknown: the chain’s length, a jump’s length (in units) and the intervals', () => {
    const f = resolveNumberLine({ kind: 'number-line', from: 0, to: 100, step: 10, labels: 'ends', jumps: [{ from: 10, to: 30 }, { from: 30, to: 50 }] })!;
    for (const a of ['10', '50', '20', '40', '2']) assert.equal(lineAnswerAgrees(f, a), true, a);
    for (const a of ['4', '30']) assert.equal(lineAnswerAgrees(f, a), false, a);
    assert.equal(lineAnswerAgrees(f, '60'), false);
    const down = resolveNumberLine({ kind: 'number-line', from: 0, to: 50, step: 5, labels: 'ends', jumps: [{ from: 40, to: 30 }, { from: 30, to: 20 }] })!;
    for (const a of ['40', '20', '10', '2']) assert.equal(lineAnswerAgrees(down, a), true, a);
    for (const a of ['30', '25']) assert.equal(lineAnswerAgrees(down, a), false, a);
  });
  it('a line of given points only: a point or the intervals', () => {
    const f = resolveNumberLine({ kind: 'number-line', from: 980, to: 1000, step: 1, labels: 'none', points: [{ at: 990, show: 'given' }] })!;
    assert.equal(lineAnswerAgrees(f, '990'), true);
    assert.equal(lineAnswerAgrees(f, '991'), false);
  });
  it('words and an equation with two «=» still cannot be judged, with or without an unknown', () => {
    for (const a of ['كلام', 'x', '', 'a = b = 12']) assert.equal(lineAnswerAgrees(count, a), true, a);
  });
  it('an equation key is judged by its right-hand side', () => {
    for (const k of ['x = 11', '? = 11', 'ن = ١١']) assert.equal(lineAnswerAgrees(add, k), true, k);
    for (const k of ['x = 12', '? = 7']) assert.equal(lineAnswerAgrees(add, k), false, k);
    assert.equal(lineAnswerAgrees(add, 'a = b = 12'), true, 'more than one «=» cannot be judged');
  });
  it('is reached through figureAnswerAgrees, and angles and shapes are unchanged', () => {
    assert.equal(figureAnswerAgrees(add, '11'), true);
    assert.equal(figureAnswerAgrees(add, '7'), false);
    const ang = resolveFigure({ kind: 'angles', rays: [{ deg: 0 }, { deg: 50 }, { deg: 180 }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }] })!;
    assert.equal(figureAnswerAgrees(ang, '130'), true);
    assert.equal(figureAnswerAgrees(ang, '131'), false);
    const tri = resolveFigure({ kind: 'shape', shape: 'triangle', unit: 'cm', base: { value: 10, show: 'given' }, height: { value: 6, show: 'unknown', letter: 'x' } })!;
    assert.equal(figureAnswerAgrees(tri, '6'), true);
    assert.equal(figureAnswerAgrees(tri, '7'), false);
  });
});

describe('lineLeaksAnswer', () => {
  const count = resolveNumberLine(LINE_COUNT_JUMPS)!;
  const add = resolveNumberLine(LINE_JUMP_ADD)!;
  it('a number the line prints, that nothing produces, is the answer on the page', () => {
    for (const k of ['20', '4', '9', '0', '٢٠', '4 ', 'x = 9']) assert.equal(lineLeaksAnswer(count, k), true, k);
  });
  it('the jump count does not leak, and neither does a number the line does not print', () => {
    assert.equal(lineLeaksAnswer(count, '5'), false);
    assert.equal(lineLeaksAnswer(count, '٥'), false);
    for (const k of ['1', '7', '13', '100']) assert.equal(lineLeaksAnswer(count, k), false, k);
  });
  it('words never leak', () => {
    for (const k of ['عشرون', 'twenty', '']) assert.equal(lineLeaksAnswer(count, k), false, k);
  });
  it('a line with labels none still prints its range (the alt text opens with it) and its given points', () => {
    const f = resolveNumberLine({ ...clone(LINE_COUNT_JUMPS), labels: 'none' })!;
    assert.equal(lineLeaksAnswer(f, '20'), true);
    assert.equal(lineLeaksAnswer(f, '0'), true);
    assert.equal(lineLeaksAnswer(f, '4'), true);
    assert.equal(lineLeaksAnswer(f, '5'), false, 'the jump count');
    assert.equal(lineLeaksAnswer(f, '13'), false);
  });
  it('labels none, one given start and jumps 4 → 10: the key «10» is on the page through the alt text', () => {
    const f = resolveNumberLine({
      kind: 'number-line', from: 0, to: 10, step: 1, labels: 'none', points: [{ at: 4, show: 'given' }],
      jumps: [{ from: 4, to: 5 }, { from: 5, to: 6 }, { from: 6, to: 7 }, { from: 7, to: 8 }, { from: 8, to: 9 }, { from: 9, to: 10 }],
    })!;
    assert.equal(lineAnswerAgrees(f, '10'), true, 'the landing is a quantity the line produces');
    assert.equal(lineLeaksAnswer(f, '10'), true);
    assert.equal(figureLeaksAnswer(f, '10'), true);
    for (const lang of ['ar', 'en'] as const) assert.ok(figureAltText(f, lang).includes(lang === 'ar' ? '10' : '10'));
  });
  it('a line with every tick labelled prints every tick', () => {
    const f = resolveNumberLine({ ...clone(LINE_COUNT_JUMPS), labels: 'every' })!;
    for (const k of ['13', '7', '0', '20']) assert.equal(lineLeaksAnswer(f, k), true, k);
    assert.equal(lineLeaksAnswer(f, '5'), false, 'the five jumps produce the 5');
    assert.equal(lineLeaksAnswer(f, '21'), false);
  });
  it('a printed number that the unknown, the count, a length or the net produces is not a leak', () => {
    // End label 20 and one jump of 20 units: the key 20 is the jump's length (and the net), so it is the line's own working.
    const f = resolveNumberLine({ kind: 'number-line', from: 0, to: 20, step: 10, labels: 'ends', points: [{ at: 10, show: 'given' }], jumps: [{ from: 0, to: 20 }] })!;
    assert.equal(lineLeaksAnswer(f, '20'), false, 'the length and the net of the jump');
    assert.equal(lineLeaksAnswer(f, '1'), false, 'the count');
    assert.equal(lineLeaksAnswer(f, '0'), true);
    assert.equal(lineLeaksAnswer(f, '10'), true);
    // The unknown’s own value is never printed, so a key of it is not a leak.
    assert.equal(lineLeaksAnswer(add, '11'), false);
    assert.equal(lineLeaksAnswer(add, '6'), true);
  });
  it('is reached through figureLeaksAnswer, and angles and shapes are unchanged', () => {
    assert.equal(figureLeaksAnswer(count, '20'), true);
    assert.equal(figureLeaksAnswer(count, '5'), false);
    const ang = resolveFigure({ kind: 'angles', rays: [{ deg: 0 }, { deg: 50 }, { deg: 180 }], arcs: [{ from: 0, to: 1, given: 50 }, { from: 1, to: 2, unknown: 'x' }] })!;
    assert.equal(figureLeaksAnswer(ang, '50'), true);
    assert.equal(figureLeaksAnswer(ang, '130'), false);
    const rect = resolveFigure({ kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'given' } })!;
    assert.equal(figureLeaksAnswer(rect, '8'), true);
  });
});
