import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOUR_NAMES, complementOf } from '../colours.ts';
import type { Copy, Figure, Token } from '../figure.ts';
import { POLYS } from '../figure.ts';
import {
  answerIndex, binOf, hasDominant, hatchDarkness, isMonochrome, isRadial, isReceding, matches, sameProportion, shadowIsRight, shadowLength,
} from '../rules.ts';

const tk = (shape: Token['shape'], size: Token['size'], colour: Token['colour']): Token => ({ shape, size, colour });
const copies = (token: Token, ...angles: number[]): Copy[] => angles.map((angle) => ({ token, angle }));
const red = tk('circle', 2, 'red');

test('circular symmetry: equal copies at equal gaps, at least three, in any order and with any start', () => {
  assert.ok(isRadial(copies(red, 0, 60, 120, 180, 240, 300)));
  assert.ok(isRadial(copies(red, 45, 135, 225, 315)));
  assert.ok(isRadial(copies(red, 240, 0, 120)), 'order and start do not matter');
  assert.ok(!isRadial(copies(red, 0, 50, 120, 180, 240, 300)), 'one uneven gap');
  assert.ok(!isRadial(copies(red, 0, 180)), 'two copies are only a mirror');
  const odd = [...copies(red, 0, 90, 180), { token: tk('circle', 2, 'blue'), angle: 270 }];
  assert.ok(!isRadial(odd), 'one copy differs');
});

test('receding: the same shape changing size one way only, from one end to the other', () => {
  const row = (...sizes: Token['size'][]) => sizes.map((s) => tk('circle', s, 'blue'));
  assert.ok(isReceding(row(3, 3, 2, 2, 1, 1)));
  assert.ok(isReceding(row(3, 2, 1)));
  assert.ok(isReceding(row(1, 1, 2, 2, 3, 3)), 'growing one way is the same row read from the other end');
  assert.ok(!isReceding(row(1, 2, 3, 3, 2, 1)), 'a mound turns back');
  assert.ok(!isReceding(row(2, 2, 2, 2, 2, 2)), 'all the same size');
  assert.ok(!isReceding(row(3, 1, 2, 1, 3, 1)), 'up and down');
  assert.ok(!isReceding([tk('circle', 3, 'blue'), tk('square', 2, 'blue'), tk('circle', 1, 'blue')]), 'a different shape is not the same object going away');
});

test('monochrome: one colour in at least two tones, at least three swatches', () => {
  assert.ok(isMonochrome([{ colour: 'blue', tone: 0 }, { colour: 'blue', tone: 2 }, { colour: 'blue', tone: 4 }]));
  assert.ok(!isMonochrome([{ colour: 'blue', tone: 0 }, { colour: 'blue', tone: 2 }, { colour: 'green', tone: 4 }]), 'one swatch of another colour');
  assert.ok(!isMonochrome([{ colour: 'red', tone: 2 }, { colour: 'red', tone: 2 }, { colour: 'red', tone: 2 }]), 'one tone only');
  assert.ok(!isMonochrome([{ colour: 'red', tone: 1 }, { colour: 'red', tone: 3 }]), 'two swatches are not a strip');
});

test('shadow: opposite the light, and lower light casts a longer shadow', () => {
  assert.ok(shadowIsRight('left', 'right') && shadowIsRight('right', 'left'));
  assert.ok(!shadowIsRight('left', 'left') && !shadowIsRight('right', 'right'));
  assert.ok(shadowLength(1) > shadowLength(2) && shadowLength(2) > shadowLength(3));
});

test('hatch darkness: more directions or tighter spacing is darker', () => {
  assert.ok(hatchDarkness([0, 90], 2) > hatchDarkness([0], 2));
  assert.ok(hatchDarkness([0], 1) > hatchDarkness([0], 3));
  assert.ok(hatchDarkness([0, 90], 3) > hatchDarkness([0], 3));
});

