import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clickPhrase, meterPhrase, msPerUnit, rhythmPhrase, sequence } from '../music/phrases.ts';

const q = { value: 'quarter' } as const;
const e8 = { value: 'eighth' } as const;
const h = { value: 'half' } as const;

test('onsets follow the tempo; the count-in accents beat one', () => {
  assert.equal(msPerUnit(120), 125);
  const p = rhythmPhrase([q, e8, e8, h], 120);
  assert.deepEqual(p.onsetsMs, [0, 500, 750, 1000]);
  assert.equal(p.totalMs, 2000);
  const c = clickPhrase(4, 120);
  assert.equal(c.totalMs, 2000);
  assert.ok(c.events[0]!.gain > c.events[1]!.gain);
});

test('a rest moves the next onset without sounding', () => {
  const p = rhythmPhrase([q, q, { value: 'half', rest: true }], 120);
  assert.deepEqual(p.onsetsMs, [0, 500]);
  assert.equal(p.totalMs, 2000);
});

test('a meter phrase accents the first beat of every bar', () => {
  const m = meterPhrase(3, 2, 120);
  assert.equal(m.events.length, 6);
  assert.deepEqual(m.events.map(e => e.gain > 0.9), [true, false, false, true, false, false]);
});

test('sequence plays the second phrase after the first one ends', () => {
  const both = sequence(clickPhrase(4, 120), rhythmPhrase([q, e8, e8, h], 120));
  assert.deepEqual(both.onsetsMs.slice(4), [2000, 2500, 2750, 3000]);
  assert.equal(both.totalMs, 4000);
});
