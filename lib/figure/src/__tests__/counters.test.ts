import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TENS, COUNTERS_TWO, randomCounters } from './countersGen.ts';
import {
  FIGURE_LIMITS, countersAnswerAgrees, figureAltText, figureAnswerAgrees, figureLeaksAnswer, layoutCounters,
  resolveCounters, resolveFigure, type CountersFigure,
} from '../index.ts';

// Fixtures later tasks import.
export { COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TENS, COUNTERS_TWO };

const FIXTURES = { COUNTERS_TENS, COUNTERS_FRAME, COUNTERS_TAKEN, COUNTERS_TWO };
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const rs = (v: unknown) => resolveFigure(v);
const fig = (raw: unknown): CountersFigure => {
  const f = resolveCounters(raw as Record<string, unknown>);
  assert.ok(f, JSON.stringify(raw));
  return f;
};
const group = (groups: unknown, shape = 'circle') => ({ kind: 'counters', mode: 'groups', shape, groups });

describe('resolveCounters: accepts', () => {
  for (const [name, fx] of Object.entries(FIXTURES)) {
    it(`${name} resolves to itself, through the counters gate and through resolveFigure`, () => {
      assert.deepEqual(resolveFigure(fx), fx);
      assert.deepEqual(resolveCounters(fx), fx);
    });
  }
  it('takes the edges: 9 tens and 9 ones, a lone rod, a lone cube, 0 tens with ones', () => {
    for (const [tens, ones] of [[9, 9], [1, 0], [0, 1], [0, 9], [9, 0]]) {
      const f = { kind: 'counters', mode: 'base-ten', tens, ones };
      assert.deepEqual(rs(f), f);
    }
  });
  it('takes a ten-frame from empty to full, one or two frames, with the frames key kept as given', () => {
    for (const f of [
      { kind: 'counters', mode: 'ten-frame', filled: 0 },
      { kind: 'counters', mode: 'ten-frame', filled: 10 },
      { kind: 'counters', mode: 'ten-frame', filled: 10, frames: 1 },
      { kind: 'counters', mode: 'ten-frame', filled: 20, frames: 2 },
      { kind: 'counters', mode: 'ten-frame', filled: 13, frames: 2 },
    ]) assert.deepEqual(rs(f), f, JSON.stringify(f));
  });
  it('takes every shape, 1 to 4 groups, a group of 20, crossed from 0 to all, and a total of exactly 20', () => {
    for (const shape of ['circle', 'square', 'star']) assert.ok(rs(group([{ n: 3 }], shape)), shape);
    assert.ok(rs(group([{ n: 20 }])));
    assert.ok(rs(group([{ n: 20, crossed: 20 }])));
    assert.ok(rs(group([{ n: 1, crossed: 0 }])));
    assert.deepEqual(rs(group([{ n: 5 }, { n: 5, crossed: 1 }, { n: 5 }, { n: 5, crossed: 5 }])), group([{ n: 5 }, { n: 5, crossed: 1 }, { n: 5 }, { n: 5, crossed: 5 }]));
  });
  it('a re-resolved figure is deeply equal to itself, and survives a JSON round trip under strict equality', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const f = randomCounters(seed);
      assert.deepEqual(rs(f), f, JSON.stringify(f));
      assert.deepStrictEqual(rs(JSON.parse(JSON.stringify(rs(f)))), rs(f));
    }
  });
});