test('dominance: exactly one object differs from a group of identical ones', () => {
  const a = tk('circle', 2, 'blue');
  const b = tk('circle', 2, 'red');
  const c = tk('square', 2, 'blue');
  assert.ok(hasDominant([a, a, a, b, a, a]));
  assert.ok(hasDominant([a, a, a, a, a, c]));
  assert.ok(!hasDominant([a, a, a, a, a, a]), 'nothing stands out');
  assert.ok(!hasDominant([a, a, b, a, b, a]), 'two differ');
  assert.ok(!hasDominant([a, c, b, a, c, b]), 'a pattern');
  assert.ok(!hasDominant([a, b]), 'too few to stand out');
});

test('complements: red-green, blue-orange, yellow-purple, both ways; others have none', () => {
  const pairs: Array<[string, string]> = [['red', 'green'], ['blue', 'orange'], ['yellow', 'purple']];
  for (const [x, y] of pairs) {
    assert.equal(complementOf(x as never), y);
    assert.equal(complementOf(y as never), x);
  }
  assert.equal(complementOf('pink'), null);
  assert.equal(complementOf('brown'), null);
  for (const c of COLOUR_NAMES) {
    const d = complementOf(c);
    if (d) assert.equal(complementOf(d), c, `${c} -> ${d} must come back`);
  }
});

test('proportion: a scaled copy of the rectangle, not the rectangle itself, not a stretched one', () => {
  assert.ok(sameProportion(8, 4, 4, 2));
  assert.ok(sameProportion(2, 1, 4, 2));
  assert.ok(!sameProportion(4, 2, 4, 2), 'the same rectangle is not a scaled copy');
  assert.ok(!sameProportion(8, 6, 4, 2), 'stretched');
  assert.ok(!sameProportion(4, 4, 4, 2));
});

