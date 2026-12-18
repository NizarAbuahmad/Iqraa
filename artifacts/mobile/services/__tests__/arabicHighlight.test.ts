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
      // Expected hit groups, computed independently: maximal consecutive target letters with their attached marks.
      const chars = [...w.text];
      const expected: string[] = [];
      let cur = '';
      let inHit = false;
      for (const c of chars) {
        if (MARK.test(c)) {
          if (inHit || cur) cur += c;
          continue;
        }
        if (targets.has(bare(c))) {
          cur = inHit ? cur + c : c;
          inHit = true;
        } else {
          if (inHit) expected.push(cur);
          cur = '';
          inHit = false;
        }
      }
      if (inHit) expected.push(cur);
      const hits = runs.filter(r => r.hit);
      assert.deepEqual(hits.map(r => r.text), expected, `${w.text}: hit runs differ`);
      assert.ok(expected.length >= 1, `${w.text} has no ${row.glyph}`);
      for (const r of hits) assert.ok(targets.has(bare([...r.text].find(c => !MARK.test(c))!)), `${w.text}: a hit run does not start on the letter`);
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
