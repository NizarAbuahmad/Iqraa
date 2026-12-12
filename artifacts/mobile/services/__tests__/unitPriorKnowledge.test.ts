/**
 * `getUnitPriorKnowledge` goes lesson → its `unitId` → the curriculum index.
 * The index builds unit ids with each catalog's own helper; if one of them ever
 * stops matching the ids the knowledge base serves, the review silently greys
 * out for that book again. So: every indexed unit must be a real KB unit, and
 * a lesson in it must get the list.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { unitsWithPriorKnowledge } from '@workspace/curriculum/prior-knowledge';
import { KB_LESSONS, KB_UNITS } from '../knowledgeBase.ts';
import { getUnitPriorKnowledge } from '../kbContext.ts';

describe('getUnitPriorKnowledge', () => {
  it('reaches every book that prints prior knowledge, through a real lesson', () => {
    const kbUnitIds = new Set(KB_UNITS.map(u => u.id));
    const unreachable: string[] = [];
    for (const unitId of unitsWithPriorKnowledge()) {
      const lesson = KB_LESSONS.find(l => l.unitId === unitId);
      if (!kbUnitIds.has(unitId) || !lesson || getUnitPriorKnowledge(lesson.id).length === 0) {
        unreachable.push(unitId);
      }
    }
    assert.deepEqual(unreachable, []);
  });

  it('covers more than the two Grade 10 maths books it used to', () => {
    const books = new Set(
      unitsWithPriorKnowledge().map(id => KB_UNITS.find(u => u.id === id)?.bookId),
    );
    assert.ok(books.size >= 20, `only ${books.size} books`);
  });

  it('returns [] for an unknown lesson rather than guessing', () => {
    assert.deepEqual(getUnitPriorKnowledge('no-such-lesson'), []);
  });
});
