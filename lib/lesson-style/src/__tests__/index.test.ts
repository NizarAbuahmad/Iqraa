import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLEND_SEQUENCE, LESSON_BLEND_IDS, LESSON_STYLE_IDS,
  chipsOf, firstStyleOf, isLessonBlendId, isLessonStyleId, teachingStyleOf, toggleChip,
} from '../index.ts';

describe('ids', () => {
  it('keeps the picker order: append, never insert', () => {
    assert.deepEqual([...LESSON_STYLE_IDS], ['direct', 'inquiry', 'collaborative']);
    assert.deepEqual([...LESSON_BLEND_IDS], ['discover-consolidate', 'teach-collaborate']);
  });
  it('recognises ids and nothing else', () => {
    assert.equal(isLessonStyleId('inquiry'), true);
    assert.equal(isLessonStyleId('discover-consolidate'), false);
    assert.equal(isLessonBlendId('teach-collaborate'), true);
    assert.equal(isLessonBlendId('direct'), false);
    assert.equal(isLessonBlendId(undefined), false);
  });
});

describe('teachingStyleOf', () => {
  it('a single chip is that style', () => {
    assert.equal(teachingStyleOf(['collaborative']), 'collaborative');
  });
  it('the two supported pairs, in either order', () => {
    assert.equal(teachingStyleOf(['inquiry', 'direct']), 'discover-consolidate');
    assert.equal(teachingStyleOf(['direct', 'inquiry']), 'discover-consolidate');
    assert.equal(teachingStyleOf(['direct', 'collaborative']), 'teach-collaborate');
    assert.equal(teachingStyleOf(['collaborative', 'direct']), 'teach-collaborate');
  });
  it('inquiry + collaborative and all three are not offered', () => {
    assert.equal(teachingStyleOf(['inquiry', 'collaborative']), null);
    assert.equal(teachingStyleOf(['direct', 'inquiry', 'collaborative']), null);
    assert.equal(teachingStyleOf([]), null);
  });
});

describe('chipsOf / firstStyleOf', () => {
  it('a blend shows its two chips in lesson order', () => {
    assert.deepEqual(chipsOf('discover-consolidate'), ['inquiry', 'direct']);
    assert.deepEqual(chipsOf('teach-collaborate'), ['direct', 'collaborative']);
    assert.deepEqual(BLEND_SEQUENCE['discover-consolidate'], ['inquiry', 'direct']);
  });
  it('an unknown or absent value reads as direct, as every reader already does', () => {
    assert.deepEqual(chipsOf('socratic-seminar'), ['direct']);
    assert.deepEqual(chipsOf(undefined), ['direct']);
    assert.equal(firstStyleOf('discover-consolidate'), 'inquiry');
    assert.equal(firstStyleOf('teach-collaborate'), 'direct');
    assert.equal(firstStyleOf('collaborative'), 'collaborative');
    assert.equal(firstStyleOf(null), 'direct');
  });
});

describe('toggleChip', () => {
  it('a chip that pairs with the single one joins it, in lesson order', () => {
    assert.deepEqual(toggleChip(['direct'], 'inquiry'), ['inquiry', 'direct']);
    assert.deepEqual(toggleChip(['direct'], 'collaborative'), ['direct', 'collaborative']);
    assert.deepEqual(toggleChip(['collaborative'], 'direct'), ['direct', 'collaborative']);
  });
  it('a chip that does not pair replaces the selection (no dead end)', () => {
    assert.deepEqual(toggleChip(['inquiry'], 'collaborative'), ['collaborative']);
    assert.deepEqual(toggleChip(['collaborative'], 'inquiry'), ['inquiry']);
  });
  it('tapping a ticked chip of a pair unticks it; the last tick stays', () => {
    assert.deepEqual(toggleChip(['inquiry', 'direct'], 'inquiry'), ['direct']);
    assert.deepEqual(toggleChip(['inquiry', 'direct'], 'direct'), ['inquiry']);
    assert.deepEqual(toggleChip(['direct'], 'direct'), ['direct']);
  });
  it('a third chip on a pair replaces the pair', () => {
    assert.deepEqual(toggleChip(['inquiry', 'direct'], 'collaborative'), ['collaborative']);
  });
  it('every result is a value teachingStyleOf accepts', () => {
    for (const start of [['direct'], ['inquiry'], ['collaborative'], ['inquiry', 'direct'], ['direct', 'collaborative']] as const) {
      for (const id of LESSON_STYLE_IDS) {
        assert.notEqual(teachingStyleOf(toggleChip(start, id)), null, `${start.join('+')} then ${id}`);
      }
    }
  });
});
