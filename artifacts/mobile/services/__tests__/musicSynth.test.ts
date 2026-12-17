import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_RATE, encodeWav, renderPhrase, renderWav, toBase64 } from '../music/synth.ts';
import { rhythmPhrase } from '../music/phrases.ts';

test('renderPhrase is deterministic and sized by its last event', () => {
  const ev = [
    { at: 0, dur: 200, kind: 'note', hz: 440, gain: 0.9 },
    { at: 500, dur: 100, kind: 'hit', gain: 1 },
  ] as const;
  const a = renderPhrase(ev);
  const b = renderPhrase(ev);
  assert.deepEqual(a, b);
  // The last event is a hit: 500 + 110 ms, plus the 40 ms tail.
  assert.equal(a.length, Math.round((650 / 1000) * SAMPLE_RATE));
  const peak = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(peak > 3000 && peak <= 32767, `peak ${peak}`);
});

test('silence between events is exactly zero', () => {
  const ev = [
    { at: 0, dur: 100, kind: 'note', hz: 440, gain: 1 },
    { at: 600, dur: 100, kind: 'note', hz: 440, gain: 1 },
  ] as const;
  const s = renderPhrase(ev);
  const from = Math.round(0.2 * SAMPLE_RATE);
  const to = Math.round(0.58 * SAMPLE_RATE);
  for (let i = from; i < to; i++) assert.equal(s[i], 0, `sample ${i}`);
});

test('two equal quarter notes leave a gap, so they are two attacks and not one half', () => {
  const phrase = rhythmPhrase([{ value: 'quarter' }, { value: 'quarter' }], 120);
  const s = renderPhrase(phrase.events);
  // The first note lasts 500 ms but sounds for 92% of it.
  const gapStart = Math.round(((500 * 0.92) / 1000) * SAMPLE_RATE) + 5;
  assert.equal(s[gapStart], 0);
});

test('the WAV has a canonical header', () => {
  const samples = new Int16Array([0, 1000, -1000, 32767]);
  const wav = encodeWav(samples);
  const view = new DataView(wav.buffer);
  const tag = (at: number) => String.fromCharCode(...wav.slice(at, at + 4));
  assert.equal(tag(0), 'RIFF');
  assert.equal(tag(8), 'WAVE');
  assert.equal(tag(12), 'fmt ');
  assert.equal(tag(36), 'data');
  assert.equal(view.getUint32(4, true), 36 + 8);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), SAMPLE_RATE);
  assert.equal(view.getUint32(40, true), 8);
  assert.equal(view.getInt16(44 + 4, true), -1000);
  assert.equal(wav.length, 44 + 8);
  assert.ok(renderWav([{ at: 0, dur: 50, kind: 'note', gain: 1 }]).length > 44);
});

test('toBase64 matches the platform for every remainder length', () => {
  for (const n of [0, 1, 2, 3, 4, 5, 100]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);
    assert.equal(toBase64(bytes), Buffer.from(bytes).toString('base64'));
  }
});