describe('resolveCounters: refuses', () => {
  const bad = (name: string, f: unknown) => it(`refuses ${name}`, () => assert.equal(rs(f), null, JSON.stringify(f)));
  const ten = (patch: object) => ({ ...clone(COUNTERS_TENS), ...patch });
  const frame = (patch: object) => ({ ...clone(COUNTERS_FRAME), ...patch });
  const without = (f: object, key: string) => { const o = clone(f) as Record<string, unknown>; delete o[key]; return o; };

  for (const v of [10, 11, -1, 2.5, NaN, Infinity, '3', null, undefined, true, -0]) {
    bad(`tens ${String(v)}`, ten({ tens: v }));
    bad(`ones ${String(v)}`, ten({ ones: v }));
  }
  bad('0 tens and 0 ones', ten({ tens: 0, ones: 0 }));
  bad('no tens', without(COUNTERS_TENS, 'tens'));
  bad('no ones', without(COUNTERS_TENS, 'ones'));
  bad('a base-ten figure with `filled`', ten({ filled: 3 }));
  bad('a base-ten figure with `frames`', ten({ frames: 1 }));
  bad('a base-ten figure with `groups`', ten({ groups: [{ n: 3 }] }));
  bad('a base-ten figure with `shape`', ten({ shape: 'circle' }));

  for (const v of [-1, 11, 2.5, NaN, Infinity, '6', null, undefined, true, -0]) bad(`filled ${String(v)} on one frame`, frame({ filled: v }));
  bad('filled past the capacity of two frames', frame({ filled: 21, frames: 2 }));
  bad('filled 11 on one frame given as frames: 1', frame({ filled: 11, frames: 1 }));
  bad('no filled', without(COUNTERS_FRAME, 'filled'));
  for (const v of [0, 3, -1, 1.5, '1', null, true, NaN]) bad(`frames ${String(v)}`, frame({ frames: v }));
  bad('a ten-frame with `tens`', frame({ tens: 1 }));
  bad('a ten-frame with `ones`', frame({ ones: 1 }));
  bad('a ten-frame with `shape`', frame({ shape: 'circle' }));
  bad('a ten-frame with `groups`', frame({ groups: [{ n: 1 }] }));

  const gr = (patch: object) => ({ ...clone(COUNTERS_TAKEN), ...patch });
  bad('no groups', without(COUNTERS_TAKEN, 'groups'));
  bad('an empty groups list', gr({ groups: [] }));
  bad('5 groups', gr({ groups: [1, 2, 3, 4, 5].map(() => ({ n: 2 })) }));
  bad('groups that are not an array', gr({ groups: { n: 3 } }));
  bad('a group that is not an object', gr({ groups: [3] }));
  bad('a null group', gr({ groups: [null] }));
  for (const v of [0, 21, -1, 2.5, NaN, Infinity, '5', null, undefined, true, -0]) bad(`group n ${String(v)}`, gr({ groups: [{ n: v }] }));
  for (const v of [-1, 16, 2.5, NaN, Infinity, '2', null, true, -0]) bad(`crossed ${String(v)} of 15`, gr({ groups: [{ n: 15, crossed: v }] }));
  bad('crossed past n', gr({ groups: [{ n: 4, crossed: 5 }] }));
  bad('a total of 21', gr({ groups: [{ n: 11 }, { n: 10 }] }));
  bad('a total of 21 over four groups', gr({ groups: [{ n: 6 }, { n: 5 }, { n: 5 }, { n: 5 }] }));
  bad('a group with an extra key', gr({ groups: [{ n: 3, label: 'a' }] }));
  bad('a group with no n', gr({ groups: [{ crossed: 1 }] }));
  for (const shape of ['triangle', 'Circle', '', 5, null, undefined]) bad(`shape ${JSON.stringify(shape)}`, gr({ shape }));
  bad('a groups figure with `tens`', gr({ tens: 3 }));
  bad('a groups figure with `ones`', gr({ ones: 3 }));
  bad('a groups figure with `filled`', gr({ filled: 3 }));
  bad('a groups figure with `frames`', gr({ frames: 1 }));

  for (const mode of ['base10', 'frame', 'Groups', '', 5, null, undefined]) bad(`mode ${JSON.stringify(mode)}`, ten({ mode }));
  bad('an extra top-level key', ten({ colour: 'red' }));
  bad('an extra top-level key __proto__', JSON.parse('{"kind":"counters","mode":"base-ten","tens":3,"ones":4,"__proto__":{"x":1}}'));
  bad('a body over maxBytes', ten({ padding: 'x'.repeat(FIGURE_LIMITS.maxBytes) }));
  for (const junk of [null, 5, 'counters', [], [COUNTERS_TENS]]) bad(`junk ${JSON.stringify(junk)}`, junk);
  it('resolveCounters never throws on junk and refuses it', () => {
    for (const junk of [{}, { kind: 'counters' }, { kind: 'counters', mode: 'groups' }, { kind: 'counters', mode: 'base-ten' }]) assert.equal(resolveCounters(junk), null);
  });
});

