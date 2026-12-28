import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOOK_VALUES } from '../bookValues.ts';

const BANNED = [/طلاب/, /اقرأ/, /Iqraa/i, /roster/i, /guardian/i, /رمز الصف/, /منزلي/, /please /i, /تم التحقق/];

test('every book value has a name, a first-person how, a page and a source, and no banned wording', () => {
  for (const [id, lines] of Object.entries(BOOK_VALUES)) {
    assert.ok(lines.length >= 1 && lines.length <= 3, id);
    for (const l of lines) {
      assert.ok(l.value.trim(), id);
      assert.ok(l.how.startsWith('سأ'), `${id}: how must be first person future`);
      assert.ok(Number.isInteger(l.page) && l.page > 0, id);
      assert.ok(l.source, id);
      for (const re of BANNED) assert.ok(!re.test(`${l.value} ${l.how}`), `${id}: ${re}`);
    }
  }
});
