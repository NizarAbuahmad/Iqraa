import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLYS, type Figure, type Token } from '../figure.ts';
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
  const sw = (colour: 'red' | 'green' | 'pink' | 'orange'): Figure => ({ kind: 'swatch', colour, tone: 2 });
  assert.equal(binOf({ type: 'temperature' }, sw('red')), 0);
  assert.equal(binOf({ type: 'temperature' }, sw('green')), 1);
  assert.equal(binOf({ type: 'temperature' }, sw('pink')), null);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('red')), 0);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('orange')), 1);
  assert.equal(binOf({ type: 'primary-secondary' }, sw('pink')), null);
});
