import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wheelLayout } from '../art/wheelLayout.ts';

test('every cell is at least 44 pt, none overlaps another, and all stay inside the wheel, for the widths of a phone and a desktop', () => {
  for (const wedges of [4, 6]) for (const available of [272, 300, 340, 420]) {
    const g = wheelLayout(wedges, available);
    assert.ok(g.diameter >= 44, `${wedges} wedges at ${available}: diameter ${g.diameter}`);
    assert.equal(g.centres.length, wedges * 2);
    for (const c of g.centres) {
      assert.ok(c.x - g.diameter / 2 >= -0.001 && c.x + g.diameter / 2 <= g.size + 0.001, `x out of the wheel: ${c.x}`);
      assert.ok(c.y - g.diameter / 2 >= -0.001 && c.y + g.diameter / 2 <= g.size + 0.001, `y out of the wheel: ${c.y}`);
    }
    for (let i = 0; i < g.centres.length; i++) for (let j = i + 1; j < g.centres.length; j++) {
      const a = g.centres[i]!;
      const b = g.centres[j]!;
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= g.diameter - 0.001, `cells ${i} and ${j} overlap at ${wedges}/${available}`);
    }
  }
});

test('wedge 0 is at the top and the wedges run clockwise', () => {
  const g = wheelLayout(4, 300);
  const top = g.centres.filter((c) => c.wedge === 0);
  assert.equal(top.length, 2);
  for (const c of top) assert.ok(Math.abs(c.x - g.size / 2) < 0.001 && c.y < g.size / 2);
  const right = g.centres.find((c) => c.wedge === 1 && c.ring === 1)!;
  assert.ok(right.x > g.size / 2 && Math.abs(right.y - g.size / 2) < 0.001);
});

test('the outer ring is farther from the centre than the inner ring', () => {
  const g = wheelLayout(6, 300);
  const dist = (w: number, ring: number) => { const c = g.centres.find((x) => x.wedge === w && x.ring === ring)!; return Math.hypot(c.x - g.size / 2, c.y - g.size / 2); };
  assert.ok(dist(0, 1) > dist(0, 0));
});
