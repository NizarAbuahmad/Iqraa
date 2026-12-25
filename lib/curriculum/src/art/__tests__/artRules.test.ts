import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ColourName } from '../colours.ts';
import { POLYS, type Figure, type Point, type Token } from '../figure.ts';
import { answerIndex, binOf, distanceOf, isGradation, isSymmetric, matches, repeats } from '../rules.ts';

const tok = (shape: Token['shape'], size: Token['size'], colour: Token['colour']): Token => ({ shape, size, colour });

test('the four symmetric outlines mirror and the four others do not', () => {
  for (const n of ['house', 'arrow', 'diamond', 'tree'] as const) assert.ok(isSymmetric(POLYS[n]), n);
  for (const n of ['lopsidedHouse', 'flag', 'slantedArrow', 'stairs'] as const) assert.ok(!isSymmetric(POLYS[n]), n);
});

test('near is large and low, far is small and high, and in between is not asked', () => {
  assert.equal(distanceOf(tok('circle', 3, 'red'), 0.8), 'near');
  assert.equal(distanceOf(tok('circle', 1, 'red'), 0.25), 'far');
  assert.equal(distanceOf(tok('circle', 3, 'red'), 0.3), null);
  assert.equal(distanceOf(tok('circle', 2, 'red'), 0.5), null);
});

test('a row repeats when a unit of two or more different tokens tiles it', () => {
  const a = tok('circle', 2, 'red'), b = tok('square', 2, 'blue'), c = tok('triangle', 2, 'green');
  assert.ok(repeats([a, b, a, b, a, b]));
  assert.ok(repeats([a, a, b, a, a, b]));
  assert.ok(repeats([a, b, c, a, b, c]));
  assert.ok(!repeats([a, b, c, b, a, c]));
  assert.ok(!repeats([a, a, a, a, a, a]), 'one token over and over is not a pattern');
  assert.ok(!repeats([a, b, a]), 'too short');
  assert.ok(!repeats([a, b, a, b, a, c]));
});

test('a gradation is strictly one way for at least three steps', () => {
  assert.ok(isGradation([0, 1, 2, 3]));
  assert.ok(isGradation([3, 2, 1, 0]));
  assert.ok(!isGradation([0, 2, 1, 3]));
  assert.ok(!isGradation([0, 1]));
  assert.ok(!isGradation([0, 1, 1, 2]));
});

test('answerIndex finds the one match and says -1 for none or several', () => {
  const choices: Figure[] = [
    { kind: 'stroke', style: 'curved', weight: 2, orientation: 'horizontal' },
    { kind: 'stroke', style: 'zigzag', weight: 2, orientation: 'horizontal' },
  ];
  assert.equal(answerIndex({ type: 'stroke-style', style: 'zigzag' }, choices), 1);
  assert.equal(answerIndex({ type: 'stroke-style', style: 'dotted' }, choices), -1);
  assert.equal(answerIndex({ type: 'orientation', orientation: 'horizontal' }, choices), -1);
});

test('darkest and lightest read the luminance of the choices on screen', () => {
  const sw = (tone: 0 | 1 | 2 | 3 | 4): Figure => ({ kind: 'swatch', colour: 'blue', tone });
  const all = [sw(2), sw(4), sw(0)];
  assert.equal(answerIndex({ type: 'tone', which: 'darkest' }, all), 1);
  assert.equal(answerIndex({ type: 'tone', which: 'lightest' }, all), 2);
  assert.equal(matches({ type: 'tone', which: 'darkest' }, { kind: 'shape', token: tok('circle', 2, 'red') }, all), false);
});

test('odd one out needs three or more choices where all but one are the same', () => {
  const s = (c: Token['colour']): Figure => ({ kind: 'shape', token: tok('circle', 2, c) });
  assert.equal(answerIndex({ type: 'odd' }, [s('red'), s('red'), s('blue'), s('red')]), 2);
  assert.equal(answerIndex({ type: 'odd' }, [s('red'), s('blue')]), -1);
  assert.equal(answerIndex({ type: 'odd' }, [s('red'), s('blue'), s('green')]), -1);
});

test('sorting: warm and cool, primary and secondary', () => {
  const sw = (colour: ColourName): Figure => ({ kind: 'swatch', colour, tone: 2 });
  assert.equal(binOf({ type: 'temperature' }, sw('red')), 0);
  assert.equal(binOf({ type: 'temperature' }, sw('green')), 1);
  assert.equal(binOf({ type: 'temperature' }, sw('pink')), null);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('red')), 0);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('orange')), 1);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('pink')), null);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('blue')), 0);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('green')), 1);
  assert.equal(binOf({ type: 'temperature' }, sw('yellow')), 0);
  assert.equal(binOf({ type: 'temperature' }, sw('purple')), 1);
});

