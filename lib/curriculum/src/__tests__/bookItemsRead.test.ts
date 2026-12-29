/**
 * The questions typed from the exercise books' page images
 * (scripts/read_book_items.py). No text layer checks them, so what is pinned
 * here is that they are served, joined to real lessons and never claim more
 * than `computed`.
 *
 * Run: node --experimental-strip-types --test src/__tests__/bookItemsRead.test.ts
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LESSONS } from '../catalog.ts';
import { bookItemsForLesson, bookPrompt, type BookItem } from '../bookItems.ts';

const items: BookItem[] = JSON.parse(
  readFileSync(new URL('../data/book-items/g10-math-read.json', import.meta.url), 'utf8'),
).items;
/** The only Arabic a computed key may hold here: a quadrant, an undefined tangent, or a correlation. */
const ARABIC_LINES = new Set(['الربع الأول', 'الربع الثاني', 'الربع الثالث', 'الربع الرابع', 'tan θ غير معرف', 'ارتباط موجب']);

describe('book questions read from the pages', () => {
  it('are each served for a real Grade 10 maths lesson', () => {
    const lessons = new Set(LESSONS.map(l => l.id));
    for (const item of items) {
      assert.ok(lessons.has(item.lessonId), `${item.id}: ${item.lessonId}`);
      assert.ok(bookItemsForLesson(item.lessonId).some(i => i.id === item.id), item.id);
    }
    assert.equal(new Set(items.map(i => i.id)).size, items.length);
  });

  it('are computed, with no check that would badge them verified', () => {
    for (const item of items) {
      assert.equal(item.status, 'computed', item.id);
      assert.equal(item.check, null, item.id);
      assert.equal(item.printedAnswer, null, item.id);
    }
  });

  it('do not repeat under a question the numbers its sentence already gives', () => {
    // Word problems, plus three whose line restated or gave away the sentence, and the circle
    // questions of unit 2: lessons 1-2, whose figure is put in words, and lesson 3, whose givens are said and drawn.
    const also = new Set(['u1p10-18', 'u8p50-1', 'u8p51-11',
      ...[1, 2, 4, 5, 6, 8].map(k => `u2p19-${k}`), ...[1, 2, 3, 4, 5, 6, 7].map(k => `u2p20-${k}`),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(k => `u2p21-${k}`)]);
    for (const item of items) {
      // «العلاقة الآتية» announces a formula the sentence does not hold.
      if (item.instruction.includes('العلاقة الآتية')) {
        assert.notEqual(item.stem, '', item.id);
        continue;
      }
      if (!item.instruction.endsWith('؟') && !also.has(item.id.split('-read-')[1]!)) continue;
      assert.equal(item.stem, '', item.id);
      assert.equal(bookPrompt(item), item.instruction, item.id);
    }
    assert.equal(items.filter(i => i.stem === '').length, 37);
  });

  it('keep the key in Latin maths', () => {
    for (const item of items) {
      for (const line of item.computedAnswer.split('\n')) {
        assert.ok(ARABIC_LINES.has(line) || !/[\u0600-\u06FF]/.test(line), `${item.id}: ${line}`);
      }
      assert.doesNotMatch(item.computedAnswer, /\*|sqrt|nan|zoo|\(1\/\d\)/, item.id);
    }
  });
});
