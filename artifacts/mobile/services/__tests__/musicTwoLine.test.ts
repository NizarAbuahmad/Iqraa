import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSIC_ACTIVITIES, UNITS } from '@workspace/curriculum/music';
import { twoLinePhrase, TOP_HZ, BOTTOM_HZ } from '../music/twoLine.ts';
import { renderPhrase } from '../music/synth.ts';
import { msPerUnit } from '../music/phrases.ts';

test('both voices are present, the top higher, and each starts where its bar says', () => {
  const a = MUSIC_ACTIVITIES.find(x => x.kind === 'two-line-read')!;
  if (a.kind !== 'two-line-read') throw new Error('unreachable');
  const p = twoLinePhrase(a.top, a.choices[a.answer]!, a.tempo);
  const top = p.events.filter(e => e.hz === TOP_HZ);
  const bottom = p.events.filter(e => e.hz === BOTTOM_HZ);
  assert.ok(top.length >= 2 && bottom.length >= 1);
  assert.ok(TOP_HZ > BOTTOM_HZ * 1.9);
  assert.equal(top.length + bottom.length, p.events.length);
  assert.deepEqual(p.onsetsMs, [...new Set(p.onsetsMs)].sort((x, y) => x - y), 'onsets are sorted and unique');
});

test('every two-line item is as long as its bar and never clips', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'two-line-read') continue;
    const p = twoLinePhrase(a.top, a.choices[a.answer]!, a.tempo);
    const units = a.sig.beats * (16 / a.sig.unit);
    assert.equal(p.totalMs, units * msPerUnit(a.tempo), a.id);
    const s = renderPhrase(p.events);
    assert.ok(Array.from(s).every(v => Math.abs(v) < 32767 * 0.95), `${a.id} clips`);
    assert.ok(Array.from(s).some(v => Math.abs(v) > 3000), `${a.id} is silent`);
  }
  assert.equal(UNITS.quarter, 4);
});
