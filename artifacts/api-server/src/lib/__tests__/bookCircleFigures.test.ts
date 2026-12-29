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
