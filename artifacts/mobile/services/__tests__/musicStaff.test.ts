import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAFF_POSITIONS, staffHz } from '@workspace/curriculum/music';
import { STAFF_VIEW, staffGeometry, staffLineYs, notePhrase } from '../music/staff.ts';
import { shuffledOrder } from '../music/order.ts';

test('y falls strictly as the position rises, one step apart, all inside the view', () => {
  const ys = Array.from({ length: STAFF_POSITIONS }, (_, p) => staffGeometry(p).y);
  ys.forEach((y, i) => {
    if (i > 0) assert.equal(ys[i - 1]! - y, STAFF_VIEW.STEP);
    assert.ok(y > 0 && y < STAFF_VIEW.H);
  });
});

test('even positions sit on the five drawn lines, odd ones between them', () => {
  const lines = staffLineYs();
  assert.equal(lines.length, 5);
  for (let p = 0; p < STAFF_POSITIONS; p++) {
    const g = staffGeometry(p);
    assert.equal(g.onLine, lines.includes(g.y), `position ${p}`);
    assert.equal(g.onLine, p % 2 === 0);
  }
  assert.ok(lines.every((y, i) => i === 0 || y < lines[i - 1]!), 'lines run bottom to top');
});

test('a note plays the pitch of its position, long enough to hear', () => {
  const p = notePhrase(4);
  assert.equal(p.events.length, 1);
  assert.equal(p.events[0]!.hz, staffHz(4));
  assert.equal(p.events[0]!.kind, 'note');
  assert.ok(p.totalMs >= 500 && p.totalMs <= 1000);
});

test('shuffledOrder is a permutation and follows the random source', () => {
  const p = shuffledOrder(5);
  assert.deepEqual([...p].sort(), [0, 1, 2, 3, 4]);
  assert.deepEqual(shuffledOrder(4, () => 0), [1, 2, 3, 0]);
});