describe('countersAnswerAgrees: a bare number must be one the figure determines', () => {
  const yes = (f: unknown, a: string) => it(`${JSON.stringify(f).slice(0, 60)} agrees with ${JSON.stringify(a)}`, () => assert.equal(figureAnswerAgrees(fig(f), a), true));
  const no = (f: unknown, a: string) => it(`${JSON.stringify(f).slice(0, 60)} disagrees with ${JSON.stringify(a)}`, () => assert.equal(figureAnswerAgrees(fig(f), a), false));

  for (const a of ['34', '3', '4', '٣٤', 'x = 34', '34 ']) yes(COUNTERS_TENS, a);
  for (const a of ['43', '7', '0', '30', '33']) no(COUNTERS_TENS, a);
  for (const a of ['6', '4', '٦']) yes(COUNTERS_FRAME, a);
  for (const a of ['5', '10', '7']) no(COUNTERS_FRAME, a);
  for (const a of ['15', '6', '9', '٩']) yes(COUNTERS_TAKEN, a);
  for (const a of ['10', '21', '0', '14']) no(COUNTERS_TAKEN, a);
  for (const a of ['7', '5', '12']) yes(COUNTERS_TWO, a);
  for (const a of ['0', '2', '35']) no(COUNTERS_TWO, a);

  it('a two-frame ten-frame: filled, and what is left of 20', () => {
    const f = { kind: 'counters', mode: 'ten-frame', filled: 13, frames: 2 };
    assert.equal(figureAnswerAgrees(fig(f), '13'), true);
    assert.equal(figureAnswerAgrees(fig(f), '7'), true);
    assert.equal(figureAnswerAgrees(fig(f), '3'), false);
  });
  it('several groups: each n, each crossed, each remainder, and the three sums', () => {
    const f = fig(group([{ n: 8, crossed: 3 }, { n: 6, crossed: 1 }]));
    for (const a of ['8', '6', '3', '1', '5', '14', '4', '10']) assert.equal(figureAnswerAgrees(f, a), true, a);
    for (const a of ['0', '2', '7', '9', '11']) assert.equal(figureAnswerAgrees(f, a), false, a);
  });
  it('words cannot be judged and agree; a decimal is not a count and disagrees', () => {
    for (const f of Object.values(FIXTURES)) {
      assert.equal(figureAnswerAgrees(fig(f), 'أربعة وثلاثون'), true);
      assert.equal(figureAnswerAgrees(fig(f), 'thirty-four'), true);
      assert.equal(figureAnswerAgrees(fig(f), ''), true);
    }
    assert.equal(figureAnswerAgrees(fig(COUNTERS_TENS), '3.5'), false);
  });
  it('countersAnswerAgrees is the same check, called directly', () => {
    assert.equal(countersAnswerAgrees(fig(COUNTERS_TENS), '34'), true);
    assert.equal(countersAnswerAgrees(fig(COUNTERS_TENS), '43'), false);
  });
  it('the other kinds are untouched: an angles key still agrees with its own measure', () => {
    const a = resolveFigure({ kind: 'angles', rays: [{ deg: 0 }, { deg: 130 }], arcs: [{ from: 0, to: 1, unknown: '?' }] })!;
    assert.equal(figureAnswerAgrees(a, '130'), true);
    assert.equal(figureAnswerAgrees(a, '120'), false);
  });
});

describe('figureLeaksAnswer: counters print nothing, so no key is a leak', () => {
  it('is false for every fixture, every key, and 300 random figures', () => {
    const keys = ['34', '3', '4', '6', '15', '9', '7', '5', '12', '0', '10', '20', '٣٤', 'x = 6', 'ستة', ''];
    for (const f of [...Object.values(FIXTURES).map(fig), ...Array.from({ length: 300 }, (_, i) => randomCounters(i + 1))]) {
      for (const k of keys) assert.equal(figureLeaksAnswer(f, k), false, `${JSON.stringify(f)} ${k}`);
    }
  });
});

