import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { choiceChips, choiceValue, tapChip, type StyleChoice } from '../lessonStyleChoice.ts';
import { LESSON_STYLE_IDS } from '@workspace/lesson-style';

describe('the saved choice', () => {
  it('a plain index is that single style, exactly as before', () => {
    assert.equal(choiceValue({ styleIdx: 0, blend: null }), 'direct');
    assert.equal(choiceValue({ styleIdx: 1, blend: null }), 'inquiry');
    assert.equal(choiceValue({ styleIdx: 2, blend: null }), 'collaborative');
  });
  it('a blend wins over the index, and shows its two chips in lesson order', () => {
    const c: StyleChoice = { styleIdx: 1, blend: 'discover-consolidate' };
    assert.equal(choiceValue(c), 'discover-consolidate');
    assert.deepEqual(choiceChips(c), ['inquiry', 'direct']);
  });
  it('an out-of-range index reads as direct', () => {
    assert.equal(choiceValue({ styleIdx: 9, blend: null }), 'direct');
  });
});

describe('tapping a chip', () => {
  it('direct, then inquiry: the first style of the blend becomes styleIdx', () => {
    assert.deepEqual(tapChip({ styleIdx: 0, blend: null }, 'inquiry'), { styleIdx: 1, blend: 'discover-consolidate' });
  });
  it('direct, then collaborative', () => {
    assert.deepEqual(tapChip({ styleIdx: 0, blend: null }, 'collaborative'), { styleIdx: 0, blend: 'teach-collaborate' });
  });
  it('unticking one of a pair leaves the other as a plain style', () => {
    assert.deepEqual(tapChip({ styleIdx: 1, blend: 'discover-consolidate' }, 'inquiry'), { styleIdx: 0, blend: null });
  });
  it('inquiry, then collaborative: replaces (no dead end)', () => {
    assert.deepEqual(tapChip({ styleIdx: 1, blend: null }, 'collaborative'), { styleIdx: 2, blend: null });
  });
  it('the last tick stays', () => {
    assert.deepEqual(tapChip({ styleIdx: 0, blend: null }, 'direct'), { styleIdx: 0, blend: null });
  });
});

describe('the lesson-plan screen keeps its own list in the lib\'s order', () => {
  it('STYLE_IDS in the screen is the lib list', () => {
    const screen = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'app', 'ai-tools', 'lesson-plan.tsx'), 'utf8');
    assert.match(screen, /const STYLE_IDS = \['direct', 'inquiry', 'collaborative'\] as const;/);
    assert.deepEqual([...LESSON_STYLE_IDS], ['direct', 'inquiry', 'collaborative']);
  });
});
