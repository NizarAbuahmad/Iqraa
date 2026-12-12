import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARABIC_ROWS, bare } from '@workspace/curriculum/arabic';
import { highlightRuns } from '../arabic/highlight.ts';

const MARK = /[ً-ْٰ]/;

test('over every real word: runs rejoin to the word, hits match occurrences, no run starts with a mark', () => {
  let words = 0;
  for (const row of ARABIC_ROWS) {
    if (row.kind !== 'letter') continue;
    const letters = [row.glyph, ...(row.alts ?? [])];
    const targets = new Set(letters.map(bare));
    for (const w of row.words) {
      words++;
      const runs = highlightRuns(w.text, letters);
      assert.equal(runs.map(r => r.text).join(''), w.text, `${w.text} was altered`);
      const occurrences = [...w.text].filter(c => targets.has(bare(c))).length;
      const hitText = runs.filter(r => r.hit).map(r => r.text).join('');
      assert.equal([...hitText].filter(c => !MARK.test(c)).length, occurrences, `${w.text}: hit letters != occurrences`);
      assert.ok(occurrences >= 1, `${w.text} has no ${row.glyph}`);
      if (occurrences === 1) assert.equal(runs.filter(r => r.hit).length, 1, `${w.text}: expected one hit run`);
      for (const r of runs) assert.ok(!MARK.test([...r.text][0]), `${w.text}: a run starts with a mark`);
    }
  }
  assert.ok(words > 20);
});

test('a hamza-on-alif word folds to alif and keeps its harakat on the base letter', () => {
  const runs = highlightRuns('أَسَدٌ', ['ا']);
  assert.deepEqual(runs, [{ text: 'أَ', hit: true }, { text: 'سَدٌ', hit: false }]);
});

test('an alt letter is a hit too', () => {
  const runs = highlightRuns('مُوسَى', ['ي', 'ى']);
  assert.deepEqual(runs, [{ text: 'مُوسَ', hit: false }, { text: 'ى', hit: true }]);
});
