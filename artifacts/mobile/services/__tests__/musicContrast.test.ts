import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTRAST_POLES, MUSIC_ACTIVITIES, type Contrast } from '@workspace/curriculum/music';
import { CONTRAST_POLE_PHRASES, contrastCards, contrastLitMs } from '../music/contrast.ts';
import { renderPhrase } from '../music/synth.ts';

const CONTRASTS = Object.keys(CONTRAST_POLES) as Contrast[];
const same = <T,>(a: readonly T[], b: readonly T[]) => assert.deepEqual([...a], [...b]);
const parts = (c: Contrast) => {
  const [p0, p1] = CONTRAST_POLE_PHRASES[c];
  return { p0, p1, on0: p0.onsetsMs, on1: p1.onsetsMs, d0: p0.events.map(e => e.dur), d1: p1.events.map(e => e.dur), hz0: p0.events.map(e => e.hz), hz1: p1.events.map(e => e.hz), g0: p0.events.map(e => e.gain), g1: p1.events.map(e => e.gain) };
};
const gaps = (xs: readonly number[]) => xs.slice(1).map((x, i) => x - xs[i]!);

test('every contrast has two phrases, all notes, none longer than five seconds', () => {
  for (const c of CONTRASTS) {
    for (const p of CONTRAST_POLE_PHRASES[c]) {
      assert.ok(p.events.length >= 3, c);
      assert.ok(p.events.every(e => e.kind === 'note'), c);
      assert.ok(p.totalMs > 0 && p.totalMs <= 5000, `${c}: ${p.totalMs} ms`);
    }
  }
});

test('loudness: only the gain differs, by at least 4 to 1', () => {
  const x = parts('loudness');
  same(x.on0, x.on1); same(x.d0, x.d1); same(x.hz0, x.hz1);
  assert.ok(Math.min(...x.g0) / Math.max(...x.g1) >= 4);
});

test('tempo: same notes, the second pole is exactly twice as slow', () => {
  const x = parts('tempo');
  same(x.hz0, x.hz1); same(x.g0, x.g1);
  same(x.on1, x.on0.map(t => t * 2));
  same(x.d1, x.d0.map(d => d * 2));
});

test('length: only the note lengths differ, by at least 4 to 1', () => {
  const x = parts('length');
  same(x.on0, x.on1); same(x.hz0, x.hz1); same(x.g0, x.g1);
  x.d0.forEach((d, i) => assert.ok(d / x.d1[i]! >= 4));
});

test('regularity: one pole has equal gaps, the other clearly unequal ones, over the same span', () => {
  const x = parts('regularity');
  same(x.d0, x.d1); same(x.hz0, x.hz1); same(x.g0, x.g1);
  assert.equal(x.on0.length, x.on1.length);
  assert.equal(x.on0.at(-1), x.on1.at(-1));
  assert.equal(new Set(gaps(x.on0)).size, 1, 'steady pole has unequal gaps');
  const g = gaps(x.on1);
  assert.ok(Math.max(...g) / Math.min(...g) >= 3, 'unsteady pole is not clearly unsteady');
});

test('pitch: only the pitch differs, by at least 3 to 1', () => {
  const x = parts('pitch');
  same(x.on0, x.on1); same(x.d0, x.d1); same(x.g0, x.g1);
  assert.ok(Math.min(...(x.hz0 as number[])) / Math.max(...(x.hz1 as number[])) >= 3);
});

test('direction: the same notes in opposite order, the first pole rising', () => {
  const x = parts('direction');
  same(x.on0, x.on1); same(x.d0, x.d1); same(x.g0, x.g1);
  same(x.hz1, [...x.hz0].reverse());
  const up = x.hz0 as number[];
  assert.ok(up.every((h, i) => i === 0 || h > up[i - 1]!));
});

test('a soft pole is really quieter once rendered', () => {
  const peak = (s: Int16Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const [loud, soft] = CONTRAST_POLE_PHRASES.loudness;
  assert.ok(peak(renderPhrase(soft.events)) * 3 < peak(renderPhrase(loud.events)));
});

test('contrastCards puts the asked pole on the answer card, for every activity', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'sound-contrast') continue;
    const cards = contrastCards(a);
    assert.equal(cards[a.answer], CONTRAST_POLE_PHRASES[a.contrast][a.ask], a.id);
    assert.equal(cards[a.answer === 0 ? 1 : 0], CONTRAST_POLE_PHRASES[a.contrast][a.ask === 0 ? 1 : 0], a.id);
  }
});

test('contrastLitMs is the longer of the two phrases of the activity', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'sound-contrast') continue;
    const [x, y] = contrastCards(a);
    assert.equal(contrastLitMs(a), Math.max(x.totalMs, y.totalMs), a.id);
  }
});

test('the lit duration depends only on the contrast, never on which pole a card plays', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'sound-contrast') continue;
    const [p0, p1] = CONTRAST_POLE_PHRASES[a.contrast];
    const expected = Math.max(p0.totalMs, p1.totalMs);
    for (const ask of [0, 1] as const) {
      for (const answer of [0, 1] as const) {
        assert.equal(contrastLitMs({ ...a, ask, answer }), expected, `${a.id} ask ${ask} answer ${answer}`);
      }
    }
  }
});