// A count word, in either language and written however the question writer spelled it: forbidden in an alt text.
const AR_NORMAL = (s: string) => s.replace(/[ً-ٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const AR_COUNT = [
  'صفر', 'واحد', 'واحده', 'احد', 'احدي', 'اثنان', 'اثنين', 'اثنتان', 'اثنتين', 'ثنتان', 'ثنتين', 'ثلاثه', 'ثلاث', 'اربعه', 'اربع', 'خمسه', 'خمس',
  'سته', 'ست', 'سبعه', 'سبع', 'ثمانيه', 'ثماني', 'ثمان', 'ثمانيه', 'تسعه', 'تسع', 'عشره', 'عشر',
];
const EN_COUNT = new Set([
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
  'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'single', 'a', 'an', 'once', 'twice', 'pair', 'both', 'double', 'triple',
]);
/** The first count the alt states, as a digit or a number word; null when it states none. */
function statedCount(alt: string, lang: 'ar' | 'en'): string | null {
  const digit = /[0-9٠-٩]/.exec(alt);
  if (digit) return `digit ${digit[0]}`;
  const tokens = (lang === 'ar' ? AR_NORMAL(alt) : alt.toLowerCase()).split(/[^\p{L}]+/u).filter(Boolean);
  for (const t of tokens) {
    if (lang === 'en' ? EN_COUNT.has(t) : AR_COUNT.some(w => new RegExp(`^[وبلف]?(?:ال)?${w}$`).test(t))) return `word ${t}`;
  }
  return null;
}

describe('the giveaway rule: the alt text never states a count', () => {
  it('the scanner itself catches digits and count words, in both languages (so a clean result means something)', () => {
    assert.ok(statedCount('3 rods', 'en') && statedCount('٣ أعمدة', 'ar') && statedCount('five cubes', 'en') && statedCount('خمس مكعبات', 'ar') && statedCount('ثلاثة', 'ar'));
    assert.ok(statedCount('a single rod', 'en') && statedCount('واحد', 'ar') && statedCount('وعشرة', 'ar') && statedCount('اثنتان', 'ar'));
    assert.equal(statedCount('rods for tens and cubes for ones', 'en'), null);
    assert.equal(statedCount('أعمدة العشرات ومكعبات الآحاد', 'ar'), null);
  });
  it('the four fixtures and 200 random figures: no digit and no count word, in Arabic and in English', () => {
    const all: CountersFigure[] = [...Object.values(FIXTURES).map(fig), ...Array.from({ length: 200 }, (_, i) => randomCounters(i * 7 + 1))];
    for (const f of all) {
      for (const lang of ['ar', 'en'] as const) {
        const alt = figureAltText(f, lang);
        assert.ok(alt.length > 0);
        assert.equal(statedCount(alt, lang), null, `${lang}: «${alt}» for ${JSON.stringify(f)}`);
      }
    }
  });
  it('one rod and nine rods, one frame and two, one group and four read identically — grammar does not give the count away', () => {
    const same = (a: unknown, b: unknown) => { for (const lang of ['ar', 'en'] as const) assert.equal(figureAltText(fig(a), lang), figureAltText(fig(b), lang)); };
    same({ kind: 'counters', mode: 'base-ten', tens: 1, ones: 0 }, { kind: 'counters', mode: 'base-ten', tens: 9, ones: 9 });
    same({ kind: 'counters', mode: 'ten-frame', filled: 0 }, { kind: 'counters', mode: 'ten-frame', filled: 20, frames: 2 });
    same(group([{ n: 1 }]), group([{ n: 5 }, { n: 5 }, { n: 5 }, { n: 5, crossed: 5 }]));
  });
  it('names what is drawn: rods and cubes for tens and ones, a counting frame, groups of the chosen shape', () => {
    assert.ok(figureAltText(fig(COUNTERS_TENS), 'ar').includes('أعمدة العشرات') && figureAltText(fig(COUNTERS_TENS), 'ar').includes('مكعبات الآحاد'));
    assert.ok(/rods for tens/.test(figureAltText(fig(COUNTERS_TENS), 'en')) && /cubes for ones/.test(figureAltText(fig(COUNTERS_TENS), 'en')));
    assert.ok(figureAltText(fig(COUNTERS_FRAME), 'ar').includes('إطار'));
    assert.ok(/frame/i.test(figureAltText(fig(COUNTERS_FRAME), 'en')));
    for (const [shape, ar, en] of [['circle', 'الدوائر', 'circles'], ['square', 'المربعات', 'squares'], ['star', 'النجوم', 'stars']] as const) {
      const f = fig(group([{ n: 4, crossed: 1 }], shape));
      assert.ok(figureAltText(f, 'ar').includes(ar) && figureAltText(f, 'ar').includes('مجموعات'), figureAltText(f, 'ar'));
      assert.ok(figureAltText(f, 'en').includes(en), figureAltText(f, 'en'));
    }
  });
});
