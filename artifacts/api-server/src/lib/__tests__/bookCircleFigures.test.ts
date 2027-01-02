import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { circleAngle, resolveFigure, type CircleFigure } from '@workspace/figure';
import { bookItemsForLesson } from '@workspace/curriculum/bookItems';

const items = () => bookItemsForLesson('kbl-math-s1-nccd-u2_l3');

/** The two answers that are not marked in their drawing, as the angle's three letters. */
const NAMED = ['OCA', 'DCA', 'OAC', 'BCA'];

describe('book items — angles in a circle, each with its drawing', () => {
  it('serves the ten exercises of page 21, computed and drawn', () => {
    assert.deepEqual(items().map(i => i.source.number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const i of items()) {
      assert.deepEqual([i.status, i.check, i.source.page, i.visual?.kind], ['computed', null, 21, 'circle'], i.id);
      assert.deepEqual(resolveFigure(i.visual), i.visual, i.id);
    }
  });

  it('keys every angle as the drawing measures it', () => {
    let measured = 0;
    for (const i of items()) {
      const figure = resolveFigure(i.visual) as CircleFigure;
      for (const line of i.computedAnswer.split('\n')) {
        const [, name, value] = /^(\w+) = (\d+)°$/.exec(line) ?? assert.fail(`${i.id}: ${line}`);
        const mark = figure.angles.find(a => a.unknown === name);
        const [from, at, to] = name!;
        assert.ok(mark || NAMED.includes(name!), `${i.id}: ${name} is nowhere in the drawing`);
        const drawn = mark ? circleAngle(figure, mark.at, mark.from, mark.to) : circleAngle(figure, at!, from!, to!);
        assert.ok(Math.abs(drawn! - Number(value)) < 0.75, `${i.id}: ${name} drawn ${drawn}, keyed ${value}`);
        measured++;
      }
    }
    assert.equal(measured, 20);
  });
});

const byNumber = (lesson: string, n: number) =>
  bookItemsForLesson(`kbl-math-s1-nccd-${lesson}`).find(i => i.source.number === n) ?? assert.fail(`${lesson} item ${n}`);
const drawn = (lesson: string, n: number) => resolveFigure(byNumber(lesson, n).visual) as CircleFigure;

describe('book items — tangents from a point and sectors, drawn to scale (2027-01-02)', () => {
  it('draws every served tangent and sector item, and the gate keeps each as written', () => {
    for (const [lesson, numbers] of [['u2_l1', [4, 5, 6]], ['u2_l2', [1, 2, 3, 4, 5, 6, 7]]] as const) {
      for (const n of numbers) {
        const i = byNumber(lesson, n);
        assert.equal(i.visual?.kind, 'circle', i.id);
        assert.deepEqual(resolveFigure(i.visual), i.visual, i.id);
      }
    }
  });

  it('puts the tangent points where the keyed lengths put them: cos(half the angle at the centre) = r / distance', () => {
    // item 4: r = 10 and QS = 26; item 6: MN = 34 and r = 16 (item 5 shares that drawing)
    const half = (f: CircleFigure, c: string) => (circleAngle(f, c, 'A', 'B') as number) / 2;
    assert.ok(Math.abs(Math.cos((half(drawn('u2_l1', 4), 'Q') * Math.PI) / 180) - 10 / 26) < 0.01);
    assert.ok(Math.abs(Math.cos((half(drawn('u2_l1', 6), 'N') * Math.PI) / 180) - 16 / 34) < 0.01);
    assert.deepEqual(drawn('u2_l1', 5), drawn('u2_l1', 6));
    // and the radius meets each tangent square, printed as 90°
    for (const [n, c, o] of [[4, 'Q', 'S'], [6, 'N', 'M']] as const) {
      const f = drawn('u2_l1', n);
      assert.deepEqual(f.angles, [{ at: 'A', from: c, to: o, given: 90 }]);
      assert.ok(Math.abs((circleAngle(f, 'A', c, o) as number) - 90) < 0.01);
    }
  });

  it('draws each sector\'s angle at the centre as the question says, or as keyed when it is the question', () => {
    const printed: Record<number, number> = { 1: 120, 2: 135, 3: 72, 4: 45, 5: 115, 6: 80 };
    for (const [n, theta] of Object.entries(printed)) {
      const f = drawn('u2_l2', Number(n));
      assert.deepEqual(f.angles, [{ at: 'O', from: 'A', to: 'B', given: theta }], `item ${n}`);
      assert.ok(Math.abs((circleAngle(f, 'O', 'A', 'B') as number) - theta) < 0.75, `item ${n}`);
    }
    const asked = drawn('u2_l2', 7);
    assert.deepEqual(asked.angles, [{ at: 'O', from: 'A', to: 'B', unknown: '?' }]);
    assert.ok(Math.abs((circleAngle(asked, 'O', 'A', 'B') as number) - 101.86) < 0.75);
  });
});
