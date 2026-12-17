/**
 * «أنقذ أخطاءك»: which lessons the review screen offers fresh practice on. The
 * API names the lessons behind the questions a student missed; the app keeps
 * only those it has exercises for (`resolveExerciseLesson`, injected here), at
 * most three, in the order the API sent them.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { RESCUE_MAX, rescueCards } from '../examRescue.ts';

const titles: Record<string, { id: string; titleAr: string; titleEn: string }> = {
  L1: { id: 'L1', titleAr: 'قانون الجيوب', titleEn: 'Law of sines' },
  L2: { id: 'L2', titleAr: 'المعادلات', titleEn: 'Equations' },
  L3: { id: 'L3', titleAr: 'الدوال', titleEn: 'Functions' },
  L4: { id: 'L4', titleAr: 'المتباينات', titleEn: 'Inequalities' },
};
const lookup = (id: string) => titles[id] ?? null;

describe('rescueCards', () => {
  it('keeps the API order and carries the count and both titles', () => {
    const cards = rescueCards([{ lessonId: 'L2', missed: 3 }, { lessonId: 'L1', missed: 1 }], lookup);
    assert.deepEqual(cards, [
      { lessonId: 'L2', titleAr: 'المعادلات', titleEn: 'Equations', missed: 3 },
      { lessonId: 'L1', titleAr: 'قانون الجيوب', titleEn: 'Law of sines', missed: 1 },
    ]);
  });

  it('drops a lesson with no exercises, never a guess at another one', () => {
    const cards = rescueCards([{ lessonId: 'chem-1', missed: 4 }, { lessonId: 'L1', missed: 1 }], lookup);
    assert.deepEqual(cards.map(c => c.lessonId), ['L1']);
  });

  it('offers at most three, counted after the lessons with no exercises are gone', () => {
    const all = ['x1', 'L1', 'L2', 'L3', 'L4'].map(lessonId => ({ lessonId, missed: 1 }));
    const cards = rescueCards(all, lookup);
    assert.equal(RESCUE_MAX, 3);
    assert.deepEqual(cards.map(c => c.lessonId), ['L1', 'L2', 'L3']);
  });

  it('shows a lesson once, and nothing for a count that is not a miss', () => {
    const cards = rescueCards(
      [{ lessonId: 'L1', missed: 2 }, { lessonId: 'L1', missed: 5 }, { lessonId: 'L2', missed: 0 }, { lessonId: 'L3', missed: -1 }],
      lookup,
    );
    assert.deepEqual(cards.map(c => [c.lessonId, c.missed]), [['L1', 2]]);
  });

  it('is empty for an older API that sent no rescue, and for an empty list', () => {
    assert.deepEqual(rescueCards(undefined, lookup), []);
    assert.deepEqual(rescueCards([], lookup), []);
  });
});
