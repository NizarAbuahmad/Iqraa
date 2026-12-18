import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barFits, barUnits, sigUnits, soundKey, sounded } from '../music/rhythm.ts';

const q = { value: 'quarter' } as const;
const h = { value: 'half' } as const;
const e8 = { value: 'eighth' } as const;
const qr = { value: 'quarter', rest: true } as const;

test('bar arithmetic', () => {
  assert.equal(sigUnits({ beats: 4, unit: 4 }), 16);
  assert.equal(sigUnits({ beats: 3, unit: 4 }), 12);
  assert.equal(sigUnits({ beats: 3, unit: 8 }), 6);
  assert.ok(barFits([q, q, h], { beats: 4, unit: 4 }));
  assert.ok(!barFits([q, q, q], { beats: 4, unit: 4 }));
  assert.equal(barUnits([e8, e8, q, h]), 16);
  assert.deepEqual(sounded([q, qr, h]), [{ start: 0, length: 4 }, { start: 8, length: 8 }]);
});

test('a half note and a quarter + rest do not sound alike; two quarters and a half do not either', () => {
  assert.notEqual(soundKey([h, h]), soundKey([q, qr, h]));
  assert.notEqual(soundKey([q, q, h]), soundKey([h, h]));
  assert.equal(soundKey([q, qr, q, qr]), soundKey([q, { value: 'quarter', rest: true }, q, qr]));
});