test('every new ask picks out exactly the figure it describes', () => {
  const radial = (n: number): Figure => ({ kind: 'radial', copies: copies(red, ...Array.from({ length: n }, (_, i) => (360 / n) * i)) });
  const lopsided: Figure = { kind: 'radial', copies: copies(red, 0, 40, 90, 200, 250, 320) };
  assert.equal(answerIndex({ type: 'radial', value: true }, [lopsided, radial(6)]), 1);
  assert.equal(answerIndex({ type: 'radial', value: false }, [radial(8), lopsided]), 1);
  assert.equal(answerIndex({ type: 'radial-count', n: 6 }, [radial(4), radial(6), radial(8)]), 1);
  assert.equal(answerIndex({ type: 'depth' }, [{ kind: 'road', converge: false }, { kind: 'road', converge: true }]), 1);

  const strip = (...s: Array<[Token['colour'], 0 | 1 | 2 | 3 | 4]>): Figure => ({ kind: 'strip', swatches: s.map(([colour, tone]) => ({ colour, tone })) });
  const mono = strip(['blue', 0], ['blue', 2], ['blue', 4]);
  const mixed = strip(['red', 2], ['blue', 2], ['green', 2]);
  assert.equal(answerIndex({ type: 'monochrome', value: true }, [mixed, mono]), 1);
  assert.equal(answerIndex({ type: 'monochrome', value: false }, [mono, mixed]), 1);

  const sh = (light: 'left' | 'right', height: 1 | 2 | 3, shadowSide: 'left' | 'right'): Figure => ({ kind: 'shadow', token: red, light, height, shadowSide });
  assert.equal(answerIndex({ type: 'shadow-side' }, [sh('left', 2, 'left'), sh('left', 2, 'right')]), 1);
  assert.equal(answerIndex({ type: 'shadow-length', which: 'longest' }, [sh('left', 3, 'right'), sh('left', 1, 'right'), sh('left', 2, 'right')]), 1);
  assert.equal(answerIndex({ type: 'shadow-length', which: 'shortest' }, [sh('left', 3, 'right'), sh('left', 1, 'right')]), 0);
  assert.equal(answerIndex({ type: 'shadow-length', which: 'longest' }, [sh('left', 2, 'right'), { kind: 'road', converge: true }]), -1, 'a non-shadow choice makes the ask unanswerable');

  const hatch = (spacing: 1 | 2 | 3, ...directions: Array<0 | 45 | 90 | 135>): Figure => ({ kind: 'hatch', directions, spacing });
  assert.equal(answerIndex({ type: 'hatch', directions: 'one' }, [hatch(2, 0, 90), hatch(2, 45)]), 1);
  assert.equal(answerIndex({ type: 'hatch', directions: 'two' }, [hatch(2, 135), hatch(2, 45, 135)]), 1);
  assert.equal(answerIndex({ type: 'hatch-dark', which: 'darkest' }, [hatch(3, 0), hatch(1, 0), hatch(2, 0)]), 1);
  assert.equal(answerIndex({ type: 'hatch-dark', which: 'lightest' }, [hatch(1, 0, 90), hatch(3, 0)]), 1);

  const space = (filled: 'shape' | 'around'): Figure => ({ kind: 'space', points: POLYS.house, colour: 'blue', filled });
  assert.equal(answerIndex({ type: 'space', which: 'positive' }, [space('around'), space('shape')]), 1);
  assert.equal(answerIndex({ type: 'space', which: 'negative' }, [space('shape'), space('around')]), 1);

  const pair = (a: Token['colour'], b: Token['colour']): Figure => ({ kind: 'pair', a, b });
  assert.equal(answerIndex({ type: 'complementary', value: true }, [pair('red', 'blue'), pair('green', 'red')]), 1);
  assert.equal(answerIndex({ type: 'complementary', value: false }, [pair('blue', 'orange'), pair('yellow', 'orange')]), 1);
  const swatch = (colour: Token['colour']): Figure => ({ kind: 'swatch', colour, tone: 2 });
  assert.equal(answerIndex({ type: 'complement-of', colour: 'red' }, [swatch('blue'), swatch('green'), swatch('yellow')]), 1);
  assert.equal(answerIndex({ type: 'complement-of', colour: 'pink' }, [swatch('blue'), swatch('green')]), -1, 'pink has no complement');

  const rect = (w: number, h: number): Figure => ({ kind: 'rect', w, h });
  assert.equal(answerIndex({ type: 'proportion', w: 4, h: 2 }, [rect(8, 6), rect(8, 4), rect(4, 4)]), 1);

  const a = tk('circle', 2, 'blue');
  const b = tk('circle', 2, 'red');
  const stand: Figure = { kind: 'row', tokens: [a, a, a, b, a, a] };
  const flat: Figure = { kind: 'row', tokens: [a, a, a, a, a, a] };
  assert.equal(answerIndex({ type: 'dominant', value: true }, [flat, stand]), 1);
  assert.equal(answerIndex({ type: 'dominant', value: false }, [stand, flat]), 1);
  const going = (...sizes: Token['size'][]): Figure => ({ kind: 'row', tokens: sizes.map((s) => tk('circle', s, 'blue')) });
  assert.equal(answerIndex({ type: 'receding' }, [going(3, 1, 3, 1, 3, 1), going(3, 3, 2, 2, 1, 1), going(2, 2, 2, 2, 2, 2)]), 1);
  assert.equal(answerIndex({ type: 'receding' }, [going(2, 2, 2, 2, 2, 2), going(1, 1, 1, 2, 2, 3), going(3, 1, 2, 1, 3, 1)]), 1);
});

test('the value sort puts tones 0-1 in the light bin, 3-4 in the dark bin, and refuses the middle tone and non-swatches', () => {
  const sw = (tone: 0 | 1 | 2 | 3 | 4): Figure => ({ kind: 'swatch', colour: 'red', tone });
  assert.equal(binOf({ type: 'value' }, sw(0)), 0);
  assert.equal(binOf({ type: 'value' }, sw(1)), 0);
  assert.equal(binOf({ type: 'value' }, sw(2)), null);
  assert.equal(binOf({ type: 'value' }, sw(3)), 1);
  assert.equal(binOf({ type: 'value' }, sw(4)), 1);
  assert.equal(binOf({ type: 'value' }, { kind: 'shape', token: red }), null);
});

test('a new ask never matches a figure of a kind it is not about', () => {
  const road: Figure = { kind: 'road', converge: true };
  assert.ok(!matches({ type: 'radial', value: true }, road, [road]));
  assert.ok(!matches({ type: 'hatch', directions: 'one' }, road, [road]));
});
