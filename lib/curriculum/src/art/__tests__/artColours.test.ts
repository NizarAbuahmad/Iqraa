import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOURS, COLOUR_NAMES, PRIMARY, SECONDARY, WARM, COOL, mix, temperature, toneHex, luminance, contrast, PAPER, INK, type Tone } from '../colours.ts';

test('every colour is a #RRGGBB hex', () => {
  for (const n of COLOUR_NAMES) assert.match(COLOURS[n], /^#[0-9A-F]{6}$/, n);
});

test('the three mixes the lessons teach, in either order; nothing else mixes', () => {
  assert.equal(mix('red', 'yellow'), 'orange');
  assert.equal(mix('yellow', 'red'), 'orange');
  assert.equal(mix('blue', 'yellow'), 'green');
  assert.equal(mix('red', 'blue'), 'purple');
  assert.equal(mix('blue', 'red'), 'purple');
  assert.equal(mix('red', 'red'), null);
  assert.equal(mix('orange', 'blue'), null);
});

test('every secondary is the mix of exactly one pair of primaries', () => {
  for (const s of SECONDARY) {
    const pairs = PRIMARY.flatMap(a => PRIMARY.filter(b => a < b).map(b => [a, b] as const)).filter(([a, b]) => mix(a, b) === s);
    assert.equal(pairs.length, 1, s);
  }
});

test('primary, secondary, warm and cool lists do not overlap where they must not', () => {
  assert.ok(PRIMARY.every(c => !SECONDARY.includes(c)));
  assert.ok(WARM.every(c => !COOL.includes(c)));
  assert.equal(temperature('red'), 'warm');
  assert.equal(temperature('green'), 'cool');
  assert.equal(temperature('pink'), null);
});

test('a tone gets strictly darker, with room between steps, for every colour', () => {
  for (const n of COLOUR_NAMES) {
    const lum = ([0, 1, 2, 3, 4] as Tone[]).map(t => luminance(toneHex(n, t)));
    for (let i = 1; i < lum.length; i++) assert.ok(lum[i - 1]! - lum[i]! >= 0.03, `${n}: tone ${i - 1} → ${i} is only ${(lum[i - 1]! - lum[i]!).toFixed(3)} apart`);
    assert.equal(toneHex(n, 2), COLOURS[n]);
  }
});

test('the outline reads against the paper', () => {
  assert.ok(contrast(INK, PAPER) >= 7);
});
