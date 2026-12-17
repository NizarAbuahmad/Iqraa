import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSIC_ACTIVITIES } from '@workspace/curriculum/music';
import { stressPhrase, STRESS_BARS, ACCENT_GAIN, PLAIN_GAIN, ACCENT_FILL, PLAIN_FILL } from '../music/stress.ts';
import { beatMs } from '../music/phrases.ts';
import { renderPhrase } from '../music/synth.ts';

test('a stress phrase is two bars of beat-length notes, all one pitch', () => {
  const p = stressPhrase(3, [0], 80);
  assert.equal(p.events.length, 3 * STRESS_BARS);
  assert.equal(new Set(p.events.map(e => e.hz)).size, 1);
  assert.equal(p.totalMs, 3 * STRESS_BARS * beatMs(80));
  p.events.forEach((e, i) => assert.equal(e.at, i * beatMs(80)));
});

test('only the accented beats are louder and longer — in both bars', () => {
  const p = stressPhrase(4, [3], 80);
  p.events.forEach((e, i) => {
    const accented = i % 4 === 3;
    assert.equal(e.gain, accented ? ACCENT_GAIN : PLAIN_GAIN);
    assert.equal(e.dur, beatMs(80) * (accented ? ACCENT_FILL : PLAIN_FILL));
  });
  assert.ok(ACCENT_GAIN / PLAIN_GAIN >= 2.5 && ACCENT_FILL / PLAIN_FILL >= 1.5);
});

test('the two cards of every hear item differ in nothing but the accent', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'stress-id' || a.mode !== 'hear') continue;
    const x = stressPhrase(a.beats, a.accents, a.tempo);
    const y = stressPhrase(a.beats, a.other!, a.tempo);
    assert.equal(x.totalMs, y.totalMs, a.id);
    assert.deepEqual(x.events.map(e => [e.at, e.hz, e.kind]), y.events.map(e => [e.at, e.hz, e.kind]), a.id);
    assert.notDeepEqual(x.events.map(e => e.gain), y.events.map(e => e.gain), a.id);
  }
});

test('the accent is audible in the rendered samples: the accented beat’s peak is at least twice a plain beat’s', () => {
  const rate = 22050;
  const s = renderPhrase(stressPhrase(2, [0], 80).events, rate);
  const beat = Math.round((beatMs(80) / 1000) * rate);
  const peak = (from: number) => Math.max(...Array.from(s.slice(from, from + beat), Math.abs));
  assert.ok(peak(0) >= 2 * peak(beat));
});
