import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LEVELS, startLevel, board, canStillClear } from '../../public/lessons/grade-1/mathematics/u3_l4-make-ten/rules.js';
import { KB_LESSONS } from '../knowledgeBase.ts';
import { LESSON_GAME_PAGES } from '../lessonPages.ts';

describe('lesson game pages', () => {
  it('point at a real lesson and a real page', () => {
    for (const [id, path] of Object.entries(LESSON_GAME_PAGES)) {
      assert.ok(KB_LESSONS.some(l => l.id === id), id);
      assert.ok(existsSync(fileURLToPath(new URL(`../../public${path}index.html`, import.meta.url).href)), path);
    }
  });
});

describe('the bus of ten', () => {
  it('can finish every level', () => {
    LEVELS.forEach((_: unknown, i: number) => assert.ok(canStillClear(startLevel(i)), `level ${i + 1}`));
  });

  it('refuses a group that does not fit, and sees a dead end', () => {
    assert.equal(board(startLevel(2), 0, 0).result, 'too-many'); // 9 + 2
    assert.equal(canStillClear(board(startLevel(0), 0, 1).state), false); // 7 + 1, then only 3 and 5
  });
});
