import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUSIC_ACTIVITIES, UNITS, sounded, type Bar } from '@workspace/curriculum/music';
import { symbolXs, xAtUnit, barWidth, UNIT_W, PAD_L } from '../music/notationLayout.ts';

const q = { value: 'quarter' } as const;
const h = { value: 'half' } as const;
const e = { value: 'eighth' } as const;

test('a symbol’s x depends only on the unit it starts at', () => {
  assert.equal(xAtUnit(0), PAD_L + 9);
  assert.equal(xAtUnit(4) - xAtUnit(0), 4 * UNIT_W);
  const a: Bar = [q, q, h];
  const b: Bar = [q, e, e, h];
  assert.deepEqual(symbolXs(a), [xAtUnit(0), xAtUnit(4), xAtUnit(8)]);
  assert.equal(symbolXs(a)[0], symbolXs(b)[0]);
  assert.equal(symbolXs(a)[1], symbolXs(b)[1], 'the note on beat 2 sits at the same x in both rows');
  assert.equal(symbolXs(a)[2], symbolXs(b)[3], 'the half on beat 3 sits at the same x in both rows');
});

test('in every two-line item the top row and each choice are the same width', () => {
  for (const a of MUSIC_ACTIVITIES) {
    if (a.kind !== 'two-line-read') continue;
    for (const c of a.choices) assert.equal(barWidth(c), barWidth(a.top), a.id);
    // and a beat that both rows sound starts at one x
    const xsOf = (bar: Bar) => new Map(sounded(bar).map((s, i) => [s.start, i] as const));
    const top = xsOf(a.top), bottom = xsOf(a.choices[a.answer]!);
    const topX = symbolXs(a.top), bottomX = symbolXs(a.choices[a.answer]!);
    // symbolXs indexes symbols (rests included), so map by start unit instead of by sounded index
    const startsAt = (bar: Bar) => { let at = 0; return bar.map(e => { const s = at; at += UNITS[e.value]; return s; }); };
    const tStarts = startsAt(a.top), bStarts = startsAt(a.choices[a.answer]!);
    tStarts.forEach((u, i) => { const j = bStarts.indexOf(u); if (j >= 0) assert.equal(topX[i], bottomX[j], `${a.id}: beat at unit ${u}`); });
    assert.ok(top.size >= 1 && bottom.size >= 1);
  }
  assert.equal(UNITS.sixteenth, 1);
});