test('a stroke, a row or a shape is not a colour, so it is null under both sorting rules', () => {
  const stroke: Figure = { kind: 'stroke', style: 'straight', weight: 2, orientation: 'vertical' };
  const row: Figure = { kind: 'row', tokens: [tok('circle', 2, 'red'), tok('square', 2, 'blue')] };
  for (const item of [stroke, row]) {
    assert.equal(binOf({ type: 'temperature' }, item), null);
    assert.equal(binOf({ type: 'primary-secondary' }, item), null);
  }
});

test('weight: thick is 3, thin is 1, and a middle weight answers neither', () => {
  const w = (weight: 1 | 2 | 3): Figure => ({ kind: 'stroke', style: 'straight', weight, orientation: 'horizontal' });
  assert.equal(answerIndex({ type: 'weight', weight: 'thick' }, [w(1), w(3), w(2)]), 1);
  assert.equal(answerIndex({ type: 'weight', weight: 'thin' }, [w(3), w(1), w(2)]), 1);
  assert.equal(answerIndex({ type: 'weight', weight: 'thick' }, [w(1), w(2)]), -1, 'weight 2 is not thick');
  assert.equal(answerIndex({ type: 'weight', weight: 'thin' }, [w(2), w(3)]), -1, 'weight 2 is not thin');
});

test('shape: the ask names the shape of a shape figure', () => {
  const s = (shape: Token['shape']): Figure => ({ kind: 'shape', token: tok(shape, 2, 'red') });
  assert.equal(answerIndex({ type: 'shape', shape: 'square' }, [s('circle'), s('square'), s('triangle')]), 1);
  assert.equal(answerIndex({ type: 'shape', shape: 'rectangle' }, [s('circle'), s('square')]), -1);
});

test('colour: matches shape, poly and scene figures alike', () => {
  const choices: Figure[] = [
    { kind: 'shape', token: tok('circle', 2, 'red') },
    { kind: 'poly', points: POLYS.house, colour: 'blue' },
    { kind: 'scene', token: tok('square', 1, 'green'), y: 0.5 },
  ];
  assert.equal(answerIndex({ type: 'colour', colour: 'red' }, choices), 0);
  assert.equal(answerIndex({ type: 'colour', colour: 'blue' }, choices), 1);
  assert.equal(answerIndex({ type: 'colour', colour: 'green' }, choices), 2);
  assert.equal(answerIndex({ type: 'colour', colour: 'brown' }, choices), -1);
});

test('symmetric: true picks the mirror outline, false picks the lopsided one', () => {
  const p = (points: readonly Point[]): Figure => ({ kind: 'poly', points, colour: 'purple' });
  const choices = [p(POLYS.house), p(POLYS.flag)];
  assert.equal(answerIndex({ type: 'symmetric', value: true }, choices), 0);
  assert.equal(answerIndex({ type: 'symmetric', value: false }, choices), 1);
  assert.equal(answerIndex({ type: 'symmetric', value: false }, [p(POLYS.tree), p(POLYS.diamond)]), -1);
});

test('distance: near and far are read from the figure, with the boundary values inside the rule', () => {
  const sc = (size: Token['size'], y: number): Figure => ({ kind: 'scene', token: tok('circle', size, 'orange'), y });
  // clear values
  assert.equal(answerIndex({ type: 'distance', value: 'near' }, [sc(1, 0.1), sc(3, 0.9)]), 1);
  assert.equal(answerIndex({ type: 'distance', value: 'far' }, [sc(1, 0.1), sc(3, 0.9)]), 0);
  // boundary: size 3 at y 0.7 is near, size 1 at y 0.35 is far
  assert.equal(answerIndex({ type: 'distance', value: 'near' }, [sc(2, 0.5), sc(3, 0.7)]), 1);
  assert.equal(answerIndex({ type: 'distance', value: 'far' }, [sc(2, 0.5), sc(1, 0.35)]), 1);
  // just outside each boundary is not asked about
  assert.equal(answerIndex({ type: 'distance', value: 'near' }, [sc(3, 0.69)]), -1);
  assert.equal(answerIndex({ type: 'distance', value: 'far' }, [sc(1, 0.36)]), -1);
});

test('repeats: true picks the tiled row, false picks the one that does not tile', () => {
  const a = tok('circle', 2, 'red'), b = tok('square', 2, 'blue'), c = tok('triangle', 2, 'green');
  const rows: Figure[] = [
    { kind: 'row', tokens: [a, b, c, b] },
    { kind: 'row', tokens: [a, b, a, b] },
  ];
  assert.equal(answerIndex({ type: 'repeats', value: true }, rows), 1);
  assert.equal(answerIndex({ type: 'repeats', value: false }, rows), 0);
});

test('gradation: the strictly stepped ramp is the answer, the flat-stepped one is not', () => {
  const ramps: Figure[] = [
    { kind: 'ramp', colour: 'blue', tones: [0, 2, 1, 3] },
    { kind: 'ramp', colour: 'blue', tones: [0, 1, 2, 3] },
  ];
  assert.equal(answerIndex({ type: 'gradation' }, ramps), 1);
  assert.equal(answerIndex({ type: 'gradation' }, [ramps[0]!, { kind: 'ramp', colour: 'blue', tones: [0, 1, 1, 2] }]), -1);
});
