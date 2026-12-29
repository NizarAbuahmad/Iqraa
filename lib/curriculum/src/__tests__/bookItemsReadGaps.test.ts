import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { bookItemsForLesson } from '../bookItems.ts';

const key = (lesson: string, number: number) =>
  bookItemsForLesson(`kbl-math-${lesson}`).find(i => i.source.number === number)?.computedAnswer;

describe('book items — circle and statistics lessons read from the exercise books', () => {
  it('keys a chord, a tangent and a sector question', () => {
    assert.equal(key('s1-nccd-u2_l1', 2), 'r = 15 cm');
    assert.equal(key('s1-nccd-u2_l1', 8), 'r = 182.5 cm');
    assert.equal(key('s1-nccd-u2_l2', 5), 'P ≈ 125.52 cm');
    assert.equal(key('s1-nccd-u2_l2', 7), 'θ ≈ 101.86°');
  });

  it('keys a correlation, a grouped median and a variance', () => {
    assert.equal(key('s2-nccd-u8_l1', 4), 'ارتباط موجب');
    assert.match(key('s2-nccd-u8_l2', 6) ?? '', /≈ 253\.4/);
    assert.match(key('s2-nccd-u8_l3', 2) ?? '', /= 43\n.*= 61\.5$/);
  });
});
